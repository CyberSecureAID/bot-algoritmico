/* smart-trend.js · Motor "Smart Trend Advanced" para The Verdict.
 *
 * Portado del indicador Pine v5 que indicó el usuario. NÚCLEO PURO (sin DOM, sin gráfica):
 * la sección lo llama con las velas y pinta lo que devuelve. Probado con node.
 *
 *   e  = ema(close, corto=20)
 *   eu = ema(high,  corto)
 *   el = ema(low,   corto)
 *   blanca = ema(close, largo=200)   // la media BLANCA (tendencia de fondo)
 *
 *   longCond  = low[0]  > eu[0] && low[1]  < eu[1]   (+ filtro: close > blanca)
 *   shortCond = high[0] < el[0] && high[1] > el[1]   (+ filtro: close < blanca)
 *
 * El usuario pidió que NO se suprima la señal repetida: cada longCond/shortCond emite
 * una entrada, así siguen saliendo entradas MIENTRAS la tendencia no cambie (una tendencia
 * = racha de señales del mismo lado sin una contraria en medio). El primero de la racha es
 * el "fuerte" (opaco); los siguientes, más translúcidos (el pintado decide la opacidad).
 *
 * Proyección (overrides del usuario sobre el indicador crudo):
 *   - Stop loss SIEMPRE al otro lado de la media BLANCA (long: por debajo; short: por encima).
 *   - Take profit SIEMPRE a 1 : 1.5 del riesgo.
 */

export const DEF = { corto: 20, largo: 200, filtro: true, rr: 1.5, pad: 0.0015 };

/* EMA con CALENTAMIENTO correcto (como TradingView): se siembra con la SMA de las primeras `len` muestras y
   antes de eso devuelve null (no se dibuja). Así la media NO aparece "pegada" al primer precio ni flotando
   lejos del gráfico cuando hay pocas velas: solo se traza donde ya es una EMA de verdad y converge. */
export function ema(src, len) {
  const n = src.length, out = new Array(n).fill(null);
  if (!n || !(len > 0)) return out;
  const k = 2 / (len + 1);
  let prev = null, sum = 0, cnt = 0, seeded = false;
  for (let i = 0; i < n; i++) {
    const x = src[i];
    if (x == null || !isFinite(x)) { out[i] = seeded ? prev : null; continue; }
    if (!seeded) { sum += x; cnt++; if (cnt >= len) { prev = sum / len; seeded = true; out[i] = prev; } else out[i] = null; continue; }
    prev = x * k + prev * (1 - k); out[i] = prev;
  }
  return out;
}

/* Núcleo: recibe velas [{time,open,high,low,close}] y opciones; devuelve medias + señales. */
export function computar(velas, opts) {
  const o = Object.assign({}, DEF, opts || {});
  const v = Array.isArray(velas) ? velas : [];
  const n = v.length;
  const close = v.map((c) => c.close), high = v.map((c) => c.high), low = v.map((c) => c.low);
  const e = ema(close, o.corto), eu = ema(high, o.corto), el = ema(low, o.corto), blanca = ema(close, o.largo);

  const senales = [];
  const trend = new Array(n).fill(0);   // +1 / -1 por vela (relleno hacia delante desde cada señal)
  let dir = 0, runId = 0, kEnRun = 0;

  for (let i = 1; i < n; i++) {
    trend[i] = dir;   // estado ANTES de evaluar esta vela
    if (eu[i] == null || el[i] == null || eu[i - 1] == null || el[i - 1] == null) continue;
    const okFiltroL = !o.filtro || (blanca[i] != null && close[i] > blanca[i]);
    const okFiltroS = !o.filtro || (blanca[i] != null && close[i] < blanca[i]);
    const longCond = low[i] > eu[i] && low[i - 1] < eu[i - 1] && okFiltroL;
    const shortCond = high[i] < el[i] && high[i - 1] > el[i - 1] && okFiltroS;
    if (longCond) {
      if (dir !== 1) { dir = 1; runId++; kEnRun = 0; } else kEnRun++;
      trend[i] = 1;
      senales.push({ i, time: v[i].time, side: 'long', entry: close[i], run: runId, k: kEnRun });
    } else if (shortCond) {
      if (dir !== -1) { dir = -1; runId++; kEnRun = 0; } else kEnRun++;
      trend[i] = -1;
      senales.push({ i, time: v[i].time, side: 'short', entry: close[i], run: runId, k: kEnRun });
    }
  }
  // tamaño de cada racha (para el gradiente de opacidad: saber cuál es el ÚLTIMO de su racha)
  const runLen = {};
  senales.forEach((s) => { runLen[s.run] = Math.max(runLen[s.run] || 0, s.k + 1); });
  senales.forEach((s) => { s.runLen = runLen[s.run]; s.ultimoDeRun = (s.k === s.runLen - 1); });

  return { n, e, eu, el, blanca, senales, trend, corto: o.corto, largo: o.largo, rr: o.rr, pad: o.pad };
}

/* Proyección de UNA señal: entrada, stop (al otro lado de la blanca) y objetivo 1:rr.
   La blanca se toma en la vela de la señal. Devuelve null si no hay riesgo válido. */
export function proyeccion(sig, res, velas) {
  if (!sig || !res) return null;
  const blancaVal = res.blanca[sig.i];
  if (blancaVal == null) return null;
  const entry = sig.entry, pad = res.pad, rr = res.rr, largo = sig.side === 'long';
  const sl = largo ? blancaVal * (1 - pad) : blancaVal * (1 + pad);
  const risk = largo ? (entry - sl) : (sl - entry);
  if (!(risk > 0)) return null;   // con filtro esto no pasa; guardia por seguridad
  const tp = largo ? entry + rr * risk : entry - rr * risk;
  return { side: sig.side, long: largo, i: sig.i, time: sig.time, entry, sl, tp, risk, rr, blanca: blancaVal };
}

/* ¿La proyección ya tocó SL o TP? Mira las velas POSTERIORES a la entrada.
   Devuelve { estado:'tp'|'sl'|'abierta', i, time }. Si en la misma vela se tocan ambos,
   se cuenta el STOP primero (criterio conservador). */
export function resolver(proy, velas) {
  if (!proy || !Array.isArray(velas)) return { estado: 'abierta' };
  for (let i = proy.i + 1; i < velas.length; i++) {
    const c = velas[i]; if (!c) continue;
    if (proy.long) {
      if (c.low <= proy.sl) return { estado: 'sl', i, time: c.time };
      if (c.high >= proy.tp) return { estado: 'tp', i, time: c.time };
    } else {
      if (c.high >= proy.sl) return { estado: 'sl', i, time: c.time };
      if (c.low <= proy.tp) return { estado: 'tp', i, time: c.time };
    }
  }
  return { estado: 'abierta' };
}

/* La señal más reciente (la de la última vela hacia atrás). */
export function ultimaSenal(res) {
  if (!res || !res.senales || !res.senales.length) return null;
  return res.senales[res.senales.length - 1];
}
