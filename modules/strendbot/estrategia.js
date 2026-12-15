/* estrategia.js · S Trend Bot — puerto fiel del indicador Pine "Cycle Identification System v4".
 *
 * Se engancha al shell (strendbot.js) por registrarEstrategia: el shell llama dibujar(g,W,H,S) cada frame
 * sobre el canvas fx. El estado se recalcula SOLO cuando llegan velas nuevas (S._fetchAt) o cambia un ajuste.
 *
 * NÚCLEO (igual que el Pine):
 *   - SuperTrend: ATR = ta.atr(2) (RMA del rango verdadero), src = hl2, multiplicador 19.
 *     arriba = src - 19*atr (ratchet: si close[1] > arriba1 -> max(arriba, arriba1))
 *     abajo  = src + 19*atr (ratchet: si close[1] < abajo1  -> min(abajo, abajo1))
 *     tendencia: -1 -> 1 si close > abajo1 ; 1 -> -1 si close < arriba1
 *     Esa línea (arriba en alcista, abajo en bajista) es el UMBRAL DE LA TENDENCIA: va en AMARILLO y visible
 *     (en el Pine estaba transparente). Cuando el precio la perfora, salta la señal LONG (BUY) o SHORT (SELL).
 *   - 6 EMAs (50/80/110/160/320/700), moradas, APAGADAS por default y activables desde la barra del indicador.
 *   - Gestión de posición (idéntica al Pine): en la señal, Entry 1 = close; Limit 2 = ±2.5%; Limit 3 = ±5%;
 *     TP1 = ±2.5% (+25% a 10x); TP2 = ±5% (+50% a 10x). La orden límite se "activa" cuando el cierre la toca;
 *     solo entonces cuentan TP1/TP2/SL. La señal contraria cierra y reabre la posición al otro lado.
 *   - Panel (dashboard) con Limit 1/2/3, TP1, TP2 y Tendencia | TF, como la tabla del Pine.
 *   - Señal confirmada al CIERRE de vela (como alertcondition por defecto): evita el parpadeo intravela.
 */

let API = null, _at = -1, _cfgKey = '', ST = null;

export function iniciar(api) {
  API = api;
  if (API && API.registrar) API.registrar(dibujar);
}

/* ───────────── utilidades ───────────── */
function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function dec(p) { const a = Math.abs(p); return a >= 1000 ? 2 : a >= 100 ? 2 : a >= 10 ? 3 : a >= 1 ? 4 : a >= 0.1 ? 5 : a >= 0.01 ? 6 : 8; }
export function fmt(p) { if (p == null || !isFinite(p)) return '--'; return p.toLocaleString('en-US', { minimumFractionDigits: dec(p), maximumFractionDigits: dec(p) }); }

/* ta.atr(len): RMA del rango verdadero, sembrada con la SMA de los primeros len valores (como Pine). */
function atrRMA(v, len) {
  const n = v.length, out = new Array(n).fill(null); let acc = 0, cnt = 0, rma = null;
  for (let i = 0; i < n; i++) {
    const h = v[i].high, l = v[i].low, pc = i > 0 ? v[i - 1].close : v[i].close;
    const tr = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    if (rma == null) { acc += tr; cnt++; if (cnt >= len) { rma = acc / len; out[i] = rma; } }
    else { rma = (rma * (len - 1) + tr) / len; out[i] = rma; }
  }
  return out;
}
/* ta.ema(src, len): alpha 2/(len+1), sembrada con la SMA(len) (como Pine). null hasta tener len barras. */
function emaPine(v, len) {
  const n = v.length, out = new Array(n).fill(null), a = 2 / (len + 1); let acc = 0, e = null;
  for (let i = 0; i < n; i++) {
    const c = v[i].close;
    if (e == null) { acc += c; if (i + 1 >= len) { e = acc / len; out[i] = e; } }
    else { e = a * c + (1 - a) * e; out[i] = e; }
  }
  return out;
}

/* ───────────── SuperTrend (Pine) + máquina de posición ───────────── */
const PER = 2, MULT = 19, EMA_LEN = [50, 80, 110, 160, 320, 700];
const PCT_L2 = 0.025, PCT_L3 = 0.05, PCT_TP1 = 0.025, PCT_TP2 = 0.05;

