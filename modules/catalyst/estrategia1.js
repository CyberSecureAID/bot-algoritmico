/* estrategia1.js — ESTRATEGIA 1 de Catalyst: Cambio de tendencia (Bollinger, temporalidad Hora).
 *
 * Pasos (diapositiva del colega). El motor NO los revela al usuario; el analista solo
 * dice que hacer, cuantas condiciones faltan (sin nombrarlas) y un % de probabilidad.
 *
 *  1. Trazar la LINEA DE TENDENCIA bordeando la mayor cantidad de puntos de la tendencia
 *     previa: por ENCIMA de los maximos si es bajista, por DEBAJO de los minimos si es
 *     alcista (3, 4 o mas puntos). MISMO motor que Smart Pools (swings + lineaPorExtremos)
 *     y la misma animacion de izquierda a derecha. Se proyecta hasta el borde derecho y
 *     queda RIGIDA: no se adapta al precio, porque lo que se busca es la ruptura. Se dibuja
 *     como ZONA de 3 lineas (estilo Order Block Liquidity, transversal): banda tenue, dos
 *     bordes solidos sutiles y la central punteada en marcha. Los bordes filtran mechas.
 *     EDITABLE por el usuario: punto de origen (abajo izquierda) para estirar/recoger,
 *     punto de salida (borde derecho) para subir/bajar, arrastrar la banda para moverla y
 *     arrastrar un borde para ensancharla o estrecharla.
 *  2. Que el precio ROMPA esa zona: el detonante. Efecto fuerte en el punto de ruptura.
 *  3. Que el precio rompa la media de 20 y cierre con una VELA DE CONFIRMACION del color
 *     del cambio. Esa vela se encapsula y su rotulo va, con linea punteada, a zona limpia.
 *  4. Cartel arriba junto a las estrategias: ir a 15m, con el tiempo perdido (tope 1 h).
 *  5. En 15m se vuelve a trazar la zona; debe CORRESPONDER con la nueva tendencia.
 *  6. Con todo cumplido: LONG (call) si el cambio es al alza; SHORT (put) si es a la baja.
 */
import { swings, tendencia, calcularTendencia, calcularATR } from '../../assets/js/niveles/motor.js?v=2';

export const S1 = { fase: 'leyendo', dir: null, nuevo: null, linea: null, trazo: 0, tfLinea: null, rotura: null, confirm: null, confirmAt: null, _anim: null, _sym: null, _piv: null, _geo: null, hover: null, drag: null };

const aMotor = (velas) => velas.map((c) => ({ t: c.time, o: c.open, h: c.high, l: c.low, c: c.close }));
const idxDe = (velas, t) => { let lo = 0, hi = velas.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (velas[m].time === t) return m; if (velas[m].time < t) lo = m + 1; else hi = m - 1; } return -1; };

export function s1Reset() {
  Object.assign(S1, { fase: 'leyendo', dir: null, nuevo: null, linea: null, trazo: 0, tfLinea: null, rotura: null, confirm: null, confirmAt: null, _piv: null, _geo: null, hover: null, drag: null });
  if (S1._anim) cancelAnimationFrame(S1._anim); S1._anim = null;
}

/* Valor de la linea en el indice i. Anclada por TIEMPO: sobrevive a recargas de velas. */
export function s1Valor(velas, i) {
  const L = S1.linea; if (!L) return null;
  const iA = idxDe(velas, L.tA); if (iA < 0) return null;
  return L.pA + L.m * (i - iA);
}

/* Puntos que la linea TOCA (3, 4 o mas): pivotes del lado de la linea a menos de una
   tolerancia (un poco mas ancha que la del motor, porque la banda filtra mechas). */
function puntosTocados(velas, L) {
  const piv = S1._piv; if (!piv) return [];
  const lado = L.tipo === 'bajista' ? piv.altos : piv.bajos;
  const iA = idxDe(velas, L.tA); if (iA < 0) return [];
  const ref = Math.abs(L.pA) || 1;
  const tol = ref * 0.003 + Math.abs(L.m) * 6;
  return lado.map((p) => ({ i: idxDe(velas, p.t), p: p.p, t: p.t })).filter((p) => p.i >= 0 && Math.abs((L.pA + L.m * (p.i - iA)) - p.p) <= tol).map((p) => p.t);
}

/* Traza y CONGELA la linea de la temporalidad actual. En 1h arranca el procedimiento; en
   15m, tras la confirmacion, valida que la nueva tendencia corresponda. */
