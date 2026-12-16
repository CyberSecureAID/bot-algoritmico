/* estrategia.js · S Trend Bot — puerto fiel del indicador Pine "Cycle Identification System v4".
 *
 * Se engancha al shell (strendbot.js) por registrarEstrategia: el shell llama dibujar(g,W,H,S) cada frame
 * sobre el canvas fx. Recalcula SOLO cuando llegan velas nuevas (S._fetchAt) o cambia un INPUT (S.bot.in).
 *
 * INPUTS (S.bot.in), los mismos del Pine y con efecto REAL:
 *   atrLen (2) · src (hl2) · mult (19) · adaptive (ta.atr RMA; si no, SMA del TR) · triggers (BUY/SELL)
 *   impulse (zona de impulso entre ohlc4 y el umbral) · sight (mira ⌖) · ema[6] (50/80/110/160/320/700)
 *   skew (coeficiente de la trayectoria parabólica) · chromatic (velas por tendencia) · emaBand (bandas 1-3 y
 *   4-6) · console (dashboard) · tpsl (líneas de gestión) · lev (apalancamiento, para los textos).
 * STYLE (S.bot.st): visibilidad + color de cada trazo, como la pestaña Style de TradingView.
 *
 * SEÑAL (criterio del usuario): perforar el umbral con mecha NO es señal; la vela que lo rompe y CIERRA al otro
 * lado tampoco es la que dispara la alerta: lo es la SIGUIENTE, si nace y cierra entera al otro lado. En la
 * gráfica la etiqueta BUY/SELL va en la vela del cambio (como el plotshape del Pine); la ALERTA (campana) sale
 * al cierre de la vela de confirmación.
 * GESTIÓN (3 entradas, 2 TP): Limit 1 = cierre de la señal; Limit 2 a 2.5%; Limit 3 a 5%. TP1 a 2.5% y TP2 a
 * 5% a favor. Cada entrada lleva su stop a 2.5% en contra: el de Limit 1 cae en Limit 2, el de Limit 2 en
 * Limit 3 y el de Limit 3 a 2.5% más allá (sl3). Objetivos: Limit 3 -> Limit 1, Limit 2 -> TP1, Limit 1 -> TP2.
 * A mitad de camino se toman parciales y el stop se lleva a la entrada.
 */

let API = null, _at = -1, _cfgKey = '', ST = null;

export const EMA_DEF = [50, 80, 110, 160, 320, 700];
export const DEFAULTS = {
  in: { atrLen: 2, src: 'hl2', mult: 19, mult2: 7, reaction: true, dots: true, adaptive: true, triggers: true, impulse: true, sight: false, ema: EMA_DEF.slice(), skew: 0, chromatic: false, emaBand: true, console: false, tpsl: true, lev: 10 },
  st: {
    bullTrend: { on: true, col: '#fbff00' }, bullStart: { on: true, col: '#fdf900' }, buy: { on: true, col: '#01fe0a' }, sightBuy: { on: true, col: '#01fc09' },
    bearTrend: { on: true, col: '#fbff00' }, bearStart: { on: true, col: '#fdf900' }, sell: { on: true, col: '#ff0202' }, sightSell: { on: true, col: '#ff0202' },
    ema: [0, 1, 2, 3, 4, 5].map(() => ({ on: false, col: '#75036c' })),
    barUp: '#089b0d', barDn: '#ff0202',
    lo1L: { on: true, col: '#fbff00' }, lo2L: { on: true, col: '#fbff00' }, lo3L: { on: true, col: '#fbff00' }, tp1L: { on: true, col: '#03ff0b' }, tp2L: { on: true, col: '#01ff09' },
    lo1S: { on: true, col: '#fbff00' }, lo2S: { on: true, col: '#fbff00' }, lo3S: { on: true, col: '#fbff00' }, tp1S: { on: true, col: '#ff0202' }, tp2S: { on: true, col: '#fe0202' },
    rxBear: { on: true, col: '#ff0000', w: 2 }, rxBull: { on: true, col: '#00e676', w: 2 },
    hlBull: { on: true, col: '#089b0d', a: 0 }, hlBear: { on: true, col: '#ff0202', a: 0 }, bandA: { on: true, col: '#75036c', a: 0 }, bandB: { on: true, col: '#75036c', a: 0 }
  }
};

export function iniciar(api) { API = api; if (API && API.registrar) API.registrar(dibujar); }

/* ───────────── utilidades ───────────── */
function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function dec(p) { const a = Math.abs(p); return a >= 1000 ? 2 : a >= 100 ? 2 : a >= 10 ? 3 : a >= 1 ? 4 : a >= 0.1 ? 5 : a >= 0.01 ? 6 : 8; }
export function fmt(p) { if (p == null || !isFinite(p)) return '--'; return p.toLocaleString('en-US', { minimumFractionDigits: dec(p), maximumFractionDigits: dec(p) }); }
function rgba(hex, a) { const n = parseInt(String(hex || '#ffffff').replace('#', ''), 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
function srcVal(c, k) { switch (k) { case 'open': return c.open; case 'high': return c.high; case 'low': return c.low; case 'close': return c.close; case 'hlc3': return (c.high + c.low + c.close) / 3; case 'ohlc4': return (c.open + c.high + c.low + c.close) / 4; default: return (c.high + c.low) / 2; } }

/* ta.atr(len) = RMA del rango verdadero (sembrada con SMA); SMA del TR si "adaptive" está apagado (como el Pine). */
function atrSerie(v, len, adaptive) {
  const n = v.length, out = new Array(n).fill(null), trs = []; let acc = 0, rma = null;
  for (let i = 0; i < n; i++) {
    const h = v[i].high, l = v[i].low, pc = i > 0 ? v[i - 1].close : v[i].close;
    const tr = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)); trs.push(tr);
    if (adaptive) { if (rma == null) { acc += tr; if (i + 1 >= len) { rma = acc / len; out[i] = rma; } } else { rma = (rma * (len - 1) + tr) / len; out[i] = rma; } }
    else { if (i + 1 >= len) { let s = 0; for (let k = i - len + 1; k <= i; k++) s += trs[k]; out[i] = s / len; } }
  }
  return out;
}
function emaPine(v, len) {
  const n = v.length, out = new Array(n).fill(null), a = 2 / (len + 1); let acc = 0, e = null;
  for (let i = 0; i < n; i++) { const c = v[i].close; if (e == null) { acc += c; if (i + 1 >= len) { e = acc / len; out[i] = e; } } else { e = a * c + (1 - a) * e; out[i] = e; } }
  return out;
}

/* ───────────── SuperTrend (Pine) + máquina de posición ───────────── */
const PCT = 0.025;
function niveles(side, c) { const L = side === 'long', s = L ? -1 : 1; return { entry: c, lo2: c * (1 + s * PCT), lo3: c * (1 + s * 2 * PCT), sl3: c * (1 + s * 3 * PCT), tp1: c * (1 - s * PCT), tp2: c * (1 - s * 2 * PCT) }; }

