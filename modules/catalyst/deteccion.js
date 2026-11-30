/* deteccion.js — PRIMITIVAS de deteccion de linea de tendencia, COMPARTIDAS por acciones
 * (estrategia1.js), cripto (linea-cripto.js) y la segunda opinion (trend-plus.js).
 *
 * Antes estas funciones estaban DUPLICADAS, identicas, en el motor de acciones y en el de cripto.
 * Aqui viven una sola vez: una mejora (p.ej. reconocer una tendencia bajista que se rompe) beneficia
 * a los dos mercados a la vez, y la segunda linea del Trend+ usa EXACTAMENTE la misma deteccion que
 * la principal (no un trazo aparte). Son funciones PURAS: no tocan S1 ni ningun estado; reciben las
 * velas en formato motor ({t,o,h,l,c}), la direccion y el ATR, y devuelven {tipo,m,b,pts} o null.
 */
import { calcularTendencia } from '../../assets/js/niveles/motor.js?v=2';

/* Recta envolvente en una direccion CONOCIDA sobre los EXTREMOS LOCALES recientes. Para 'alcista'
   es un SOPORTE que asciende dejando los minimos por encima; para 'bajista' una RESISTENCIA que
   desciende dejando los maximos por debajo. Toca el maximo de puntos. Devuelve sus pts (los toques). */