export function s1Cargar(velas, tf, sym) {
  if (!velas || velas.length < 40) return;
  if (S1._sym !== sym) { s1Reset(); S1._sym = sym; }
  const v = aMotor(velas);
  const atr = calcularATR(v), zz = swings(v, atr), tnd = tendencia(v, zz);
  // Solo pivotes CONFIRMADOS: el extremo en curso puede ser la propia vela que rompe.
  const zzC = { ...zz, altos: zz.altos.filter((p) => !p.enCurso), bajos: zz.bajos.filter((p) => !p.enCurso) };
  S1._piv = { altos: zzC.altos.map((p) => ({ t: velas[p.i].time, p: p.p })), bajos: zzC.bajos.map((p) => ({ t: velas[p.i].time, p: p.p })) };
  const L = calcularTendencia(v, zzC, tnd);
  if (!L || !L.pts || !L.pts.length) { S1.linea = null; if (tf === '1h') S1.fase = 'leyendo'; return; }
  const iA = L.pts[0].i;
  const linea = { tipo: L.tipo, m: L.m, tA: velas[iA].time, pA: L.m * iA + L.b, ptsT: [], band: null, manual: false };
  linea.ptsT = puntosTocados(velas, linea); if (linea.ptsT.length < 2) linea.ptsT = L.pts.map((p) => velas[p.i].time);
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

/* Evalua RUPTURA y CONFIRMACION (solo en 1h, con la linea congelada o ajustada por el
   usuario). Se mira desde el ultimo punto tocado hasta hoy: si al llegar ya rompio, sale. */
export function s1Evaluar(velas, ma20, tf) {
  if (!S1.linea || tf !== '1h' || S1.tfLinea !== '1h' || !velas.length || !ma20) return S1.fase;
  if (S1.fase === 'confirmada') {
    if (S1.confirmAt && Date.now() - S1.confirmAt > 3600e3) { S1.confirm = null; S1.confirmAt = null; S1.rotura = null; S1.fase = 'linea'; }
    return S1.fase;
  }
  const n = velas.length, iA = idxDe(velas, S1.linea.tA); if (iA < 0) return S1.fase;
  let iUlt = iA; S1.linea.ptsT.forEach((t) => { const i = idxDe(velas, t); if (i > iUlt) iUlt = i; });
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
      const rompeMedia = alza ? c.close > m : c.close < m;          // cierra al otro lado de la media 20
      const color = alza ? c.close > c.open : c.close < c.open;     // vela del color del cambio
      if (rompeMedia && color) { S1.confirm = { time: c.time, i, high: c.high, low: c.low }; S1.confirmAt = Date.now(); S1.fase = 'confirmada'; break; }
    }
  }
  return S1.fase;
}

/* Segundos de tiempo perdido desde la confirmacion mientras se sigue en 1h (tope 1h). */
export function s1TiempoPerdido(tf) {
  if (S1.fase !== 'confirmada' || tf !== '1h' || !S1.confirmAt) return null;
  return Math.min(3599, Math.floor((Date.now() - S1.confirmAt) / 1000));
}

/* ── ZONA LIMPIA: donde poner un rotulo sin tapar el precio (mide velas y media 20 en ±130px). */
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

/* Geometria de la zona en pixeles (se guarda para la edicion). */
function geometria(velas, chart, serie, x1) {
  const L = S1.linea; if (!L) return null;
  const ts = chart.timeScale();
  const XI = (i) => { try { const c = ts.logicalToCoordinate(i); return c == null ? null : c; } catch (_) { return null; } };
  const Y = (p) => { try { const c = serie.priceToCoordinate(p); return c == null ? null : c; } catch (_) { return null; } };
  const iA = idxDe(velas, L.tA); if (iA < 0) return null;
  const iB = velas.length - 1;
  const xA = XI(iA), xB = XI(iB), yA = Y(L.pA), yB = Y(L.pA + L.m * (iB - iA));
  if (xA == null || xB == null || yA == null || yB == null || xB === xA) return null;
  const k = (yB - yA) / (xB - xA);                     // pendiente en pixeles
  const xE = x1, yE = yA + k * (xE - xA);              // SALIDA: borde derecho (hacia el infinito)
  if (L.band == null) { let b = 9; try { const h = Math.abs(Y(velas[iB].high) - Y(velas[iB].low)); if (isFinite(h)) b = Math.max(6, Math.min(16, h * 0.6)); } catch (_) {} L.band = b; }
  // manija de ORIGEN: si la linea nace fuera de pantalla, la manija se queda en el borde visible, sobre la linea
  const hxA = Math.max(10, xA), hyA = yA + k * (hxA - xA);
  return { xA, yA, xE, yE, k, band: L.band, iA, hxA, hyA };
}

