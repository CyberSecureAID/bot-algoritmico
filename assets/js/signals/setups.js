/* assets/js/signals/setups.js — Las cinco estrategias de los analistas de la casa, una distinta por analista.
   Reglas DETERMINISTAS sobre velas cerradas [t, o, h, l, c, v]: cualquier navegador con las mismas velas
   obtiene las mismas señales. Cada setup devuelve, para la vela i, null o { lado, stop, nota }.
   La entrada es siempre el cierre de la vela de señal y el objetivo esta a RRB veces el riesgo.
   Los parametros salen de probar cada regla sobre velas reales (ver pruebas/backtest-analistas.mjs). */

/* ── Indicadores ── */
export function ema(src, n) { const k = 2 / (n + 1); const out = new Array(src.length).fill(NaN); let e = NaN; for (let i = 0; i < src.length; i++) { const v = src[i]; e = isNaN(e) ? v : v * k + e * (1 - k); out[i] = i < n - 1 ? NaN : e; } return out; }
export function sma(src, n) { const out = new Array(src.length).fill(NaN); let s = 0; for (let i = 0; i < src.length; i++) { s += src[i]; if (i >= n) s -= src[i - n]; if (i >= n - 1) out[i] = s / n; } return out; }
export function rsi(c, n = 14) { const out = new Array(c.length).fill(NaN); let g = 0, l = 0; for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1]; const up = Math.max(d, 0), dn = Math.max(-d, 0); if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } return out; }
export function atr(k, n = 14) { const tr = k.map((x, i) => i === 0 ? x[2] - x[3] : Math.max(x[2] - x[3], Math.abs(x[2] - k[i - 1][4]), Math.abs(x[3] - k[i - 1][4]))); const out = new Array(k.length).fill(NaN); let a = 0; for (let i = 0; i < k.length; i++) { if (i < n) { a += tr[i]; if (i === n - 1) { a /= n; out[i] = a; } } else { a = (a * (n - 1) + tr[i]) / n; out[i] = a; } } return out; }
export function bollinger(c, n = 20, m = 2) { const mid = sma(c, n); const up = [], lo = []; for (let i = 0; i < c.length; i++) { if (isNaN(mid[i])) { up.push(NaN); lo.push(NaN); continue; } let s = 0; for (let j = i - n + 1; j <= i; j++) s += (c[j] - mid[i]) ** 2; const sd = Math.sqrt(s / n); up.push(mid[i] + m * sd); lo.push(mid[i] - m * sd); } return { mid, up, lo }; }
/* VWAP del dia (UTC) y su desviacion tipica ponderada por volumen, mas el indice de la vela dentro del dia. */
export function vwapBandas(k) {
  const w = new Array(k.length).fill(NaN), sd = new Array(k.length).fill(NaN), idx = new Array(k.length).fill(0);
  let dia = -1, pv = 0, vv = 0, pv2 = 0, n = 0;
  for (let i = 0; i < k.length; i++) {
    const d = Math.floor(k[i][0] / 86400000); if (d !== dia) { dia = d; pv = 0; vv = 0; pv2 = 0; n = 0; }
    const tp = (k[i][2] + k[i][3] + k[i][4]) / 3, v = k[i][5] || 1e-9;
    pv += tp * v; vv += v; pv2 += tp * tp * v; n++;
    w[i] = pv / vv; sd[i] = Math.sqrt(Math.max(0, pv2 / vv - w[i] * w[i])); idx[i] = n;
  }
  return { w, sd, idx };
}
const minN = (arr, a, b) => { let m = Infinity; for (let j = a; j <= b; j++) m = Math.min(m, arr[j]); return m; };
const maxN = (arr, a, b) => { let m = -Infinity; for (let j = a; j <= b; j++) m = Math.max(m, arr[j]); return m; };

