/* estrategia1.js — ESTRATEGIA 1 de Catalyst: Cambio de tendencia (Bollinger, temporalidad Hora).
 *
 * Pasos (diapositiva del colega). El motor NO los revela al usuario; el analista solo
 * dice que hacer y un % de probabilidad.
 *
 *  1. Trazar la LINEA DE TENDENCIA bordeando la mayor cantidad de puntos de la tendencia
 *     previa: por ENCIMA de los maximos si es bajista, por DEBAJO de los minimos si es
 *     alcista (3, 4 o mas puntos, no dos). Se traza como en Smart Pools (MISMO motor:
 *     swings + lineaPorExtremos, y la misma animacion de izquierda a derecha) y queda
 *     RIGIDA: no se adapta al precio, porque lo que se busca es la ruptura.
 *  2. Que el precio ROMPA esa linea: el detonante. Efecto en el punto de ruptura.
 *  3. Que el precio rompa la media de 20 de esa temporalidad y cierre con una VELA DE
 *     CONFIRMACION en la direccion del cambio (alcista si venia bajista; bajista si venia
 *     alcista). Esa vela se encapsula y se rotula.
 *  4. Cartel arriba, junto a las estrategias: ir a 15 minutos a validar, con contador de
 *     tiempo perdido (hasta 1 hora; luego se reinicia). Desaparece al pasar a 15m.
 *  5. En 15m se vuelve a trazar la linea; su tendencia debe CORRESPONDER con la nueva.
 *  6. Con todo cumplido: LONG (call) si el cambio es al alza; SHORT (put) si es a la baja.
 */
import { swings, tendencia, calcularTendencia, calcularATR } from '../../assets/js/niveles/motor.js?v=2';

export const S1 = { fase: 'leyendo', dir: null, nuevo: null, linea: null, trazo: 0, tfLinea: null, rotura: null, confirm: null, confirmAt: null, _anim: null, _sym: null };

const aMotor = (velas) => velas.map((c) => ({ t: c.time, o: c.open, h: c.high, l: c.low, c: c.close }));
const idxDe = (velas, t) => { let lo = 0, hi = velas.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (velas[m].time === t) return m; if (velas[m].time < t) lo = m + 1; else hi = m - 1; } return -1; };

export function s1Reset() {
  Object.assign(S1, { fase: 'leyendo', dir: null, nuevo: null, linea: null, trazo: 0, tfLinea: null, rotura: null, confirm: null, confirmAt: null });
  if (S1._anim) cancelAnimationFrame(S1._anim); S1._anim = null;
}

/* Valor de la linea en el indice i. Esta anclada por TIEMPO (no por indice), asi
   sobrevive a las recargas de velas y sigue siendo la MISMA linea congelada. */
export function s1Valor(velas, i) {
  const L = S1.linea; if (!L) return null;
  const iA = idxDe(velas, L.tA); if (iA < 0) return null;
  return L.pA + L.m * (i - iA);
}

/* Traza y CONGELA la linea de la temporalidad actual. Se llama al cargar velas en la
   estrategia 1 (y al cambiar de temporalidad o de activo). En 1h arranca el
   procedimiento; en 15m, tras la confirmacion, valida que la nueva tendencia corresponda. */
export function s1Cargar(velas, tf, sym) {
  if (!velas || velas.length < 40) return;
  if (S1._sym !== sym) { s1Reset(); S1._sym = sym; }
  const v = aMotor(velas);
  const atr = calcularATR(v), zz = swings(v, atr), tnd = tendencia(v, zz);
  // Solo pivotes CONFIRMADOS: el extremo "en curso" (sin giro confirmado) puede ser la
  // propia vela que esta rompiendo; si entrara en la linea, esta pasaria por ella en vez
  // de ser rota, y la ruptura nunca se veria.
  const zzC = { ...zz, altos: zz.altos.filter((p) => !p.enCurso), bajos: zz.bajos.filter((p) => !p.enCurso) };
  const L = calcularTendencia(v, zzC, tnd);
  if (!L || !L.pts || !L.pts.length) { S1.linea = null; if (tf === '1h') S1.fase = 'leyendo'; return; }
  const iA = L.pts[0].i;
  const linea = { tipo: L.tipo, m: L.m, tA: velas[iA].time, pA: L.m * iA + L.b, ptsT: L.pts.map((p) => velas[p.i].time) };
  if (tf === '1h') {
    if (S1.fase === 'confirmada' && S1.tfLinea === '1h') { /* ya confirmada: se conserva la linea congelada */ }
    else { S1.linea = linea; S1.tfLinea = '1h'; S1.dir = L.tipo; S1.nuevo = L.tipo === 'bajista' ? 'alcista' : 'bajista'; S1.rotura = null; S1.confirm = null; S1.confirmAt = null; S1.fase = 'linea'; animarTrazo(); }
  } else if (tf === '15m' && (S1.fase === 'confirmada' || S1.fase === 'valida' || S1.fase === 'noCorresponde')) {
    S1.linea = linea; S1.tfLinea = '15m';
    S1.fase = (L.tipo === S1.nuevo) ? 'valida' : 'noCorresponde';
    animarTrazo();
  } else {
    S1.linea = linea; S1.tfLinea = tf; animarTrazo();   // otra temporalidad: solo se muestra la linea
  }
}