/* ── EDICION de la zona por el usuario ─────────────────────────────────────────────── */
const distSeg = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1; let t = ((px - ax) * dx + (py - ay) * dy) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - (ax + t * dx), py - (ay + t * dy)); };
/* Que hay bajo el cursor: 'A' (origen), 'E' (salida), 'borde' (ensanchar), 'banda' (mover) o null. */
export function s1Hover(x, y) {
  const g = S1._geo; if (!g || S1.trazo < 1) return null;
  if (Math.hypot(x - g.hxA, y - g.hyA) < 11) return 'A';
  if (Math.hypot(x - g.xE, y - g.yE) < 11) return 'E';
  if (x < g.hxA - 6 || x > g.xE + 6) return null;
  const d = distSeg(x, y, g.xA, g.yA, g.xE, g.yE);
  if (Math.abs(d - g.band) <= 5) return 'borde';
  if (d < g.band) return 'banda';
  return null;
}
export function s1DragStart(x, y, chart, serie, velas) {
  const h = s1Hover(x, y); if (!h) return false;
  const L = S1.linea, g = S1._geo;
  if (h === 'A' && g.xA < 10 && velas && chart) {
    // el origen esta fuera de pantalla: se re-ancla en el borde visible SOBRE la misma linea
    // (la geometria no cambia) para que la manija se pueda arrastrar desde ahi
    let iA2 = null; try { const l = chart.timeScale().coordinateToLogical(g.hxA); iA2 = l == null ? null : Math.round(l); } catch (_) {}
    const iA = idxDe(velas, L.tA);
    if (iA2 != null && iA >= 0 && iA2 > iA && iA2 < velas.length - 2) { L.pA = L.pA + L.m * (iA2 - iA); L.tA = velas[iA2].time; }
  }
  S1.drag = { tipo: h, x0: x, y0: y, pA0: L.pA, m0: L.m, tA0: L.tA, band0: L.band, geo0: { ...g } };
  return true;
}
export function s1DragMove(x, y, chart, serie, velas) {
  const d = S1.drag, L = S1.linea; if (!d || !L) return;
  const ts = chart.timeScale();
  const P = (yy) => { try { return serie.coordinateToPrice(yy); } catch (_) { return null; } };
  const I = (xx) => { try { const l = ts.coordinateToLogical(xx); return l == null ? null : Math.round(l); } catch (_) { return null; } };
  const g0 = d.geo0, n = velas.length;
  if (d.tipo === 'banda') { const p1 = P(y), p0 = P(d.y0); if (p1 != null && p0 != null) L.pA = d.pA0 + (p1 - p0); }
  else if (d.tipo === 'borde') { const dc = distSeg(x, y, g0.xA, g0.yA, g0.xE, g0.yE); L.band = Math.max(4, Math.min(40, dc)); }
  else if (d.tipo === 'E') {
    // sube/baja la SALIDA con el origen fijo: cambia la pendiente
    const iE = I(g0.xE), pE = P(y); const iA = idxDe(velas, L.tA);
    if (iE != null && pE != null && iA >= 0 && iE > iA) L.m = (pE - L.pA) / (iE - iA);
  } else if (d.tipo === 'A') {
    // mueve el ORIGEN (estirar/recoger/subir/bajar) con la salida fija
    let iA = I(x); const pA = P(y); const iE = I(g0.xE);
    if (iA == null || pA == null || iE == null) return;
    iA = Math.max(0, Math.min(n - 2, iA)); if (iE <= iA + 2) return;
    const pE = d.pA0 + d.m0 * (iE - idxDe(velas, d.tA0));   // precio de salida original (fijo)
    L.tA = velas[iA].time; L.pA = pA; L.m = (pE - pA) / (iE - iA);
  }
  L.manual = true;
}
/* Al soltar: la zona ajustada queda congelada; se recalculan los puntos que toca y se
   vuelve a evaluar ruptura/confirmacion contra la zona del usuario. */