function evaluar(S) {
  const v = S.velas, n = v.length; if (n < PER + 2) return null;
  const atr = atrRMA(v, PER);
  const up = new Array(n).fill(null), dn = new Array(n).fill(null), tr = new Array(n).fill(1);
  let upPrev = null, dnPrev = null, tPrev = 1;
  for (let i = 0; i < n; i++) {
    const a = atr[i]; if (a == null) { up[i] = null; dn[i] = null; tr[i] = tPrev; continue; }
    const src = (v[i].high + v[i].low) / 2, cPrev = i > 0 ? v[i - 1].close : v[i].close;
    let arriba = src - MULT * a, abajo = src + MULT * a;
    const arriba1 = upPrev == null ? arriba : upPrev, abajo1 = dnPrev == null ? abajo : dnPrev;
    arriba = cPrev > arriba1 ? Math.max(arriba, arriba1) : arriba;
    abajo = cPrev < abajo1 ? Math.min(abajo, abajo1) : abajo;
    let t = tPrev;
    if (tPrev === -1 && v[i].close > abajo1) t = 1; else if (tPrev === 1 && v[i].close < arriba1) t = -1;
    up[i] = arriba; dn[i] = abajo; tr[i] = t; upPrev = arriba; dnPrev = abajo; tPrev = t;
  }
  // señales por barra y REPLAY de la gestión de posición (idéntico al Pine)
  const buys = [], sells = [];
  let pos = null;   // { side:'long'|'short', i, entry, lo2, lo3, tp1, tp2, act:false, tp1Hit:false }
  for (let i = 1; i < n; i++) {
    const buy = tr[i] === 1 && tr[i - 1] === -1, sell = tr[i] === -1 && tr[i - 1] === 1, c = v[i].close;
    if (buy) { buys.push(i); pos = { side: 'long', i, entry: c, lo2: c * (1 - PCT_L2), lo3: c * (1 - PCT_L3), tp1: c * (1 + PCT_TP1), tp2: c * (1 + PCT_TP2), act: false, tp1Hit: false }; continue; }
    if (sell) { sells.push(i); pos = { side: 'short', i, entry: c, lo2: c * (1 + PCT_L2), lo3: c * (1 + PCT_L3), tp1: c * (1 - PCT_TP1), tp2: c * (1 - PCT_TP2), act: false, tp1Hit: false }; continue; }
    if (!pos) continue;
    if (pos.side === 'long') {
      if (!pos.act && c <= pos.lo2) pos.act = true;
      if (pos.act && !pos.tp1Hit && c >= pos.tp1) pos.tp1Hit = true;
      if (pos.act && c >= pos.tp2) { pos = null; continue; }
      if (pos.act && c <= pos.lo3) { pos = null; continue; }
    } else {
      if (!pos.act && c >= pos.lo2) pos.act = true;
      if (pos.act && !pos.tp1Hit && c <= pos.tp1) pos.tp1Hit = true;
      if (pos.act && c <= pos.tp2) { pos = null; continue; }
      if (pos.act && c >= pos.lo3) { pos = null; continue; }
    }
  }
  const emas = EMA_LEN.map((L) => emaPine(v, L));
  return { up, dn, tr, buys, sells, pos, emas, trend: tr[n - 1], trendClosed: tr[Math.max(0, n - 2)], last: v[n - 1] };
}

/* ───────────── señal confirmada al cierre + analista ───────────── */
let _lastClosedTrend = null, _lastClosedTime = null;
function detectarSenalCerrada(S, st) {
  const v = S.velas, n = v.length; if (n < 3) return;
  const tClosed = v[n - 2].time;                 // última vela CERRADA
  if (_lastClosedTime == null) { _lastClosedTime = tClosed; _lastClosedTrend = st.trendClosed; return; }   // primera lectura: sin alerta retroactiva
  if (tClosed === _lastClosedTime) return;       // la misma vela cerrada: nada nuevo
  const prev = _lastClosedTrend; _lastClosedTime = tClosed; _lastClosedTrend = st.trendClosed;
  if (prev != null && st.trendClosed !== prev && API && API.senal) {
    const c = v[n - 2].close;
    API.senal({ side: st.trendClosed === 1 ? 'long' : 'short', price: c, entry: c, lo2: c * (st.trendClosed === 1 ? 1 - PCT_L2 : 1 + PCT_L2), lo3: c * (st.trendClosed === 1 ? 1 - PCT_L3 : 1 + PCT_L3), tp1: c * (st.trendClosed === 1 ? 1 + PCT_TP1 : 1 - PCT_TP1), tp2: c * (st.trendClosed === 1 ? 1 + PCT_TP2 : 1 - PCT_TP2) });
  }
}
export function resetSenal() { _lastClosedTrend = null; _lastClosedTime = null; }