function evaluar(S) { return evaluarVelas(S.velas, (S.bot && S.bot.in) || DEFAULTS.in); }
/* Núcleo puro del sistema sobre un array de velas: lo usan la sección y el Radar (escáner de mercado). */
export function evaluarVelas(v, inp) {
  const n = v.length; inp = inp || DEFAULTS.in;
  const len = Math.max(1, Math.round(+inp.atrLen || 2)), mult = +inp.mult || 19;
  if (n < len + 2) return null;
  const atr = atrSerie(v, len, inp.adaptive !== false);
  const up = new Array(n).fill(null), dn = new Array(n).fill(null), tr = new Array(n).fill(1);
  let upPrev = null, dnPrev = null, tPrev = 1;
  for (let i = 0; i < n; i++) {
    const a = atr[i]; if (a == null) { tr[i] = tPrev; continue; }
    const src = srcVal(v[i], inp.src), cPrev = i > 0 ? v[i - 1].close : v[i].close;
    let arriba = src - mult * a, abajo = src + mult * a;
    const arriba1 = upPrev == null ? arriba : upPrev, abajo1 = dnPrev == null ? abajo : dnPrev;
    arriba = cPrev > arriba1 ? Math.max(arriba, arriba1) : arriba;
    abajo = cPrev < abajo1 ? Math.min(abajo, abajo1) : abajo;
    let t = tPrev; if (tPrev === -1 && v[i].close > abajo1) t = 1; else if (tPrev === 1 && v[i].close < arriba1) t = -1;
    up[i] = arriba; dn[i] = abajo; tr[i] = t; upPrev = arriba; dnPrev = abajo; tPrev = t;
  }
  // Umbral de REACCIÓN: la misma estructura del umbral (ATR y trinquete) con un factor menor (mult2), SIEMPRE del
  // lado del ciclo vigente: encima del precio en ciclo bajista (rojo), debajo en ciclo alcista (verde). No cambia el
  // ciclo ni dispara alertas: es la zona donde el analista avisa que se puede entrar a favor de la tendencia.
  // Umbral de REACCIÓN: copia fiel del amarillo (mismo ATR, mismo trinquete hacia el precio) con factor 7 en vez de 19:
  // una distancia de retroceso real, no pegada al precio. Dos diferencias, y solo dos: cuando una vela CIERRA más allá
  // de él no salta de golpe (se abre poco a poco, 0.4 ATR14 por vela, hasta su distancia natural y vuelve a cerrarse), y
  // nunca cruza el amarillo (si el precio se acerca al amarillo, el umbral se le pega). Nace y muere con la señal.
  const m2 = Math.max(1, +inp.mult2 || 7), atr14 = atrSerie(v, 14, true), rx = new Array(n).fill(null); let rxPrev = null;
  for (let i = 0; i < n; i++) {
    const a = atr[i], s14 = atr14[i] || a; if (a == null) continue; const src = srcVal(v[i], inp.src), cPrev = i > 0 ? v[i - 1].close : v[i].close;
    if (i > 0 && tr[i] !== tr[i - 1]) rxPrev = null;
    let b;
    if (tr[i] === -1) { const raw = src + m2 * a; b = rxPrev == null ? raw : (cPrev < rxPrev ? Math.min(raw, rxPrev) : Math.min(raw, rxPrev + 0.4 * s14)); if (dn[i] != null) b = Math.min(b, dn[i]); }
    else { const raw = src - m2 * a; b = rxPrev == null ? raw : (cPrev > rxPrev ? Math.max(raw, rxPrev) : Math.max(raw, rxPrev - 0.4 * s14)); if (up[i] != null) b = Math.max(b, up[i]); }
    rx[i] = b; rxPrev = b;
  }
  const buys = [], sells = [], poss = []; let pos = null;
  for (let i = 1; i < n; i++) {
    const buy = tr[i] === 1 && tr[i - 1] === -1, sell = tr[i] === -1 && tr[i - 1] === 1, c = v[i].close;
    if (buy || sell) {   // la posición anterior termina EXACTAMENTE en la señal contraria (como en TradingView): nunca antes
      if (pos) pos.to = i;
      pos = Object.assign({ side: buy ? 'long' : 'short', i, to: null, act: false, l3: false, tp1Hit: false, tp2Hit: false, ext: c }, niveles(buy ? 'long' : 'short', c));
      (buy ? buys : sells).push(i); poss.push(pos); continue;
    }
    if (!pos) continue;
    const L = pos.side === 'long', h = v[i].high, l = v[i].low;   // llenados y objetivos por máximos/mínimos reales desde la señal
    if (L) { if (l <= pos.lo2) pos.act = true; if (l <= pos.lo3) pos.l3 = true; if (h >= pos.tp1) pos.tp1Hit = true; if (h >= pos.tp2) pos.tp2Hit = true; pos.ext = Math.max(pos.ext, h); }
    else { if (h >= pos.lo2) pos.act = true; if (h >= pos.lo3) pos.l3 = true; if (l <= pos.tp1) pos.tp1Hit = true; if (l <= pos.tp2) pos.tp2Hit = true; pos.ext = Math.min(pos.ext, l); }
  }
  const emas = (inp.ema || EMA_DEF).map((L) => emaPine(v, Math.max(1, Math.round(+L || 1))));
  // toques al umbral de reacción en CADA ciclo: entradas al rango (la vela anterior quedó fuera y esta lo toca)
  // toque = RECHAZO del umbral de reacción: la vela lo toca y CIERRA de vuelta del lado del ciclo (retroceso que falla), tras
  // al menos 4 velas fuera. Es la entrada de continuación: stop sobre/bajo la mecha de esa vela, objetivo 1:2.
  poss.forEach((q) => { q.toques = []; const fin = q.to == null ? n : q.to; let fuera = 0; for (let i = q.i + 1; i < fin; i++) { if (rx[i] == null) continue; const out = q.side === 'short' ? v[i].close < rx[i] : v[i].close > rx[i]; const toca = (q.side === 'short' ? v[i].high >= rx[i] : v[i].low <= rx[i]) && out && fuera >= 4; if (toca) q.toques.push(i); fuera = out ? fuera + 1 : 0; } });
  const toques = pos ? pos.toques : [];
  // Rechazos del umbral amarillo: una vela lo perfora con la mecha y CIERRA del lado del ciclo -> alerta BUY/SELL de
  // continuación en la vela siguiente (el ciclo no cambia). Se marcan en la gráfica y disparan la campana.
  const rechazos = [];
  for (let i = 2; i < n; i++) { if (tr[i] !== tr[i - 1]) continue; const yl = tr[i] === -1 ? dn[i] : up[i]; if (yl == null) continue;
    if (tr[i] === -1 ? (v[i].high > yl && v[i].close < yl) : (v[i].low < yl && v[i].close > yl)) { if (i + 2 < n && (tr[i + 1] !== tr[i] || tr[i + 2] !== tr[i])) continue; if (!rechazos.length || i - rechazos[rechazos.length - 1] > 3) rechazos.push(i); } }   // en el historial se omite el rechazo que precede inmediatamente a un cambio de ciclo (ruido)
  return { up, dn, tr, rx, toques, rechazos, buys, sells, pos, poss, emas, trend: tr[n - 1], last: v[n - 1] };
}

/* ───────────── señal CONFIRMADA (dos velas) ───────────── */
let _lastClosedTime = null, _pend = null;   // _pend = { t, trend }: cambio visto en una vela cerrada, a la espera de confirmación
function detectarSenalCerrada(S, st) {
  const v = S.velas, n = v.length; if (n < 4) return;
  const iC = n - 2, tC = v[iC].time;              // última vela CERRADA
  if (_lastClosedTime == null) { _lastClosedTime = tC; return; }   // primera lectura: sin alertas retroactivas
  if (tC === _lastClosedTime) return; _lastClosedTime = tC;
  const trC = st.tr[iC], trP = st.tr[iC - 1];
  // 1) ¿había un cambio pendiente de confirmar? La vela cerrada debe nacer y cerrar entera al otro lado del umbral.
  if (_pend && _pend.t === v[iC - 1].time) {
    const band = _pend.trend === 1 ? st.up[iC] : st.dn[iC], o = v[iC].open, c = v[iC].close;
    const ok = trC === _pend.trend && band != null && (_pend.trend === 1 ? (o > band && c > band) : (o < band && c < band));
    const side = _pend.trend === 1 ? 'long' : 'short', ref = v[iC - 1].close;
    _pend = null;
    if (ok && API && API.senal) API.senal(Object.assign({ side, bar: iC - 1 }, niveles(side, ref)));
  }
  // 2) ¿esta vela cerrada es un cambio nuevo? queda pendiente hasta la siguiente.
  if (trC !== trP) _pend = { t: tC, trend: trC };
  // 3) rechazo del amarillo sin cambio de ciclo: mecha más allá y cierre del lado del ciclo -> BUY/SELL de continuación
  else if (st.rechazos && st.rechazos[st.rechazos.length - 1] === iC && API && API.senal) {
    const bear = trC === -1, c = v[iC], yl = bear ? st.dn[iC] : st.up[iC], mecha = bear ? c.high : c.low, entry = c.close, d = Math.max(Math.abs(mecha - entry) * 1.1, Math.abs(yl - entry) * 1.1);
    API.senal({ side: bear ? 'short' : 'long', kind: 'rechazo', bar: iC, entry, stop: bear ? entry + d : entry - d, tgt: bear ? entry - 2 * d : entry + 2 * d, yl });
  }
}
export function resetSenal() { _lastClosedTime = null; _pend = null; }

/* ───────────── operación de referencia (continuación a favor del ciclo) ─────────────
   Entrada: a MERCADO si el precio está dentro del rango, tocando o acaba de rechazar el umbral de reacción; si no, LÍMITE
   en el umbral. Stop TÉCNICO: un poco más allá (0.3 ATR14) del extremo de las últimas 5 velas y del umbral. Objetivo 1:2.
   El amarillo es la invalidación estructural del sesgo, no el stop de esta operación. */
