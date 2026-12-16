/* deteccion.js · Pattern Hunter — motor PURO de detección de patrones.
 *
 * Sin DOM, sin red: recibe un array de velas {time,open,high,low,close,volume} y devuelve los patrones
 * detectados con su geometría (para dibujarlos), su sesgo de ruptura y su objetivo medido. Priors de
 * dirección basados en las estadísticas de Bulkowski (thepatternsite.com), modulados por la tendencia
 * jerárquica. Todo es probabilidad educativa, nunca promesa de resultado.
 */

/* ───────── catálogo (para galería, toggles y analista) ───────── */
export const PATRONES = [
  // velas japonesas
  { id: 'engulfing_bull', g: 'vela', dir: 'bull', tipo: 'reversion', en: 'Bullish Engulfing', es: 'Envolvente alcista' },
  { id: 'engulfing_bear', g: 'vela', dir: 'bear', tipo: 'reversion', en: 'Bearish Engulfing', es: 'Envolvente bajista' },
  { id: 'hammer', g: 'vela', dir: 'bull', tipo: 'reversion', en: 'Hammer', es: 'Martillo' },
  { id: 'hanging', g: 'vela', dir: 'bear', tipo: 'reversion', en: 'Hanging Man', es: 'Hombre colgado' },
  { id: 'shooting', g: 'vela', dir: 'bear', tipo: 'reversion', en: 'Shooting Star', es: 'Estrella fugaz' },
  { id: 'invhammer', g: 'vela', dir: 'bull', tipo: 'reversion', en: 'Inverted Hammer', es: 'Martillo invertido' },
  { id: 'morningstar', g: 'vela', dir: 'bull', tipo: 'reversion', en: 'Morning Star', es: 'Estrella del amanecer' },
  { id: 'eveningstar', g: 'vela', dir: 'bear', tipo: 'reversion', en: 'Evening Star', es: 'Estrella del atardecer' },
  { id: 'soldiers', g: 'vela', dir: 'bull', tipo: 'reversion', en: 'Three White Soldiers', es: 'Tres soldados blancos' },
  { id: 'crows', g: 'vela', dir: 'bear', tipo: 'reversion', en: 'Three Black Crows', es: 'Tres cuervos negros' },
  { id: 'harami_bull', g: 'vela', dir: 'bull', tipo: 'reversion', en: 'Bullish Harami', es: 'Harami alcista' },
  { id: 'harami_bear', g: 'vela', dir: 'bear', tipo: 'reversion', en: 'Bearish Harami', es: 'Harami bajista' },
  { id: 'piercing', g: 'vela', dir: 'bull', tipo: 'reversion', en: 'Piercing Line', es: 'Línea penetrante' },
  { id: 'darkcloud', g: 'vela', dir: 'bear', tipo: 'reversion', en: 'Dark Cloud Cover', es: 'Nube oscura' },
  { id: 'tweezer_bottom', g: 'vela', dir: 'bull', tipo: 'reversion', en: 'Tweezer Bottom', es: 'Pinzas de fondo' },
  { id: 'tweezer_top', g: 'vela', dir: 'bear', tipo: 'reversion', en: 'Tweezer Top', es: 'Pinzas de techo' },
  { id: 'doji', g: 'vela', dir: 'neutral', tipo: 'indecision', en: 'Doji', es: 'Doji' },
  // figuras de precio
  { id: 'double_top', g: 'figura', dir: 'bear', tipo: 'reversion', en: 'Double Top', es: 'Doble techo' },
  { id: 'double_bottom', g: 'figura', dir: 'bull', tipo: 'reversion', en: 'Double Bottom', es: 'Doble piso' },
  { id: 'hs_top', g: 'figura', dir: 'bear', tipo: 'reversion', en: 'Head & Shoulders', es: 'Hombro-cabeza-hombro' },
  { id: 'hs_bottom', g: 'figura', dir: 'bull', tipo: 'reversion', en: 'Inverse Head & Shoulders', es: 'HCH invertido' },
  { id: 'tri_asc', g: 'figura', dir: 'bull', tipo: 'continuacion', en: 'Ascending Triangle', es: 'Triángulo ascendente' },
  { id: 'tri_desc', g: 'figura', dir: 'bear', tipo: 'continuacion', en: 'Descending Triangle', es: 'Triángulo descendente' },
  { id: 'tri_sym', g: 'figura', dir: 'bilateral', tipo: 'bilateral', en: 'Symmetrical Triangle', es: 'Triángulo simétrico' },
  { id: 'wedge_rising', g: 'figura', dir: 'bear', tipo: 'reversion', en: 'Rising Wedge', es: 'Cuña ascendente' },
  { id: 'wedge_falling', g: 'figura', dir: 'bull', tipo: 'reversion', en: 'Falling Wedge', es: 'Cuña descendente' },
  { id: 'rectangle', g: 'figura', dir: 'bilateral', tipo: 'bilateral', en: 'Rectangle', es: 'Rectángulo' }
];
export const POR_ID = Object.fromEntries(PATRONES.map((p) => [p.id, p]));