const TF_OK = { '5m': 1, '10m': 1, '15m': 1 };
function narrar(S, st) {
  if (!API || !API.analista) return;
  const tf = S.tf, tfOK = !!TF_OK[tf], bull = st.trend === 1, p = st.pos, par = (S.activo && (S.activo.id + '/USDT')) || 'the pair';
  const tfTxt = String(tf).toUpperCase();
  const en = {}, es = {};
  en.v = (bull ? 'BULLISH' : 'BEARISH') + (p ? (' · ' + (p.side === 'long' ? 'LONG' : 'SHORT') + ' active') : '');
  es.v = (bull ? 'ALCISTA' : 'BAJISTA') + (p ? (' · ' + (p.side === 'long' ? 'LONG' : 'SHORT') + ' activa') : '');
  if (!p) {
    en.lead = `${par} is ${bull ? 'above' : 'below'} the trend threshold (yellow line), so the cycle is ${bull ? 'bullish' : 'bearish'} right now. There is no open position: the next signal fires when price pierces the threshold and the candle closes on the other side.`;
    es.lead = `${par} está ${bull ? 'por encima' : 'por debajo'} del umbral de tendencia (línea amarilla), así que el ciclo es ${bull ? 'alcista' : 'bajista'} ahora mismo. No hay posición abierta: la próxima señal salta cuando el precio perfore el umbral y la vela cierre al otro lado.`;
    en.steps = ['Watch the yellow threshold: a close above it flips the cycle to BUY, a close below it to SELL.', 'When the signal fires, Entry 1 is at market and the system draws Limit 2 (2.5% away) and Limit 3 (5% away).', 'Use 10x isolated and never more than you can lose. The bell (top bar) can notify you on each new signal.'];
    es.steps = ['Vigila el umbral amarillo: un cierre por encima pasa el ciclo a BUY, un cierre por debajo a SELL.', 'Cuando salte la señal, la Entrada 1 es a mercado y el sistema dibuja el Límite 2 (a 2.5%) y el Límite 3 (a 5%).', 'Usa 10x aislado y nunca más de lo que puedas perder. La campana (barra superior) te avisa en cada señal nueva.'];
  } else {
    const L = p.side === 'long';
    en.lead = `A ${L ? 'LONG' : 'SHORT'} signal is active on ${par} from ${fmt(p.entry)} (Entry 1). ${p.act ? ('Limit 2 at ' + fmt(p.lo2) + ' was filled: TP1 and TP2 are live' + (p.tp1Hit ? ' and TP1 was already reached, so your stop should sit at entry' : '') + '.') : ('Limit 2 at ' + fmt(p.lo2) + ' is still pending: scale in there and at Limit 3 (' + fmt(p.lo3) + ').')}`;
    es.lead = `Hay una señal ${L ? 'LONG' : 'SHORT'} activa en ${par} desde ${fmt(p.entry)} (Entrada 1). ${p.act ? ('El Límite 2 en ' + fmt(p.lo2) + ' ya se llenó: TP1 y TP2 están vivos' + (p.tp1Hit ? ' y TP1 ya se alcanzó, así que tu stop debería estar en la entrada' : '') + '.') : ('El Límite 2 en ' + fmt(p.lo2) + ' sigue pendiente: escala ahí y en el Límite 3 (' + fmt(p.lo3) + ').')}`;
    en.steps = [`Entry 1 at market (${fmt(p.entry)}); Limit 2 ${L ? 'below' : 'above'} at ${fmt(p.lo2)}; Limit 3 at ${fmt(p.lo3)}.`, `TP1 at ${fmt(p.tp1)} (+25% at 10x): take partial profit and move the stop to entry.`, `TP2 at ${fmt(p.tp2)} (+50% at 10x): close the trade. Limit 3 (${fmt(p.lo3)}) doubles as the protective level: if price closes through it after Limit 2 fills, the system closes the idea.`, 'An opposite signal cancels this one and opens the other side.'];
    es.steps = [`Entrada 1 a mercado (${fmt(p.entry)}); Límite 2 ${L ? 'por debajo' : 'por encima'} en ${fmt(p.lo2)}; Límite 3 en ${fmt(p.lo3)}.`, `TP1 en ${fmt(p.tp1)} (+25% a 10x): toma ganancia parcial y mueve el stop a la entrada.`, `TP2 en ${fmt(p.tp2)} (+50% a 10x): cierra la operación. El Límite 3 (${fmt(p.lo3)}) hace de nivel de protección: si el precio cierra a través de él tras llenarse el Límite 2, el sistema cierra la idea.`, 'Una señal contraria cancela esta y abre el otro lado.'];
  }
  en.risk = tfOK
    ? 'This system is tuned for 5m to 15m. Support only, not financial advice: the signals guarantee nothing and every decision is yours.'
    : `You are on ${tfTxt}. This system performs best on 5m to 15m: outside that window the signals lose reliability. Support only, not financial advice.`;
  es.risk = tfOK
    ? 'Este sistema está calibrado para 5m a 15m. Solo apoyo, no es asesoría financiera: las señales no garantizan nada y cada decisión es tuya.'
    : `Estás en ${tfTxt}. Este sistema rinde mejor en 5m a 15m: fuera de ese rango las señales pierden fiabilidad. Solo apoyo, no es asesoría financiera.`;
  API.analista({ en, es });
}