/* Estado del precio frente al umbral de reacción: 0 lejos · 1 cerca · 2 tocando · 3 dentro del rango · 4 señal recién nacida · 5 rechazo vigente */
export function estadoDe(v, ST) {
  const i = v.length - 1, r = ST && ST.rx ? ST.rx[i] : null, c = v[i]; let est = 0;
  if (r != null && c) { const yl = ST.trend === -1 ? ST.dn[i] : ST.up[i], dentro = yl != null && (ST.trend === -1 ? (c.close >= r && c.close <= yl) : (c.close <= r && c.close >= yl)), toca = ST.trend === -1 ? c.high >= r : c.low <= r, cerca = Math.abs(c.close - r) / c.close <= 0.0035; est = dentro ? 3 : toca ? 2 : cerca ? 1 : 0; const tq = ST.toques || [], ult = tq.length ? tq[tq.length - 1] : -1; if (ult >= 0 && i - ult <= 3 && i > ult && (ST.trend === -1 ? c.close < r : c.close > r)) est = 5; if (ST.pos && i - ST.pos.i <= 2) est = 4; }
  return est;
}
export function referencia(S, st) { return referenciaDe(S.velas, st, S._rxEst || 0); }
export function referenciaDe(v, st, est) {
  const n = v.length; if (!st || !n) return { entry: null, stop: null, tgt: null };
  const bear = st.trend === -1, px = v[n - 1].close, rx = st.rx[n - 1], yl = bear ? st.dn[n - 1] : st.up[n - 1];
  if (rx == null || yl == null) return { entry: null, stop: null, tgt: null, bear, rx, yl };
  let t = 0, k = 0; for (let i = Math.max(1, n - 14); i < n; i++) { const pc = v[i - 1].close; t += Math.max(v[i].high - v[i].low, Math.abs(v[i].high - pc), Math.abs(v[i].low - pc)); k++; } const a14 = k ? t / k : 0;
  // Entrada: a MERCADO si el precio está dentro del rango, tocando o acaba de rechazar; si no, LÍMITE en el umbral de reacción.
  // Stop: SIEMPRE un poco más allá del umbral AMARILLO (si el precio llega ahí, no tiene sentido seguir en la operación).
  // Objetivo según el tamaño del stop (%): >= 8% -> 1:1 · 4% a 8% -> 1:1.5 · < 4% -> 1:2.
  const mercado = est === 3 || est === 2 || est === 5, entry = mercado ? px : rx;
  const buf = Math.max(0.15 * a14, px * 0.001), stop = bear ? yl + buf : yl - buf, riesgo = Math.abs(stop - entry), riesgoPct = riesgo / px * 100;
  const rr = riesgoPct >= 8 ? 1 : riesgoPct >= 4 ? 1.5 : 2, tgt = bear ? entry - rr * riesgo : entry + rr * riesgo, distPct = Math.abs(yl - rx) / px * 100;
  return { bear, entry, stop, tgt, riesgo, riesgoPct, rr, distPct, mercado, rx, yl, px, est, a14 };
}
/* Entradas ESCALONADAS dentro del rango (cuando el rango entrada-amarillo es >= 3.5%): tramos iguales de ~2.5% desde la
   primera entrada hasta más allá del amarillo; el stop de cada una es la entrada de la siguiente y la última para un poco
   más allá del amarillo. Con stops pequeños, objetivo 1:2 (si el tramo supera el 4%, 1:1.5). */
export function escalonadas(S, st) {
  const R = referencia(S, st); if (R.entry == null) return null;
  const bear = R.bear, px = R.px, e0 = R.entry, fin = R.stop, total = Math.abs(fin - e0), totalPct = total / px * 100;
  if (totalPct < 3.5) return { lista: [], R, motivo: 'corto' };
  // 2 entradas si el rango es moderado (hasta ~7%), 3 si es grande; NUNCA más de 3 (un 11.6% entre 3 = 3.86% cada una)
  const nEnt = totalPct < 7 ? 2 : 3, paso = total / nEnt, rr = (paso / px * 100) > 4 ? 1.5 : 2, lista = [];
  for (let i = 0; i < nEnt; i++) { const entry = bear ? e0 + paso * i : e0 - paso * i, stop = bear ? entry + paso : entry - paso, tgt = bear ? entry - rr * paso : entry + rr * paso; lista.push({ entry, stop, tgt, rr, mercado: i === 0 && R.mercado }); }
  return { lista, R, rr, paso, pasoPct: paso / px * 100 };
}

