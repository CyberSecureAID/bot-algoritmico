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
import { calcularTendencia } from '../../assets/js/niveles/motor.js?v=2';

/* ── Recta envolvente en una dirección CONOCIDA sobre los extremos locales recientes.
   Igual que en acciones (geometría estable): soporte ascendente (alcista) o resistencia
   descendente (bajista) que toca el máximo de puntos. */
function lineaDireccion(velas, dir, atr, win) {
  const n = velas.length, i0 = Math.max(0, n - (win || 80)), sop = dir === 'alcista', R = 2;
  const ext = [];
  for (let i = i0 + R; i <= n - 1; i++) {
    const tope = Math.min(n - 1, i + R); let es = true;
    for (let k = i - R; k <= tope; k++) { if (k === i) continue; if (sop ? velas[k].l < velas[i].l : velas[k].h > velas[i].h) { es = false; break; } }
    if (es) ext.push({ i, p: sop ? velas[i].l : velas[i].h });
  }
  const u = velas[n - 1]; const ultimo = { i: n - 1, p: sop ? u.l : u.h };
  if (!ext.length || ext[ext.length - 1].i !== n - 1) ext.push(ultimo);
  if (ext.length < 2) return null;
  const ref = Math.abs(velas[n - 1].c) || 1;
  const tolLado = (atr || ref * 0.002) * 0.45 + ref * 0.0008;
  const tolToca = (atr || ref * 0.002) * 1.1 + ref * 0.0015;
  let best = null;
  for (let a = 0; a < ext.length; a++) for (let b = a + 1; b < ext.length; b++) {
    const m = (ext[b].p - ext[a].p) / ((ext[b].i - ext[a].i) || 1);
    if (sop ? m <= 0 : m >= 0) continue;
    const val = (i) => ext[a].p + m * (i - ext[a].i);
    let ok = true, toca = 0;
    for (const q of ext) { const d = q.p - val(q.i); if (sop ? d < -tolLado : d > tolLado) { ok = false; break; } if (Math.abs(d) <= tolToca) toca++; }
    if (!ok) continue;
    const tramo = ext[b].i - ext[a].i;
    if (!best || toca > best.toca || (toca === best.toca && tramo > best.tramo)) best = { m, i0: ext[a].i, p0: ext[a].p, toca, tramo };
  }
  if (!best || best.toca < 2) return null;
  const b = best.p0 - best.m * best.i0;
  const usados = ext.filter((q) => Math.abs((best.m * q.i + b) - q.p) <= tolToca).sort((x, y) => x.i - y.i);
  return { tipo: dir, m: best.m, b, pts: (usados.length >= 2 ? usados : [{ i: best.i0, p: best.p0 }, ext[ext.length - 1]]) };
}

/* ── Línea por REGRESIÓN de los extremos (ventana larga), desplazada para bordear. Último
   recurso cuando el casco corto falla. */
function lineaRegresion(v, dir, win) {
  const n = v.length, W = Math.min(n, win || 170), s0 = n - W, sop = dir === 'alcista';
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = s0; i < n; i++) { const x = i - s0, y = sop ? v[i].l : v[i].h; sx += x; sy += y; sxy += x * y; sxx += x * x; }
  const den = W * sxx - sx * sx; if (!den) return null;
  const m = (W * sxy - sx * sy) / den; if (sop ? m <= 0 : m >= 0) return null;
  let b = (sy - m * sx) / W, off = 0;
  for (let i = s0; i < n; i++) { const d = (sop ? v[i].l : v[i].h) - (m * (i - s0) + b); if (sop ? d < off : d > off) off = d; }
  b += off;
  const bAbs = b - m * s0;
  return { tipo: dir, m, b: bAbs, pts: [{ i: s0, p: m * s0 + bAbs }, { i: n - 1, p: m * (n - 1) + bAbs }] };
}

/* ── Mejor línea en una dirección CONOCIDA: casco corto, casco largo, motor, y por último
   regresión. Nunca devuelve el signo contrario. */
function lineaEnDir(v, zzC, dir, atr) {
  const coh = (Lx) => Lx && Lx.pts && Lx.pts.length && (dir === 'bajista' ? Lx.m < 0 : Lx.m > 0);
  for (const win of [80, 140]) { const Lx = lineaDireccion(v, dir, atr, win); if (coh(Lx)) return { ...Lx, tipo: dir }; }
  const Lc = calcularTendencia(v, zzC, { dir }); if (coh(Lc)) return { ...Lc, tipo: dir };
  const Lr = lineaRegresion(v, dir, 170); if (coh(Lr)) return Lr;
  const Lr2 = lineaRegresion(v, dir, Math.min(v.length, 230)); if (coh(Lr2)) return Lr2;
  return null;
}

/* ── ¿Hay un SETUP bajista válido (la bajada que el precio romperá hacia arriba)? Igual que en
   acciones: resistencia descendente real, no 3 picos de consolidación. */
