/* estrategia-iman.js — Motor BIDIRECCIONAL de "Efecto imán" (Overshoot / Oversell, tercera estrategia).
 *
 * Es la MISMA jugada en espejo (como Cambio de tendencia y Rebote): una sobre-extensión que el "imán"
 * (la media de 20 = línea central de Bollinger) regresa a su sitio. Se opera EN CONTRA del salto:
 *   · Overshoot (PUT) : fondo DIARIO alcista + salto fuerte AL ALZA que deja una vela de 15m COMPLETA
 *     fuera de la banda superior de Bollinger, muy lejos de la MM20. El Worden %K cruza su línea ROJA
 *     (%D) hacia ABAJO -> confirmación de PUT (el imán jala el precio de vuelta a la MM20).
 *   · Oversell (CALL): fondo DIARIO bajista + salto fuerte A LA BAJA, vela de 15m completa fuera de la
 *     banda inferior. El Worden %K cruza su línea roja hacia ARRIBA -> confirmación de CALL.
 *
 * Reutiliza los MISMOS indicadores reales del resto de Catalyst (bollinger, worden de indicadores.js):
 * nada inventado. El estado I es DERIVADO de los datos en cada evaluación (no se queda enganchado).
 *   iEvaluar({ d1, m15 }) -> I     (velas {time,open,high,low,close})
 */
import { bollinger, worden } from './indicadores.js?v=2';

export const I = {
  fase: 'leyendo',   // leyendo | lejos | estirado | confirmada
  lado: null,        // 'put' (overshoot, fade al alza) | 'call' (oversell, fade a la baja)
  dirDia: null,
  mm20: null,        // media de 20 en 15m = línea central de Bollinger = el imán (destino de la reversión)
  banda: null,       // banda extrema tocada (superior en PUT, inferior en CALL)
  precio: null,
  dist: null,        // distancia relativa del precio a la MM20 (qué tan "estirado" está)
  wk: null, wd: null,
  entrada: null,
  claridadDia: 0,
  _sym: null
};

export function iReset() {
  Object.assign(I, { fase: 'leyendo', lado: null, dirDia: null, mm20: null, banda: null, precio: null, dist: null, wk: null, wd: null, entrada: null, claridadDia: 0 });
}

/* SMA de cierres al índice i (periodo p). */
function smaAt(v, i, p) { if (i < p - 1) return null; let s = 0; for (let k = i - p + 1; k <= i; k++) s += v[k].close; return s / p; }

/* Tendencia "claramente alcista/bajista" en el DIARIO por la MM20 (varios días): pendiente de la media
   y el precio del mismo lado la mayor parte del tramo. dir + claridad 0..1. (Igual criterio que Rebote.) */
function tendenciaDia(v) {
  const n = v.length; if (n < 25) return { dir: null, claridad: 0 };
  const maNow = smaAt(v, n - 1, 20), maAgo = smaAt(v, n - 11, 20);
  if (maNow == null || maAgo == null) return { dir: null, claridad: 0 };
  const pend = (maNow - maAgo) / maNow;
  let arriba = 0, tot = 0;
  for (let i = n - 20; i < n; i++) { const m = smaAt(v, i, 20); if (m == null) continue; tot++; if (v[i].close > m) arriba++; }
  const fracArriba = tot ? arriba / tot : 0.5;
  const UP = 0.0015;
  if (pend > UP && fracArriba >= 0.6) return { dir: 'alcista', claridad: Math.min(1, (pend / (UP * 3)) * 0.6 + (fracArriba - 0.6) / 0.4 * 0.4) };
  if (pend < -UP && fracArriba <= 0.4) return { dir: 'bajista', claridad: Math.min(1, (-pend / (UP * 3)) * 0.6 + (0.4 - fracArriba) / 0.4 * 0.4) };
  return { dir: null, claridad: 0 };
}

/* Evaluación: TODO se deriva de los datos. */
export function iEvaluar(ctx) {
  const d1 = ctx && ctx.d1, m15 = ctx && ctx.m15;
  I.entrada = null;
  if (!d1 || !m15 || d1.length < 25 || m15.length < 25) { I.fase = 'leyendo'; I.lado = null; I.dirDia = null; I.mm20 = null; return I; }

  const tD = tendenciaDia(d1);
  I.dirDia = tD.dir; I.claridadDia = tD.claridad;
  // Overshoot: fondo alcista -> se opera EN CONTRA del salto al alza -> PUT.
  // Oversell : fondo bajista -> en contra del salto a la baja -> CALL.
  const lado = tD.dir === 'alcista' ? 'put' : tD.dir === 'bajista' ? 'call' : null;
  I.lado = lado;
  if (!lado) { I.fase = 'leyendo'; return I; }
  const spikeUp = tD.dir === 'alcista';   // la sobre-extensión va en el sentido del fondo

  const bb = bollinger(m15, 20, 2);
  const n = m15.length;
  const vAt = (arr, i) => (arr[i] && arr[i].value != null ? arr[i].value : null);
  I.mm20 = vAt(bb.media, n - 1);
  I.precio = m15[n - 1].close;
  I.dist = I.mm20 ? (I.precio - I.mm20) / I.mm20 : null;
  I.banda = spikeUp ? vAt(bb.alta, n - 1) : vAt(bb.baja, n - 1);

  // Requisito: una vela de 15m COMPLETAMENTE fuera de la banda (salto fuerte, muy lejos de la MM20).
  // Se busca en ventana reciente para que el setup y la entrada no parpadeen.
  let stretch = null;
  for (let i = n - 1; i >= Math.max(1, n - 8); i--) {
    const a = vAt(bb.alta, i - 1), b = vAt(bb.baja, i - 1); if (a == null || b == null) continue;   // banda PREVIA (la que la vela rompe), no la que ella misma infla al aparecer
    const c = m15[i];
    const fuera = spikeUp ? (c.low > a) : (c.high < b);   // TODA la vela fuera de la banda
    if (fuera) { stretch = c; break; }
  }

  // Worden Stochastics REAL: %K y su línea ROJA %D. Confirmación = %K cruza la línea roja en el
  // sentido de la reversión (hacia abajo en PUT, hacia arriba en CALL).
  const w = worden(m15, 14, 3, 3);
  I.wk = vAt(w.k, n - 1); I.wd = vAt(w.señal, n - 1);
  let cross = null;
  for (let i = n - 1; i >= Math.max(1, n - 4); i--) {
    const k0 = vAt(w.k, i), d0 = vAt(w.señal, i), k1 = vAt(w.k, i - 1), d1v = vAt(w.señal, i - 1);
    if (k0 == null || d0 == null || k1 == null || d1v == null) continue;
    const cruza = spikeUp ? (k1 >= d1v && k0 < d0) : (k1 <= d1v && k0 > d0);
    if (cruza) { cross = { time: m15[i].time, close: m15[i].close }; break; }
  }

  if (!stretch) { I.fase = 'lejos'; return I; }                 // fondo OK, aún sin sobre-extensión
  if (cross) { I.fase = 'confirmada'; I.entrada = { time: cross.time, price: cross.close, high: m15[n - 1].high, low: m15[n - 1].low }; return I; }
  I.fase = 'estirado'; return I;                                // sobre-extendido, esperando el cruce del Worden
}