/* COPIA de animarTrazo de Smart Pools: 1100 ms, suave al final como si la mano frenara. */
function animarTrazo() {
  if (S1._anim) cancelAnimationFrame(S1._anim);
  S1.trazo = 0; const ini = performance.now(), dura = 1100;
  const paso = (t) => { const p = Math.min(1, (t - ini) / dura); S1.trazo = 1 - Math.pow(1 - p, 3); if (p < 1) S1._anim = requestAnimationFrame(paso); else { S1.trazo = 1; S1._anim = null; } };
  S1._anim = requestAnimationFrame(paso);
}

/* Evalua RUPTURA y CONFIRMACION (solo en 1h, con la linea congelada). ma20 es el array
   crudo {time,value} alineado por indice. Se mira desde el ultimo punto de la linea
   hasta hoy: si al llegar el precio YA rompio, se muestra de inmediato. */
export function s1Evaluar(velas, ma20, tf) {
  if (!S1.linea || tf !== '1h' || S1.tfLinea !== '1h' || !velas.length || !ma20) return S1.fase;
  if (S1.fase === 'confirmada') {
    if (S1.confirmAt && Date.now() - S1.confirmAt > 3600e3) { S1.confirm = null; S1.confirmAt = null; S1.rotura = null; S1.fase = 'linea'; }
    return S1.fase;
  }
  const n = velas.length, iA = idxDe(velas, S1.linea.tA); if (iA < 0) return S1.fase;
  const iUlt = idxDe(velas, S1.linea.ptsT[S1.linea.ptsT.length - 1]);
  const desde = Math.max(iA + 1, iUlt + 1, 1);
  const alza = S1.nuevo === 'alcista';
  if (!S1.rotura) {
    for (let i = desde; i < n; i++) {
      const lv = s1Valor(velas, i); if (lv == null) continue; const c = velas[i];
      if (alza ? c.close > lv : c.close < lv) { S1.rotura = { time: c.time, price: lv, i, at: performance.now() }; S1.fase = 'rotura'; break; }
    }
  }
  if (S1.rotura && !S1.confirm) {
    for (let i = Math.max(S1.rotura.i, 1); i < n; i++) {
      const c = velas[i], m = ma20[i] && ma20[i].value; if (m == null) continue;
      // tras la ruptura: la primera vela del COLOR del cambio que cierra al otro lado de la media 20
      const rompeMedia = alza ? c.close > m : c.close < m;
      const color = alza ? c.close > c.open : c.close < c.open;
      if (rompeMedia && color) { S1.confirm = { time: c.time, i, high: c.high, low: c.low }; S1.confirmAt = Date.now(); S1.fase = 'confirmada'; break; }
    }
  }
  return S1.fase;
}

/* Segundos de tiempo perdido desde la confirmacion mientras se sigue en 1h (tope 1h); null si no aplica. */
export function s1TiempoPerdido(tf) {
  if (S1.fase !== 'confirmada' || tf !== '1h' || !S1.confirmAt) return null;
  return Math.min(3599, Math.floor((Date.now() - S1.confirmAt) / 1000));
}

/* ── ZONA LIMPIA: donde poner un rotulo sin tapar el precio. Mide lo que ocupan las velas
   y la media 20 alrededor de x (±130px) y devuelve la esquina del rotulo en el hueco
   mayor (arriba o abajo, segun preferencia y donde quepa). Se usa para el rotulo de la
   vela de confirmacion y para la tachuela LONG/SHORT. */