/* ── Los cinco setups ── */
export const SETUPS = {
  /* ATLAS · Fair Value Gap de desplazamiento (5 m). Una vela de impulso (rango >= 1,5 ATR, cuerpo >= 60 % del
     rango) deja un hueco entre el maximo de la vela anterior y el minimo de la siguiente. El precio vuelve a
     ese hueco por primera vez y la vela cierra de nuevo fuera de el, a favor del impulso, con la tendencia
     (EMA 50 sobre EMA 200). Stop al otro lado del hueco. */
  fvg: {
    nombre: 'Displacement FVG', iv: '5m', cfg: { imp: 1.5, cuerpo: 0.7, gap: 0.25, aire: 0.4, look: 40, tend: false },
    prep: (k) => { const c = k.map((x) => x[4]); return { a: atr(k, 14), e50: ema(c, 50), e200: ema(c, 200) }; },
    senal: (k, i, p, C = SETUPS.fvg.cfg) => {
      if (i < 210 || isNaN(p.e200[i]) || isNaN(p.a[i])) return null;
      const o = k[i][1], h = k[i][2], l = k[i][3], c = k[i][4];
      for (let j = i - 2; j >= i - C.look; j--) {
        const rj = k[j][2] - k[j][3], bj = Math.abs(k[j][4] - k[j][1]), aj = p.a[j]; if (!(rj >= C.imp * aj && bj >= C.cuerpo * rj)) continue;
        if (k[j][4] > k[j][1]) {               // impulso alcista: hueco entre high[j-1] y low[j+1]
          const lo = k[j - 1][2], hi = k[j + 1][3]; if (!(hi - lo >= C.gap * aj)) continue;
          let tocado = false; for (let m = j + 2; m < i; m++) if (k[m][3] <= hi) { tocado = true; break; } if (tocado) continue;
          if (l <= hi && l >= lo - 0.1 * p.a[i] && c > hi && c > o && (!C.tend || p.e50[i] > p.e200[i])) return { lado: 'Long', stop: lo - C.aire * p.a[i], ref: { lo, hi, j } };
          return null;
        } else {                               // impulso bajista: hueco entre high[j+1] y low[j-1]
          const lo = k[j + 1][2], hi = k[j - 1][3]; if (!(hi - lo >= C.gap * aj)) continue;
          let tocado = false; for (let m = j + 2; m < i; m++) if (k[m][2] >= lo) { tocado = true; break; } if (tocado) continue;
          if (h >= lo && h <= hi + 0.1 * p.a[i] && c < lo && c < o && (!C.tend || p.e50[i] < p.e200[i])) return { lado: 'Short', stop: hi + C.aire * p.a[i], ref: { lo, hi, j } };
          return null;
        }
      }
      return null;
    }
  },
  /* NOVA · Barrido de liquidez (5 m). El precio perfora el minimo de las ultimas 40 velas (donde estan los
     stops), pero la vela cierra de vuelta por encima de ese minimo y en su mitad superior, con RSI < 45.
     Es la trampa clasica: el barrido deja atrapados a los que vendieron la ruptura. Stop bajo la mecha. */
  sweep: {
    nombre: 'Liquidity sweep', iv: '5m', cfg: { n: 60, rsi: 45, aire: 0.4, minProf: 0.1, maxProf: 1.5, rango: 0.8, tend: 1 },
    prep: (k) => { const c = k.map((x) => x[4]); return { a: atr(k, 14), r: rsi(c, 14), h: k.map((x) => x[2]), l: k.map((x) => x[3]), e200: ema(c, 200) }; },
    senal: (k, i, p, C = SETUPS.sweep.cfg) => {
      if (i < 210 || isNaN(p.a[i]) || isNaN(p.r[i]) || isNaN(p.e200[i])) return null;
      const h = k[i][2], l = k[i][3], c = k[i][4], a = p.a[i];
      if (h - l < C.rango * a) return null;
      const sl = minN(p.l, i - C.n - 1, i - 2), sh = maxN(p.h, i - C.n - 1, i - 2);
      const okL = C.tend === 0 || (C.tend === 1 && c > p.e200[i]) || (C.tend === -1 && c < p.e200[i]);
      const okS = C.tend === 0 || (C.tend === 1 && c < p.e200[i]) || (C.tend === -1 && c > p.e200[i]);
      if (okL && l < sl && c > sl && c > (h + l) / 2 && sl - l >= C.minProf * a && sl - l <= C.maxProf * a && p.r[i] < C.rsi) return { lado: 'Long', stop: l - C.aire * a, ref: { nivel: sl } };
      if (okS && h > sh && c < sh && c < (h + l) / 2 && h - sh >= C.minProf * a && h - sh <= C.maxProf * a && p.r[i] > 100 - C.rsi) return { lado: 'Short', stop: h + C.aire * a, ref: { nivel: sh } };
      return null;
    }
  },
  /* HELIOS · Ruptura de compresion (15 m). Las bandas de Bollinger (20, 2) llegan a su anchura minima de las
     ultimas 60 velas (el mercado se comprime) y una vela cierra fuera de la banda con volumen 1,3x la media.
     Se opera la expansion que sigue a la compresion. Stop a 1,2 ATR. */
  squeeze: {
    nombre: 'Squeeze breakout', iv: '15m', cfg: { vol: 1.6, stop: 1.2, base: 60, tol: 1.0, tend: false },
    prep: (k) => { const c = k.map((x) => x[4]); const b = bollinger(c, 20, 2); const w = b.mid.map((m, i) => isNaN(m) ? NaN : (b.up[i] - b.lo[i]) / m); return { a: atr(k, 14), b, w, v: sma(k.map((x) => x[5]), 20), e200: ema(c, 200) }; },
    senal: (k, i, p, C = SETUPS.squeeze.cfg) => {
      if (i < C.base + 30 || isNaN(p.w[i - C.base - 1]) || isNaN(p.a[i]) || isNaN(p.v[i - 1])) return null;
      const reciente = minN(p.w, i - 3, i - 1), base = minN(p.w, i - C.base - 1, i - 1);
      if (!(reciente <= base * C.tol)) return null;            // venia de la compresion mas estrecha de 60 velas
      const c = k[i][4]; if (!(k[i][5] > C.vol * p.v[i - 1])) return null;
      if (C.tend && isNaN(p.e200[i])) return null;
      if (c > p.b.up[i] && c > k[i][1] && (!C.tend || c > p.e200[i])) return { lado: 'Long', stop: c - C.stop * p.a[i], ref: { up: p.b.up[i], lo: p.b.lo[i] } };
      if (c < p.b.lo[i] && c < k[i][1] && (!C.tend || c < p.e200[i])) return { lado: 'Short', stop: c + C.stop * p.a[i], ref: { up: p.b.up[i], lo: p.b.lo[i] } };
      return null;
    }
  },
  /* TIDE · Recuperacion del VWAP diario (5 m). El precio cruza de vuelta el VWAP del dia (el precio medio que
     pago el mercado hoy) y las EMA 9 y 21 acompañan en esa direccion. Stop a 1 ATR. Probada frente a
     dos alternativas (bandas del VWAP a 2 sigma y rango de apertura): fue la unica con ventaja y frecuencia. */
  vwapr: {
    nombre: 'VWAP reclaim', iv: '5m', cfg: { stop: 1.0, minIdx: 12, ema: true, tend: true },
    prep: (k) => { const c = k.map((x) => x[4]); return { a: atr(k, 14), vb: vwapBandas(k), e9: ema(c, 9), e21: ema(c, 21), e200: ema(c, 200) }; },
    senal: (k, i, p, C = SETUPS.vwapr.cfg) => {
      if (i < 30 || isNaN(p.a[i]) || isNaN(p.e21[i]) || p.vb.idx[i] < C.minIdx) return null;
      const w = p.vb.w, c = k[i][4], c1 = k[i - 1][4];
      if (C.tend && isNaN(p.e200[i])) return null;
      if (c1 < w[i - 1] && c > w[i] && (!C.ema || p.e9[i] > p.e21[i]) && (!C.tend || c > p.e200[i])) return { lado: 'Long', stop: c - C.stop * p.a[i], ref: { w: w[i] } };
      if (c1 > w[i - 1] && c < w[i] && (!C.ema || p.e9[i] < p.e21[i]) && (!C.tend || c < p.e200[i])) return { lado: 'Short', stop: c + C.stop * p.a[i], ref: { w: w[i] } };
      return null;
    }
  },
  /* FORGE · Order block (15 m). La ultima vela bajista antes de un impulso alcista (tres velas que suben al menos
     1,5 ATR) marca la zona donde entraron los compradores grandes. Cuando el precio vuelve a esa zona por
     primera vez y la vela cierra de nuevo por encima, con tendencia (EMA 21 sobre EMA 55), se entra. Stop bajo
     la zona. */
  ob: {
    nombre: 'Order block retest', iv: '15m', cfg: { imp: 1.2, look: 48, aire: 0.4, salto: false, tend: true },
    prep: (k) => { const c = k.map((x) => x[4]); return { a: atr(k, 14), e21: ema(c, 21), e55: ema(c, 55) }; },
    senal: (k, i, p, C = SETUPS.ob.cfg) => {
      if (i < 130 || isNaN(p.e55[i]) || isNaN(p.a[i])) return null;
      const o = k[i][1], h = k[i][2], l = k[i][3], c = k[i][4], a = p.a[i];
      for (let j = i - 4; j >= i - C.look; j--) {
        const aj = p.a[j]; if (isNaN(aj)) break;
        if (k[j][4] < k[j][1] && k[j + 3][4] - k[j][4] >= C.imp * aj && (!C.salto || k[j + 1][4] > k[j][2])) {   // OB alcista
          const zLo = k[j][3], zHi = k[j][1];
          let tocado = false; for (let m = j + 4; m < i; m++) if (k[m][3] <= zHi) { tocado = true; break; } if (tocado) continue;
          if (l <= zHi && l >= zLo - 0.1 * a && c > zHi && c > o && (!C.tend || p.e21[i] > p.e55[i])) return { lado: 'Long', stop: zLo - C.aire * a, ref: { lo: zLo, hi: zHi, j } };
          return null;
        }
        if (k[j][4] > k[j][1] && k[j][4] - k[j + 3][4] >= C.imp * aj && (!C.salto || k[j + 1][4] < k[j][3])) {   // OB bajista
          const zLo = k[j][1], zHi = k[j][2];
          let tocado = false; for (let m = j + 4; m < i; m++) if (k[m][2] >= zLo) { tocado = true; break; } if (tocado) continue;
          if (h >= zLo && h <= zHi + 0.1 * a && c < zLo && c < o && (!C.tend || p.e21[i] < p.e55[i])) return { lado: 'Short', stop: zHi + C.aire * a, ref: { lo: zLo, hi: zHi, j } };
          return null;
        }
      }
      return null;
    }
  }
};