function setupBajista(v, zzC, atr) {
  const n = v.length; if (n < 30) return null;
  const W = Math.min(110, n); let iLow = n - 1; for (let i = n - W; i < n; i++) if (v[i].l < v[iLow].l) iLow = i;
  const corte = iLow + 1, vPre = corte >= 25 ? v.slice(0, corte) : v;
  const bear = lineaDireccion(vPre, 'bajista', atr, Math.min(vPre.length, 130)) || lineaRegresion(vPre, 'bajista', Math.min(vPre.length, 180));
  if (!bear || !bear.pts || bear.pts.length < 2 || bear.m >= 0) return null;
  const sp = bear.pts[bear.pts.length - 1].i - bear.pts[0].i;
  if (sp < 20) return null;
  if (Math.abs(bear.m) * sp < (atr || 1) * 1.2) return null;
  const lvAhora = bear.m * (n - 1) + bear.b;
  if (v[n - 1].c > lvAhora && ((n - 1) - iLow) > 45) return null;
  return { ...bear, tipo: 'bajista' };
}

/* ── SETUP alcista (ESPEJO): soporte ascendente real que el precio romperá hacia ABAJO (giro a la
   baja, PUT). Mismo criterio que el bajista, invertido. */
function setupAlcista(v, zzC, atr) {
  const n = v.length; if (n < 30) return null;
  const W = Math.min(110, n); let iHigh = n - 1; for (let i = n - W; i < n; i++) if (v[i].h > v[iHigh].h) iHigh = i;
  const corte = iHigh + 1, vPre = corte >= 25 ? v.slice(0, corte) : v;
  const bull = lineaDireccion(vPre, 'alcista', atr, Math.min(vPre.length, 130)) || lineaRegresion(vPre, 'alcista', Math.min(vPre.length, 180));
  if (!bull || !bull.pts || bull.pts.length < 2 || bull.m <= 0) return null;
  const sp = bull.pts[bull.pts.length - 1].i - bull.pts[0].i;
  if (sp < 20) return null;
  if (Math.abs(bull.m) * sp < (atr || 1) * 1.2) return null;
  const lvAhora = bull.m * (n - 1) + bull.b;
  if (v[n - 1].c < lvAhora && ((n - 1) - iHigh) > 45) return null;
  return { ...bull, tipo: 'alcista' };
}

/* ── Tendencia DOMINANTE multifactor: pendiente de cierres + mínimos/máximos ascendentes o
   descendentes + movimiento neto -> score -> alcista/bajista. No se deja llevar por 3 puntos. */
function tendenciaDominante(v) {
  const n = v.length; if (n < 24) return 'alcista';
  const W = Math.min(90, n), s0 = n - W;
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = s0; i < n; i++) { const x = i - s0, y = v[i].c; sx += x; sy += y; sxy += x * y; sxx += x * x; }
  const den = W * sxx - sx * sx, mean = sy / W || 1;
  const pend = den ? (((W * sxy - sx * sy) / den) / mean) * W * 100 : 0;
  const R = 3, locales = (alto) => { const out = []; for (let i = s0 + R; i < n - R; i++) { let e = true; for (let k = i - R; k <= i + R; k++) { if (k === i) continue; if (alto ? v[k].h > v[i].h : v[k].l < v[i].l) { e = false; break; } } if (e) out.push(alto ? v[i].h : v[i].l); } return out; };
  const lows = locales(false), highs = locales(true);
  const sube = (a) => a.length >= 2 ? (a[a.length - 1] - a[0]) : 0;
  let score = 0;
  if (pend > 1.2) score += 2; else if (pend < -1.2) score -= 2;
  if (sube(lows) > 0) score += 1; else if (sube(lows) < 0) score -= 1;
  if (sube(highs) > 0) score += 1; else if (sube(highs) < 0) score -= 1;
  score += (v[n - 1].c >= v[s0].c) ? 1 : -1;
  return score >= 0 ? 'alcista' : 'bajista';
}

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

const esPlana = (Lx, atrF) => Lx && Lx.pts && Lx.pts.length >= 2 && Math.abs(Lx.m) * ((Lx.pts[Lx.pts.length - 1].i - Lx.pts[0].i) || 1) < atrF * 0.35;

/* ── RELEVANCIA (lo que pedía el usuario): la línea debe reflejar la ESTRUCTURA ACTUAL, no una
   subida/bajada vieja y muy inclinada que ya quedó lejos del precio y se dispara fuera de pantalla.
   Si la línea, proyectada a la vela actual, cae MUY lejos del precio (vieja o demasiado empinada),
   se vuelve a trazar la MISMA dirección sobre una ventana RECIENTE: así la pendiente la fija la
   estructura de adelante (los picos recientes) y luego anclarAtrasC la refuerza hacia atrás sin
   cambiarle la pendiente. Si nada reciente queda cerca del precio, se deja la que había (no se
   inventa un escenario que no se ha dado). */
function relevante(v, L, atr) {
  if (!L || !L.pts || L.pts.length < 2 || !isFinite(L.m) || !isFinite(L.b)) return L;
  const n = v.length, px = v[n - 1].c, ref = Math.abs(px) || 1;
  const lvNow = L.m * (n - 1) + L.b;
  const lejos = Math.max((atr || ref * 0.003) * 3, ref * 0.015);   // "muy lejos" = 3 ATR o 1.5% del precio
  if (Math.abs(lvNow - px) <= lejos) return L;                     // ya es relevante (cerca del precio): se queda
  const dir = L.tipo;
  for (const win of [40, 55, 70]) {
    const Lr = lineaDireccion(v, dir, atr, win);
    if (Lr && Lr.pts && Lr.pts.length >= 2 && (dir === 'alcista' ? Lr.m > 0 : Lr.m < 0) && Math.abs(Lr.m * (n - 1) + Lr.b - px) <= lejos) return { ...Lr, tipo: dir };
  }
  return L;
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