export function zonaLimpia(velas, chart, serie, ma20, H, x1, tx, w, h, prefer) {
  const ts = chart.timeScale(); let minY = H, maxY = 0;
  for (let i = 0; i < velas.length; i++) {
    let cx; try { cx = ts.logicalToCoordinate(i); } catch (_) { cx = null; } if (cx == null || cx < tx - 130 || cx > tx + 130) continue;
    let yh, yl; try { yh = serie.priceToCoordinate(velas[i].high); yl = serie.priceToCoordinate(velas[i].low); } catch (_) { continue; }
    if (yh != null && yh < minY) minY = yh; if (yl != null && yl > maxY) maxY = yl;
    const m = ma20 && ma20[i] && ma20[i].value; if (m != null) { let ym; try { ym = serie.priceToCoordinate(m); } catch (_) { ym = null; } if (ym != null) { if (ym < minY) minY = ym; if (ym > maxY) maxY = ym; } }
  }
  const EJE = 26, cabeArriba = minY - 12 >= h + 8, cabeAbajo = (H - EJE) - maxY - 12 >= h + 8;
  const usaArriba = prefer === 'arriba' ? (cabeArriba || !cabeAbajo) : (!cabeAbajo && cabeArriba);
  const y = usaArriba ? Math.max(6, minY - 22 - h) : Math.min(H - EJE - h - 4, maxY + 22);
  const x = Math.max(6, Math.min(x1 - w - 6, tx - w / 2 + 44));
  return { x, y, arriba: usaArriba };
}

/* ── Dibujo sobre el canvas fx con la geometria de lightweight-charts.
   LINEA DE TENDENCIA como ZONA de 3 lineas (estilo Order Block Liquidity, transversal):
   banda tenue + dos bordes solidos sutiles + linea central punteada en marcha. La central
   es la que el precio busca; los bordes filtran mechas y picos irregulares. Se traza de
   izquierda a derecha (trazo 0..1, como Smart Pools). Sin etiquetas encima del precio. */