/* Priors de ruptura (Bulkowski, mercado alcista; probabilidad de ruptura en la dirección 'dir'). */
const PRIOR = {
  engulfing_bull: 63, engulfing_bear: 79, hammer: 60, hanging: 59, shooting: 59, invhammer: 65,
  morningstar: 78, eveningstar: 72, soldiers: 82, crows: 78, harami_bull: 53, harami_bear: 53,
  piercing: 64, darkcloud: 60, tweezer_bottom: 56, tweezer_top: 56, doji: 50,
  double_top: 65, double_bottom: 66, hs_top: 71, hs_bottom: 73, tri_asc: 70, tri_desc: 64,
  tri_sym: 54, wedge_rising: 60, wedge_falling: 68, rectangle: 60
};

/* ───────── utilidades de vela ───────── */
const cuerpo = (c) => Math.abs(c.close - c.open);
const rango = (c) => (c.high - c.low) || 1e-9;
const alta = (c) => c.high - Math.max(c.open, c.close);   // mecha superior
const baja = (c) => Math.min(c.open, c.close) - c.low;    // mecha inferior
const sube = (c) => c.close > c.open;
const baja_ = (c) => c.close < c.open;
const cuerpoMedio = (v, i, n = 14) => { let s = 0, k = 0; for (let j = Math.max(0, i - n); j < i; j++) { s += cuerpo(v[j]); k++; } return k ? s / k : cuerpo(v[i]); };

/* Tendencia jerárquica simple: EMA rápida vs lenta + pendiente. Devuelve 1 (alcista), -1 (bajista), 0 (lateral). */
function ema(v, n, campo = 'close') {
  const k = 2 / (n + 1); let e = v[0][campo]; const out = [e];
  for (let i = 1; i < v.length; i++) { e = v[i][campo] * k + e * (1 - k); out.push(e); } return out;
}
export function tendencia(v, i) {
  if (!v || v.length < 60) return 0;
  i = (i == null) ? v.length - 1 : i;
  const e50 = ema(v.slice(0, i + 1), 50), e200 = ema(v.slice(0, i + 1), Math.min(200, Math.floor((i + 1) / 2)));
  const a = e50[e50.length - 1], b = e200[e200.length - 1], a0 = e50[Math.max(0, e50.length - 10)];
  if (!(a > 0) || !(b > 0)) return 0;
  const sep = (a - b) / b, pend = (a - a0) / (a0 || 1);
  if (sep > 0.002 && pend > 0) return 1;
  if (sep < -0.002 && pend < 0) return -1;
  return 0;
}

/* Pivotes (fractales): máximo/mínimo local con k velas menores a cada lado. */
function pivotes(v, k = 3) {
  const hs = [], ls = [];
  for (let i = k; i < v.length - k; i++) {
    let esH = true, esL = true;
    for (let j = 1; j <= k; j++) {
      if (v[i].high <= v[i - j].high || v[i].high <= v[i + j].high) esH = false;
      if (v[i].low >= v[i - j].low || v[i].low >= v[i + j].low) esL = false;
    }
    if (esH) hs.push({ i, p: v[i].high });
    if (esL) ls.push({ i, p: v[i].low });
  }
  return { hs, ls };
}

