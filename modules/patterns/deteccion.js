/* deteccion.js · Pattern Hunter — motor PURO de detección de FIGURAS de precio (chart patterns).
 *
 * SOLO figuras: hombro-cabeza-hombro (y su invertido), doble techo/piso, triángulos (asc/desc/simétrico),
 * cuñas (ascendente/descendente), banderas y banderines (alcistas/bajistas) y rectángulo. NADA de velas
 * japonesas ni marcadores sueltos. Recibe velas {time,open,high,low,close} y devuelve cada figura con su
 * geometría (puntos para dibujar la forma), su sesgo de ruptura (priors de Bulkowski) modulado por la
 * tendencia jerárquica, y su objetivo medido. Todo es probabilidad educativa, nunca promesa.
 */

export const PATRONES = [
  { id: 'hs_top', tipo: 'reversion', dir: 'bear', en: 'Head & Shoulders', es: 'Hombro-cabeza-hombro' },
  { id: 'hs_bottom', tipo: 'reversion', dir: 'bull', en: 'Inverse Head & Shoulders', es: 'HCH invertido' },
  { id: 'double_top', tipo: 'reversion', dir: 'bear', en: 'Double Top', es: 'Doble techo' },
  { id: 'double_bottom', tipo: 'reversion', dir: 'bull', en: 'Double Bottom', es: 'Doble piso' },
  { id: 'wedge_rising', tipo: 'reversion', dir: 'bear', en: 'Rising Wedge', es: 'Cuña ascendente' },
  { id: 'wedge_falling', tipo: 'reversion', dir: 'bull', en: 'Falling Wedge', es: 'Cuña descendente' },
  { id: 'flag_bull', tipo: 'continuacion', dir: 'bull', en: 'Bull Flag', es: 'Bandera alcista' },
  { id: 'flag_bear', tipo: 'continuacion', dir: 'bear', en: 'Bear Flag', es: 'Bandera bajista' },
  { id: 'pennant_bull', tipo: 'continuacion', dir: 'bull', en: 'Bullish Pennant', es: 'Banderín alcista' },
  { id: 'pennant_bear', tipo: 'continuacion', dir: 'bear', en: 'Bearish Pennant', es: 'Banderín bajista' },
  { id: 'tri_asc', tipo: 'continuacion', dir: 'bull', en: 'Ascending Triangle', es: 'Triángulo ascendente' },
  { id: 'tri_desc', tipo: 'continuacion', dir: 'bear', en: 'Descending Triangle', es: 'Triángulo descendente' },
  { id: 'tri_sym', tipo: 'bilateral', dir: 'bilateral', en: 'Symmetrical Triangle', es: 'Triángulo simétrico' },
  { id: 'rectangle', tipo: 'bilateral', dir: 'bilateral', en: 'Rectangle', es: 'Rectángulo' }
];
export const POR_ID = Object.fromEntries(PATRONES.map((p) => [p.id, p]));
const PRIOR = { hs_top: 71, hs_bottom: 73, double_top: 65, double_bottom: 66, wedge_rising: 60, wedge_falling: 68, flag_bull: 68, flag_bear: 67, pennant_bull: 66, pennant_bear: 65, tri_asc: 70, tri_desc: 64, tri_sym: 54, rectangle: 60 };

/* ───────── utilidades ───────── */
function ema(v, n, i) { const k = 2 / (n + 1); let e = v[0].close; for (let j = 1; j <= i; j++) e = v[j].close * k + e * (1 - k); return e; }
export function tendencia(v, i) {
  if (!v || v.length < 60) return 0; i = (i == null) ? v.length - 1 : i; if (i < 55) return 0;
  const a = ema(v, 50, i), b = ema(v, Math.min(200, Math.floor(i / 2) + 20), i), a0 = ema(v, 50, Math.max(50, i - 10));
  if (!(a > 0) || !(b > 0)) return 0; const sep = (a - b) / b, pend = (a - a0) / (a0 || 1);
  if (sep > 0.002 && pend > 0) return 1; if (sep < -0.002 && pend < 0) return -1; return 0;
}
function pivotes(v, k) {
  const hs = [], ls = [];
  for (let i = k; i < v.length - k; i++) {
    let esH = true, esL = true;
    for (let j = 1; j <= k; j++) { if (v[i].high <= v[i - j].high || v[i].high <= v[i + j].high) esH = false; if (v[i].low >= v[i - j].low || v[i].low >= v[i + j].low) esL = false; }
    if (esH) hs.push({ i, p: v[i].high }); if (esL) ls.push({ i, p: v[i].low });
  }
  return { hs, ls };
}
const cerca = (a, b, tol) => Math.abs(a - b) <= tol * ((a + b) / 2);
const maxH = (v, a, b) => { let m = -Infinity; for (let i = a; i <= b; i++) m = Math.max(m, v[i].high); return m; };
const minL = (v, a, b) => { let m = Infinity; for (let i = a; i <= b; i++) m = Math.min(m, v[i].low); return m; };

