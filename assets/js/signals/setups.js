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

/* ── Los cinco setups. Cada uno devuelve, para la vela i (cerrada), null o { lado, entrada, stop, ref }.
   `entrada` es el NIVEL donde se publica la orden (limite): la señal sale cuando aparece el setup y espera ahi. ── */
export const SETUPS = {
  /* ATLAS · Fair Value Gap de desplazamiento (5 m). Una vela de impulso (rango >= 1,5 ATR, cuerpo >= 70 %) deja un hueco
     entre el maximo de la vela anterior y el minimo de la siguiente. En cuanto el hueco queda formado (cierra la vela
     siguiente), se publica: entrada en el borde cercano del hueco, stop al otro lado. El precio suele volver a rellenarlo. */
  fvg: {
    nombre: 'Displacement FVG', iv: '5m', porLado: true, cfg: { imp: 1.5, cuerpo: 0.7, gap: 0.4, aire: 0.3 },   // aire 0,3: stop justo tras el borde lejano (decision de producto 26 dic; 0,8 daba 52 % y 0,3 da 50 %, con mas canceladas)
    /* VALIDACION LARGA (26 dic 2026, Binance data.binance.vision): 12 monedas, 5 m, mayo a noviembre 2026, 9.723 huecos.
       Resultado honesto: NINGUNA variante del hueco de desplazamiento tiene ventaja a 1:1,5 en 7 meses.
       - Confirmacion (vela que toca el hueco y cierra fuera, lo que esta en produccion): 39,3 % = equilibrio (-0,02R).
       - Entrada en espera en el borde: 38,5 a 39,0 %. En el 50 % del hueco: 36,4 a 38,8 %. RR de 1 a 3: siempre en el
         equilibrio. Filtro EMA 200, tendencia 1h, barrido previo, sesion, hueco >= 0,8 ATR, impulso 2,5 ATR: sin cambio.
       - Los 50-54 % de las pruebas de 17 dias eran suerte de muestra (10 monedas, ~190 señales).
       Se deja la confirmacion porque es la variante que no pierde; la pagina de estrategia dice estos numeros.
       Script: pruebas/laboratorio-fvg.mjs (con los datos en /tmp/sigL). */
    prep: (k) => ({ a: atr(k, 14) }),
    senal: (k, i, p, C = SETUPS.fvg.cfg) => {
      const j = i - 1; if (j < 20 || isNaN(p.a[j])) return null;                       // la vela j es el impulso; i cierra el hueco
      const rj = k[j][2] - k[j][3], bj = Math.abs(k[j][4] - k[j][1]), aj = p.a[j]; if (!(rj >= C.imp * aj && bj >= C.cuerpo * rj)) return null;
      if (k[j][4] > k[j][1]) {
        const lo = k[j - 1][2], hi = k[i][3]; if (!(hi - lo >= C.gap * aj)) return null;
        return { lado: 'Long', modo: 'confirm', zona: { lo, hi }, stop: lo - C.aire * aj, ref: { lo, hi, j } };
      }
      const lo = k[i][2], hi = k[j - 1][3]; if (!(hi - lo >= C.gap * aj)) return null;
      return { lado: 'Short', modo: 'confirm', zona: { lo, hi }, stop: hi + C.aire * aj, ref: { lo, hi, j } };
    }
  },
  /* NOVA · Barrido de liquidez (5 m). El precio perfora el minimo de 60 velas (los stops) pero la vela cierra de vuelta
     por encima, en su mitad superior, con RSI < 45 y precio sobre la EMA 200. Se publica al cerrar esa vela con la
     entrada en el nivel barrido (el precio suele volver a probarlo) y el stop bajo la mecha. */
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
      if (okL && l < sl && c > sl && c > (h + l) / 2 && sl - l >= C.minProf * a && sl - l <= C.maxProf * a && p.r[i] < C.rsi) return { lado: 'Long', entrada: sl, stop: l - C.aire * a, ref: { nivel: sl } };
      if (okS && h > sh && c < sh && c < (h + l) / 2 && h - sh >= C.minProf * a && h - sh <= C.maxProf * a && p.r[i] > 100 - C.rsi) return { lado: 'Short', entrada: sh, stop: h + C.aire * a, ref: { nivel: sh } };
      return null;
    }
  },
  /* HELIOS · Ruptura de compresion (15 m). Bandas de Bollinger (20, 2) en su anchura minima de 60 velas y una vela que
     cierra fuera con volumen 1,6x. Se PUBLICA al cerrar esa vela con la zona de entrada entre la banda rota y el cierre
     (el retest de la ruptura) y el stop a 0,8 ATR bajo la banda; se activa con la primera vela que vuelve a la zona y
     cierra de nuevo fuera. */
  squeeze: {
    nombre: 'Squeeze breakout', iv: '15m', cfg: { vol: 1.6, stop: 0.8, base: 60, tol: 1.0, modo: 'confirm', stopMid: false, tend: true },
    prep: (k) => { const c = k.map((x) => x[4]); const b = bollinger(c, 20, 2); const w = b.mid.map((m, i) => isNaN(m) ? NaN : (b.up[i] - b.lo[i]) / m); return { a: atr(k, 14), b, w, v: sma(k.map((x) => x[5]), 20), e200: ema(c, 200) }; },
    senal: (k, i, p, C = SETUPS.squeeze.cfg) => {
      if (i < C.base + 30 || isNaN(p.w[i - C.base - 1]) || isNaN(p.a[i]) || isNaN(p.v[i - 1])) return null;
      const reciente = minN(p.w, i - 3, i - 1), base = minN(p.w, i - C.base - 1, i - 1);
      if (!(reciente <= base * C.tol)) return null;
      const c = k[i][4]; if (!(k[i][5] > C.vol * p.v[i - 1])) return null;
      // Solo a favor de la EMA 200: no se rompe en corto una zona que sostiene una tendencia alcista, ni al reves
      // (backtest 25 dic: 51 % -> 54 %, 0,26R -> 0,35R, con menos señales).
      const arriba = isNaN(p.e200[i]) ? null : c > p.e200[i];
      if (c > p.b.up[i] && c > k[i][1] && (!C.tend || arriba !== false)) {
        if (C.modo === 'confirm') return { lado: 'Long', modo: 'confirm', zona: { lo: p.b.up[i], hi: c }, stop: p.b.up[i] - C.stop * p.a[i], ref: { up: p.b.up[i], lo: p.b.lo[i] } };
        const e = C.modo === 'limit' ? p.b.up[i] : c; return { lado: 'Long', modo: C.modo, entrada: e, stop: C.stopMid ? Math.min(p.b.mid[i], e - 0.5 * p.a[i]) : e - C.stop * p.a[i], ref: { up: p.b.up[i], lo: p.b.lo[i] } };
      }
      if (c < p.b.lo[i] && c < k[i][1] && (!C.tend || arriba !== true)) {
        if (C.modo === 'confirm') return { lado: 'Short', modo: 'confirm', zona: { lo: c, hi: p.b.lo[i] }, stop: p.b.lo[i] + C.stop * p.a[i], ref: { up: p.b.up[i], lo: p.b.lo[i] } };
        const e = C.modo === 'limit' ? p.b.lo[i] : c; return { lado: 'Short', modo: C.modo, entrada: e, stop: C.stopMid ? Math.max(p.b.mid[i], e + 0.5 * p.a[i]) : e + C.stop * p.a[i], ref: { up: p.b.up[i], lo: p.b.lo[i] } };
      }
      return null;
    }
  },
  /* TIDE · Recuperacion del VWAP diario (5 m). El precio cruza de vuelta el VWAP del dia con la EMA 9 sobre la 21 y
     el precio sobre la EMA 200. Se PUBLICA al cerrar esa vela con la entrada esperando en el propio VWAP (el retest)
     y el stop a 2 ATR. */
  vwapr: {
    nombre: 'VWAP reclaim', iv: '5m', cfg: { stop: 2.0, minIdx: 12, ema: true, tend: true, modo: 'limit', minDist: 0 },
    prep: (k) => { const c = k.map((x) => x[4]); return { a: atr(k, 14), vb: vwapBandas(k), e9: ema(c, 9), e21: ema(c, 21), e200: ema(c, 200) }; },
    senal: (k, i, p, C = SETUPS.vwapr.cfg) => {
      if (i < 30 || isNaN(p.a[i]) || isNaN(p.e21[i]) || p.vb.idx[i] < C.minIdx) return null;
      if (C.tend && isNaN(p.e200[i])) return null;
      const w = p.vb.w, c = k[i][4], c1 = k[i - 1][4];
      if (Math.abs(c - w[i]) < C.minDist * p.a[i]) return null;
      if (c1 < w[i - 1] && c > w[i] && (!C.ema || p.e9[i] > p.e21[i]) && (!C.tend || c > p.e200[i])) { const e = C.modo === 'limit' ? w[i] : c; return { lado: 'Long', modo: C.modo, entrada: e, stop: e - C.stop * p.a[i], ref: { w: w[i] } }; }
      if (c1 > w[i - 1] && c < w[i] && (!C.ema || p.e9[i] < p.e21[i]) && (!C.tend || c < p.e200[i])) { const e = C.modo === 'limit' ? w[i] : c; return { lado: 'Short', modo: C.modo, entrada: e, stop: e + C.stop * p.a[i], ref: { w: w[i] } }; }
      return null;
    }
  },
  /* FORGE · Order block (15 m). La ultima vela bajista antes de un impulso alcista de 1,5 ATR en tres velas marca la zona
     donde entraron los compradores grandes. En cuanto el impulso se completa, con tendencia (EMA 21 sobre EMA 55) y con
     el bloque a menos de 2,5 ATR del precio, se PUBLICA la señal: zona de entrada en el bloque, stop debajo. Se activa con
     la primera vela que toca el bloque y cierra de nuevo por encima. Si el precio no vuelve en 6 horas, se retira. */
  ob: {
    nombre: 'Order block retest', iv: '15m', cfg: { imp: 1.5, aire: 0.4, tend: true, maxDist: 2.5 },
    prep: (k) => { const c = k.map((x) => x[4]); return { a: atr(k, 14), e21: ema(c, 21), e55: ema(c, 55) }; },
    senal: (k, i, p, C = SETUPS.ob.cfg) => {
      const j = i - 3; if (j < 60 || isNaN(p.e55[i]) || isNaN(p.a[j])) return null;
      const aj = p.a[j], a = p.a[i], c = k[i][4];
      if (k[j][4] < k[j][1] && k[i][4] - k[j][4] >= C.imp * aj && (!C.tend || p.e21[i] > p.e55[i])) {
        const zLo = k[j][3], zHi = k[j][1];
        for (let m = j + 1; m <= i; m++) if (k[m][4] <= zHi) return null;
        if (c - zHi > C.maxDist * a) return null;
        return { lado: 'Long', modo: 'confirm', zona: { lo: zLo, hi: zHi }, stop: zLo - C.aire * a, ref: { lo: zLo, hi: zHi, j } };
      }
      if (k[j][4] > k[j][1] && k[j][4] - k[i][4] >= C.imp * aj && (!C.tend || p.e21[i] < p.e55[i])) {
        const zLo = k[j][1], zHi = k[j][2];
        for (let m = j + 1; m <= i; m++) if (k[m][4] >= zLo) return null;
        if (zLo - c > C.maxDist * a) return null;
        return { lado: 'Short', modo: 'confirm', zona: { lo: zLo, hi: zHi }, stop: zHi + C.aire * a, ref: { lo: zLo, hi: zHi, j } };
      }
      return null;
    }
  }
};