const cerca = (a, b, tol) => Math.abs(a - b) <= tol * ((a + b) / 2);

/* ───────── detección de velas (escanea todo el array) ───────── */
function velasDetectar(v, desde) {
  const out = [], n = v.length;
  for (let i = Math.max(2, desde); i < n; i++) {
    const c = v[i], p = v[i - 1], cm = cuerpoMedio(v, i);
    const cuer = cuerpo(c), r = rango(c);
    const tnd = tendencia(v, i - 1);
    const add = (id, i0) => out.push({ id, g: 'vela', i0: i0 == null ? i : i0, i1: i, dir: POR_ID[id].dir });
    // Doji
    if (cuer <= r * 0.08 && r > cm * 0.5) add('doji');
    // Martillo / estrella fugaz / invertido / colgado (una vela)
    if (baja(c) >= cuer * 2 && alta(c) <= cuer * 0.6 && cuer > 0) { if (tnd <= 0) add('hammer'); else add('hanging'); }
    if (alta(c) >= cuer * 2 && baja(c) <= cuer * 0.6 && cuer > 0) { if (tnd >= 0) add('shooting'); else add('invhammer'); }
    // Envolvente
    if (sube(c) && baja_(p) && c.close >= p.open && c.open <= p.close && cuer > cuerpo(p)) add('engulfing_bull', i - 1);
    if (baja_(c) && sube(p) && c.open >= p.close && c.close <= p.open && cuer > cuerpo(p)) add('engulfing_bear', i - 1);
    // Harami (cuerpo dentro del anterior grande)
    if (cuerpo(p) > cm * 1.2 && Math.max(c.open, c.close) <= Math.max(p.open, p.close) && Math.min(c.open, c.close) >= Math.min(p.open, p.close)) {
      if (baja_(p) && sube(c)) add('harami_bull', i - 1); else if (sube(p) && baja_(c)) add('harami_bear', i - 1);
    }
    // Piercing / dark cloud
    if (baja_(p) && sube(c) && c.open < p.low && c.close > (p.open + p.close) / 2 && c.close < p.open) add('piercing', i - 1);
    if (sube(p) && baja_(c) && c.open > p.high && c.close < (p.open + p.close) / 2 && c.close > p.open) add('darkcloud', i - 1);
    // Pinzas
    if (i >= 1) { const tol = cm * 0.1; if (cerca(c.low, p.low, 0.001) && baja_(p) && sube(c) && tnd <= 0) add('tweezer_bottom', i - 1); if (cerca(c.high, p.high, 0.001) && sube(p) && baja_(c) && tnd >= 0) add('tweezer_top', i - 1); }
    // Estrellas (3 velas)
    if (i >= 2) {
      const a = v[i - 2], b = v[i - 1];
      if (baja_(a) && cuerpo(b) < cuerpo(a) * 0.5 && sube(c) && c.close > (a.open + a.close) / 2) add('morningstar', i - 2);
      if (sube(a) && cuerpo(b) < cuerpo(a) * 0.5 && baja_(c) && c.close < (a.open + a.close) / 2) add('eveningstar', i - 2);
      // Tres soldados / tres cuervos
      if (sube(a) && sube(b) && sube(c) && b.close > a.close && c.close > b.close && cuerpo(a) > cm * 0.6 && cuerpo(b) > cm * 0.6 && cuerpo(c) > cm * 0.6) add('soldiers', i - 2);
      if (baja_(a) && baja_(b) && baja_(c) && b.close < a.close && c.close < b.close && cuerpo(a) > cm * 0.6 && cuerpo(b) > cm * 0.6 && cuerpo(c) > cm * 0.6) add('crows', i - 2);
    }
  }
  return out;
}