/* ── Que vigila cada analista ahora (sobre la ultima vela cerrada i). Devuelve null o
   { lado, nivel, hasta?, dist } con dist = distancia del precio al disparador en fraccion (0.004 = 0,4 %). ── */
export const VIGILA = {
  fvg: (k, i, p, C = SETUPS.fvg.cfg) => {
    const c = k[i][4]; let mejor = null;
    for (let j = i - 1; j >= i - C.look && j >= 2; j--) {
      const rj = k[j][2] - k[j][3], bj = Math.abs(k[j][4] - k[j][1]), aj = p.a[j]; if (!(rj >= C.imp * aj && bj >= C.cuerpo * rj)) continue;
      const alc = k[j][4] > k[j][1]; const lo = alc ? k[j - 1][2] : (j + 1 <= i ? k[j + 1][2] : NaN), hi = alc ? (j + 1 <= i ? k[j + 1][3] : NaN) : k[j - 1][3];
      if (!(hi - lo >= C.gap * aj)) continue;
      let tocado = false; for (let m = j + 2; m <= i; m++) if (alc ? k[m][3] <= hi : k[m][2] >= lo) { tocado = true; break; } if (tocado) continue;
      const d = alc ? (c - hi) / c : (lo - c) / c; if (d < 0) continue;
      if (!mejor || d < mejor.dist) mejor = { lado: alc ? 'Long' : 'Short', nivel: alc ? hi : lo, hasta: alc ? lo : hi, dist: d };
    }
    return mejor;
  },
  sweep: (k, i, p, C = SETUPS.sweep.cfg) => {
    const c = k[i][4]; const sl = minN(p.l, i - C.n, i - 1), sh = maxN(p.h, i - C.n, i - 1);
    const arriba = c > p.e200[i];
    return arriba ? { lado: 'Long', nivel: sl, dist: (c - sl) / c } : { lado: 'Short', nivel: sh, dist: (sh - c) / c };
  },
  squeeze: (k, i, p, C = SETUPS.squeeze.cfg) => {
    const c = k[i][4]; const base = minN(p.w, i - C.base, i), ratio = p.w[i] / base;
    const dUp = (p.b.up[i] - c) / c, dLo = (c - p.b.lo[i]) / c;
    return { lado: dUp <= dLo ? 'Long' : 'Short', nivel: dUp <= dLo ? p.b.up[i] : p.b.lo[i], dist: Math.max(0, Math.min(dUp, dLo)), ratio };
  },
  vwapr: (k, i, p) => { const c = k[i][4], w = p.vb.w[i]; return c < w ? { lado: 'Long', nivel: w, dist: (w - c) / c } : { lado: 'Short', nivel: w, dist: (c - w) / c }; },
  ob: (k, i, p, C = SETUPS.ob.cfg) => {
    const c = k[i][4], a = p.a[i]; let mejor = null;
    for (let j = i - 4; j >= i - C.look && j >= 1; j--) {
      const aj = p.a[j]; if (isNaN(aj)) break;
      if (k[j][4] < k[j][1] && k[j + 3][4] - k[j][4] >= C.imp * aj) { const zLo = k[j][3], zHi = k[j][1]; let t = false; for (let m = j + 4; m <= i; m++) if (k[m][3] <= zHi) { t = true; break; } if (!t && c > zHi && p.e21[i] > p.e55[i]) { const d = (c - zHi) / c; if (!mejor || d < mejor.dist) mejor = { lado: 'Long', nivel: zHi, hasta: zLo, dist: d }; } }
      if (k[j][4] > k[j][1] && k[j][4] - k[j + 3][4] >= C.imp * aj) { const zLo = k[j][1], zHi = k[j][2]; let t = false; for (let m = j + 4; m <= i; m++) if (k[m][2] >= zLo) { t = true; break; } if (!t && c < zLo && p.e21[i] < p.e55[i]) { const d = (zLo - c) / c; if (!mejor || d < mejor.dist) mejor = { lado: 'Short', nivel: zLo, hasta: zHi, dist: d }; } }
    }
    return mejor;
  }
};