/* ───────────── analista ───────────── */
const TF_OK = { '45m': 1, '1h': 1 };
function narrar(S, st) {
  if (!API || !API.analista) return;
  const inp = S.bot.in, tf = S.tf, tfOK = !!TF_OK[tf], bear = st.trend === -1, p = st.pos, par = (S.activo && (S.activo.id + '/USDT')) || 'the pair', lev = +inp.lev || 10, tfTxt = String(tf).toUpperCase();
  const v = S.velas, n = v.length, c = v[n - 1], px = c.close, f = fmt, pd = (x) => (x == null ? '--' : x.toFixed(2) + '%');
  const yl = bear ? st.dn[n - 1] : st.up[n - 1], rx = st.rx[n - 1], est = S._rxEst || 0, toques = (st.toques || []).length;
  const secs = p ? (c.time - v[p.i].time) : 0, dias = secs / 86400, hrs = secs / 3600;
  const hace = (es) => dias >= 1.5 ? (Math.round(dias) + (es ? ' días' : ' days')) : hrs >= 1.5 ? (Math.round(hrs) + (es ? ' horas' : ' hours')) : (Math.round(secs / 60) + ' min');
  const dRx = rx != null ? Math.abs(px - rx) / px * 100 : null, dYl = yl != null ? Math.abs(px - yl) / px * 100 : null;
  const dentro = est === 3, fresca0 = est === 4, tocando = est === 2, setup = est === 5;
  const REF = referencia(S, st), entry = REF.entry, stop = REF.stop, tgt = REF.tgt, RR = REF.rr || 2, rrTxt = '1:' + RR;
  const en = {}, es = {};
  en.v = bear ? 'BEARISH' : 'BULLISH'; es.v = bear ? 'BAJISTA' : 'ALCISTA';
  const lado = bear ? 'short' : 'long', ladoEs = bear ? 'short (vender)' : 'long (comprar)', col = bear ? 'red' : 'green', colEs = bear ? 'roja' : 'verde', ALERT = bear ? 'SELL' : 'BUY', CONTRA = bear ? 'BUY' : 'SELL';
  const arriba = bear ? 'above' : 'below', arribaEs = bear ? 'por encima' : 'por debajo', abajo = bear ? 'below' : 'above', abajoEs = bear ? 'por debajo' : 'por encima';
  // ── 1. Qué está pasando, en palabras simples, y qué hacer ahora mismo ──
  let lead = `${par}, ${tfTxt}, price ${f(px)}. The market is in a ${bear ? 'bearish' : 'bullish'} cycle: price is ${abajo} the yellow line (${f(yl)}, ${pd(dYl)} away)` + (p ? `, and that cycle started with the ${ALERT} signal ${hace(false)} ago at ${f(p.entry)}. ` : `. `);
  let leadEs = `${par}, ${tfTxt}, precio ${f(px)}. El mercado está en ciclo ${bear ? 'bajista' : 'alcista'}: el precio está ${abajoEs} de la línea amarilla (${f(yl)}, a ${pd(dYl)})` + (p ? `, y ese ciclo empezó con la señal ${ALERT} de hace ${hace(true)} a ${f(p.entry)}. ` : `. `);
  if (rx != null) {
    if (fresca0) { lead += `The ${ALERT} signal has just appeared, so the new cycle is only starting. Two options: follow the base plan of the signal (Entry 1 now, Entries 2 and 3 a bit against you), or wait for the first pullback to the ${col} line and enter there. Do not rush.`; leadEs += `La señal ${ALERT} acaba de aparecer, así que el nuevo ciclo apenas empieza. Dos opciones: seguir el plan base de la señal (Entrada 1 ahora, Entradas 2 y 3 un poco en contra), o esperar el primer retroceso a la línea ${colEs} y entrar ahí. Sin prisa.`; }
    else if (setup) { lead += `Good moment: price just touched the ${col} line and closed back ${abajo} it. That is the signal to go ${lado} at market (${f(entry)}). Stop ${f(stop)}, just ${arriba} the yellow line. Target ${f(tgt)} (${rrTxt}).`; leadEs += `Buen momento: el precio acaba de tocar la línea ${colEs} y cerró de vuelta ${abajoEs}. Esa es la señal para entrar en ${ladoEs} a mercado (${f(entry)}). Stop ${f(stop)}, justo ${arribaEs} de la línea amarilla. Objetivo ${f(tgt)} (${rrTxt}).`; }
    else if (tocando) { lead += `Price is touching the ${col} line right now (${f(rx)}). Wait for this candle to close: if it closes back ${abajo} the line, that is your ${lado} entry. Stop ${f(stop)}, target ${rrTxt}.`; leadEs += `El precio está tocando la línea ${colEs} ahora mismo (${f(rx)}). Espera a que cierre esta vela: si cierra de vuelta ${abajoEs} de la línea, esa es tu entrada en ${ladoEs}. Stop ${f(stop)}, objetivo ${rrTxt}.`; }
    else if (dentro) { lead += `PREMIUM ZONE: price is between the ${col} line (${f(rx)}) and the yellow line (${f(yl)}). This whole band is where you ${lado} in favour of the cycle. You can enter at market (${f(entry)}) with the stop ${f(stop)} just ${arriba} the yellow line and the target ${f(tgt)} (${rrTxt}). If price closes ${arriba} the yellow line, forget this trade.`; leadEs += `ZONA PREMIUM: el precio está entre la línea ${colEs} (${f(rx)}) y la amarilla (${f(yl)}). Toda esta franja es donde se entra en ${ladoEs} a favor del ciclo. Puedes entrar a mercado (${f(entry)}) con el stop ${f(stop)} justo ${arribaEs} de la amarilla y el objetivo ${f(tgt)} (${rrTxt}). Si el precio cierra ${arribaEs} de la amarilla, olvida esta operación.`; }
    else if (est === 1) { lead += `Price is getting close to the ${col} line (${f(rx)}, ${pd(dRx)} away). This is the pullback we wait for. Get ready: the ${lado} comes when a candle touches the line and closes back ${abajo} it. Do not enter before that.`; leadEs += `El precio se está acercando a la línea ${colEs} (${f(rx)}, a ${pd(dRx)}). Este es el retroceso que esperamos. Prepárate: el ${ladoEs} llega cuando una vela toque la línea y cierre de vuelta ${abajoEs}. No entres antes.`; }
    else { lead += `Nothing to do right now. Price is ${pd(dRx)} ${abajo} the ${col} line (${f(rx)}). In this system we never chase price: we wait for it to come back up to the ${col} line and show rejection, and only then we ${lado}. Leave a limit order at ${f(rx)} if you want to be early.`; leadEs += `Ahora mismo no hay nada que hacer. El precio está ${pd(dRx)} ${abajoEs} de la línea ${colEs} (${f(rx)}). En este sistema nunca se persigue el precio: esperamos a que vuelva a la línea ${colEs} y la rechace, y solo entonces entramos en ${ladoEs}. Si quieres adelantarte, deja una orden límite en ${f(rx)}.`; }
    { const rz = (st.rechazos || []).length ? st.rechazos[st.rechazos.length - 1] : -1; if (rz >= 0 && n - 1 - rz <= 3 && (!p || rz > p.i)) { lead += ` Also: the yellow line itself was just tested with a wick and price closed back ${abajo} it. That is a strong sign the cycle continues.`; leadEs += ` Además: la línea amarilla acaba de ser probada con una mecha y el precio cerró de vuelta ${abajoEs}. Es una señal fuerte de que el ciclo continúa.`; } }
    lead += ` So far ${toques} pullback${toques === 1 ? '' : 's'} to the ${col} line in this cycle (the pulsing dots): each one was a chance to enter.`; leadEs += ` Hasta ahora ${toques} retroceso${toques === 1 ? '' : 's'} a la línea ${colEs} en este ciclo (los puntos que titilan): cada uno fue una oportunidad de entrar.`;
  }
  en.lead = lead; es.lead = leadEs; en.steps = []; es.steps = [];
  // ── 2. La regla del día a día, explicada para alguien que empieza ──
  if (rx != null && yl != null && !fresca0) {
    en.steps.push(`How this works: the yellow line tells you the direction (we only ${lado} while price stays ${abajo} it). The ${col} line is where price usually pulls back before continuing. Entry: when price touches the ${col} line and closes back ${abajo} it, or anywhere inside the band between the two lines. Stop: just ${arriba} the yellow line, because if price gets there the idea is wrong. Target: ${rrTxt} (your stop is ${pd(REF.riesgoPct)} away; under 4% we aim for 1:2, between 4% and 8% for 1:1.5, above 8% for 1:1). Reference right now: entry ${f(entry)}${REF.mercado ? ' at market' : ' as a limit at the ' + col + ' line'}, stop ${f(stop)}, target ${f(tgt)}.`);
    es.steps.push(`Cómo funciona esto: la línea amarilla te dice la dirección (solo entramos en ${ladoEs} mientras el precio esté ${abajoEs} de ella). La línea ${colEs} es donde el precio suele retroceder antes de seguir. Entrada: cuando el precio toca la línea ${colEs} y cierra de vuelta ${abajoEs}, o en cualquier punto de la franja entre las dos líneas. Stop: justo ${arribaEs} de la línea amarilla, porque si el precio llega ahí la idea estaba mal. Objetivo: ${rrTxt} (tu stop queda a ${pd(REF.riesgoPct)}; con menos de 4% buscamos 1:2, entre 4% y 8% 1:1.5, con más de 8% 1:1). Referencia ahora: entrada ${f(entry)}${REF.mercado ? ' a mercado' : ' como límite en la línea ' + colEs}, stop ${f(stop)}, objetivo ${f(tgt)}.`);
    en.steps.push(`Two ways to take it: "Show me the entry" places ONE trade on the chart with those levels. "Split entries" breaks the band into several smaller trades (every ~2.5%), handy when the band is wide and one big trade feels too heavy. In spot there is no liquidation, so the stop is optional and patience is your friend; in futures on another platform, always use the stop and the ratio shown here. Take partial profits on the way.`);
    es.steps.push(`Dos formas de tomarla: "Señálame la entrada" te monta UNA operación en la gráfica con esos niveles. "Entradas escalonadas" parte la franja en varias operaciones más pequeñas (cada ~2.5%), útil cuando la franja es ancha y una sola operación grande te pesa. En spot no hay liquidación, así que el stop es opcional y la paciencia es tu aliada; en futuros en otra plataforma, usa siempre el stop y la relación que se muestra aquí. Toma beneficios parciales por el camino.`);
  }
  // ── 3. El plan base de la señal (solo mientras esté fresco) ──
  if (p) {
    const L = p.side === 'long', fresca = !p.tp1Hit && !p.tp2Hit && dias < 3;
    if (fresca) {
      en.steps.push(`Base plan of the ${ALERT} signal (${f(p.entry)}, ${lev}x): Entry 1 ${f(p.entry)} aims at TP2 ${f(p.tp2)}; Entry 2 ${f(p.lo2)} (2.5% against) aims at TP1 ${f(p.tp1)}; Entry 3 ${f(p.lo3)} (5% against) aims back at Entry 1. Each entry is protected by the next level; the last stop is ${f(p.sl3)}. ${p.l3 ? 'All three entries are filled.' : p.act ? 'Entries 1 and 2 are filled; Entry 3 is waiting.' : 'Only Entry 1 is in so far.'} Halfway to each target take a partial and move that stop to your entry.`);
      es.steps.push(`Plan base de la señal ${ALERT} (${f(p.entry)}, ${lev}x): la Entrada 1 ${f(p.entry)} busca TP2 ${f(p.tp2)}; la Entrada 2 ${f(p.lo2)} (2.5% en contra) busca TP1 ${f(p.tp1)}; la Entrada 3 ${f(p.lo3)} (5% en contra) busca de vuelta la Entrada 1. Cada entrada se protege con el nivel siguiente; el último stop es ${f(p.sl3)}. ${p.l3 ? 'Las tres entradas están llenas.' : p.act ? 'Las entradas 1 y 2 están llenas; la 3 espera.' : 'Por ahora solo está dentro la Entrada 1.'} A mitad de cada objetivo toma parcial y lleva ese stop a tu entrada.`);
    } else {
      const motivo = p.tp2Hit ? `its final target (TP2 ${f(p.tp2)}) was already hit` : p.tp1Hit ? `its first target (TP1 ${f(p.tp1)}) was already hit` : `it is ${hace(false)} old`;
      const motivoEs = p.tp2Hit ? `su objetivo final (TP2 ${f(p.tp2)}) ya se cumplió` : p.tp1Hit ? `su primer objetivo (TP1 ${f(p.tp1)}) ya se cumplió` : `tiene ${hace(true)}`;
      en.steps.push(`About the ${ALERT} signal itself: its base plan is over, ${motivo}. Do not try to enter those old levels now. Until the next signal, the way to trade this coin is the pullback to the ${col} line explained above.`);
      es.steps.push(`Sobre la señal ${ALERT} en sí: su plan base ya terminó, ${motivoEs}. No intentes entrar ahora en esos niveles viejos. Hasta la próxima señal, la forma de operar esta moneda es el retroceso a la línea ${colEs} que te expliqué arriba.`);
    }
  }
  // ── 3b. Los indicadores que el usuario puso encima ──
  try { const IND = API.indicadores ? API.indicadores() : null; if (IND && IND.length) { const r = leerIndicadores(IND, bear, px); if (r) { en.steps.push(r.en); es.steps.push(r.es); } } } catch (_) {}
  // ── 4. Cuándo cambia todo ──
  en.steps.push(`When does this change? Only with a ${CONTRA} signal: a candle closes ${arriba} the yellow line and the next one opens and closes there too. Then the cycle flips, you close any ${lado} still open, the new signal brings its own base plan, and the ${col} line turns ${bear ? 'green and moves below' : 'red and moves above'} price.`);
  es.steps.push(`¿Cuándo cambia todo esto? Solo con una señal ${CONTRA}: una vela cierra ${arribaEs} de la línea amarilla y la siguiente nace y cierra también ahí. Entonces el ciclo se invierte, cierras cualquier ${ladoEs} que siga abierto, la nueva señal trae su propio plan base, y la línea ${colEs} pasa a ser ${bear ? 'verde y se pone por debajo' : 'roja y se pone por encima'} del precio.`);
  en.risk = tfOK ? `This timeframe (${tfTxt}) is one of the two the system is tuned for. Support only, not financial advice: nothing here guarantees a result and every decision is yours.` : `You are on ${tfTxt}. The system works best on 45m and 1H; on bigger timeframes signals are fewer and the bands wider, so keep targets shorter. Support only, not financial advice.`;
  es.risk = tfOK ? `Esta temporalidad (${tfTxt}) es una de las dos para las que está calibrado el sistema. Solo apoyo, no es asesoría financiera: nada aquí garantiza un resultado y cada decisión es tuya.` : `Estás en ${tfTxt}. El sistema funciona mejor en 45m y 1H; en temporalidades mayores hay menos señales y las franjas son más anchas, así que acorta los objetivos. Solo apoyo, no es asesoría financiera.`;
  API.analista({ en, es });
}