/* ── Que vigila cada analista ahora (sobre la ultima vela cerrada i). Devuelve null o
   { lado, nivel, hasta?, dist } con dist = distancia del precio al disparador en fraccion (0.004 = 0,4 %). ── */
/* Huecos de desplazamiento VIVOS hasta la vela i (cerrada): nacidos de una vela de impulso (misma regla que la señal),
   sin mitigar (ninguna vela ha cerrado dentro ni mas alla del borde cercano). Para dibujar el contexto; la señal solo
   se publica con el hueco recien formado (publicar los viejos probo peor). */
export function huecosVivos(k, i, p, C = SETUPS.fvg.cfg, look = 300) {
  const out = []; const desde = Math.max(1, i - look);
  for (let j = desde; j <= i - 1; j++) {
    const aj = p.a[j]; if (!aj || isNaN(aj)) continue; const rj = k[j][2] - k[j][3], bj = Math.abs(k[j][4] - k[j][1]); if (!(rj >= C.imp * aj && bj >= C.cuerpo * rj)) continue;
    if (k[j][4] > k[j][1]) { const lo = k[j - 1][2], hi = k[j + 1][3]; if (!(hi - lo >= C.gap * aj)) continue; let roto = false, toques = 0; for (let q = j + 2; q <= i; q++) { if (k[q][4] < lo) { roto = true; break; } if (k[q][3] <= hi) toques++; } if (!roto) out.push({ lado: 'Long', lo, hi, j, toques }); }   // mitigado solo si una vela CIERRA mas alla del borde lejano (lo atraviesa entero); mecha o cierre dentro no lo anulan
    else { const lo = k[j + 1][2], hi = k[j - 1][3]; if (!(hi - lo >= C.gap * aj)) continue; let roto = false, toques = 0; for (let q = j + 2; q <= i; q++) { if (k[q][4] > hi) { roto = true; break; } if (k[q][2] >= lo) toques++; } if (!roto) out.push({ lado: 'Short', lo, hi, j, toques }); }
  }
  return out;
}

