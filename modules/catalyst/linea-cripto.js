/* linea-cripto.js — DETECCIÓN de la línea de tendencia ESPECÍFICA de CRIPTO / FOREX / ORO.
 *
 * Módulo TOTALMENTE INDEPENDIENTE del motor de acciones (estrategia1.js). Aquí vive SOLO la
 * lógica de DETECCIÓN (dónde va la línea, su dirección, su anclaje) afinada para el mercado
 * cripto, que es mucho más volátil y 24/7 que las acciones. Se puede trabajar y afinar esto
 * sin tocar ni una línea de las acciones, y al revés.
 *
 * Lo que NO está aquí (y es compartido, idéntico para cripto y acciones, a propósito): el
 * DIBUJO de la zona, la ANIMACIÓN (luz que recorre la línea), la EDICIÓN en tiempo real
 * (arrastre de origen/salida/banda) y la MÁQUINA DE ESTADOS de la estrategia (línea -> ruptura
 * -> media 20 -> confirmación -> validación 15m). Todo eso sigue en estrategia1.js, así la
 * línea de cripto se ve y se edita EXACTAMENTE igual que la de acciones.
 *
 * estrategia1.js recibe esta función por inyección (s1SetDetectorCripto) y la usa en vez de su
 * detección propia SOLO cuando el activo es cripto. Este archivo no importa estrategia1.js:
 * así son dos módulos de verdad independientes, cableados por catalyst.js.
 *
 * Contrato: detectarLineaCripto(v, zzC, atr, ctx) -> L {tipo,m,b,pts} | null
 *   v    = velas en formato motor ({t,o,h,l,c}), ya mapeadas por estrategia1.js
 *   zzC  = zigzag de pivotes confirmados {altos:[{i,p}], bajos:[{i,p}]}
 *   atr  = ATR de la ventana
 *   ctx  = { cont15:bool, nuevo:'alcista'|'bajista'|null } estado de la máquina compartida
 */
import { lineaRegresion, lineaEnDir, setupBajista, setupAlcista, tendenciaDominante, relevante, esPlana } from './deteccion.js?v=2';

/* ── ANCLAR ATRÁS (afinado para cripto): busca hasta ~260 velas atrás el pico/valle alineado
   con la trayectoria para abrazarlo y darle más fuerza a la línea (el "punto bajo de más a la
   izquierda" que pedía el usuario con Solana). No cambia pendiente ni valores. atr por parámetro
   (no depende de ningún estado compartido). */
function anclarAtrasC(v, L, atr) {
  if (!L || !L.pts || L.pts.length < 2 || !isFinite(L.m) || !isFinite(L.b)) return L;
  const baj = L.m < 0, i0 = L.pts[0].i, R = 2;
  const ref = Math.abs(v[v.length - 1].c) || 1;
  const tol = Math.max((atr || ref * 0.003) * 1.6, ref * 0.0035);
  const val = (i) => L.m * i + L.b;
  let mejor = -1;
  for (let i = Math.max(R, i0 - 260); i < i0 - R; i++) {
    let es = true; const top = Math.min(v.length - 1, i + R);
    for (let k = i - R; k <= top; k++) { if (k === i) continue; if (baj ? v[k].h > v[i].h : v[k].l < v[i].l) { es = false; break; } }
    if (!es) continue;
    if (Math.abs((baj ? v[i].h : v[i].l) - val(i)) <= tol) { mejor = i; break; }
  }
  return mejor < 0 ? L : { ...L, pts: [{ i: mejor, p: val(mejor) }, ...L.pts] };
}

/* ── DETECTOR cripto. Mismo procedimiento que la estrategia (giro al alza: se prefiere una
   bajista real que el precio romperá), con DOS refuerzos propios de cripto:
   1) FALLBACK multifactor: si no hubo línea o salió casi plana, se traza por la tendencia
      dominante (varios factores). Así SIEMPRE hay línea cuando hay tendencia real, nunca "sin
      línea". No se fuerza recta en un lateral de verdad (si el fallback también sale plano, se
      descarta: no "tirar la línea como quiera por encima de lo que haya").
   2) ANCLAJE LEJANO (~260 velas) para abrazar el pico/valle alineado de más atrás. */
export function detectarLineaCripto(v, zzC, atr, ctx) {
  ctx = ctx || {};
  let L;
  if (ctx.cont15 && ctx.nuevo) {
    // validación 15m: se sigue la dirección ya detectada del cambio (sin fallback: aquí no se re-inventa)
    L = lineaEnDir(v, zzC, ctx.nuevo, atr) || lineaEnDir(v, zzC, ctx.nuevo === 'alcista' ? 'bajista' : 'alcista', atr);
  } else {
    L = setupBajista(v, zzC, atr) || setupAlcista(v, zzC, atr) || lineaEnDir(v, zzC, 'alcista', atr) || lineaEnDir(v, zzC, 'bajista', atr);
    const nV = v.length, atrF = (atr || Math.abs(v[nV - 1].c) * 0.002);
    if (!L || !L.pts || !L.pts.length || esPlana(L, atrF)) {
      const dir = tendenciaDominante(v), alt = dir === 'alcista' ? 'bajista' : 'alcista';
      const Lf = lineaEnDir(v, zzC, dir, atr) || lineaRegresion(v, dir, Math.min(nV, 170)) || lineaEnDir(v, zzC, alt, atr) || lineaRegresion(v, alt, Math.min(nV, 170));
      if (Lf && Lf.pts && Lf.pts.length && !esPlana(Lf, atrF)) L = Lf;
    }
  }
  L = relevante(v, L, atr);        // que refleje la estructura ACTUAL (no una subida/bajada vieja muy inclinada)
  return anclarAtrasC(v, L, atr);  // y se refuerza hacia atrás con esa pendiente ya relevante
}