/* ───────────── lectura de los indicadores del usuario (RSI, MACD, CCI, medias, Bollinger...) frente al sesgo ─────────────
   IND: [{ id, nom, val, val2, hist, lineas:[...], params }]. Hasta 3 indicadores se leen uno a uno; con 4 o más el analista
   no juega a adivinar: lo dice claro y pide quitar el exceso. */
function leerIndicadores(IND, bear, px) {
  const n = IND.length, lado = bear ? 'short' : 'long', ladoEs = bear ? 'short' : 'long', col = bear ? 'red' : 'green', colEs = bear ? 'roja' : 'verde';
  if (n >= 3) return {
    en: `You have ${n} indicators on top of the base system, and that is too much. With that many lines there is no clean read: they contradict each other and the only thing they add is noise. I will not give you an opinion on that mix. Keep one, two at most, next to the thresholds, or trade on your own without my support. Less is more here.`,
    es: `Tienes ${n} indicadores encima del sistema base, y eso ya es demasiado. Con tantas líneas no hay lectura limpia: se contradicen entre sí y lo único que aportan es ruido. No voy a darte mi criterio sobre esa mezcla. Deja uno, dos como mucho, junto a los umbrales, o trabaja por tu cuenta sin mi apoyo. Aquí menos es más.` };
  const E = [], S2 = [], votos = [];   // voto: +1 = el indicador favorece entrar YA a favor del sesgo · 0 = neutro · -1 = estirado/en contra: no perseguir
  const f = (x) => (x == null || !isFinite(x)) ? '--' : (Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 1 ? x.toFixed(2) : x.toFixed(4));
  const dir = (x) => x == null ? null : (x > 0 ? 1 : x < 0 ? -1 : 0), alin = (sgn) => (sgn == null ? null : (bear ? sgn < 0 : sgn > 0));
  const oscRead = (nom, v, hi, lo) => { if (v == null) return; const ob = v >= hi, os = v <= lo;
    if (ob) { votos.push(bear ? 1 : -1); E.push(`${nom} ${f(v)} is overbought: ${bear ? `in a bearish cycle that means the pullback is mature, so the ${lado} at the ${col} line has extra support` : `in a bullish cycle price is stretched up: do not chase, wait for the pullback to the green line`}.`); S2.push(`${nom} ${f(v)} en sobrecompra: ${bear ? `en ciclo bajista significa que el retroceso está maduro, así que el ${ladoEs} en la línea roja tiene apoyo extra` : `en ciclo alcista el precio está estirado hacia arriba: no persigas, espera el retroceso a la línea verde`}.`); }
    else if (os) { votos.push(bear ? -1 : 1); E.push(`${nom} ${f(v)} is oversold: ${bear ? `price is stretched down: do not chase the short, wait for the pullback to the red line` : `in a bullish cycle the pullback is mature, so the ${lado} at the ${col} line has extra support`}.`); S2.push(`${nom} ${f(v)} en sobreventa: ${bear ? `el precio está estirado hacia abajo: no persigas el short, espera el retroceso a la línea roja` : `en ciclo alcista el retroceso está maduro, así que el ${ladoEs} en la línea verde tiene apoyo extra`}.`); }
    else { votos.push(0); E.push(`${nom} ${f(v)} is in the middle: no extreme, so it neither helps nor blocks; the thresholds decide.`); S2.push(`${nom} ${f(v)} está en zona media: sin extremo, ni ayuda ni estorba; deciden los umbrales.`); } };
  const momRead = (nom, sgn, extra) => { if (sgn == null) return; const a = alin(sgn); votos.push(a ? 0 : 1);   // impulso en contra = retroceso en marcha = se acerca la entrada
    E.push(`${nom}${extra || ''}: momentum ${a ? 'goes with the cycle, so the continuation has fuel; if you are already in, stay' : 'goes against the cycle right now, which is simply the pullback in progress: that is where the entry forms, wait for the rejection at the ' + col + ' line'}.`);
    S2.push(`${nom}${extra || ''}: el impulso ${a ? 'va con el ciclo, la continuación tiene combustible; si ya estás dentro, mantente' : 'va ahora en contra del ciclo, que es simplemente el retroceso en marcha: ahí se forma la entrada, espera el rechazo en la línea ' + colEs}.`); };
  const flujoRead = (nom, v, prev) => { if (v == null || prev == null) return; const sube = v > prev, a = bear ? !sube : sube; votos.push(a ? 0 : 1);
    E.push(`${nom} is ${sube ? 'rising' : 'falling'}: ${a ? 'the money flow agrees with the cycle' : 'the money flow is pushing against the cycle for now (pullback); it helps time the entry, it does not change the direction'}.`);
    S2.push(`${nom} va ${sube ? 'subiendo' : 'bajando'}: ${a ? 'el flujo de dinero está de acuerdo con el ciclo' : 'el flujo de dinero empuja ahora en contra del ciclo (retroceso); sirve para cronometrar la entrada, no cambia la dirección'}.`); };
  IND.forEach((d) => { const id = d.id, v = d.val, v2 = d.val2, L = d.lineas || [], prev = d.prev;
    if (id === 'rsi') oscRead('RSI', v, 70, 30);
    else if (id === 'stoch' || id === 'stochrsi') oscRead(d.nom, v, 80, 20);
    else if (id === 'willr') oscRead('Williams %R', v, -20, -80);
    else if (id === 'cci') oscRead('CCI', v, 100, -100);
    else if (id === 'mfi') oscRead('MFI', v, 80, 20);
    else if (id === 'cmo') oscRead('CMO', v, 50, -50);
    else if (id === 'percentb') oscRead('%B', v, 1, 0);
    else if (id === 'fisher') oscRead('Fisher', v, 1.5, -1.5);
    else if (id === 'uo') oscRead('Ultimate', v, 70, 30);
    else if (id === 'macd' || id === 'ppo') { if (v == null || v2 == null) return; momRead(d.nom, v > v2 ? 1 : -1, ' ' + (v > v2 ? 'above' : 'below') + ' its signal' + (d.hist != null ? ' (histogram ' + f(d.hist) + ')' : '')); }
    else if (id === 'ao' || id === 'trix' || id === 'roc' || id === 'mom' || id === 'coppock' || id === 'kst' || id === 'dpo' || id === 'rvi' || id === 'chaikinosc' || id === 'eom') momRead(d.nom, dir(v), ' ' + f(v));
    else if (id === 'aroon' || id === 'vortex') { if (v == null || v2 == null) return; momRead(d.nom, v > v2 ? 1 : -1, ' (' + f(v) + ' vs ' + f(v2) + ')'); }
    else if (id === 'obv' || id === 'ad' || id === 'cmf') flujoRead(d.nom, v, prev);
    else if (id === 'adx') { if (v == null) return; votos.push(v >= 25 ? 1 : 0); E.push(`ADX ${f(v)}: ${v >= 25 ? 'the trend is strong, so the continuation entries have the wind behind them' : v < 20 ? 'the trend is weak: expect more pullbacks to the ' + col + ' line and shorter runs, take partials early' : 'the trend is building up'}.`); S2.push(`ADX ${f(v)}: ${v >= 25 ? 'la tendencia es fuerte, las entradas de continuación van con el viento a favor' : v < 20 ? 'la tendencia es débil: espera más retrocesos a la línea ' + colEs + ' y recorridos cortos, toma parciales pronto' : 'la tendencia se está formando'}.`); }
    else if (id === 'atr' || id === 'stddev' || id === 'bbwidth') { if (v == null) return; votos.push(0); const alta = prev != null && v > prev * 1.15, baja = prev != null && v < prev * 0.85; E.push(`${d.nom} ${f(v)}${alta ? ' and rising' : baja ? ' and falling' : ''}: ${alta ? 'volatility is expanding, give the stop room and size smaller' : baja ? 'volatility is shrinking, a move usually follows; be patient' : 'use it to size the stop; a stop tighter than the normal candle gets hunted'}.`); S2.push(`${d.nom} ${f(v)}${alta ? ' y subiendo' : baja ? ' y bajando' : ''}: ${alta ? 'la volatilidad se expande, dale aire al stop y opera más pequeño' : baja ? 'la volatilidad se contrae, suele venir un movimiento; paciencia' : 'úsalo para dimensionar el stop; un stop más apretado que la vela normal te lo barren'}.`); }
    else if (id === 'boll' || id === 'keltner' || id === 'env' || id === 'donchian') { const up = L[0], lo = L[L.length - 1]; if (up == null || lo == null) return; const at = px >= up ? 'upper' : px <= lo ? 'lower' : 'mid'; const bueno = bear ? at === 'upper' : at === 'lower', malo = bear ? at === 'lower' : at === 'upper'; votos.push(bueno ? 1 : malo ? -1 : 0);
      E.push(`${d.nom}: price is at the ${at} band. ${bueno ? 'That is the same pullback zone as the ' + col + ' line: ' + lado + ' on the rejection.' : malo ? 'Price is stretched away from the cycle: do not chase, let it come back.' : 'Mid band: no edge here, wait.'}`);
      S2.push(`${d.nom}: el precio está en la banda ${at === 'upper' ? 'superior' : at === 'lower' ? 'inferior' : 'media'}. ${bueno ? 'Es la misma zona de retroceso que la línea ' + colEs + ': ' + ladoEs + ' al rechazo.' : malo ? 'El precio está estirado lejos del ciclo: no persigas, deja que vuelva.' : 'Banda media: sin ventaja aquí, espera.'}`); }
    else if (id === 'supertrend' || id === 'psar') { const dd = d.dir; if (dd == null) return; const a = alin(dd); votos.push(a ? 0 : 1); E.push(`${d.nom} ${a ? 'points the same way as the cycle' : 'has flipped against the cycle on the short term: that is a counter move, not a cycle change (only the yellow line changes that), and counter moves are where the pullback entries come from'}.`); S2.push(`${d.nom} ${a ? 'apunta en la misma dirección que el ciclo' : 'se ha girado en contra del ciclo en el corto plazo: es un contramovimiento, no un cambio de ciclo (eso solo lo cambia la línea amarilla), y de los contramovimientos salen las entradas de retroceso'}.`); }
    else if (id === 'ichimoku') { const a = L[2], b = L[3]; if (a == null || b == null) return; const top = Math.max(a, b), bot = Math.min(a, b), pos = px > top ? 'above' : px < bot ? 'below' : 'inside'; const ok = bear ? pos === 'below' : pos === 'above'; votos.push(ok ? 0 : (pos === 'inside' ? 1 : -1));
      E.push(`Ichimoku: price is ${pos} the cloud. ${ok ? 'The cloud agrees with the cycle.' : pos === 'inside' ? 'Inside the cloud price is deciding: that is usually the pullback area, wait for the rejection.' : 'The cloud disagrees with the cycle: be more selective and take profits earlier.'}`);
      S2.push(`Ichimoku: el precio está ${pos === 'above' ? 'por encima' : pos === 'below' ? 'por debajo' : 'dentro'} de la nube. ${ok ? 'La nube está de acuerdo con el ciclo.' : pos === 'inside' ? 'Dentro de la nube el precio está decidiendo: suele ser la zona de retroceso, espera el rechazo.' : 'La nube discrepa del ciclo: sé más selectivo y toma beneficios antes.'}`); }
    else if (L.length && L[0] != null) { const m = L[0], above = px > m, a = bear ? !above : above, nm = d.nom + (d.params && d.params.periodo ? ' ' + d.params.periodo : ''); const cerca = Math.abs(px - m) / px < 0.004; votos.push(a ? (cerca ? 1 : 0) : 1);
      E.push(`${nm} at ${f(m)}: price is ${above ? 'above' : 'below'} it${cerca ? ' and right on it' : ''}. ${a ? (cerca ? 'Price is testing it from the right side: if that test lines up with the ' + col + ' line it is a quality entry.' : 'It agrees with the cycle.') : 'Price is on the wrong side of it for now: that is the pullback; a rejection there, together with the ' + col + ' line, is the ' + lado + '.'}`);
      S2.push(`${nm} en ${f(m)}: el precio está ${above ? 'por encima' : 'por debajo'}${cerca ? ' y justo encima de ella' : ''}. ${a ? (cerca ? 'El precio la está probando desde el lado correcto: si esa prueba coincide con la línea ' + colEs + ' es una entrada de calidad.' : 'Está de acuerdo con el ciclo.') : 'El precio está de momento del lado equivocado: ese es el retroceso; un rechazo ahí, junto con la línea ' + colEs + ', es el ' + ladoEs + '.'}`); }
    else if (v != null) { momRead(d.nom, dir(v), ' ' + f(v)); } });
  if (!E.length) return null;
  // conclusión conjunta (1 o 2 indicadores)
  let fin = '', finEs = '';
  if (votos.length) { const s = votos.reduce((a, b) => a + b, 0), pos = votos.filter((x) => x > 0).length, neg = votos.filter((x) => x < 0).length;
    if (neg && !pos) { fin = ` Bottom line: price looks stretched, not pulling back. No entry now; wait for the ${col} line.`; finEs = ` En resumen: el precio está estirado, no en retroceso. Sin entrada ahora; espera la línea ${colEs}.`; }
    else if (pos && neg) { fin = ` Bottom line: they disagree, which is normal mid-pullback. Do not guess: let the candle that touches the ${col} line and closes back decide.`; finEs = ` En resumen: se contradicen, algo normal a mitad de un retroceso. No adivines: que decida la vela que toque la línea ${colEs} y cierre de vuelta.`; }
    else if (s > 0) { fin = ` Bottom line: ${pos > 1 ? 'they line up' : 'it lines up'} with the system: the pullback is ripe. If the ${col} line gets rejected, that is a quality ${lado}.`; finEs = ` En resumen: ${pos > 1 ? 'coinciden' : 'coincide'} con el sistema: el retroceso está maduro. Si la línea ${colEs} rechaza, es un ${ladoEs} de calidad.`; }
    else { fin = ` Bottom line: nothing against the cycle; the thresholds lead and these just confirm.`; finEs = ` En resumen: nada en contra del ciclo; mandan los umbrales y estos solo confirman.`; } }
  return { en: 'Your indicators: ' + E.join(' ') + fin, es: 'Tus indicadores: ' + S2.join(' ') + finEs };
}

