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
  in: { atrLen: 2, src: 'hl2', mult: 19, adaptive: true, triggers: true, impulse: true, sight: false, ema: EMA_DEF.slice(), skew: 0, chromatic: false, emaBand: true, console: false, tpsl: true, lev: 10 },
  st: {
    bullTrend: { on: true, col: '#fbff00' }, bullStart: { on: true, col: '#fdf900' }, buy: { on: true, col: '#01fe0a' }, sightBuy: { on: true, col: '#01fc09' },
    bearTrend: { on: true, col: '#fbff00' }, bearStart: { on: true, col: '#fdf900' }, sell: { on: true, col: '#ff0202' }, sightSell: { on: true, col: '#ff0202' },
    ema: [0, 1, 2, 3, 4, 5].map(() => ({ on: false, col: '#75036c' })),
    barUp: '#089b0d', barDn: '#ff0202',
    lo1L: { on: true, col: '#fbff00' }, lo2L: { on: true, col: '#fbff00' }, lo3L: { on: true, col: '#fbff00' }, tp1L: { on: true, col: '#03ff0b' }, tp2L: { on: true, col: '#01ff09' },
    lo1S: { on: true, col: '#fbff00' }, lo2S: { on: true, col: '#fbff00' }, lo3S: { on: true, col: '#fbff00' }, tp1S: { on: true, col: '#ff0202' }, tp2S: { on: true, col: '#fe0202' },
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

function evaluar(S) {
  const v = S.velas, n = v.length, inp = (S.bot && S.bot.in) || DEFAULTS.in;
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
  return { up, dn, tr, buys, sells, pos, poss, emas, trend: tr[n - 1], last: v[n - 1] };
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
}
export function resetSenal() { _lastClosedTime = null; _pend = null; }

/* ───────────── analista ───────────── */
const TF_OK = { '5m': 1, '10m': 1, '15m': 1 };
function narrar(S, st) {
  if (!API || !API.analista) return;
  const inp = S.bot.in, tf = S.tf, tfOK = !!TF_OK[tf], bull = st.trend === 1, p = st.pos, par = (S.activo && (S.activo.id + '/USDT')) || 'the pair', lev = +inp.lev || 10, tfTxt = String(tf).toUpperCase();
  const v = S.velas, n = v.length, px = v[n - 1].close, pct = (a, b) => ((a / b - 1) * 100), f = fmt;
  const pc = (x) => (x >= 0 ? '+' : '') + x.toFixed(2) + '%';
  const en = {}, es = {};
  en.v = (bull ? 'BULLISH' : 'BEARISH') + (p ? (' · ' + (p.side === 'long' ? 'BUY' : 'SELL') + ' active') : '');
  es.v = (bull ? 'ALCISTA' : 'BAJISTA') + (p ? (' · ' + (p.side === 'long' ? 'BUY' : 'SELL') + ' activa') : '');
  if (!p) {
    en.lead = `${par} (${tfTxt}) is ${bull ? 'above' : 'below'} the yellow threshold, so the cycle is ${bull ? 'bullish' : 'bearish'}, but there is no signal in the loaded history yet. Price ${f(px)}.`;
    es.lead = `${par} (${tfTxt}) está ${bull ? 'por encima' : 'por debajo'} del umbral amarillo, así que el ciclo es ${bull ? 'alcista' : 'bajista'}, pero aún no hay una señal en el historial cargado. Precio ${f(px)}.`;
    en.steps = ['A wick through the yellow line means nothing. The cycle flips when a candle CLOSES on the other side; the alert fires when the next candle opens and closes there too.', 'On the flip: Limit Order 1 at market, Limit 2 at 2.5% against, Limit 3 at 5% against.', `${lev}x isolated. Turn on the bell (top bar) to get sound and a browser notification on each confirmed BUY or SELL.`];
    es.steps = ['Una mecha a través de la línea amarilla no vale nada. El ciclo cambia cuando una vela CIERRA al otro lado; la alerta salta cuando la siguiente vela nace y cierra también allí.', 'En el cambio: Orden Límite 1 a mercado, Límite 2 a 2.5% en contra, Límite 3 a 5% en contra.', `${lev}x aislado. Activa la campana (barra superior) para recibir sonido y notificación del navegador en cada BUY o SELL confirmada.`];
  } else {
    const L = p.side === 'long', sig = L ? 'BUY' : 'SELL', age = n - 1 - p.i, dEntry = pct(px, p.entry) * (L ? 1 : -1);   // dEntry: a favor (+) o en contra (−) desde el Límite 1
    const since = v[p.i] ? new Date(v[p.i].time * 1000) : null, when = since ? since.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    const whenEs = since ? since.toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    let fase, faseEs;
    if (p.tp2Hit) { fase = `TP2 ${f(p.tp2)} was reached: the whole plan is done (+50% at ${lev}x on Limit 1). Anything left should already be closed or on a breakeven stop.`; faseEs = `TP2 ${f(p.tp2)} ya se alcanzó: el plan está cumplido (+50% a ${lev}x en el Límite 1). Lo que quede debería estar cerrado o con stop a la entrada.`; }
    else if (p.tp1Hit) { fase = `TP1 ${f(p.tp1)} was reached (+25% at ${lev}x). The stop of every open entry must be at its entry price; only TP2 ${f(p.tp2)} (${pc(Math.abs(pct(p.tp2, px)))} away) remains.`; faseEs = `TP1 ${f(p.tp1)} ya se alcanzó (+25% a ${lev}x). El stop de cada entrada abierta debe estar en su precio de entrada; solo falta TP2 ${f(p.tp2)} (a ${pc(Math.abs(pct(p.tp2, px)))}).`; }
    else if (p.l3) { fase = `Price went ${pc(-5)} against: Limits 1, 2 and 3 are all filled. Limit 1 is stopped at the Limit 2 level, Limit 2 at the Limit 3 level; Limit 3 now targets Limit 1 ${f(p.entry)} with its stop at ${f(p.sl3)}.`; faseEs = `El precio fue ${pc(-5)} en contra: los Límites 1, 2 y 3 están llenos. El Límite 1 se detiene en el nivel del Límite 2, el 2 en el del 3; el Límite 3 busca ahora el Límite 1 ${f(p.entry)} con stop en ${f(p.sl3)}.`; }
    else if (p.act) { fase = `Limit 2 ${f(p.lo2)} is filled (price went 2.5% against). Limit 1 is now stopped at that level; Limit 2 targets TP1 ${f(p.tp1)} and its stop is Limit 3 ${f(p.lo3)}.`; faseEs = `El Límite 2 ${f(p.lo2)} está lleno (el precio fue 2.5% en contra). El Límite 1 queda detenido en ese nivel; el Límite 2 busca TP1 ${f(p.tp1)} y su stop es el Límite 3 ${f(p.lo3)}.`; }
    else { fase = `Only Limit 1 is in. Price is ${pc(dEntry)} from the entry (${dEntry >= 0 ? 'in favour' : 'against'}). Limit 2 ${f(p.lo2)} and Limit 3 ${f(p.lo3)} are resting; the first target is TP1 ${f(p.tp1)}, ${pc(Math.abs(pct(p.tp1, px)))} away.`; faseEs = `Solo está dentro el Límite 1. El precio va ${pc(dEntry)} respecto a la entrada (${dEntry >= 0 ? 'a favor' : 'en contra'}). El Límite 2 ${f(p.lo2)} y el Límite 3 ${f(p.lo3)} esperan; el primer objetivo es TP1 ${f(p.tp1)}, a ${pc(Math.abs(pct(p.tp1, px)))}.`; }
    en.lead = `${sig} on ${par} ${tfTxt} since ${when} (${age} candles ago) from ${f(p.entry)}. Price now ${f(px)}. ${fase}`;
    es.lead = `${sig} en ${par} ${tfTxt} desde ${whenEs} (hace ${age} velas) a ${f(p.entry)}. Precio ahora ${f(px)}. ${faseEs}`;
    en.steps = [
      `Limit 1 ${f(p.entry)} → TP2 ${f(p.tp2)} (+50% at ${lev}x). Stop: the Limit 2 level ${f(p.lo2)}.`,
      `Limit 2 ${f(p.lo2)} → TP1 ${f(p.tp1)} (+25% at ${lev}x). Stop: the Limit 3 level ${f(p.lo3)}.`,
      `Limit 3 ${f(p.lo3)} → Limit 1 ${f(p.entry)}. Stop: ${f(p.sl3)} (2.5% beyond).`,
      `Halfway to each target take a partial and move that entry's stop to breakeven. A confirmed ${L ? 'SELL' : 'BUY'} cancels everything and opens the other side.`];
    es.steps = [
      `Límite 1 ${f(p.entry)} → TP2 ${f(p.tp2)} (+50% a ${lev}x). Stop: el nivel del Límite 2 ${f(p.lo2)}.`,
      `Límite 2 ${f(p.lo2)} → TP1 ${f(p.tp1)} (+25% a ${lev}x). Stop: el nivel del Límite 3 ${f(p.lo3)}.`,
      `Límite 3 ${f(p.lo3)} → Límite 1 ${f(p.entry)}. Stop: ${f(p.sl3)} (2.5% más allá).`,
      `A mitad de camino de cada objetivo toma parcial y lleva el stop de esa entrada a la entrada. Una ${L ? 'SELL' : 'BUY'} confirmada lo cancela todo y abre el otro lado.`];
  }
  en.risk = tfOK ? `Tuned for 5m to 15m. Support only, not financial advice: signals guarantee nothing and every decision is yours.` : `You are on ${tfTxt}. This system performs best on 5m to 15m; outside that range the signals lose reliability. Support only, not financial advice.`;
  es.risk = tfOK ? `Calibrado para 5m a 15m. Solo apoyo, no es asesoría financiera: las señales no garantizan nada y cada decisión es tuya.` : `Estás en ${tfTxt}. Este sistema rinde mejor en 5m a 15m; fuera de ese rango las señales pierden fiabilidad. Solo apoyo, no es asesoría financiera.`;
  API.analista({ en, es });
}

/* ───────────── dibujo ───────────── */
function etiquetaDer(g, x1, y, txt, bg, fg) {   // etiqueta SÓLIDA en el borde derecho con punta a la izquierda; devuelve la x de la punta
  g.save(); g.font = '700 10.5px "Saira Condensed",sans-serif'; const tw = g.measureText(txt).width, w = tw + 14, h = 18, x = x1 - w - 6, tip = x - 7;
  g.fillStyle = bg; g.beginPath(); g.moveTo(tip, y); g.lineTo(x, y - h / 2); g.lineTo(x + w, y - h / 2); g.lineTo(x + w, y + h / 2); g.lineTo(x, y + h / 2); g.closePath(); g.fill();
  g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, x + 7, y + 0.5); g.restore();
  return { tip, x, w, h };
}
const DASH = { dashed: [6, 4], dotted: [1.5, 3] };
function trazo(g, o) { g.lineWidth = Math.max(1, o.w || 1); g.setLineDash(DASH[o.ls] || []); }
function lineaGestion(g, X, Y, i0, x1, price, o, txt, bg, fg, id, hit) {
  const y = Y(price); if (y == null || !isFinite(y)) return;
  const xa = Math.max(0, X(i0) ?? 0);
  g.save(); g.font = '700 10.5px "Saira Condensed",sans-serif'; const tip = x1 - (g.measureText(txt).width + 14) - 6 - 7; g.restore();
  g.save(); g.strokeStyle = o.col; trazo(g, o); g.beginPath(); g.moveTo(xa, y + 0.5); g.lineTo(tip, y + 0.5); g.stroke(); g.restore();   // la línea TERMINA en la punta de la etiqueta
  const e = etiquetaDer(g, x1, y, txt, bg, fg);
  hit.push({ id, pts: [[xa, y], [tip, y]] }); hit.push({ id, rect: [e.tip, y - e.h / 2, e.w + 7, e.h] });
}
const _spr = new Map();
function spriteSenal(txt, col, arriba, sc, dpr) {   // etiqueta pre-pintada (texto + punta + brillo) para moverla con subpíxel
  const key = txt + '|' + col + '|' + (arriba ? 1 : 0) + '|' + sc.toFixed(2) + '|' + dpr; let c = _spr.get(key); if (c) return c;
  const pad = 12, fs = 10 * sc, w0 = Math.ceil(txt.length * fs * 0.62 + 12 * sc), h0 = Math.ceil(16 * sc), W = w0 + pad * 2, H = h0 + 6 + pad * 2;
  const cv = document.createElement('canvas'); cv.width = Math.ceil(W * dpr); cv.height = Math.ceil(H * dpr); const g = cv.getContext('2d'); g.scale(dpr, dpr);
  g.font = '800 ' + fs.toFixed(1) + 'px "Saira Condensed",sans-serif'; const w = Math.ceil(g.measureText(txt).width + 12 * sc), h = h0, bx = (W - w) / 2, by = arriba ? pad : pad + 6, x = W / 2;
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
  const bot = S.bot, inp = bot.in, st = bot.st;
  const cfgKey = JSON.stringify([inp, S.tf, S.activo && S.activo.s]);
  if (S._fetchAt !== _at || cfgKey !== _cfgKey) {
    const nuevo = S._fetchAt !== _at; _at = S._fetchAt; _cfgKey = cfgKey;
    ST = evaluar(S); S._ST = ST;
    if (ST) {
      if (nuevo) detectarSenalCerrada(S, ST);
      narrar(S, ST);
      if (API && API.lineaST) {   // umbral como dos series nativas (alcista/bajista): entra en el autoescalado como en TradingView
        const upD = [], dnD = [];
        for (let i = 0; i < v.length; i++) { const t = v[i].time; if (ST.tr[i] === 1 && ST.up[i] != null) { upD.push({ time: t, value: ST.up[i] }); dnD.push({ time: t }); } else if (ST.tr[i] === -1 && ST.dn[i] != null) { dnD.push({ time: t, value: ST.dn[i] }); upD.push({ time: t }); } else { upD.push({ time: t }); dnD.push({ time: t }); } }
        try { API.lineaST(upD, dnD); } catch (_) {}
      }
      if (API && API.colorVelas) { try { API.colorVelas(ST.tr); } catch (_) {} }
    }
  }
  if (!ST) return;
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
  // ── Umbral: lo pinta LC; aquí sus puntos para el hover (con corte en cada cambio) ──
  { let pts = [], prevT = null; const flush = () => { if (pts.length > 1) hit.push({ id: 'st', pts }); pts = []; };
    for (let i = iA; i <= iB; i++) { const t = ST.tr[i]; const vis = t === 1 ? st.bullTrend.on : st.bearTrend.on; const val = t === 1 ? ST.up[i] : ST.dn[i]; if (!vis || val == null) { flush(); prevT = null; continue; } if (prevT != null && t !== prevT) flush(); const x = X(i), y = Y(val); if (x == null || y == null) { flush(); prevT = null; continue; } pts.push([x, y]); prevT = t; } flush(); }
  // ── Inicio de tendencia (circulito), mira ⌖ y trayectoria en la vela del cambio ──
  const mk = (arr, buy) => arr.forEach((i) => { if (i < iA || i > iB) return; const x = X(i); if (x == null) return;
    const stObj = buy ? st.bullStart : st.bearStart, band = buy ? ST.up[i] : ST.dn[i];
    if (stObj.on && band != null) { const yb = Y(stObj.loc === 'Above bar' ? v[i].high : stObj.loc === 'Below bar' ? v[i].low : band); if (yb != null) { g.fillStyle = stObj.col; g.beginPath(); g.arc(x, yb, 2.6, 0, 7); g.fill(); } }
    if (inp.sight) { const so = buy ? st.sightBuy : st.sightSell; if (so.on) { const ys = Y(buy ? v[i].high * 1.005 : v[i].low * 0.995); if (ys != null) { g.save(); g.fillStyle = so.col; g.font = '700 15px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('⌖', x, ys); g.restore(); } } }
    if (+inp.skew) {   // trayectoria parabólica (12 tramos), como f_dibujarTrayectoriaParabolica
      const tick = (S._tick || 0.00001) * (+inp.skew), base = buy ? v[i].high * 1.005 : v[i].low * 0.995;
      g.save(); g.strokeStyle = rgba(buy ? '#15fd00' : '#fd0000', .75); g.lineWidth = 2; g.beginPath(); let first = true;
      for (let k = 0; k <= 12; k++) { const yy = Y(buy ? base + tick * k * k : base - tick * k * k), xx = X(i + k); if (xx == null || yy == null) continue; if (first) { g.moveTo(xx, yy); first = false; } else g.lineTo(xx, yy); }
      g.stroke(); g.restore();
    } });
  mk(ST.buys, true); mk(ST.sells, false);
  // ── Gestión: cada posición dibuja sus 5 niveles desde su señal hasta la señal contraria (tramos, sin etiqueta, como
  //    en TradingView); la posición ACTIVA llega hasta el borde derecho y termina en su etiqueta sólida ──
  if (inp.tpsl) {
    const COL = { lo1: '#fbff00', lo2: '#a35a12', lo3: '#8b1016' };
    (ST.poss || []).forEach((q) => {
      const act = q.to == null; if (!act && (q.to < iA || q.i > iB)) return;
      const L = q.side === 'long', k = L ? 'L' : 'S';
      const xs = X(q.i); if (xs != null) { g.save(); g.strokeStyle = L ? st.buy.col : st.sell.col; g.lineWidth = 1; g.setLineDash([3, 4]); g.globalAlpha = .55; g.beginPath(); g.moveTo(xs + 0.5, 0); g.lineTo(xs + 0.5, y1); g.stroke(); g.restore(); }
      if (act) {
        const row = (key, price, txt, bg, fg) => { const o = st[key + k]; if (!o || !o.on) return; lineaGestion(g, X, Y, q.i, x1, price, o, txt, bg, fg, key, hit); };
        row('lo1', q.entry, 'Limit Order 1', COL.lo1, '#000');
        row('lo2', q.lo2, 'Limit Order 2', COL.lo2, '#fff');
        row('lo3', q.lo3, 'Limit Order 3', COL.lo3, '#f5fd01');
        row('tp1', q.tp1, 'TP1:Partial + 25%', L ? '#1a8f3a' : '#8c1118', '#fff');
        row('tp2', q.tp2, 'TP2: Profit + 50%', L ? '#1a8f3a' : '#8c1118', '#fff');
      } else {
        const xa = X(q.i), xb = X(q.to); if (xa == null || xb == null) return;
        const seg = (key, price) => { const o = st[key + k]; if (!o || !o.on) return; const y = Y(price); if (y == null) return; g.save(); g.strokeStyle = o.col; trazo(g, o); g.beginPath(); g.moveTo(Math.max(0, xa), y + 0.5); g.lineTo(xb, y + 0.5); g.stroke(); g.restore(); hit.push({ id: key, pts: [[Math.max(0, xa), y], [xb, y]] }); };
        seg('lo1', q.entry); seg('lo2', q.lo2); seg('lo3', q.lo3); seg('tp1', q.tp1); seg('tp2', q.tp2);
      }
    });
  }
  // ── BUY / SELL flotantes, pegados a la vela del cambio (Execution Trigger Visualization) ──
  if (inp.triggers) {
    const sg = (arr, buy) => arr.forEach((i) => { if (i < iA || i > iB) return; const o = buy ? st.buy : st.sell; if (!o.on) return; const arriba = o.loc ? (o.loc === 'Above bar') : !buy, x = X(i), y = Y(arriba ? v[i].high : v[i].low); if (x == null || y == null) return; senalFlotante(g, x, y, buy ? 'BUY' : 'SELL', o.col, arriba, now, cur, hit); });
    sg(ST.buys, true); sg(ST.sells, false);
  }
  g.restore();
}