/* ───────── detección de figuras (usa pivotes) ───────── */
function figurasDetectar(v, desde) {
  const out = [], n = v.length; if (n < 40) return out;
  const { hs, ls } = pivotes(v, 3);
  const ult = (arr, m) => arr.slice(-m);
  const tolP = 0.025;   // 2.5% para "picos similares"

  // Doble techo / doble piso: dos picos/valles similares con un valle/pico intermedio
  const dohs = ult(hs, 6);
  for (let a = 0; a < dohs.length - 1; a++) for (let b = a + 1; b < dohs.length; b++) {
    const P1 = dohs[a], P2 = dohs[b]; if (P2.i - P1.i < 5 || P2.i - P1.i > 60) continue;
    if (!cerca(P1.p, P2.p, tolP)) continue;
    const valle = Math.min(...v.slice(P1.i, P2.i + 1).map((c) => c.low));
    if ((Math.min(P1.p, P2.p) - valle) / valle < 0.02) continue;
    if (P2.i < n - 1 && P2.i >= desde - 40) out.push({ id: 'double_top', g: 'figura', i0: P1.i, i1: P2.i, dir: 'bear', puntos: [{ i: P1.i, p: P1.p }, { i: P2.i, p: P2.p }], linea: valle, objetivo: valle - (Math.max(P1.p, P2.p) - valle) });
  }
  const dols = ult(ls, 6);
  for (let a = 0; a < dols.length - 1; a++) for (let b = a + 1; b < dols.length; b++) {
    const P1 = dols[a], P2 = dols[b]; if (P2.i - P1.i < 5 || P2.i - P1.i > 60) continue;
    if (!cerca(P1.p, P2.p, tolP)) continue;
    const pico = Math.max(...v.slice(P1.i, P2.i + 1).map((c) => c.high));
    if ((pico - Math.max(P1.p, P2.p)) / pico < 0.02) continue;
    out.push({ id: 'double_bottom', g: 'figura', i0: P1.i, i1: P2.i, dir: 'bull', puntos: [{ i: P1.i, p: P1.p }, { i: P2.i, p: P2.p }], linea: pico, objetivo: pico + (pico - Math.min(P1.p, P2.p)) });
  }

  // Hombro-cabeza-hombro (techo): 3 picos, el del medio mayor, hombros similares
  const h3 = ult(hs, 7);
  for (let a = 0; a + 2 < h3.length; a++) {
    const L = h3[a], C = h3[a + 1], R = h3[a + 2];
    if (C.p > L.p && C.p > R.p && cerca(L.p, R.p, 0.04) && R.i - L.i >= 8 && R.i - L.i <= 80) {
      const v1 = Math.min(...v.slice(L.i, C.i + 1).map((c) => c.low)), v2 = Math.min(...v.slice(C.i, R.i + 1).map((c) => c.low));
      const neck = (v1 + v2) / 2;
      out.push({ id: 'hs_top', g: 'figura', i0: L.i, i1: R.i, dir: 'bear', puntos: [{ i: L.i, p: L.p }, { i: C.i, p: C.p }, { i: R.i, p: R.p }], linea: neck, objetivo: neck - (C.p - neck) });
    }
  }
  const l3 = ult(ls, 7);
  for (let a = 0; a + 2 < l3.length; a++) {
    const L = l3[a], C = l3[a + 1], R = l3[a + 2];
    if (C.p < L.p && C.p < R.p && cerca(L.p, R.p, 0.04) && R.i - L.i >= 8 && R.i - L.i <= 80) {
      const p1 = Math.max(...v.slice(L.i, C.i + 1).map((c) => c.high)), p2 = Math.max(...v.slice(C.i, R.i + 1).map((c) => c.high));
      const neck = (p1 + p2) / 2;
      out.push({ id: 'hs_bottom', g: 'figura', i0: L.i, i1: R.i, dir: 'bull', puntos: [{ i: L.i, p: L.p }, { i: C.i, p: C.p }, { i: R.i, p: R.p }], linea: neck, objetivo: neck + (neck - C.p) });
    }
  }

  // Triángulos / cuñas / rectángulo sobre la ventana reciente de pivotes
  const H = ult(hs, 3), L = ult(ls, 3);
  if (H.length >= 2 && L.length >= 2) {
    const h1 = H[H.length - 2], h2 = H[H.length - 1], l1 = L[L.length - 2], l2 = L[L.length - 1];
    const i0 = Math.min(h1.i, l1.i), i1 = Math.max(h2.i, l2.i);
    if (i1 - i0 >= 10 && i1 - i0 <= 90 && i1 >= desde - 10) {
      const pendH = (h2.p - h1.p) / Math.max(1, h2.i - h1.i), pendL = (l2.p - l1.p) / Math.max(1, l2.i - l1.i);
      const ancho = (h1.p - l1.p) || 1e-9, planoH = Math.abs(h2.p - h1.p) / ((h1.p + h2.p) / 2) < 0.01, planoL = Math.abs(l2.p - l1.p) / ((l1.p + l2.p) / 2) < 0.01;
      const geo = (id, dir, obj) => ({ id, g: 'figura', i0, i1, dir, puntos: [{ i: h1.i, p: h1.p }, { i: h2.i, p: h2.p }, { i: l1.i, p: l1.p }, { i: l2.i, p: l2.p }], lineaSup: [h1, h2], lineaInf: [l1, l2], objetivo: obj });
      const altura = (h1.p + h2.p) / 2 - (l1.p + l2.p) / 2;
      if (planoH && pendL > 0) out.push(geo('tri_asc', 'bull', h2.p + altura));
      else if (planoL && pendH < 0) out.push(geo('tri_desc', 'bear', l2.p - altura));
      else if (pendH < 0 && pendL > 0) out.push(geo('tri_sym', 'bilateral', null));
      else if (pendH > 0 && pendL > 0 && pendH < pendL) out.push(geo('wedge_rising', 'bear', l2.p - altura));
      else if (pendH < 0 && pendL < 0 && pendL < pendH) out.push(geo('wedge_falling', 'bull', h2.p + altura));
      else if (planoH && planoL) out.push(geo('rectangle', 'bilateral', null));
    }
  }
  return out;
}