/* ───────────── dibujo ───────────── */
function etiquetaDer(g, x1, y, txt, bg, fg) {   // etiqueta SÓLIDA en el borde derecho con punta a la izquierda; devuelve la x de la punta
  g.save(); g.font = '700 10.5px "Plus Jakarta Sans",system-ui,sans-serif'; const tw = g.measureText(txt).width, w = tw + 14, h = 18, x = x1 - w - 6, tip = x - 7;
  g.fillStyle = bg; g.beginPath(); g.moveTo(tip, y); g.lineTo(x, y - h / 2); g.lineTo(x + w, y - h / 2); g.lineTo(x + w, y + h / 2); g.lineTo(x, y + h / 2); g.closePath(); g.fill();
  g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, x + 7, y + 0.5); g.restore();
  return { tip, x, w, h };
}
const DASH = { dashed: [6, 4], dotted: [1.5, 3] };
function trazo(g, o) { g.lineWidth = Math.max(1, o.w || 1); g.setLineDash(DASH[o.ls] || []); }
function lineaGestion(g, X, Y, i0, x1, price, o, txt, bg, fg, id, hit) {
  const y = Y(price); if (y == null || !isFinite(y)) return;
  const xa = Math.max(0, X(i0) ?? 0);
  g.save(); g.font = '700 10.5px "Plus Jakarta Sans",system-ui,sans-serif'; const tip = x1 - (g.measureText(txt).width + 14) - 6 - 7; g.restore();
  g.save(); g.strokeStyle = o.col; trazo(g, o); g.beginPath(); g.moveTo(xa, y + 0.5); g.lineTo(tip, y + 0.5); g.stroke(); g.restore();   // la línea TERMINA en la punta de la etiqueta
  const e = etiquetaDer(g, x1, y, txt, bg, fg);
  hit.push({ id, pts: [[xa, y], [tip, y]] }); hit.push({ id, rect: [e.tip, y - e.h / 2, e.w + 7, e.h] });
}
const _spr = new Map();
function spriteSenal(txt, col, arriba, sc, dpr) {   // etiqueta pre-pintada (texto + punta + brillo) para moverla con subpíxel
  const key = txt + '|' + col + '|' + (arriba ? 1 : 0) + '|' + sc.toFixed(2) + '|' + dpr; let c = _spr.get(key); if (c) return c;
  const pad = 12, fs = 10 * sc, w0 = Math.ceil(txt.length * fs * 0.62 + 12 * sc), h0 = Math.ceil(16 * sc), W = w0 + pad * 2, H = h0 + 6 + pad * 2;
  const cv = document.createElement('canvas'); cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr); const g = cv.getContext('2d'); g.scale(dpr, dpr);
  g.font = '800 ' + fs.toFixed(1) + 'px "Plus Jakarta Sans",system-ui,sans-serif'; const w = Math.ceil(g.measureText(txt).width + 12 * sc), h = h0, bx = (W - w) / 2, by = arriba ? pad : pad + 6, x = W / 2;
  g.shadowColor = rgba(col, .6); g.shadowBlur = 9; g.fillStyle = col; rr(g, bx, by, w, h, 4); g.fill();
  g.beginPath(); if (arriba) { g.moveTo(x - 4, by + h); g.lineTo(x + 4, by + h); g.lineTo(x, by + h + 5); } else { g.moveTo(x - 4, by); g.lineTo(x + 4, by); g.lineTo(x, by - 5); } g.closePath(); g.fill();
  g.shadowBlur = 0; g.fillStyle = '#eeff03'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x, by + h / 2 + 0.5);
  c = { cv, W, H, w, h, bx, by, pad }; if (_spr.size > 40) _spr.clear(); _spr.set(key, c); return c;
}
function senalFlotante(g, x, y, txt, col, arriba, now, cur, hit) {   // BUY debajo / SELL encima, flotando (misma onda que Reaction Zones)
  const bob = Math.sin(now / 680 + x * 0.045) * 2.6, dpr = Math.min(2, window.devicePixelRatio || 1);
  const s0 = spriteSenal(txt, col, arriba, 1, dpr);
  let bx = x - s0.w / 2, by = (arriba ? y - s0.h - 9 : y + 9) + bob, sc = 1;
  if (cur && cur.x >= bx - 4 && cur.x <= bx + s0.w + 4 && cur.y >= by - 4 && cur.y <= by + s0.h + 4) sc = 1.22;   // zoom al pasar el cursor
  const sp = sc === 1 ? s0 : spriteSenal(txt, col, arriba, sc, dpr);
  const cx = x, cy = by + s0.h / 2; bx = cx - sp.w / 2; by = cy - sp.h / 2;
  g.drawImage(sp.cv, bx - sp.bx, by - sp.by, sp.W, sp.H);   // coordenadas fraccionarias: el navegador interpola, sin "fotogramas"
  hit.push({ id: 'signal', rect: [bx, by, sp.w, sp.h] });
}