export const VIGILA = {
  fvg: (k, i, p, C = SETUPS.fvg.cfg) => {
    const c = k[i][4]; let mejor = null;
    // (bug corregido 26 dic: C.look no existia en la cfg del fvg y el bucle nunca corria: la mesa decia siempre 'sin setup')
    const look = C.look || 300;
    for (let j = i - 1; j >= i - look && j >= 2; j--) {
      const rj = k[j][2] - k[j][3], bj = Math.abs(k[j][4] - k[j][1]), aj = p.a[j]; if (!(rj >= C.imp * aj && bj >= C.cuerpo * rj)) continue;
      const alc = k[j][4] > k[j][1]; const lo = alc ? k[j - 1][2] : (j + 1 <= i ? k[j + 1][2] : NaN), hi = alc ? (j + 1 <= i ? k[j + 1][3] : NaN) : k[j - 1][3];
      if (!(hi - lo >= C.gap * aj)) continue;
      let tocado = false; for (let m = j + 2; m <= i; m++) if (alc ? k[m][3] <= hi : k[m][2] >= lo) { tocado = true; break; } if (tocado) continue;
      const d = alc ? (c - hi) / c : (lo - c) / c; if (d < 0) continue;
      if (!mejor || d < mejor.dist) mejor = { lado: alc ? 'Long' : 'Short', nivel: alc ? hi : lo, hasta: alc ? lo : hi, dist: d, j };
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
    // Con el filtro de tendencia, el lado vigilado es el de la EMA 200 (la unica ruptura que publicaria).
    const up = C.tend && p.e200 && !isNaN(p.e200[i]) ? c > p.e200[i] : dUp <= dLo;
    return { lado: up ? 'Long' : 'Short', nivel: up ? p.b.up[i] : p.b.lo[i], dist: Math.max(0, up ? dUp : dLo), ratio };
  },
  vwapr: (k, i, p) => { const c = k[i][4], w = p.vb.w[i]; return c < w ? { lado: 'Long', nivel: w, dist: (w - c) / c } : { lado: 'Short', nivel: w, dist: (c - w) / c }; },
  ob: (k, i, p, C = SETUPS.ob.cfg) => {
    const c = k[i][4], a = p.a[i]; let mejor = null;
    for (let j = i - 4; j >= i - (C.look || 300) && j >= 1; j--) {
      const aj = p.a[j]; if (isNaN(aj)) break;
      if (k[j][4] < k[j][1] && k[j + 3][4] - k[j][4] >= C.imp * aj) { const zLo = k[j][3], zHi = k[j][1]; let t = false; for (let m = j + 4; m <= i; m++) if (k[m][3] <= zHi) { t = true; break; } if (!t && c > zHi && p.e21[i] > p.e55[i]) { const d = (c - zHi) / c; if (!mejor || d < mejor.dist) mejor = { lado: 'Long', nivel: zHi, hasta: zLo, dist: d, j }; } }
      if (k[j][4] > k[j][1] && k[j][4] - k[j + 3][4] >= C.imp * aj) { const zLo = k[j][1], zHi = k[j][2]; let t = false; for (let m = j + 4; m <= i; m++) if (k[m][2] >= zLo) { t = true; break; } if (!t && c < zLo && p.e21[i] < p.e55[i]) { const d = (zLo - c) / c; if (!mejor || d < mejor.dist) mejor = { lado: 'Short', nivel: zLo, hasta: zHi, dist: d, j }; } }
    }
    return mejor;
  }
};
