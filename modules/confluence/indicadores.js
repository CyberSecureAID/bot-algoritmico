/* indicadores.js · Confluence — cálculo PURO de los 3 osciladores y lectura de confluencia.
 * MACD (12,26,9), RSI (14, Wilder) y Estocástico (14,3,3). Sin DOM. */

function ema(src, n) { const k = 2 / (n + 1), out = new Array(src.length); let e; for (let i = 0; i < src.length; i++) { const v = src[i]; e = (i === 0 || e == null) ? v : v * k + e * (1 - k); out[i] = e; } return out; }
function sma(src, n) { const out = new Array(src.length); let s = 0; for (let i = 0; i < src.length; i++) { s += src[i]; if (i >= n) s -= src[i - n]; out[i] = i >= n - 1 ? s / n : (i ? out[i - 1] : src[0]); } return out; }

export function macd(v, f = 12, sl = 26, sig = 9) {
  const c = v.map((x) => x.close), ef = ema(c, f), es = ema(c, sl), line = c.map((_, i) => ef[i] - es[i]), signal = ema(line, sig), hist = line.map((x, i) => x - signal[i]);
  return { line, signal, hist };
}
export function rsi(v, n = 14) {
  const c = v.map((x) => x.close), out = new Array(c.length).fill(50); let ag = 0, al = 0;
  for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1], g = Math.max(0, d), l = Math.max(0, -d);
    if (i <= n) { ag += g; al += l; if (i === n) { ag /= n; al /= n; out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al); } }
    else { ag = (ag * (n - 1) + g) / n; al = (al * (n - 1) + l) / n; out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al); } }
  return out;
}
export function stoch(v, n = 14, kS = 3, dS = 3) {
  const raw = new Array(v.length).fill(50);
  for (let i = 0; i < v.length; i++) { const a = Math.max(0, i - n + 1); let hi = -Infinity, lo = Infinity; for (let j = a; j <= i; j++) { hi = Math.max(hi, v[j].high); lo = Math.min(lo, v[j].low); } raw[i] = hi === lo ? 50 : (v[i].close - lo) / (hi - lo) * 100; }
  const k = sma(raw, kS), d = sma(k, dS); return { k, d };
}

/* Lee el estado de cada oscilador en la última vela y arma el veredicto de confluencia. */
export function leer(v) {
  if (!v || v.length < 40) return null;
  const n = v.length - 1, M = macd(v), R = rsi(v), S = stoch(v);
  const cruzArriba = (a, b) => a[n] > b[n] && a[n - 1] <= b[n - 1];
  const cruzAbajo = (a, b) => a[n] < b[n] && a[n - 1] >= b[n - 1];
  const sube = (a) => a[n] > a[n - 1];
  // MACD
  const mCrossUp = M.line[n] > M.signal[n], mRecienUp = cruzArriba(M.line, M.signal), mRecienDn = cruzAbajo(M.line, M.signal);
  const mHistSube = M.hist[n] > M.hist[n - 1], mDir = mRecienUp ? 1 : mRecienDn ? -1 : (mCrossUp && mHistSube ? 1 : !mCrossUp && !mHistSube ? -1 : 0);
  // RSI
  const r = R[n], rDir = r < 30 && sube(R) ? 1 : r > 70 && !sube(R) ? -1 : r < 45 && sube(R) ? 1 : r > 55 && !sube(R) ? -1 : 0, rZona = r >= 70 ? 'ob' : r <= 30 ? 'os' : 'mid';
  // Stoch
  const sCrossUp = cruzArriba(S.k, S.d), sCrossDn = cruzAbajo(S.k, S.d), sK = S.k[n], sDir = (sCrossUp || (S.k[n] > S.d[n] && sube(S.k))) ? 1 : (sCrossDn || (S.k[n] < S.d[n] && !sube(S.k))) ? -1 : 0, sZona = sK >= 80 ? 'ob' : sK <= 20 ? 'os' : 'mid';
  const dirs = [mDir, rDir, sDir], bull = dirs.filter((x) => x > 0).length, bear = dirs.filter((x) => x < 0).length;
  let veredicto = 'neutral', fuerza = Math.max(bull, bear);
  if (bull >= 2 && bull > bear) veredicto = 'bull'; else if (bear >= 2 && bear > bull) veredicto = 'bear';
  return {
    macd: { dir: mDir, crossUp: mRecienUp, crossDn: mRecienDn, above: mCrossUp, histSube: mHistSube, hist: M.hist[n] },
    rsi: { val: r, dir: rDir, zona: rZona, sube: sube(R) },
    stoch: { k: sK, d: S.d[n], dir: sDir, zona: sZona, crossUp: sCrossUp, crossDn: sCrossDn },
    bull, bear, veredicto, fuerza
  };
}