/* ───────────── dibujo ───────────── */
const C_ST = '#fbff00', C_EMA = '#b05ce0', C_BUY = '#01fe0a', C_SELL = '#ff0202';

function etiquetaDer(g, x1, y, txt, bg, fg) {   // etiqueta en el borde DERECHO apuntando a la izquierda (label.style_label_left del Pine)
  g.save(); g.font = '700 10.5px "Saira Condensed",sans-serif'; const tw = g.measureText(txt).width, w = tw + 14, h = 17, x = x1 - w - 6;
  g.fillStyle = bg; g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x, y - h / 2); g.lineTo(x + w, y - h / 2); g.lineTo(x + w, y + h / 2); g.lineTo(x, y + h / 2); g.closePath(); g.fill();
  g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, x + 7, y + 0.5); g.restore();
}
function lineaGestion(g, X, Y, i0, x1, price, color, txt, bg, fg, S) {
  const y = Y(price); if (y == null || !isFinite(y)) return;
  const xa = Math.max(0, X(i0) ?? 0);
  g.save(); g.strokeStyle = color; g.lineWidth = 1; g.setLineDash([]); g.beginPath(); g.moveTo(xa, y + 0.5); g.lineTo(x1, y + 0.5); g.stroke(); g.restore();
  etiquetaDer(g, x1, y, txt, bg, fg);
}
function senalLabel(g, x, y, txt, bg, arriba) {   // BUY debajo de la vela / SELL encima, con puntita hacia la vela (plotshape label del Pine)
  g.save(); g.font = '800 10px "Saira Condensed",sans-serif'; const w = g.measureText(txt).width + 12, h = 16, bx = x - w / 2;
  const by = arriba ? y - h - 7 : y + 7;
  g.fillStyle = bg; rr(g, bx, by, w, h, 4); g.fill();
  g.beginPath(); if (arriba) { g.moveTo(x - 4, by + h); g.lineTo(x + 4, by + h); g.lineTo(x, by + h + 5); } else { g.moveTo(x - 4, by); g.lineTo(x + 4, by); g.lineTo(x, by - 5); } g.closePath(); g.fill();
  g.fillStyle = '#eeff03'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x, by + h / 2 + 0.5);
  g.fillStyle = '#fdf900'; g.beginPath(); g.arc(x, arriba ? y - 3 : y + 3, 2.2, 0, 7); g.fill();   // el circulito amarillo del Pine
  g.restore();
}