export function s1DragEnd(velas) {
  if (!S1.drag) return false;
  const L = S1.linea; S1.drag = null; if (!L) return true;
  const pts = puntosTocados(velas, L); if (pts.length) L.ptsT = pts;
  if (S1.tfLinea === '1h' && S1.fase !== 'confirmada') { S1.rotura = null; S1.confirm = null; S1.fase = 'linea'; }
  return true;
}

/* ── Dibujo sobre el canvas fx (geometria de lightweight-charts) ───────────────────── */
export function s1Dibujar(g, W, H, velas, chart, serie, x1, ma20) {
  const L = S1.linea; if (!L || !velas.length || !chart || !serie) { S1._geo = null; return; }
  const ts = chart.timeScale();
  const X = (t) => { try { const c = ts.timeToCoordinate(t); return c == null ? null : c; } catch (_) { return null; } };
  const XI = (i) => { try { const c = ts.logicalToCoordinate(i); return c == null ? null : c; } catch (_) { return null; } };
  const Y = (p) => { try { const c = serie.priceToCoordinate(p); return c == null ? null : c; } catch (_) { return null; } };
  const geo = geometria(velas, chart, serie, x1); S1._geo = geo; if (!geo) return;
  const { xA, yA, xE, yE, band, iA } = geo;
  const alc = L.tipo === 'alcista', rgb = alc ? '43,245,158' : '255,77,110';
  const T = performance.now() / 1000, pulse = 0.5 + 0.5 * Math.sin(T * 2.2);
  const xT = xA + (xE - xA) * S1.trazo, yT = yA + (yE - yA) * S1.trazo;
  const hv = S1.drag ? S1.drag.tipo : S1.hover;
  g.save();
  // banda (zona)
  g.fillStyle = `rgba(${rgb},${(hv === 'banda' ? 0.1 : 0.055) + 0.02 * pulse})`;
  g.beginPath(); g.moveTo(xA, yA - band); g.lineTo(xT, yT - band); g.lineTo(xT, yT + band); g.lineTo(xA, yA + band); g.closePath(); g.fill();
  // bordes solidos sutiles
  g.strokeStyle = `rgba(${rgb},${hv === 'borde' ? 0.7 : 0.3})`; g.lineWidth = hv === 'borde' ? 1.5 : 1; g.setLineDash([]);
  g.beginPath(); g.moveTo(xA, yA - band); g.lineTo(xT, yT - band); g.moveTo(xA, yA + band); g.lineTo(xT, yT + band); g.stroke();
  // linea central punteada, en marcha
  g.setLineDash([7, 6]); g.lineDashOffset = -((T * 20) % 13); g.strokeStyle = `rgba(${rgb},${0.7 + 0.15 * pulse})`; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(xA, yA); g.lineTo(xT, yT); g.stroke(); g.setLineDash([]);
  if (S1.trazo < 1) { g.fillStyle = `rgb(${rgb})`; g.beginPath(); g.arc(xT, yT, 3.5, 0, 6.2832); g.fill(); }
  else {
    // los puntos que la linea toca (3, 4 o mas), discretos sobre la central
    L.ptsT.forEach((t) => { const i = idxDe(velas, t); if (i < 0) return; const x = XI(i), y = Y(L.pA + L.m * (i - iA)); if (x == null || y == null) return; g.beginPath(); g.arc(x, y, 3, 0, 6.2832); g.fillStyle = `rgb(${rgb})`; g.fill(); g.strokeStyle = '#0b0f16'; g.lineWidth = 1.2; g.stroke(); });
    // MANIJAS de edicion: origen (abajo/izquierda) y salida (borde derecho)
    const manija = (x, y, on) => { g.save(); g.shadowColor = `rgba(${rgb},.9)`; g.shadowBlur = on ? 14 : 6; g.fillStyle = on ? `rgb(${rgb})` : 'rgba(11,15,22,.95)'; g.strokeStyle = `rgb(${rgb})`; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, on ? 6.5 : 5, 0, 6.2832); g.fill(); g.stroke(); g.restore(); };
    manija(geo.hxA, geo.hyA, hv === 'A'); manija(Math.min(xE, x1 - 4), yE, hv === 'E');
  }
  const cb = S1.nuevo === 'alcista' ? '43,245,158' : '255,91,110';
  // ── RUPTURA: efecto fuerte en el punto exacto: onda expansiva triple + destello + chispas
  if (S1.rotura && S1.tfLinea === '1h') {
    const x = X(S1.rotura.time), y = Y(S1.rotura.price);
    if (x != null && y != null) {
      const age = (performance.now() - S1.rotura.at) / 1000, per = 2.2;
      for (let r = 0; r < 3; r++) { const k = ((age / per + r / 3) % 1); const rad = 5 + 34 * k; g.globalAlpha = (1 - k) * 0.85; g.strokeStyle = `rgb(${cb})`; g.lineWidth = 2.2 - 1.4 * k; g.beginPath(); g.arc(x, y, rad, 0, 6.2832); g.stroke(); }
      const fl = age < 1.4 ? 1 - age / 1.4 : 0.18 + 0.1 * pulse;        // destello inicial, luego latido suave
      const grd = g.createRadialGradient(x, y, 0, x, y, 28); grd.addColorStop(0, `rgba(${cb},${0.55 * fl})`); grd.addColorStop(1, `rgba(${cb},0)`);
      g.globalAlpha = 1; g.fillStyle = grd; g.beginPath(); g.arc(x, y, 28, 0, 6.2832); g.fill();
      const spin = age * 0.9; g.strokeStyle = `rgba(${cb},${0.35 + 0.35 * pulse})`; g.lineWidth = 1.2;
      for (let s = 0; s < 8; s++) { const a = spin + s * Math.PI / 4, r0 = 9 + 3 * pulse, r1 = r0 + 7 + 4 * Math.sin(age * 3 + s); g.beginPath(); g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); g.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); g.stroke(); }
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 2.2, 0, 6.2832); g.fill();
      g.fillStyle = `rgb(${cb})`; g.beginPath(); g.arc(x, y, 4.2, 0, 6.2832); g.globalAlpha = .9; g.fill(); g.globalAlpha = 1;
    }
  }
  // ── VELA DE CONFIRMACION: capsula + rotulo en ZONA LIMPIA unido con linea punteada
  if (S1.confirm && S1.tfLinea === '1h') {
    const x = X(S1.confirm.time), yH = Y(S1.confirm.high), yL = Y(S1.confirm.low);
    if (x != null && yH != null && yL != null) {
      let bs = 7; try { bs = ts.options().barSpacing || 7; } catch (_) {}
      const cw = Math.max(12, bs * 1.1), pad = 7, cx0 = x - cw / 2 - pad, cy0 = yH - pad, cwt = cw + pad * 2, ch = (yL - yH) + pad * 2, r = cwt / 2;
      g.save(); g.shadowColor = `rgba(${cb},.75)`; g.shadowBlur = 16; g.strokeStyle = `rgba(${cb},.95)`; g.lineWidth = 1.6; redondeado(g, cx0, cy0, cwt, ch, r); g.stroke(); g.restore();
      g.fillStyle = `rgba(${cb},.13)`; redondeado(g, cx0, cy0, cwt, ch, r); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.8; redondeado(g, cx0 + 2, cy0 + 2, cwt - 4, ch - 4, Math.max(2, r - 2)); g.stroke();
      const alz = S1.nuevo === 'alcista';
      // sin revelar la estrategia: dice QUE vela es y QUE hacer, no que condicion la valida
      const eyebrow = 'CONFIRMATION', t1 = alz ? 'Bullish confirmation candle' : 'Bearish confirmation candle', t2 = 'Formed after the break, conditions met', t3 = 'Go to 15m now to validate';
      g.font = 'bold 10.5px "IBM Plex Mono",monospace'; const w1 = g.measureText(t1).width;
      g.font = '9.5px "IBM Plex Mono",monospace'; const w2 = Math.max(g.measureText(t2).width, g.measureText(t3).width);
      const w = Math.max(w1, w2) + 30, h = 58;
      const z = zonaLimpia(velas, chart, serie, ma20, H, x1, x, w, h, alz ? 'arriba' : 'abajo');
      const bx = z.x, by = z.y;
      const ax = x, ay = z.arriba ? cy0 : cy0 + ch, ex = Math.max(bx + 10, Math.min(bx + w - 10, ax)), ey = z.arriba ? by + h : by;
      g.strokeStyle = `rgba(${cb},.75)`; g.setLineDash([3, 4]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]);
      g.fillStyle = `rgb(${cb})`; g.beginPath(); g.arc(ax, ay, 2.5, 0, 6.2832); g.fill();
      g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 10; redondeado(g, bx, by, w, h, 8); g.fillStyle = 'rgba(9,15,22,.94)'; g.fill(); g.restore();
      redondeado(g, bx, by, w, h, 8); g.strokeStyle = `rgba(${cb},.6)`; g.lineWidth = 1; g.stroke();
      g.fillStyle = `rgba(${cb},.95)`; redondeado(g, bx + 5, by + 7, 3, h - 14, 2); g.fill();
      g.textAlign = 'left'; g.fillStyle = 'rgba(175,190,205,.92)'; g.font = '800 7.5px "Saira Condensed","IBM Plex Mono",monospace'; g.fillText(eyebrow, bx + 15, by + 13);
      g.fillStyle = `rgb(${cb})`; g.font = 'bold 10.5px "IBM Plex Mono",monospace'; g.fillText(t1, bx + 15, by + 27);
      g.fillStyle = '#c7cdd6'; g.font = '9.5px "IBM Plex Mono",monospace'; g.fillText(t2, bx + 15, by + 40); g.fillText(t3, bx + 15, by + 52);
    }
  }
  g.restore();
}
function redondeado(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }

/* ── El analista: QUE HACER, cuantas condiciones faltan (sin nombrarlas) y % de probabilidad. */
export function s1Mensaje(sym) {
  const alz = S1.nuevo === 'alcista', lado = alz ? 'call' : 'put';
  const M = {
    leyendo:       { escena: 'vigilar', prox: .15, t: ['Reading the tape', 'Leyendo el precio'], x: [`Give me a moment to read ${sym} on the hour.`, `Dame un momento para leer ${sym} en la hora.`], d: ['Hold on.', 'Espera.'] },
    linea:         { escena: 'vigilar', prox: .2, t: ['Mid procedure · 2 to go', 'A mitad del procedimiento · faltan 2'], x: [`We are mid procedure on ${sym}: two conditions still have to show up before this is anything. I will tell you as they land. Probability 20%.`, `Estamos a mitad del procedimiento en ${sym}: faltan dos condiciones antes de que esto sea algo. Te aviso según vayan cayendo. Probabilidad 20%.`], d: ['Wait. Nothing to do yet.', 'Espera. Nada que hacer todavía.'] },
    rotura:        { escena: 'cerca', prox: .5, t: ['First trigger · 1 to go', 'Primer detonante · falta 1'], x: [`First trigger on ${sym}. One condition left on the hour; it is not an entry yet. Probability 50%.`, `Primer detonante en ${sym}. Falta una condición en la hora; aún no es entrada. Probabilidad 50%.`], d: ['Stay sharp. Do not act yet.', 'Atento. No actúes todavía.'] },
    confirmada:    { escena: 'listo', prox: .75, t: ['Hour complete · validate on 15m', 'Hora completa · valida en 15m'], x: [`Everything on the hour is in place on ${sym}. Switch to 15m now and validate before you act. Every second counts. Probability 75%.`, `Todo en la hora está en su lugar en ${sym}. Cambia a 15m ahora y valida antes de actuar. Cada segundo cuenta. Probabilidad 75%.`], d: ['Switch to 15m now.', 'Cambia a 15m ahora.'] },
    noCorresponde: { escena: 'vigilar', prox: .55, t: ['15m does not line up', '15m no corresponde'], x: [`15m on ${sym} does not line up with the hour yet. Do not force it, wait for them to agree. Probability 55%.`, `15m en ${sym} todavía no corresponde con la hora. No lo fuerces, espera a que coincidan. Probabilidad 55%.`], d: ['Wait for 15m to agree.', 'Espera a que 15m coincida.'] },
    valida:        { escena: 'entra', prox: .95, t: ['This is the moment', 'Este es el momento'], x: [`15m lines up with the hour on ${sym}. This is your ${alz ? 'LONG' : 'SHORT'}, take the ${lado} now. Probability 95%.`, `15m corresponde con la hora en ${sym}. Este es tu ${alz ? 'LONG' : 'SHORT'}, toma el ${lado} ahora. Probabilidad 95%.`], d: ['Take the position now.', 'Toma la posición ahora.'] }
  };
  const m = M[S1.fase] || M.leyendo;
  return { escena: m.escena, prox: m.prox, lado, nivel: null, titulo: { en: m.t[0], es: m.t[1] }, txt: { en: m.x[0], es: m.x[1] }, hacer: { en: m.d[0], es: m.d[1] } };
}
