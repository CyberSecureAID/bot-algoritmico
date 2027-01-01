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
/* Rango medio (alto - bajo) de las ultimas n velas, como lo usa Sweep Reversal para el ancho minimo del hueco. */
export function rangoMedio(k, n = 40) { const out = new Array(k.length).fill(NaN); let s = 0, c = 0; const q = []; for (let i = 0; i < k.length; i++) { const r = k[i][2] - k[i][3]; q.push(r); s += r; if (r > 0) c++; if (q.length > n) { const v = q.shift(); s -= v; if (v > 0) c--; } out[i] = c ? s / c : NaN; } return out; }
const minN = (arr, a, b) => { let m = Infinity; for (let j = a; j <= b; j++) m = Math.min(m, arr[j]); return m; };
const maxN = (arr, a, b) => { let m = -Infinity; for (let j = a; j <= b; j++) m = Math.max(m, arr[j]); return m; };

/* ── Los cinco setups. Cada uno devuelve, para la vela i (cerrada), null o { lado, entrada, stop, ref }.
   `entrada` es el NIVEL donde se publica la orden (limite): la señal sale cuando aparece el setup y espera ahi. ── */
export const SETUPS = {
  /* The Verdict (Argos, ADA): las señales las da el nucleo Smart Trend de la seccion The Verdict; la simulacion vive en
     motor-analistas.js (simularVerdict). Ajustes = los por defecto de la seccion. rr 1:1, cinco entradas por racha. */
  verdict: { nombre: 'The Verdict', iv: '5m', motor: 'verdict', cfg: { corto: 20, largo: 200, filtro: true, rrCerca: 1.5, rrLejos: 1, rrUmbral: 0.01, retStop: 0.001, maxRacha: 5, padStop: 0.0003 }, prep: (k) => ({ a: atr(k, 14) }), senal: () => null },
  // S-Trend 2.0: motor SuperTrend (modules/strendbot/estrategia.js) en 45m, agregando velas de 15m x3. Hold-to-flip.
  strend: { nombre: 'S-Trend 2.0', iv: '15m', motor: 'strend', calienta: 5000, cfg: { tfMs: 2700000, maxDist: 0.06, coste: 0.001, soloMadre: false }, prep: (k) => ({ a: atr(k, 14) }), senal: () => null },
  /* ATLAS · Fair Value Gap de desplazamiento (5 m). Una vela de impulso (rango >= 1,5 ATR, cuerpo >= 70 %) deja un hueco
     entre el maximo de la vela anterior y el minimo de la siguiente. En cuanto el hueco queda formado (cierra la vela
     siguiente), se publica: entrada en el borde cercano del hueco, stop al otro lado. El precio suele volver a rellenarlo. */
  fvg: {
    nombre: 'Fair value gap', iv: '5m', porLado: true, cfg: { ancho: 0.22, velasRango: 40, aire: 0.1, look: 300, maxDist: 0.015, minDist: 0.001 },
    /* REGLA (26 dic 2026, decision del usuario): el MISMO detector de FVG de Sweep Reversal (modules/sweep/estrategia.js,
       detectarFVG): hueco de tres velas, ancho minimo 0,22 veces el rango medio de las ultimas 40 velas, sin exigir vela
       de impulso; mitigado cuando una vela CIERRA mas alla del borde cercano. Señal publicada al formarse, con la entrada
       en espera en el BORDE CERCANO (como la proyeccion Single de Sweep), stop a 0,3 del alto del hueco tras el borde
       lejano, objetivo 1:1,5. Hasta 3 señales vivas por lado y moneda, 1 h entre señales del mismo lado; cada una dice a que distancia esta del precio.
       Validacion de 7 meses (12 monedas, Binance 5 m, 29.070 puntuadas): 38,0 %, -0,05R a 1:1,5 (equilibrio 40 %).
       Solo con huecos anchos (>= 1,0 rango medio): 40,5 %, +0,01R. Variante anterior (impulso 1,5 ATR, confirmacion):
       39,3 %. Es un marco disciplinado y verificable, no una ventaja; la pagina de estrategia lo dice. Detalle en
       pruebas/AUDITORIA-2026-12-26.md. */
    prep: (k) => ({ a: atr(k, 14), r: rangoMedio(k, 40), e50: ema(k.map((x) => x[4]), 50), _pub: new Set() }),
    /* En cada vela se mira el POOL de huecos vivos (los mismos que pinta Sweep Reversal): sin mitigar, sin tocar y a menos
       de C.maxDist del precio. Se publica el mas cercano que aun no se haya publicado, del lado que tenga cupo. Asi un
       hueco de hace 10 horas que sigue intacto tambien sale como señal, igual que se ve en Sweep. */
    senal: (k, i, p, C = SETUPS.fvg.cfg) => {
      if (i < 45) return null; const c = k[i][4]; let vivos = []; try { vivos = huecosVivos(k, i, p, C); } catch (_) { return null; }
      // Solo A FAVOR de la tendencia (26 dic): EMA 50 subiendo en las ultimas 40 velas -> solo largos; bajando -> solo cortos.
      const sube = p.e50 && !isNaN(p.e50[i]) && !isNaN(p.e50[i - 40]) ? p.e50[i] >= p.e50[i - 40] : null;
      const lados = (C._lados || ['Long', 'Short']).filter((L) => sube == null || (sube ? L === 'Long' : L === 'Short')); let mejor = null;
      for (const h of vivos) {
        // Tocado y respetado tambien vale (igual que lo pinta Sweep): solo se excluye lo mitigado (cerrado a traves) y lo que
        // tiene el precio dentro ahora mismo (d < 0). C._maxDistLado permite exigir mas cercania en un lado (relevo).
        if (p._pub.has(h.j) || lados.indexOf(h.lado) < 0) continue;
        const alc = h.lado === 'Long'; const d = alc ? (c - h.hi) / c : (h.lo - c) / c; const lim = (C._maxDistLado && C._maxDistLado[h.lado] != null) ? C._maxDistLado[h.lado] : (C.maxDist || 0.02); if (d < (C.minDist || 0) || d > lim) continue;   // ni pegado al precio (se llena al azar) ni lejos
        if (!mejor || d < mejor.d) mejor = { ...h, d };
      }
      if (!mejor) return null; p._pub.add(mejor.j); const alto = mejor.hi - mejor.lo;
      return mejor.lado === 'Long'
        ? { lado: 'Long', modo: 'limit', entrada: mejor.hi, zona: { lo: mejor.lo, hi: mejor.hi }, stop: mejor.lo - C.aire * alto, ref: { lo: mejor.lo, hi: mejor.hi, j: mejor.j } }
        : { lado: 'Short', modo: 'limit', entrada: mejor.lo, zona: { lo: mejor.lo, hi: mejor.hi }, stop: mejor.hi + C.aire * alto, ref: { lo: mejor.lo, hi: mejor.hi, j: mejor.j } };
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
  },
  /* BREAKOUT · Ruptura de linea de tendencia (GLOBAL, 5 m). Se traza la linea de tendencia reciente uniendo
     dos pivotes: resistencia bajista (dos maximos descendentes) o soporte alcista (dos minimos ascendentes).
     Cuando una vela CIERRA al otro lado de la linea y la SIGUIENTE confirma (su cuerpo tambien cierra al otro
     lado), se entra a mercado en el cierre de la confirmacion. Stop en el nacimiento de la vela que rompio o
     al otro lado de la linea (el que deje mas aire); objetivo 1:1,5. Determinista sobre velas cerradas. */
  breakout: {
    nombre: 'Breakout', iv: '5m', porLado: true,
    cfg: { piv: 4, look: 150, sep: 12, toques: 5, tol: 0.0010, brk: 0.0006, pad: 0.0004, minRisk: 0.0015, maxRisk: 0.012, proj: 12, slMode: 'linewick' },
    prep: (k) => ({ a: atr(k, 14), _pub: new Set() }),
    senal: (k, i, p, C = SETUPS.breakout.cfg) => {
      const piv = C.piv; if (i < C.look + piv + 3) return null;
      const c = k[i][4];
      // Pivotes de maximo (hi) y de minimo (lo) dentro de la ventana, del mas reciente al mas antiguo.
      const hi = [], lo = [];
      for (let j = i - piv - 1; j >= i - C.look; j--) {
        let mh = true, ml = true;
        for (let q = j - piv; q <= j + piv; q++) { if (q === j) continue; if (k[q][2] >= k[j][2]) mh = false; if (k[q][3] <= k[j][3]) ml = false; }
        if (mh) hi.push(j); if (ml) lo.push(j);
      }
      // Busca una linea (resistencia descendente con hi, soporte ascendente con lo) anclada en dos pivotes,
      // tocada al menos C.toques veces, respetada hasta i-2, rota DECISIVAMENTE en i-1 y confirmada en i.
      const buscar = (piv0, alto) => {
        const b = piv0[0]; if (b == null) return null;            // pivote mas reciente = ancla derecha
        const vb = alto ? k[b][2] : k[b][3];
        for (let t = 1; t < piv0.length; t++) {
          const a = piv0[t]; if (b - a < C.sep) continue;
          const va = alto ? k[a][2] : k[a][3];
          if (alto ? !(va > vb) : !(va < vb)) continue;           // descendente (alto) / ascendente (bajo)
          const m = (vb - va) / (b - a), L = (x) => va + m * (x - a);
          // toques: pivotes (del lado) cerca de la linea; respetada: nada cerro al otro lado entre a e i-2
          let toques = 0; for (const q of piv0) { if (q < a || q > b) continue; const vq = alto ? k[q][2] : k[q][3]; if (Math.abs(vq - L(q)) <= C.tol * c) toques++; }
          if (toques < C.toques) continue;
          let ok = true; for (let q = a + 1; q <= i - 2; q++) { if (alto ? k[q][4] > L(q) + C.pad * c : k[q][4] < L(q) - C.pad * c) { ok = false; break; } }
          if (!ok) continue;
          const rompeI1 = alto ? k[i - 1][4] > L(i - 1) + C.brk * c : k[i - 1][4] < L(i - 1) - C.brk * c;
          const frescaI2 = alto ? k[i - 2][4] <= L(i - 2) : k[i - 2][4] >= L(i - 2);
          const confirma = alto ? (c > L(i) && c > k[i][1]) : (c < L(i) && c < k[i][1]);
          if (!(rompeI1 && frescaI2 && confirma)) continue;
          const key = (alto ? 'H' : 'L') + a + '_' + b; if (p._pub.has(key)) return null;
          // Entrada en el RETESTEO de la linea rota (orden limite en la propia linea); stop al otro lado,
          // en el nacimiento de la vela que rompio. Si el retesteo no llega, la señal se cancela sin perder.
          const ent = L(i);
          // Stop apoyado en la LINEA de tendencia proyectada a la derecha (el "angulo de 45"), nunca mas apretado
          // que la vela que rompio (slMode 'linewick'). minRisk/maxRisk mantienen el stop sano y el TP alcanzable.
          const slLin = L(i + C.proj);
          const base = C.slMode === 'line' ? slLin : (alto ? Math.min(slLin, k[i - 1][3]) : Math.max(slLin, k[i - 1][2]));
          const sl = alto ? base - C.pad * c : base + C.pad * c;
          const r = Math.abs(ent - sl) / ent; if (r < C.minRisk || r > C.maxRisk) continue;
          p._pub.add(key);
          const xr = i + C.proj;   // hasta donde se dibuja la linea (para que el stop se apoye en ella)
          return alto
            ? { lado: 'Long', modo: 'limit', entrada: ent, stop: sl, ref: { a, b, ha: va, hb: vb, toques, xr } }
            : { lado: 'Short', modo: 'limit', entrada: ent, stop: sl, ref: { a, b, la: va, lb: vb, toques, xr } };
        }
        return null;
      };
      return buscar(hi, true) || buscar(lo, false);
    }
  },
  // Pullback a favor de tendencia (15m): orden limite en la EMA20 cuando la tendencia esta alineada
  // y con pendiente (slope 30); stop 3xATR, objetivo 1:1.5. Validado en 6 meses reales con comisiones de
  // futuros (ver RECETA-ESTRATEGIA-ANALISTAS.md): ~2 señales/dia, 50 % de acierto, los 6 meses entre +5R y +13R (consistente, sin decaer).
  pullback: {
    nombre: 'Pullback de tendencia', iv: '15m', rrb: 1.5, calienta: 320,
    cfg: { slope: 30, sl: 3, maxExt: 99, minRisk: 0.004, maxRisk: 0.03 },
    prep: (k) => { const c = k.map((x) => x[4]); return { ef: ema(c, 20), es: ema(c, 50), et: ema(c, 200), a: atr(k, 14) }; },
    senal: (k, i, p, C = SETUPS.pullback.cfg) => {
      if (i < 200 + C.slope + 2) return null;
      const c = k[i][4], ef = p.ef[i], es = p.es[i], et = p.et[i], a = p.a[i], etp = p.et[i - C.slope];
      if (!(a > 0)) return null;
      const up = es > et && ef > es && et > etp && c > ef && c < ef + C.maxExt * a;
      const dn = es < et && ef < es && et < etp && c < ef && c > ef - C.maxExt * a;
      if (!up && !dn) return null;
      const ent = ef, sl = up ? ef - C.sl * a : ef + C.sl * a;
      const r = Math.abs(ent - sl) / ent; if (r < C.minRisk || r > C.maxRisk) return null;
      return up
        ? { lado: 'Long', modo: 'limit', entrada: ent, stop: sl, ref: { ema: ef, es, et } }
        : { lado: 'Short', modo: 'limit', entrada: ent, stop: sl, ref: { ema: ef, es, et } };
    }
  }
};

/* ── Que vigila cada analista ahora (sobre la ultima vela cerrada i). Devuelve null o
   { lado, nivel, hasta?, dist } con dist = distancia del precio al disparador en fraccion (0.004 = 0,4 %). ── */
/* Huecos de desplazamiento VIVOS hasta la vela i (cerrada): nacidos de una vela de impulso (misma regla que la señal),
   sin mitigar (ninguna vela ha cerrado dentro ni mas alla del borde cercano). Para dibujar el contexto; la señal solo
   se publica con el hueco recien formado (publicar los viejos probo peor). */
export function huecosVivos(k, i, p, C = SETUPS.fvg.cfg, look = 300) {
  const out = []; const desde = Math.max(1, i - (look || 300)); const minAncho = (p.r ? p.r[i] : NaN) * (C.ancho || 0.22);
  for (let j = desde; j <= i - 1; j++) {
    const a = k[j - 1], c = k[j + 1]; if (!c) continue;
    if (a[2] < c[3]) { const lo = a[2], hi = c[3]; if (!(hi - lo >= minAncho)) continue; let roto = false, toques = 0; for (let q = j + 2; q <= i; q++) { if (k[q][4] < hi) { roto = true; break; } if (k[q][3] <= hi) toques++; } if (!roto) out.push({ lado: 'Long', lo, hi, j, toques }); }
    else if (a[3] > c[2]) { const lo = c[2], hi = a[3]; if (!(hi - lo >= minAncho)) continue; let roto = false, toques = 0; for (let q = j + 2; q <= i; q++) { if (k[q][4] > lo) { roto = true; break; } if (k[q][2] >= lo) toques++; } if (!roto) out.push({ lado: 'Short', lo, hi, j, toques }); }
  }
  return out;
}

export const VIGILA = {
  fvg: (k, i, p, C = SETUPS.fvg.cfg) => {
    const c = k[i][4]; let mejor = null; let vivos = []; try { vivos = huecosVivos(k, i, p, C); } catch (_) { return null; }
    const sube = p.e50 && !isNaN(p.e50[i]) && !isNaN(p.e50[i - 40]) ? p.e50[i] >= p.e50[i - 40] : null;   // misma regla de tendencia que la publicacion
    for (const h of vivos) { const alc = h.lado === 'Long'; if (sube != null && alc !== sube) continue; const d = alc ? (c - h.hi) / c : (h.lo - c) / c; if (d < 0) continue; if (!mejor || d < mejor.dist) mejor = { lado: h.lado, nivel: alc ? h.hi : h.lo, hasta: alc ? h.lo : h.hi, dist: d, j: h.j }; }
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
  },
  pullback: (k, i, p, C = SETUPS.pullback.cfg) => {
    const c = k[i][4], ef = p.ef[i], es = p.es[i], et = p.et[i], etp = p.et[i - C.slope];
    const up = es > et && ef > es && et > etp, dn = es < et && ef < es && et < etp;
    if (!up && !dn) return null;
    return up ? { lado: 'Long', nivel: ef, dist: Math.max(0, (c - ef) / c) }
             : { lado: 'Short', nivel: ef, dist: Math.max(0, (ef - c) / c) };
  },
  // S-Trend 2.0: la mesa vigila el ciclo del SuperTrend. La linea amarilla (st.up/dn del ultimo cubo de 45m) es
  // tendencia Y stop; el ciclo aguanta mientras el precio no la cruce. nivel = linea amarilla; dist = cuanto dista el precio.
  strend: (k, i, p) => {
    const st = p.st; if (!st || !st.up || !st.dn) return null;
    let j = Math.min(st.up.length, st.dn.length) - 1;
    while (j >= 0 && st.up[j] == null && st.dn[j] == null) j--;
    if (j < 0) return null;
    const long = st.up[j] != null, nivel = long ? st.up[j] : st.dn[j], c = k[i][4];
    if (!(nivel > 0)) return null;
    return { lado: long ? 'Long' : 'Short', nivel, dist: Math.abs(c - nivel) / c };
  }
};