/* Sesgo final: prior ajustado por tendencia jerárquica. Devuelve {prob, dir, sesgoTxt}. */
export function sesgo(pat, tnd) {
  const meta = POR_ID[pat.id] || {}; let prob = PRIOR[pat.id] || 55; let dir = pat.dir;
  if (meta.tipo === 'continuacion') { if ((dir === 'bull' && tnd > 0) || (dir === 'bear' && tnd < 0)) prob += 8; else prob -= 10; }
  else if (meta.tipo === 'reversion') { if ((dir === 'bull' && tnd < 0) || (dir === 'bear' && tnd > 0)) prob += 7; else prob -= 6; }
  else if (meta.tipo === 'bilateral') { dir = tnd > 0 ? 'bull' : tnd < 0 ? 'bear' : 'neutral'; prob = tnd === 0 ? 50 : 58; }
  prob = Math.max(35, Math.min(90, Math.round(prob)));
  return { prob, dir };
}

/* API principal: detecta todo. `soloVelas`/`soloFiguras` o filtro por ids. */
export function detectar(v, opc = {}) {
  if (!v || v.length < 5) return [];
  const desde = Math.max(2, (opc.desde | 0));
  let pats = [];
  if (!opc.soloFiguras) pats = pats.concat(velasDetectar(v, desde));
  if (!opc.soloVelas) pats = pats.concat(figurasDetectar(v, desde));
  if (opc.activos && opc.activos.size) pats = pats.filter((p) => opc.activos.has(p.id));
  // sesgo + objetivo por tendencia del punto de cierre del patrón
  pats.forEach((p) => { const s = sesgo(p, tendencia(v, p.i1)); p.prob = s.prob; p.dirFinal = s.dir; });
  // de-dup por (id, i1) y orden cronológico
  const vistos = new Set();
  pats = pats.filter((p) => { const k = p.id + '|' + p.i1; if (vistos.has(k)) return false; vistos.add(k); return true; }).sort((a, b) => a.i1 - b.i1);
  return pats;
}