export function lineaDireccion(velas, dir, atr, win) {
  const n = velas.length, i0 = Math.max(0, n - (win || 80)), sop = dir === 'alcista', R = 2;
  const ext = [];
  for (let i = i0 + R; i <= n - 1; i++) {
    const tope = Math.min(n - 1, i + R); let es = true;
    for (let k = i - R; k <= tope; k++) { if (k === i) continue; if (sop ? velas[k].l < velas[i].l : velas[k].h > velas[i].h) { es = false; break; } }
    if (es) ext.push({ i, p: sop ? velas[i].l : velas[i].h });
  }
  const u = velas[n - 1]; const ultimo = { i: n - 1, p: sop ? u.l : u.h };   // la vela en curso tambien cuenta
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

/* Linea por REGRESION de los extremos sobre una ventana (lows para soporte alcista, highs para
   resistencia bajista), desplazada para BORDEAR. Capta la PENDIENTE GLOBAL del tramo aunque el casco
   corto prefiera una recta plana con mas toques. Devuelve {tipo,m,b,pts} o null si el signo no cuadra. */
export function lineaRegresion(v, dir, win) {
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

/* Mejor linea en una direccion CONOCIDA: casco corto, casco largo, motor (zigzag) y por ultimo
   regresion. Nunca devuelve el signo contrario. */
export function lineaEnDir(v, zzC, dir, atr) {
  const coh = (Lx) => Lx && Lx.pts && Lx.pts.length && (dir === 'bajista' ? Lx.m < 0 : Lx.m > 0);
  for (const win of [80, 140]) { const Lx = lineaDireccion(v, dir, atr, win); if (coh(Lx)) return { ...Lx, tipo: dir }; }
  const Lc = calcularTendencia(v, zzC, { dir }); if (coh(Lc)) return { ...Lc, tipo: dir };
  const Lr = lineaRegresion(v, dir, 170); if (coh(Lr)) return Lr;
  const Lr2 = lineaRegresion(v, dir, Math.min(v.length, 230)); if (coh(Lr2)) return Lr2;
  return null;
}

/* ¿La recta es casi PLANA (no es una tendencia de verdad)? Caida/subida acumulada < 1.2 ATR. */
const planaDir = (L, atr) => !L || !L.pts || L.pts.length < 2 || Math.abs(L.m) * ((L.pts[L.pts.length - 1].i - L.pts[0].i) || 1) < (atr || 1) * 1.2;

/* SETUP BAJISTA (giro al alza, CALL): la RESISTENCIA descendente de la BAJADA reciente que el precio
   rompera (o acaba de romper) hacia arriba. Se enfoca la deteccion en la CAIDA (del techo que la
   inicia hasta el fondo reciente), no en toda la historia: asi la pendiente refleja la bajada real
   y no una recta casi plana sobre el rango viejo (causa del fallo con Meta). Varios respaldos para
   que SIEMPRE salga la bajista cuando hay una bajada de verdad, nunca una alcista empinada por error. */
export function setupBajista(v, zzC, atr) {
  const n = v.length; if (n < 30) return null;
  const W = Math.min(110, n); let iLow = n - 1; for (let i = n - W; i < n; i++) if (v[i].l < v[iLow].l) iLow = i;
  if (iLow < 20) return null;                         // sin recorrido antes del fondo no hay bajada que trazar
  const w0 = Math.max(0, iLow - 100); let iTop = w0; for (let i = w0; i < iLow; i++) if (v[i].h > v[iTop].h) iTop = i;
  const corte = iLow + 1, vPre = v.slice(0, corte), caida = (iLow - iTop) + 12;
  const plana = (L) => !L || L.m >= 0 || planaDir(L, atr);
  let bear = lineaDireccion(vPre, 'bajista', atr, Math.min(vPre.length, caida));          // 1) casco enfocado en la caida
  if (plana(bear)) bear = lineaDireccion(vPre, 'bajista', atr, Math.min(vPre.length, 130)); // 2) casco amplio
  if (plana(bear)) { const br = lineaRegresion(vPre, 'bajista', Math.min(vPre.length, caida)); if (!plana(br)) bear = br; }   // 3) regresion de la caida
  if (plana(bear)) { const br = lineaRegresion(vPre, 'bajista', Math.min(vPre.length, 180)); if (!plana(br)) bear = br; }     // 4) regresion amplia
  if (plana(bear)) return null;
  const sp = bear.pts[bear.pts.length - 1].i - bear.pts[0].i;
  if (sp < 20) return null;
  // NO DETECTAR EL PASADO: si el precio ya esta MUY por encima de la resistencia (la rompio) y el
  // fondo quedo lejos atras, esa bajada es vieja. Un setup pendiente (fondo reciente) NO se descarta.
  const lvAhora = bear.m * (n - 1) + bear.b;
  if (v[n - 1].c > lvAhora && ((n - 1) - iLow) > 45) return null;
  return { ...bear, tipo: 'bajista' };
}

/* SETUP ALCISTA (giro a la baja, PUT): ESPEJO del bajista. El SOPORTE ascendente de la SUBIDA
   reciente (del fondo que la inicia hasta el techo reciente) que el precio rompera hacia abajo. */
export function setupAlcista(v, zzC, atr) {
  const n = v.length; if (n < 30) return null;
  const W = Math.min(110, n); let iHigh = n - 1; for (let i = n - W; i < n; i++) if (v[i].h > v[iHigh].h) iHigh = i;
  if (iHigh < 20) return null;
  const w0 = Math.max(0, iHigh - 100); let iBot = w0; for (let i = w0; i < iHigh; i++) if (v[i].l < v[iBot].l) iBot = i;
  const corte = iHigh + 1, vPre = v.slice(0, corte), subida = (iHigh - iBot) + 12;
  const plana = (L) => !L || L.m <= 0 || planaDir(L, atr);
  let bull = lineaDireccion(vPre, 'alcista', atr, Math.min(vPre.length, subida));
  if (plana(bull)) bull = lineaDireccion(vPre, 'alcista', atr, Math.min(vPre.length, 130));
  if (plana(bull)) { const br = lineaRegresion(vPre, 'alcista', Math.min(vPre.length, subida)); if (!plana(br)) bull = br; }
  if (plana(bull)) { const br = lineaRegresion(vPre, 'alcista', Math.min(vPre.length, 180)); if (!plana(br)) bull = br; }
  if (plana(bull)) return null;
  const sp = bull.pts[bull.pts.length - 1].i - bull.pts[0].i;
  if (sp < 20) return null;
  const lvAhora = bull.m * (n - 1) + bull.b;
  if (v[n - 1].c < lvAhora && ((n - 1) - iHigh) > 45) return null;
  return { ...bull, tipo: 'alcista' };
}

/* Tendencia DOMINANTE multifactor: pendiente de cierres + minimos/maximos ascendentes o descendentes
   + movimiento neto -> score -> alcista/bajista. No se deja llevar por 3 puntos. */
export function tendenciaDominante(v) {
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

export const esPlana = (Lx, atrF) => Lx && Lx.pts && Lx.pts.length >= 2 && Math.abs(Lx.m) * ((Lx.pts[Lx.pts.length - 1].i - Lx.pts[0].i) || 1) < atrF * 0.35;

/* RELEVANCIA: la linea debe reflejar la ESTRUCTURA ACTUAL, no una subida/bajada vieja muy inclinada
   que ya quedo lejos del precio y se dispara fuera de pantalla. Si, proyectada a la vela actual, cae
   MUY lejos del precio, se vuelve a trazar la MISMA direccion sobre una ventana RECIENTE. Si nada
   reciente queda cerca del precio, se deja la que habia (no se inventa un escenario que no se ha dado). */
export function relevante(v, L, atr) {
  if (!L || !L.pts || L.pts.length < 2 || !isFinite(L.m) || !isFinite(L.b)) return L;
  const n = v.length, px = v[n - 1].c, ref = Math.abs(px) || 1;
  const lvNow = L.m * (n - 1) + L.b;
  const lejos = Math.max((atr || ref * 0.003) * 3, ref * 0.015);
  if (Math.abs(lvNow - px) <= lejos) return L;
  const dir = L.tipo;
  for (const win of [40, 55, 70]) {
    const Lr = lineaDireccion(v, dir, atr, win);
    if (Lr && Lr.pts && Lr.pts.length >= 2 && (dir === 'alcista' ? Lr.m > 0 : Lr.m < 0) && Math.abs(Lr.m * (n - 1) + Lr.b - px) <= lejos) return { ...Lr, tipo: dir };
  }
  return L;
}