/* ───────── figuras ───────── */
function figuras(v, desde) {
  const out = [], n = v.length; if (n < 50) return out;
  const { hs, ls } = pivotes(v, 3);
  const reciente = (i1) => i1 >= desde - 60;
  const ult = (arr, m) => arr.slice(-m);

  // Doble techo / piso
  for (const [arr, id, dir] of [[ult(hs, 6), 'double_top', 'bear'], [ult(ls, 6), 'double_bottom', 'bull']]) {
    for (let a = 0; a < arr.length - 1; a++) for (let b = a + 1; b < arr.length; b++) {
      const P1 = arr[a], P2 = arr[b]; if (P2.i - P1.i < 6 || P2.i - P1.i > 70) continue; if (!cerca(P1.p, P2.p, 0.03)) continue; if (!reciente(P2.i)) continue;
      const mid = dir === 'bear' ? minL(v, P1.i, P2.i) : maxH(v, P1.i, P2.i), prof = Math.abs((dir === 'bear' ? Math.min(P1.p, P2.p) - mid : mid - Math.max(P1.p, P2.p))) / mid;
      if (prof < 0.02) continue;
      const midI = (() => { let bi = P1.i; for (let i = P1.i; i <= P2.i; i++) { if (dir === 'bear' ? v[i].low === mid : v[i].high === mid) { bi = i; break; } } return bi; })();
      out.push({ id, dir, i0: P1.i, i1: P2.i, forma: [{ i: P1.i, p: P1.p }, { i: midI, p: mid }, { i: P2.i, p: P2.p }], obj: dir === 'bear' ? mid - (Math.max(P1.p, P2.p) - mid) : mid + (mid - Math.min(P1.p, P2.p)), gatillo: mid });
    }
  }
  // Hombro-cabeza-hombro (techo e invertido)
  for (const [arr, id, dir, top] of [[ult(hs, 7), 'hs_top', 'bear', true], [ult(ls, 7), 'hs_bottom', 'bull', false]]) {
    for (let a = 0; a + 2 < arr.length; a++) {
      const L = arr[a], C = arr[a + 1], R = arr[a + 2];
      const cabeza = top ? (C.p > L.p && C.p > R.p) : (C.p < L.p && C.p < R.p);
      if (!cabeza || !cerca(L.p, R.p, 0.05) || R.i - L.i < 10 || R.i - L.i > 90 || !reciente(R.i)) continue;
      const nk1 = top ? minL(v, L.i, C.i) : maxH(v, L.i, C.i), nk2 = top ? minL(v, C.i, R.i) : maxH(v, C.i, R.i), neck = (nk1 + nk2) / 2;
      out.push({ id, dir, i0: L.i, i1: R.i, forma: [{ i: L.i, p: L.p }, { i: C.i, p: C.p }, { i: R.i, p: R.p }], cuello: [{ i: L.i, p: nk1 }, { i: R.i, p: nk2 }], obj: top ? neck - (C.p - neck) : neck + (neck - C.p), gatillo: neck });
    }
  }
  // Triángulos / cuñas / rectángulo (2 pivotes de cada lado)
  const H = ult(hs, 3), L = ult(ls, 3);
  if (H.length >= 2 && L.length >= 2) {
    const h1 = H[H.length - 2], h2 = H[H.length - 1], l1 = L[L.length - 2], l2 = L[L.length - 1];
    const i0 = Math.min(h1.i, l1.i), i1 = Math.max(h2.i, l2.i);
    if (i1 - i0 >= 10 && i1 - i0 <= 90 && reciente(i1)) {
      const pH = (h2.p - h1.p) / Math.max(1, h2.i - h1.i), pL = (l2.p - l1.p) / Math.max(1, l2.i - l1.i);
      const planoH = Math.abs(h2.p - h1.p) / h1.p < 0.01, planoL = Math.abs(l2.p - l1.p) / l1.p < 0.01, alt = ((h1.p + h2.p) - (l1.p + l2.p)) / 2;
      const base = { i0, i1, sup: [{ i: h1.i, p: h1.p }, { i: h2.i, p: h2.p }], inf: [{ i: l1.i, p: l1.p }, { i: l2.i, p: l2.p }] };
      if (planoH && pL > 0) out.push(Object.assign({ id: 'tri_asc', dir: 'bull', obj: h2.p + alt, gatillo: h2.p }, base));
      else if (planoL && pH < 0) out.push(Object.assign({ id: 'tri_desc', dir: 'bear', obj: l2.p - alt, gatillo: l2.p }, base));
      else if (pH > 0.00001 && pL > 0.00001 && pH < pL) out.push(Object.assign({ id: 'wedge_rising', dir: 'bear', obj: l2.p - alt, gatillo: l2.p }, base));
      else if (pH < -0.00001 && pL < -0.00001 && pL < pH) out.push(Object.assign({ id: 'wedge_falling', dir: 'bull', obj: h2.p + alt, gatillo: h2.p }, base));
      else if (planoH && planoL) out.push(Object.assign({ id: 'rectangle', dir: 'bilateral', obj: null, gatillo: null }, base));
      else if (pH < 0 && pL > 0) out.push(Object.assign({ id: 'tri_sym', dir: 'bilateral', obj: null, gatillo: null }, base));
    }
  }
  // Banderas y banderines (mástil fuerte + consolidación pequeña)
  flagsPennants(v, desde, out);
  return out;
}