function dibujar(g, W, H, S) {
  const v = S.velas; if (!v || !v.length || !S.chart || !S.serie) return;
  if (S._parcial) { S._stHit = []; return; }   // datos a medias (solo la primera página): se espera al historial para no pintar un umbral falso
  const bot = S.bot, inp = bot.in, st = bot.st;
  const cfgKey = JSON.stringify([inp, S.tf, S.activo && S.activo.s]);
  if (S._fetchAt !== _at || cfgKey !== _cfgKey) {
    const nuevo = S._fetchAt !== _at; _at = S._fetchAt; _cfgKey = cfgKey;
    ST = evaluar(S); S._ST = ST;
    if (ST) {
      if (nuevo) detectarSenalCerrada(S, ST);
      try { narrar(S, ST); } catch (e) { try { console.error('[strendbot] analista', e); } catch (_) {} }
      if (API && API.lineaST) {   // umbral como dos series nativas (alcista/bajista): entra en el autoescalado como en TradingView
        const upD = [], dnD = [];
        for (let i = 0; i < v.length; i++) { const t = v[i].time; if (ST.tr[i] === 1 && ST.up[i] != null) { upD.push({ time: t, value: ST.up[i] }); dnD.push({ time: t }); } else if (ST.tr[i] === -1 && ST.dn[i] != null) { dnD.push({ time: t, value: ST.dn[i] }); upD.push({ time: t }); } else { upD.push({ time: t }); dnD.push({ time: t }); } }
        try { API.lineaST(upD, dnD); } catch (_) {}
      }
      if (API && API.lineaRX) { const rD = [], gD = []; for (let i = 0; i < v.length; i++) { const t = v[i].time; if (ST.rx[i] == null) { rD.push({ time: t }); gD.push({ time: t }); } else if (ST.tr[i] === -1) { rD.push({ time: t, value: ST.rx[i] }); gD.push({ time: t }); } else { gD.push({ time: t, value: ST.rx[i] }); rD.push({ time: t }); } } try { API.lineaRX(rD, gD); } catch (_) {} }
      if (API && API.colorVelas) { try { API.colorVelas(ST.tr); } catch (_) {} }
    }
  }
  if (!ST) return;
  { const est = estadoDe(v, ST);
    if (est !== S._rxEst) { S._rxEst = est; try { narrar(S, ST); } catch (_) {} } }
  if (bot.oculto) { S._stHit = []; return; }
  const n = v.length, ts = S.chart.timeScale(), serie = S.serie, now = performance.now(), cur = S._cursor;
  let x1 = W; try { x1 = ts.width() || W; } catch (_) {}
  let y1 = H; try { const pn = S.chart.panes(); y1 = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) {}
  const X = (i) => { try { const c = ts.logicalToCoordinate(i); return c == null ? null : c; } catch (_) { return null; } };
  const Y = (p) => { try { const c = serie.priceToCoordinate(p); return c == null ? null : c; } catch (_) { return null; } };
  let vr = null; try { vr = ts.getVisibleLogicalRange(); } catch (_) {}
  const iA = vr ? Math.max(0, Math.floor(vr.from) - 1) : 0, iB = vr ? Math.min(n - 1, Math.ceil(vr.to) + 1) : n - 1;
  const hit = []; S._stHit = hit;
  g.save(); g.beginPath(); g.rect(0, 0, x1, y1); g.clip();

  // ── Zona de impulso: relleno entre ohlc4 y el umbral, por tramo de tendencia (Impulse Zone Visual Delimitation) ──
  if (inp.impulse) {
    const tramo = (cond, colObj) => { if (!colObj.on || !(colObj.a > 0)) return; g.fillStyle = rgba(colObj.col, colObj.a); let seg = [];
      const flush = () => { if (seg.length > 1) { g.beginPath(); seg.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); for (let k = seg.length - 1; k >= 0; k--) g.lineTo(seg[k][0], seg[k][2]); g.closePath(); g.fill(); } seg = []; };
      for (let i = iA; i <= iB; i++) { if (!cond(i)) { flush(); continue; } const band = ST.tr[i] === 1 ? ST.up[i] : ST.dn[i]; const x = X(i), ym = Y((v[i].open + v[i].high + v[i].low + v[i].close) / 4), yb = Y(band); if (x == null || ym == null || yb == null) { flush(); continue; } seg.push([x, ym, yb]); } flush(); };
    tramo((i) => ST.tr[i] === 1, st.hlBull); tramo((i) => ST.tr[i] === -1, st.hlBear);
  }
  // ── Bandas entre EMAs (1-3 y 4-6), solo si alguna EMA del par está visible ──
  const emaOn = (k) => st.ema[k] && st.ema[k].on;
  if (inp.emaBand) {
    const banda = (a, b, colObj) => { if (!colObj.on || !(colObj.a > 0) || !(emaOn(a) || emaOn(b))) return; const ea = ST.emas[a], eb = ST.emas[b]; g.fillStyle = rgba(colObj.col, colObj.a); let seg = [];
      const flush = () => { if (seg.length > 1) { g.beginPath(); seg.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); for (let k = seg.length - 1; k >= 0; k--) g.lineTo(seg[k][0], seg[k][2]); g.closePath(); g.fill(); } seg = []; };
      for (let i = iA; i <= iB; i++) { if (ea[i] == null || eb[i] == null) { flush(); continue; } const x = X(i), ya = Y(ea[i]), yb = Y(eb[i]); if (x == null || ya == null || yb == null) { flush(); continue; } seg.push([x, ya, yb]); } flush(); };
    banda(0, 2, st.bandA); banda(3, 5, st.bandB);
  }
  // ── EMAs visibles ──
  ST.emas.forEach((e, k) => {
    if (!emaOn(k)) return;
    g.save(); g.strokeStyle = st.ema[k].col; trazo(g, st.ema[k]); g.beginPath(); let pen = false; const pts = [];
    for (let i = iA; i <= iB; i++) { const val = e[i]; if (val == null) { pen = false; continue; } const x = X(i), y = Y(val); if (x == null || y == null) { pen = false; continue; } if (!pen) { g.moveTo(x, y); pen = true; } else g.lineTo(x, y); pts.push([x, y]); }
    g.stroke(); g.restore(); if (pts.length > 1) hit.push({ id: 'ema' + (k + 1), pts });
  });
  // ── Umbral de la tendencia (amarillo) y umbral de reacción (rojo/verde): cada tramo NACE en la señal y MUERE en la
  //    contraria. Se pintan aquí, tramo a tramo, para que nunca se una un tramo con el siguiente. ──
  const tramos = (valDe, estiloDe, id) => {
    let pts = [], prevT = null, o = null;
    const flush = () => { if (pts.length > 1 && o) { g.save(); g.strokeStyle = o.col; trazo(g, Object.assign({ w: 2 }, o)); g.lineJoin = 'round'; g.beginPath(); pts.forEach((q, k) => k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke(); g.restore(); hit.push({ id, pts }); } pts = []; };
    for (let i = iA; i <= iB; i++) { const t = ST.tr[i], so = estiloDe(t), val = valDe(i, t); if (!so || !so.on || val == null) { flush(); prevT = null; continue; } if (prevT != null && t !== prevT) flush(); if (!pts.length) o = so; const x = X(i), y = Y(val); if (x == null || y == null) { flush(); prevT = null; continue; } pts.push([x, y]); prevT = t; }
    flush();
  };
  tramos((i, t) => (t === 1 ? ST.up[i] : ST.dn[i]), (t) => (t === 1 ? st.bullTrend : st.bearTrend), 'st');
  if (inp.reaction !== false) tramos((i) => ST.rx[i], (t) => (t === 1 ? st.rxBull : st.rxBear), 'rx');
  // ── Inicio de tendencia (circulito), mira ⌖ y trayectoria en la vela del cambio ──
  const mk = (arr, buy) => arr.forEach((i) => { if (i < iA || i > iB) return; const x = X(i); if (x == null) return;
    const stObj = buy ? st.bullStart : st.bearStart, band = buy ? ST.up[i] : ST.dn[i];
    if (stObj.on && band != null) { const yb = Y(stObj.loc === 'Above bar' ? v[i].high : stObj.loc === 'Below bar' ? v[i].low : band); if (yb != null) { g.fillStyle = stObj.col; g.beginPath(); g.arc(x, yb, 3.4, 0, 7); g.fill(); } }
    { const ye = Y(v[i].close); if (ye != null && inp.tpsl) { g.save(); g.fillStyle = '#fbff00'; g.shadowColor = '#fbff00'; g.shadowBlur = 6; g.beginPath(); g.arc(x, ye, 4.2, 0, 7); g.fill(); g.restore(); } }   // Entrada 1: AQUÍ se entra
    if (inp.sight) { const so = buy ? st.sightBuy : st.sightSell; if (so.on) { const ys = Y(buy ? v[i].high * 1.005 : v[i].low * 0.995); if (ys != null) { g.save(); g.fillStyle = so.col; g.font = '700 15px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('⌖', x, ys); g.restore(); } } }
    if (+inp.skew) {   // trayectoria parabólica (12 tramos), como f_dibujarTrayectoriaParabolica
      const tick = (S._tick || 0.00001) * (+inp.skew), base = buy ? v[i].high * 1.005 : v[i].low * 0.995;
      g.save(); g.strokeStyle = rgba(buy ? '#15fd00' : '#fd0000', .75); g.lineWidth = 2; g.beginPath(); let first = true;
      for (let k = 0; k <= 12; k++) { const yy = Y(buy ? base + tick * k * k : base - tick * k * k), xx = X(i + k); if (xx == null || yy == null) continue; if (first) { g.moveTo(xx, yy); first = false; } else g.lineTo(xx, yy); }
      g.stroke(); g.restore();
    } });
  mk(ST.buys, true); mk(ST.sells, false);
  // ── Umbral de reacción: puntos TITILANTES en cada toque del ciclo vigente (cuántas oportunidades hubo) + hover ──
  if (inp.reaction !== false && inp.dots !== false) { const rxo = ST.trend === -1 ? st.rxBear : st.rxBull;
    if (rxo.on) {
      const pul = 0.5 + 0.5 * Math.sin(now / 420);
      (ST.poss || []).forEach((q) => { const o = q.side === 'short' ? st.rxBear : st.rxBull; if (!o.on) return; (q.toques || []).forEach((i) => { if (i < iA || i > iB) return; const x = X(i), y = Y(ST.rx[i]); if (x == null || y == null) return;
        g.save(); g.fillStyle = rgba(o.col, .18 + .22 * (1 - pul)); g.beginPath(); g.arc(x, y, 5 + 6 * pul, 0, 7); g.fill();
        g.fillStyle = o.col; g.shadowColor = o.col; g.shadowBlur = 8; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); g.restore();
        hit.push({ id: 'rx', rect: [x - 6, y - 6, 12, 12] }); }); });
    } }
  // ── Gestión: cada posición dibuja sus 5 niveles desde su señal hasta la señal contraria (tramos, sin etiqueta, como
  //    en TradingView); la posición ACTIVA llega hasta el borde derecho y termina en su etiqueta sólida ──
  if (inp.tpsl) {
    const COL = { lo1: '#fbff00', lo2: '#a35a12', lo3: '#8b1016' };
    (ST.poss || []).forEach((q) => {
      const act = q.to == null; if (!act && (q.to < iA || q.i > iB)) return;
      if (act && q.i > iB) return;                       // la señal queda a la derecha de lo que se ve: nada que pintar
      const presente = iB >= n - 2;                       // etiquetas solo mirando el presente; en el pasado, líneas limpias
      const L = q.side === 'long', k = L ? 'L' : 'S';
      const xs = X(q.i); if (xs != null) { g.save(); g.strokeStyle = L ? st.buy.col : st.sell.col; g.lineWidth = 1; g.setLineDash([3, 4]); g.globalAlpha = .55; g.beginPath(); g.moveTo(xs + 0.5, 0); g.lineTo(xs + 0.5, y1); g.stroke(); g.restore(); }
      if (act && presente) {
        const row = (key, price, txt, bg, fg) => { const o = st[key + k]; if (!o || !o.on) return; lineaGestion(g, X, Y, q.i, x1, price, o, txt, bg, fg, key, hit); };
        row('lo1', q.entry, 'Entry 1', COL.lo1, '#000');
        row('lo2', q.lo2, 'Entry 2', COL.lo2, '#fff');
        row('lo3', q.lo3, 'Entry 3', COL.lo3, '#f5fd01');
        row('tp1', q.tp1, 'TP1 +25%', L ? '#1a8f3a' : '#8c1118', '#fff');
        row('tp2', q.tp2, 'TP2 +50%', L ? '#1a8f3a' : '#8c1118', '#fff');
      } else {
        const xa = X(q.i), xb = act ? x1 : X(q.to); if (xa == null || xb == null) return;
        const seg = (key, price) => { const o = st[key + k]; if (!o || !o.on) return; const y = Y(price); if (y == null) return; g.save(); g.strokeStyle = o.col; trazo(g, o); g.beginPath(); g.moveTo(Math.max(0, xa), y + 0.5); g.lineTo(xb, y + 0.5); g.stroke(); g.restore(); hit.push({ id: key, pts: [[Math.max(0, xa), y], [xb, y]] }); };
        seg('lo1', q.entry); seg('lo2', q.lo2); seg('lo3', q.lo3); seg('tp1', q.tp1); seg('tp2', q.tp2);
      }
    });
  }
  // ── BUY / SELL flotantes, pegados a la vela del cambio (Execution Trigger Visualization) ──
  if (inp.triggers) {
    const sg = (arr, buy) => arr.forEach((i) => { if (i < iA || i > iB) return; const o = buy ? st.buy : st.sell; if (!o.on) return; const arriba = o.loc ? (o.loc === 'Above bar') : !buy, band = buy ? ST.up[i] : ST.dn[i], x = X(i), y = Y(o.loc === 'Above bar' ? v[i].high : o.loc === 'Below bar' ? v[i].low : (band != null ? band : (buy ? v[i].low : v[i].high))); if (x == null || y == null) return; senalFlotante(g, x, y, buy ? 'BUY' : 'SELL', o.col, arriba, now, cur, hit); });
    sg(ST.buys, true); sg(ST.sells, false);
    (ST.rechazos || []).forEach((i) => { const j = i + 1; if (j < iA || j > iB || j >= n) return; const buy = ST.tr[i] === 1, o = buy ? st.buy : st.sell; if (!o.on) return; const x = X(j), y = Y(buy ? v[j].low : v[j].high); if (x == null || y == null) return; senalFlotante(g, x, y, buy ? 'BUY' : 'SELL', o.col, !buy, now, cur, hit); });
  }
  g.restore();
}