function dibujar(g, W, H, S) {
  const v = S.velas; if (!v || !v.length || !S.chart || !S.serie) return;
  const bot = S.bot || {};
  const cfgKey = JSON.stringify([bot.ema || [], S.tf, S.activo && S.activo.s]);
  if (S._fetchAt !== _at || cfgKey !== _cfgKey) {
    const nuevo = S._fetchAt !== _at; _at = S._fetchAt; _cfgKey = cfgKey;
    ST = evaluar(S); S._ST = ST;
    if (ST) {
      if (nuevo) detectarSenalCerrada(S, ST);
      narrar(S, ST);
      // Umbral como DOS series nativas (alcista/bajista, igual que los dos plot del Pine): así participa en el
      // autoescalado y el gráfico se abre para mostrarlo, como en TradingView. Blancos = cortes (style_linebr).
      if (API && API.lineaST) {
        const upD = [], dnD = [];
        for (let i = 0; i < v.length; i++) { const t = v[i].time; if (ST.tr[i] === 1 && ST.up[i] != null) { upD.push({ time: t, value: ST.up[i] }); dnD.push({ time: t }); } else if (ST.tr[i] === -1 && ST.dn[i] != null) { dnD.push({ time: t, value: ST.dn[i] }); upD.push({ time: t }); } else { upD.push({ time: t }); dnD.push({ time: t }); } }
        try { API.lineaST(upD, dnD); } catch (_) {}
      }
    }
  }
  if (!ST) return;
  const n = v.length, ts = S.chart.timeScale(), serie = S.serie;
  let x1 = W; try { x1 = ts.width() || W; } catch (_) {}
  let y1 = H; try { const pn = S.chart.panes(); y1 = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) {}
  const X = (i) => { try { const c = ts.logicalToCoordinate(i); return c == null ? null : c; } catch (_) { return null; } };
  const Y = (p) => { try { const c = serie.priceToCoordinate(p); return c == null ? null : c; } catch (_) { return null; } };
  let vr = null; try { vr = ts.getVisibleLogicalRange(); } catch (_) {}
  const iA = vr ? Math.max(0, Math.floor(vr.from) - 1) : 0, iB = vr ? Math.min(n - 1, Math.ceil(vr.to) + 1) : n - 1;
  S._stHit = [];
  g.save(); g.beginPath(); g.rect(0, 0, x1, y1); g.clip();

  // ── EMAs (moradas), solo las activadas ──
  (bot.ema || []).forEach((on, k) => {
    if (!on) return; const e = ST.emas[k]; if (!e) return;
    g.strokeStyle = C_EMA; g.lineWidth = 1.2; g.globalAlpha = .9; g.beginPath(); let pen = false; const pts = [];
    for (let i = iA; i <= iB; i++) { const val = e[i]; if (val == null) { pen = false; continue; } const x = X(i), y = Y(val); if (x == null || y == null) { pen = false; continue; } if (!pen) { g.moveTo(x, y); pen = true; } else g.lineTo(x, y); pts.push([x, y]); }
    g.stroke(); g.globalAlpha = 1;
    if (pts.length > 1) S._stHit.push({ id: 'ema' + (k + 1), pts });
  });

  // ── Umbral de la tendencia: lo PINTA lightweight-charts (series nativas, ver lineaST). Aquí solo se calculan
  //    sus puntos en pantalla para el hover/clic (manita -> barra de ajustes del bot), con corte en cada cambio. ──
  if (bot.st !== false) {
    let pts = [], prevT = null;
    const flush = () => { if (pts.length > 1) S._stHit.push({ id: 'st', pts }); pts = []; };
    for (let i = iA; i <= iB; i++) {
      const t = ST.tr[i], val = t === 1 ? ST.up[i] : ST.dn[i];
      if (val == null) { flush(); prevT = null; continue; }
      if (prevT != null && t !== prevT) flush();
      const x = X(i), y = Y(val); if (x == null || y == null) { flush(); prevT = null; continue; }
      pts.push([x, y]); prevT = t;
    }
    flush();
  }

  // ── Señales BUY / SELL pegadas a la vela del cambio (location.belowbar / abovebar del Pine) ──
  const marcar = (arr, buy) => arr.forEach((i) => { if (i < iA || i > iB) return; const x = X(i); if (x == null) return;
    const y = Y(buy ? v[i].low : v[i].high); if (y == null) return;
    senalLabel(g, x, y, buy ? 'BUY' : 'SELL', buy ? C_BUY : C_SELL, !buy); });
  marcar(ST.buys, true); marcar(ST.sells, false);

  // ── Líneas de gestión de la posición activa + etiquetas en el borde derecho ──
  const p = ST.pos;
  if (p) {
    const L = p.side === 'long', cTP = L ? '#03ff0b' : '#ff0202', bgTP = L ? 'rgba(0,255,8,.6)' : 'rgba(253,0,0,.5)';
    lineaGestion(g, X, Y, p.i, x1, p.entry, C_ST, 'Limit Order 1', 'rgba(251,255,0,.7)', '#000', S);
    lineaGestion(g, X, Y, p.i, x1, p.lo2, C_ST, 'Limit Order 2', 'rgba(255,128,0,.36)', '#f9f9f9', S);
    lineaGestion(g, X, Y, p.i, x1, p.lo3, C_ST, 'Limit Order 3', 'rgba(255,0,0,.35)', '#f5fd01', S);
    lineaGestion(g, X, Y, p.i, x1, p.tp1, cTP, 'TP1:Partial + 25%', bgTP, '#fff', S);
    lineaGestion(g, X, Y, p.i, x1, p.tp2, cTP, 'TP2: Profit + 50%', bgTP, '#fff', S);
    // líneas verticales punteadas en la vela de la señal (como el Pine)
    const xs = X(p.i); if (xs != null) { g.save(); g.strokeStyle = L ? C_BUY : C_SELL; g.lineWidth = 1; g.setLineDash([3, 4]); g.globalAlpha = .55; g.beginPath(); g.moveTo(xs + 0.5, 0); g.lineTo(xs + 0.5, y1); g.stroke(); g.restore(); }
  }
  g.restore();
}