function pend(v, a, b, campo) { return (v[b][campo] - v[a][campo]) / Math.max(1, b - a); }
function flagsPennants(v, desde, out) {
  const n = v.length, ini = Math.max(2, Math.min(desde, n - 1) - 260);
  for (let p0 = ini; p0 + 12 < n; p0 += 2) {
    for (const pl of [6, 9, 12]) {
      const pe = p0 + pl; if (pe + 6 >= n) continue;
      const mov = (v[pe].close - v[p0].close) / v[p0].close; if (Math.abs(mov) < 0.03) continue;   // mástil fuerte (>3%)
      const dir = mov > 0 ? 'bull' : 'bear'; const poleRng = Math.abs(v[pe].close - v[p0].close);
      const ce = Math.min(n - 1, pe + 13); if (ce - pe < 4) continue;
      const hiS = pend(v, pe, ce, 'high'), loS = pend(v, pe, ce, 'low'), rng = maxH(v, pe, ce) - minL(v, pe, ce);
      if (rng > poleRng * 0.6) continue;                                   // la consolidación debe ser pequeña frente al mástil
      // la consolidación va en contra del mástil (poca pendiente) y no rompe aún
      const converge = hiS < 0 && loS > 0, canal = Math.sign(hiS) === Math.sign(loS) && ((dir === 'bull' && hiS <= 0) || (dir === 'bear' && hiS >= 0));
      const sup = [{ i: pe, p: v[pe].high }, { i: ce, p: v[pe].high + hiS * (ce - pe) }], inf = [{ i: pe, p: v[pe].low }, { i: ce, p: v[pe].low + loS * (ce - pe) }];
      const comun = { i0: p0, i1: ce, mastil: [{ i: p0, p: v[p0].close }, { i: pe, p: v[pe].close }], sup, inf, obj: dir === 'bull' ? v[ce].high + poleRng : v[ce].low - poleRng, gatillo: dir === 'bull' ? v[ce].high : v[ce].low };
      if (converge) out.push(Object.assign({ id: dir === 'bull' ? 'pennant_bull' : 'pennant_bear', dir }, comun));
      else if (canal) out.push(Object.assign({ id: dir === 'bull' ? 'flag_bull' : 'flag_bear', dir }, comun));
    }
  }
}

export function sesgo(pat, tnd) {
  const meta = POR_ID[pat.id] || {}; let prob = PRIOR[pat.id] || 55, dir = pat.dir;
  if (meta.tipo === 'continuacion') { if ((dir === 'bull' && tnd > 0) || (dir === 'bear' && tnd < 0)) prob += 8; else prob -= 10; }
  else if (meta.tipo === 'reversion') { if ((dir === 'bull' && tnd < 0) || (dir === 'bear' && tnd > 0)) prob += 7; else prob -= 6; }
  else { dir = tnd > 0 ? 'bull' : tnd < 0 ? 'bear' : 'neutral'; prob = tnd === 0 ? 50 : 58; }
  return { prob: Math.max(35, Math.min(90, Math.round(prob))), dir };
}

export function detectar(v, opc = {}) {
  if (!v || v.length < 50) return [];
  const desde = Math.max(2, (opc.desde | 0));
  let pats = figuras(v, desde);
  if (opc.activos && opc.activos.size) pats = pats.filter((p) => opc.activos.has(p.id));
  pats.forEach((p) => { const s = sesgo(p, tendencia(v, p.i1)); p.prob = s.prob; p.dirFinal = s.dir; });
  // de-dup por solapamiento: en una misma zona, una figura del MISMO tipo no se repite (banderas/banderines
  // se detectan en muchas combinaciones de mástil); se queda la de mayor probabilidad. Así no hay cúmulos.
  const kept = [];
  for (const p of pats.slice().sort((a, b) => (b.prob - a.prob) || (b.i1 - a.i1))) {
    const sp = Math.max(1, p.i1 - p.i0);
    if (kept.some((q) => q.id === p.id && (Math.min(p.i1, q.i1) - Math.max(p.i0, q.i0)) > 0.4 * Math.min(sp, q.i1 - q.i0))) continue;
    kept.push(p);
  }
  return kept.sort((a, b) => a.i1 - b.i1);
}