export function s1Dibujar(g, W, H, velas, chart, serie, x1, ma20) {
  const L = S1.linea; if (!L || !velas.length || !chart || !serie) return;
  const ts = chart.timeScale();
  const X = (t) => { try { const c = ts.timeToCoordinate(t); return c == null ? null : c; } catch (_) { return null; } };
  const XI = (i) => { try { const c = ts.logicalToCoordinate(i); return c == null ? null : c; } catch (_) { return null; } };
  const Y = (p) => { try { const c = serie.priceToCoordinate(p); return c == null ? null : c; } catch (_) { return null; } };
  const iA = idxDe(velas, L.tA); if (iA < 0) return;
  const iB = velas.length - 1, iF = iB + 3;
  const xA = XI(iA), xF = XI(iF), yA = Y(L.pA), yF = Y(L.pA + L.m * (iF - iA));
  if (xA == null || xF == null || yA == null || yF == null) return;
  const xB = Math.min(x1, xF), yB = yA + (yF - yA) * ((xB - xA) / ((xF - xA) || 1));
  const alc = L.tipo === 'alcista', rgb = alc ? '43,245,158' : '255,77,110';
  const T = performance.now() / 1000, pulse = 0.5 + 0.5 * Math.sin(T * 2.2);
  // grosor de la banda: filtra mechas/picos; proporcional a la volatilidad, acotado
  let band = 9; try { const atrPx = Math.abs(Y(L.pA) - Y(L.pA + (velas[iB].high - velas[iB].low) * 1.2)); if (isFinite(atrPx)) band = Math.max(6, Math.min(16, atrPx / 2)); } catch (_) {}
  const xT = xA + (xB - xA) * S1.trazo, yT = yA + (yB - yA) * S1.trazo;
  g.save();
  // banda (zona)
  g.fillStyle = `rgba(${rgb},${0.055 + 0.02 * pulse})`;
  g.beginPath(); g.moveTo(xA, yA - band); g.lineTo(xT, yT - band); g.lineTo(xT, yT + band); g.lineTo(xA, yA + band); g.closePath(); g.fill();
  // bordes solidos sutiles
  g.strokeStyle = `rgba(${rgb},0.3)`; g.lineWidth = 1; g.setLineDash([]);
  g.beginPath(); g.moveTo(xA, yA - band); g.lineTo(xT, yT - band); g.moveTo(xA, yA + band); g.lineTo(xT, yT + band); g.stroke();
  // linea central punteada, en marcha
  g.setLineDash([7, 6]); g.lineDashOffset = -((T * 20) % 13); g.strokeStyle = `rgba(${rgb},${0.7 + 0.15 * pulse})`; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(xA, yA); g.lineTo(xT, yT); g.stroke(); g.setLineDash([]);
  if (S1.trazo < 1) { g.fillStyle = `rgb(${rgb})`; g.beginPath(); g.arc(xT, yT, 3.5, 0, 6.2832); g.fill(); }
  else {
    // los puntos que la linea toca (3, 4 o mas), discretos sobre la central
    L.ptsT.forEach((t) => { const i = idxDe(velas, t); if (i < 0) return; const x = XI(i), y = Y(L.pA + L.m * (i - iA)); if (x == null || y == null) return; g.beginPath(); g.arc(x, y, 3, 0, 6.2832); g.fillStyle = `rgb(${rgb})`; g.fill(); g.strokeStyle = '#0b0f16'; g.lineWidth = 1.2; g.stroke(); });
  }
  const cb = S1.nuevo === 'alcista' ? '43,245,158' : '255,91,110';
  // ── RUPTURA: solo el efecto (anillo que late) en el punto donde el precio rompe la zona
  if (S1.rotura && S1.tfLinea === '1h') {
    const x = X(S1.rotura.time), y = Y(S1.rotura.price);
    if (x != null && y != null) {
      const k = ((performance.now() - S1.rotura.at) / 1000 % 1.6) / 1.6;
      g.globalAlpha = 1 - k; g.strokeStyle = `rgb(${cb})`; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6 + 22 * k, 0, 6.2832); g.stroke();
      g.globalAlpha = 0.55 * (1 - k); g.beginPath(); g.arc(x, y, 3 + 11 * k, 0, 6.2832); g.stroke();
      g.globalAlpha = 1; g.fillStyle = `rgb(${cb})`; g.beginPath(); g.arc(x, y, 3.5, 0, 6.2832); g.fill();
    }
  }
  // ── VELA DE CONFIRMACION: capsula + rotulo en ZONA LIMPIA unido con linea punteada
  if (S1.confirm && S1.tfLinea === '1h') {
    const x = X(S1.confirm.time), yH = Y(S1.confirm.high), yL = Y(S1.confirm.low);
    if (x != null && yH != null && yL != null) {
      let bs = 7; try { bs = ts.options().barSpacing || 7; } catch (_) {}
      const cw = Math.max(12, bs * 1.1), pad = 7, cx0 = x - cw / 2 - pad, cy0 = yH - pad, cwt = cw + pad * 2, ch = (yL - yH) + pad * 2, r = cwt / 2;
      // capsula: halo suave + relleno tenue + borde fino
      g.save(); g.shadowColor = `rgba(${cb},.75)`; g.shadowBlur = 16; g.strokeStyle = `rgba(${cb},.95)`; g.lineWidth = 1.6; redondeado(g, cx0, cy0, cwt, ch, r); g.stroke(); g.restore();
      g.fillStyle = `rgba(${cb},.13)`; redondeado(g, cx0, cy0, cwt, ch, r); g.fill();
      g.strokeStyle = `rgba(255,255,255,.35)`; g.lineWidth = 0.8; redondeado(g, cx0 + 2, cy0 + 2, cwt - 4, ch - 4, Math.max(2, r - 2)); g.stroke();
      // rotulo en zona limpia (tarjeta glass con acento, como las de Order Block)
      const eyebrow = 'CONFIRMATION', t1 = S1.nuevo === 'alcista' ? 'Bullish confirmation candle' : 'Bearish confirmation candle', t2 = 'Now go to 15m to validate';
      g.font = '800 7.5px "Saira Condensed","IBM Plex Mono",monospace'; const ew = g.measureText(eyebrow).width;
      g.font = 'bold 10.5px "IBM Plex Mono",monospace'; const w1 = g.measureText(t1).width;
      g.font = '9.5px "IBM Plex Mono",monospace'; const w2 = g.measureText(t2).width;
      const w = Math.max(ew, w1, w2) + 30, h = 46;
      const z = zonaLimpia(velas, chart, serie, ma20, H, x1, x, w, h, S1.nuevo === 'alcista' ? 'arriba' : 'abajo');
      const bx = z.x, by = z.y;
      // conector punteado: del extremo de la capsula al borde mas cercano del rotulo
      const ax = x, ay = z.arriba ? cy0 : cy0 + ch, ex = Math.max(bx + 10, Math.min(bx + w - 10, ax)), ey = z.arriba ? by + h : by;
      g.strokeStyle = `rgba(${cb},.75)`; g.setLineDash([3, 4]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]);
      g.fillStyle = `rgb(${cb})`; g.beginPath(); g.arc(ax, ay, 2.5, 0, 6.2832); g.fill();
      g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 10; redondeado(g, bx, by, w, h, 8); g.fillStyle = 'rgba(9,15,22,.94)'; g.fill(); g.restore();
      redondeado(g, bx, by, w, h, 8); g.strokeStyle = `rgba(${cb},.6)`; g.lineWidth = 1; g.stroke();
      g.fillStyle = `rgba(${cb},.95)`; redondeado(g, bx + 5, by + 7, 3, h - 14, 2); g.fill();
      g.textAlign = 'left'; g.fillStyle = 'rgba(175,190,205,.92)'; g.font = '800 7.5px "Saira Condensed","IBM Plex Mono",monospace'; g.fillText(eyebrow, bx + 15, by + 13);
      g.fillStyle = `rgb(${cb})`; g.font = 'bold 10.5px "IBM Plex Mono",monospace'; g.fillText(t1, bx + 15, by + 27);
      g.fillStyle = '#c7cdd6'; g.font = '9.5px "IBM Plex Mono",monospace'; g.fillText(t2, bx + 15, by + 40);
    }
  }
  g.restore();
}
function redondeado(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }

/* ── El analista para la estrategia 1: QUE HACER y un % de probabilidad, sin revelar pasos.
   Devuelve la misma forma que leerCatalyst, asi el feed y la tachuela funcionan igual. */
export function s1Mensaje(sym) {
  const alz = S1.nuevo === 'alcista', lado = alz ? 'call' : 'put';
  const M = {
    leyendo:       { escena: 'vigilar', prox: .15, t: ['Reading the tape', 'Leyendo el precio'], x: [`Give me a moment to read ${sym} on the hour.`, `Dame un momento para leer ${sym} en la hora.`], d: ['Hold on.', 'Espera.'] },
    linea:         { escena: 'vigilar', prox: .2, t: ['Mid procedure', 'A mitad del procedimiento'], x: [`We are mid procedure on ${sym}. Certain conditions still need to be met; I will tell you when everything lines up. Probability 20%.`, `Estamos a mitad del procedimiento en ${sym}. Faltan ciertas condiciones; te aviso cuando todo cuadre. Probabilidad 20%.`], d: ['Wait. Nothing to do yet.', 'Espera. Nada que hacer todavía.'] },
    rotura:        { escena: 'cerca', prox: .5, t: ['First trigger', 'Primer detonante'], x: [`First trigger on ${sym}. It is not an entry yet, one more condition has to show up. Probability 50%.`, `Primer detonante en ${sym}. Aún no es entrada, falta que aparezca una condición más. Probabilidad 50%.`], d: ['Stay sharp. Do not act yet.', 'Atento. No actúes todavía.'] },
    confirmada:    { escena: 'listo', prox: .75, t: ['The hour is complete', 'La hora está completa'], x: [`The hour on ${sym} is complete. Go to 15m now to validate before you act. Probability 75%.`, `La hora en ${sym} está completa. Ve a 15m ahora a validar antes de actuar. Probabilidad 75%.`], d: ['Switch to 15m now.', 'Cambia a 15m ahora.'] },
    noCorresponde: { escena: 'vigilar', prox: .55, t: ['15m does not line up', '15m no corresponde'], x: [`15m on ${sym} does not line up with the hour yet. Do not force it, wait for them to agree. Probability 55%.`, `15m en ${sym} todavía no corresponde con la hora. No lo fuerces, espera a que coincidan. Probabilidad 55%.`], d: ['Wait for 15m to agree.', 'Espera a que 15m coincida.'] },
    valida:        { escena: 'entra', prox: .95, t: ['This is the moment', 'Este es el momento'], x: [`15m lines up with the hour on ${sym}. This is your ${alz ? 'LONG' : 'SHORT'}, take the ${lado} now. Probability 95%.`, `15m corresponde con la hora en ${sym}. Este es tu ${alz ? 'LONG' : 'SHORT'}, toma el ${lado} ahora. Probabilidad 95%.`], d: ['Take the position now.', 'Toma la posición ahora.'] }
  };
  const m = M[S1.fase] || M.leyendo;
  return { escena: m.escena, prox: m.prox, lado, nivel: null, titulo: { en: m.t[0], es: m.t[1] }, txt: { en: m.x[0], es: m.x[1] }, hacer: { en: m.d[0], es: m.d[1] } };
}
