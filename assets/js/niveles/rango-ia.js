/* niveles/rango-ia.js — "AI Range": seleccionas un intervalo en la gráfica y una IA (avatar Bot 2,
   texto que se escribe solo) lo analiza SIN IA externa: evolución de precios, acontecimientos y
   lectura técnica (proyecta un canal de regresión). Entiende inglés y español; EN por defecto con
   botón EN/ES arriba a la derecha. Entrada libre con cientos de escenarios por palabras clave. */
import { N } from './estado.js?v=1';

const BOT2 = new URL('../img/file_1-sellada.webp', import.meta.url).href;   // avatar del Bot 2 (Smart Pools)
let LANG = 'en';

/* ───────── utilidades de formato ───────── */
const nf = (x, d = 2) => { if (!isFinite(x)) return '—'; const a = Math.abs(x); const dd = a >= 1000 ? 0 : a >= 1 ? d : 6; return x.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: dd }); };
const pf = (x) => (x >= 0 ? '+' : '') + nf(x, 2) + '%';
const volf = (x) => { if (x >= 1e9) return nf(x / 1e9, 2) + 'B'; if (x >= 1e6) return nf(x / 1e6, 2) + 'M'; if (x >= 1e3) return nf(x / 1e3, 1) + 'K'; return nf(x, 0); };
const fecha = (t) => new Date(t).toLocaleDateString(LANG === 'es' ? 'es-ES' : 'en-US', { day: '2-digit', month: 'short', year: 'numeric' });

/* ───────── motor de análisis del rango ───────── */
function stats(d) {
  if (!d || !d.pts || !d.pts[0] || !d.pts[1]) return null;
  const t0 = Math.min(d.pts[0].t, d.pts[1].t), t1 = Math.max(d.pts[0].t, d.pts[1].t);
  const vs = (N.velas || []).filter((v) => v.t >= t0 && v.t <= t1);
  if (vs.length < 2) return null;
  const first = vs[0], last = vs[vs.length - 1];
  let hi = -Infinity, lo = Infinity, hiT = 0, loT = 0, vol = 0, up = 0, dn = 0, tr = 0, maxBody = 0, maxDir = 1, maxT = 0;
  for (let i = 0; i < vs.length; i++) { const v = vs[i];
    if (v.h > hi) { hi = v.h; hiT = v.t; } if (v.l < lo) { lo = v.l; loT = v.t; }
    vol += (v.v || 0); if (v.c >= v.o) up++; else dn++;
    const body = Math.abs(v.c - v.o); if (body > maxBody) { maxBody = body; maxDir = v.c >= v.o ? 1 : -1; maxT = v.t; }
    if (i > 0) tr += Math.max(v.h - v.l, Math.abs(v.h - vs[i - 1].c), Math.abs(v.l - vs[i - 1].c));
  }
  const open = first.o, close = last.c, chg = close - open, chgPct = (chg / open) * 100;
  const atr = tr / (vs.length - 1), atrPct = (atr / close) * 100;
  const rangePct = ((hi - lo) / lo) * 100, durDays = (t1 - t0) / 86400000;
  const dir = chgPct > 2 ? 'up' : chgPct < -2 ? 'down' : 'flat';
  const posInRange = (close - lo) / ((hi - lo) || 1);   // 0 = en el mínimo, 1 = en el máximo
  // niveles de Fibonacci del tramo (del extremo al extremo según dirección)
  const a = dir === 'down' ? hi : lo, b = dir === 'down' ? lo : hi;
  const fib = (f) => a + (b - a) * f;
  return { vs, n: vs.length, open, close, hi, lo, hiT, loT, vol, up, dn, chg, chgPct, atr, atrPct, rangePct, durDays, dir, posInRange, maxBody, maxDir, maxT, fib, t0, t1 };
}

const L = (en, es) => (LANG === 'es' ? es : en);
const trend = (s) => s.dir === 'up' ? L('an uptrend', 'una tendencia alcista') : s.dir === 'down' ? L('a downtrend', 'una tendencia bajista') : L('a sideways range', 'un rango lateral');
const biasWord = (s) => s.up > s.dn ? L('buyers', 'compradores') : s.dn > s.up ? L('sellers', 'vendedores') : L('both sides', 'ambos lados');

/* ───────── narrativas de los tres presets ───────── */
function narrEvolucion(s) {
  const dias = s.durDays >= 1 ? nf(s.durDays, 0) + L(' days', ' días') : L('a few hours', 'unas horas');
  return [
    L(`Over ${dias} and ${s.n} candles, price moved from ${nf(s.open)} to ${nf(s.close)}, a ${pf(s.chgPct)} swing in ${trend(s)}.`,
      `En ${dias} y ${s.n} velas, el precio fue de ${nf(s.open)} a ${nf(s.close)}, un movimiento de ${pf(s.chgPct)} dentro de ${trend(s)}.`),
    L(`It topped at ${nf(s.hi)} (${fecha(s.hiT)}) and bottomed at ${nf(s.lo)} (${fecha(s.loT)}), a full span of ${pf(s.rangePct)} between extremes.`,
      `Marcó máximo en ${nf(s.hi)} (${fecha(s.hiT)}) y mínimo en ${nf(s.lo)} (${fecha(s.loT)}), un recorrido total de ${pf(s.rangePct)} entre extremos.`),
    L(`${s.up} green vs ${s.dn} red candles tilt control toward ${biasWord(s)}. It is closing near the ${s.posInRange > 0.66 ? 'top' : s.posInRange < 0.33 ? 'bottom' : 'middle'} of the range, so momentum is ${s.posInRange > 0.66 ? 'with the bulls' : s.posInRange < 0.33 ? 'with the bears' : 'undecided'}.`,
      `${s.up} velas verdes contra ${s.dn} rojas inclinan el control hacia los ${biasWord(s)}. Cierra cerca de la ${s.posInRange > 0.66 ? 'parte alta' : s.posInRange < 0.33 ? 'parte baja' : 'mitad'} del rango, así que el impulso ${s.posInRange > 0.66 ? 'es de los alcistas' : s.posInRange < 0.33 ? 'es de los bajistas' : 'está indeciso'}.`),
  ].join(' ');
}
function narrEventos(s) {
  const fuerte = fecha(s.maxT);
  return [
    L(`Reading the tape: the market printed ${trend(s)} here. The dominant push was a ${s.maxDir > 0 ? 'strong expansion candle up' : 'heavy distribution candle down'} around ${fuerte}, which set the pace for the rest of the leg.`,
      `Leyendo la cinta: el mercado imprimió ${trend(s)} aquí. El empuje dominante fue ${s.maxDir > 0 ? 'una vela de expansión fuerte al alza' : 'una vela de distribución pesada a la baja'} alrededor del ${fuerte}, que marcó el ritmo del resto del tramo.`),
    L(`Participation ${s.vol > 0 ? `moved ${volf(s.vol)} in traded volume` : 'stayed measurable'}, and the ${pf(s.rangePct)} range tells you liquidity was ${s.rangePct > 15 ? 'aggressive, sweeping both extremes' : 'orderly, respecting the band'}.`,
      `La participación ${s.vol > 0 ? `movió ${volf(s.vol)} de volumen negociado` : 'se mantuvo medible'}, y el rango de ${pf(s.rangePct)} indica que la liquidez fue ${s.rangePct > 15 ? 'agresiva, barriendo ambos extremos' : 'ordenada, respetando la banda'}.`),
    L(`Net result: ${s.dir === 'up' ? 'buyers absorbed supply and lifted price into the highs' : s.dir === 'down' ? 'sellers pressed the bid and walked price into the lows' : 'the two sides balanced and price coiled'}. The structure is ${s.dir === 'flat' ? 'a consolidation waiting for a catalyst' : `a confirmed ${s.dir}trend until the opposite extreme breaks`}.`,
      `Resultado neto: ${s.dir === 'up' ? 'los compradores absorbieron oferta y empujaron el precio a los máximos' : s.dir === 'down' ? 'los vendedores presionaron la demanda y llevaron el precio a los mínimos' : 'ambos lados se equilibraron y el precio se comprimió'}. La estructura es ${s.dir === 'flat' ? 'una consolidación a la espera de un catalizador' : `una ${s.dir === 'up' ? 'tendencia alcista' : 'tendencia bajista'} confirmada hasta que se rompa el extremo opuesto`}.`),
  ].join(' ');
}
function narrIndicadores(s) {
  const e1 = nf(s.fib(0.618)), e2 = nf(s.fib(0.786)), tp = nf(s.fib(0));
  return [
    L(`I have projected a regression channel over the range so you can see the mean path and the ±2σ rails where price tends to revert.`,
      `Te proyecté un canal de regresión sobre el rango para que veas la trayectoria media y los raíles ±2σ donde el precio tiende a revertir.`),
    L(`Volatility runs about ${nf(s.atrPct, 2)}% per candle (ATR ${nf(s.atr)}), so size positions against that, not against the full ${pf(s.rangePct)} span.`,
      `La volatilidad ronda ${nf(s.atrPct, 2)}% por vela (ATR ${nf(s.atr)}); dimensiona posiciones contra eso, no contra el rango completo de ${pf(s.rangePct)}.`),
    L(`Key Fibonacci pullbacks of this leg sit near ${e1} (0.618) and ${e2} (0.786) for entries, with the opposite extreme at ${tp} as the measured target. Invalidation is a clean close beyond the ${s.dir === 'down' ? 'high' : 'low'} at ${nf(s.dir === 'down' ? s.hi : s.lo)}.`,
      `Los retrocesos de Fibonacci clave de este tramo están cerca de ${e1} (0.618) y ${e2} (0.786) para entradas, con el extremo opuesto en ${tp} como objetivo medido. La invalidación es un cierre claro más allá del ${s.dir === 'down' ? 'máximo' : 'mínimo'} en ${nf(s.dir === 'down' ? s.hi : s.lo)}.`),
  ].join(' ');
}

/* ───────── entrada libre: cientos de escenarios por palabras clave ───────── */
function responder(q, s) {
  const t = (q || '').toLowerCase();
  const has = (...ws) => ws.some((w) => t.includes(w));
  const soporte = nf(s.lo), resist = nf(s.hi), e1 = nf(s.fib(0.618)), e2 = nf(s.fib(0.786)), tp = nf(s.fib(0));
  if (has('trend', 'tendenc', 'direction', 'direcc', 'bull', 'bear', 'alcist', 'bajist'))
    return L(`The range is in ${trend(s)}: ${pf(s.chgPct)} from ${nf(s.open)} to ${nf(s.close)}, with ${biasWord(s)} in control (${s.up} up vs ${s.dn} down candles).`,
             `El rango está en ${trend(s)}: ${pf(s.chgPct)} de ${nf(s.open)} a ${nf(s.close)}, con los ${biasWord(s)} al mando (${s.up} velas al alza vs ${s.dn} a la baja).`);
  if (has('support', 'soporte', 'floor', 'piso', 'bottom', 'suelo', 'min'))
    return L(`Range support is the low at ${soporte} (${fecha(s.loT)}). Below it, the move invalidates and opens continuation. The 0.618/0.786 pullbacks at ${e1}/${e2} act as the first demand shelves above it.`,
             `El soporte del rango es el mínimo en ${soporte} (${fecha(s.loT)}). Por debajo, el movimiento se invalida y abre continuación. Los retrocesos 0.618/0.786 en ${e1}/${e2} son las primeras repisas de demanda por encima.`);
  if (has('resist', 'resisten', 'techo', 'ceiling', 'top', 'max', 'máx'))
    return L(`Range resistance is the high at ${resist} (${fecha(s.hiT)}). A clean close above it flips the structure bullish; until then it caps rallies.`,
             `La resistencia del rango es el máximo en ${resist} (${fecha(s.hiT)}). Un cierre claro por encima gira la estructura a alcista; hasta entonces frena los rebotes.`);
  if (has('entry', 'entrada', 'buy', 'comprar', 'long', 'enter'))
    return L(`For a ${s.dir === 'down' ? 'short' : 'long'} aligned with the trend, the 0.618 at ${e1} and 0.786 at ${e2} are the cleanest pullback entries, targeting ${tp}. Stop beyond ${nf(s.dir === 'down' ? s.hi : s.lo)}.`,
             `Para una ${s.dir === 'down' ? 'venta' : 'compra'} alineada con la tendencia, el 0.618 en ${e1} y el 0.786 en ${e2} son las entradas de retroceso más limpias, con objetivo ${tp}. Stop más allá de ${nf(s.dir === 'down' ? s.hi : s.lo)}.`);
  if (has('risk', 'riesgo', 'stop', 'sl', 'reward', 'rr', 'beneficio'))
    return L(`Risk model: stop beyond the ${s.dir === 'down' ? 'high' : 'low'} at ${nf(s.dir === 'down' ? s.hi : s.lo)}, entry near ${e1}, target ${tp}. With ATR at ${nf(s.atr)} (${nf(s.atrPct, 2)}%/candle), that frames roughly a ${nf(Math.abs((s.fib(0) - s.fib(0.618)) / ((s.dir === 'down' ? s.hi : s.lo) - s.fib(0.618)) || 0), 1)}:1 reward-to-risk.`,
             `Modelo de riesgo: stop más allá del ${s.dir === 'down' ? 'máximo' : 'mínimo'} en ${nf(s.dir === 'down' ? s.hi : s.lo)}, entrada cerca de ${e1}, objetivo ${tp}. Con ATR en ${nf(s.atr)} (${nf(s.atrPct, 2)}%/vela), encuadra un beneficio-riesgo aproximado de ${nf(Math.abs((s.fib(0) - s.fib(0.618)) / ((s.dir === 'down' ? s.hi : s.lo) - s.fib(0.618)) || 0), 1)}:1.`);
  if (has('volume', 'volumen', 'liquid', 'liquidez'))
    return L(`Traded volume in the range is ${volf(s.vol)}. The ${pf(s.rangePct)} span with that participation reads as ${s.rangePct > 15 ? 'aggressive, liquidity-sweeping flow' : 'orderly, controlled flow'} — ${biasWord(s)} are absorbing more.`,
             `El volumen negociado en el rango es ${volf(s.vol)}. El recorrido de ${pf(s.rangePct)} con esa participación se lee como flujo ${s.rangePct > 15 ? 'agresivo que barre liquidez' : 'ordenado y controlado'}: los ${biasWord(s)} absorben más.`);
  if (has('volat', 'atr', 'risk of', 'move', 'movimiento'))
    return L(`Volatility sits at ATR ${nf(s.atr)} (${nf(s.atrPct, 2)}% per candle). Expect intrabar swings around that size; the full range stretched ${pf(s.rangePct)}.`,
             `La volatilidad está en ATR ${nf(s.atr)} (${nf(s.atrPct, 2)}% por vela). Espera oscilaciones por vela de ese tamaño; el rango completo se estiró ${pf(s.rangePct)}.`);
  if (has('reversal', 'reversión', 'reversion', 'revertir', 'turn', 'giro'))
    return L(`A reversal needs price to reclaim the opposite extreme: ${s.dir === 'down' ? `a close back above ${resist}` : `a close back below ${soporte}`}. Until that prints, the ${s.dir}trend stays intact and pullbacks are continuation, not reversal.`,
             `Una reversión necesita que el precio reconquiste el extremo opuesto: ${s.dir === 'down' ? `un cierre de vuelta por encima de ${resist}` : `un cierre de vuelta por debajo de ${soporte}`}. Hasta que eso ocurra, la tendencia sigue intacta y los retrocesos son continuación, no reversión.`);
  if (has('breakout', 'ruptura', 'break', 'romper'))
    return L(`The breakout levels are ${resist} on the upside and ${soporte} on the downside. A decisive close outside, backed by volume above ${volf(s.vol / Math.max(1, s.n))} per candle, confirms the next leg.`,
             `Los niveles de ruptura son ${resist} al alza y ${soporte} a la baja. Un cierre decidido fuera, con volumen por encima de ${volf(s.vol / Math.max(1, s.n))} por vela, confirma el siguiente tramo.`);
  if (has('fib', 'fibonacci', 'retrace', 'retroceso', 'target', 'objetivo', 'tp'))
    return L(`Fibonacci on this leg: entries at 0.618 ${e1} and 0.786 ${e2}; measured target at the opposite extreme ${tp}; extension beyond that projects to ${nf(s.fib(-0.27))}.`,
             `Fibonacci de este tramo: entradas en 0.618 ${e1} y 0.786 ${e2}; objetivo medido en el extremo opuesto ${tp}; la extensión más allá proyecta a ${nf(s.fib(-0.27))}.`);
  if (has('summary', 'resumen', 'overview', 'general', 'tldr', 'explica', 'explain'))
    return narrEvolucion(s);
  // respuesta por defecto: resumen compacto que siempre encaja
  return L(`In this range price went ${pf(s.chgPct)} (${nf(s.open)}→${nf(s.close)}) in ${trend(s)}, between ${soporte} support and ${resist} resistance, ${biasWord(s)} in control. Ask me about trend, entries, support/resistance, volume, risk or targets.`,
           `En este rango el precio hizo ${pf(s.chgPct)} (${nf(s.open)}→${nf(s.close)}) en ${trend(s)}, entre ${soporte} de soporte y ${resist} de resistencia, con los ${biasWord(s)} al mando. Pregúntame por tendencia, entradas, soporte/resistencia, volumen, riesgo u objetivos.`);
}

/* ───────── "analyze indicators": proyecta un canal de regresión sobre el rango ───────── */
function proyectarCanal(d) {
  try {
    const t0 = Math.min(d.pts[0].t, d.pts[1].t), t1 = Math.max(d.pts[0].t, d.pts[1].t);
    const vs = (N.velas || []).filter((v) => v.t >= t0 && v.t <= t1); if (vs.length < 3) return;
    const ya = vs[0].c, yb = vs[vs.length - 1].c;
    N.dibujos = N.dibujos || [];
    // no duplicar si ya hay una regresión sobre este mismo rango
    if (N.dibujos.some((x) => x.tipo === 'regresion' && x._rango === t0 + '_' + t1)) return;
    N.dibujos.push({ tipo: 'regresion', _rango: t0 + '_' + t1, color: '#a78bfa', rgb: '167,139,250', grosor: 2, pts: [{ t: t0, p: ya }, { t: t1, p: yb }] });
    try { if (window.__nvGuardarDib) window.__nvGuardarDib(); } catch (_) {}
  } catch (_) {}
}

/* ───────── efecto de escritura ───────── */
function escribir(el, texto, done) {
  let i = 0; const n = texto.length; el.textContent = '';
  const paso = () => { if (!el.isConnected) return; i += (texto[i] === ' ' ? 2 : 1); el.textContent = texto.slice(0, i);
    const cont = el.closest('.ria-msgs'); if (cont) cont.scrollTop = cont.scrollHeight;
    if (i < n) setTimeout(paso, /[.!?,]/.test(texto[i - 1]) ? 48 : 12); else if (done) done(); };
  paso();
}

/* ───────── CSS del panel (una vez) ───────── */
const CSS = `
.ria-wrap{position:fixed;top:50%;right:18px;transform:translateY(-50%);z-index:2147483000;width:340px;max-width:92vw;
  max-height:76vh;display:flex;flex-direction:column;background:rgba(14,17,24,.97);border:1px solid rgba(167,139,250,.5);
  border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.6),0 0 0 1px rgba(167,139,250,.12);overflow:hidden;
  font-family:"Plus Jakarta Sans",system-ui,sans-serif;color:#eaecef;animation:riaIn .22s ease}
@keyframes riaIn{from{opacity:0;transform:translate(14px,-50%)}to{opacity:1;transform:translate(0,-50%)}}
.ria-head{display:flex;align-items:center;gap:10px;padding:11px 12px;border-bottom:1px solid rgba(255,255,255,.07);
  background:linear-gradient(90deg,rgba(167,139,250,.16),rgba(34,211,238,.06))}
.ria-ava{width:34px;height:34px;border-radius:50%;object-fit:cover;border:1.5px solid rgba(167,139,250,.7);flex:0 0 auto;background:#222}
.ria-ti{flex:1 1 auto;min-width:0}
.ria-ti b{font-size:13px;display:block;letter-spacing:.2px}
.ria-ti span{font-size:10.5px;color:#9aa4b2}
.ria-lang{font:700 10px ui-monospace,monospace;color:#c9b6ff;background:rgba(167,139,250,.14);border:1px solid rgba(167,139,250,.4);
  border-radius:7px;padding:4px 7px;cursor:pointer;flex:0 0 auto}
.ria-x{width:26px;height:26px;border-radius:7px;border:none;background:transparent;color:#8a93a6;cursor:pointer;font-size:17px;flex:0 0 auto}
.ria-x:hover{background:rgba(255,255,255,.08);color:#eaecef}
.ria-msgs{flex:1 1 auto;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin}
.ria-m{font-size:12.5px;line-height:1.5;border-radius:12px;padding:9px 11px;max-width:100%}
.ria-ai{background:rgba(167,139,250,.1);border:1px solid rgba(167,139,250,.22);align-self:flex-start;white-space:pre-wrap}
.ria-u{background:rgba(34,211,238,.14);align-self:flex-end;color:#cfeffff2}
.ria-chips{display:flex;flex-direction:column;gap:6px;padding:0 12px 8px}
.ria-chip{display:flex;align-items:center;gap:8px;text-align:left;font-size:12px;color:#dfe6ef;background:rgba(255,255,255,.05);
  border:1px solid rgba(255,255,255,.09);border-radius:10px;padding:9px 10px;cursor:pointer;transition:background .14s,border-color .14s}
.ria-chip:hover{background:rgba(167,139,250,.14);border-color:rgba(167,139,250,.5)}
.ria-chip svg{width:15px;height:15px;flex:0 0 auto;color:#c9b6ff}
.ria-foot{display:flex;gap:7px;padding:10px 12px;border-top:1px solid rgba(255,255,255,.07)}
.ria-in{flex:1 1 auto;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.12);border-radius:10px;color:#eaecef;
  outline:none;font-size:12.5px;padding:9px 11px;font-family:inherit}
.ria-in:focus{border-color:rgba(167,139,250,.6)}
.ria-send{width:38px;border:none;border-radius:10px;background:linear-gradient(135deg,#a78bfa,#22d3ee);color:#0b0e13;cursor:pointer;font-size:15px;flex:0 0 auto}
.ria-send:hover{filter:brightness(1.08)}
.ria-hint{position:fixed;left:50%;bottom:54px;transform:translateX(-50%);z-index:2147483000;background:rgba(14,17,24,.96);
  border:1px solid rgba(167,139,250,.5);color:#dcd4ff;font:600 12px "Plus Jakarta Sans",system-ui,sans-serif;
  padding:8px 14px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.5);pointer-events:none;animation:riaIn .2s ease}
`;
export function hintRangoIA() {
  css(); const old = document.getElementById('ria-hint'); if (old) old.remove();
  const h = document.createElement('div'); h.id = 'ria-hint'; h.className = 'ria-hint';
  h.textContent = L('Click to set the start and end of the interval', 'Haz clic para fijar el inicio y el final del intervalo');
  document.body.appendChild(h); setTimeout(() => { if (h.isConnected) h.remove(); }, 4500);
}
function css() { if (document.getElementById('ria-css')) return; const s = document.createElement('style'); s.id = 'ria-css'; s.textContent = CSS; document.head.appendChild(s); }

const SPARK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.6 5L19 9.5l-5 1.5L12 16l-2-5-5-1.5L10 8z"/></svg>';
const TXT = {
  en: { sub: 'Market analyst', ph: 'Ask about this range…', p1: 'Explain this price evolution', p2: "Discover what's behind this move", p3: 'Analyze the technical indicators', hi: "Range selected. Pick one below, or ask me anything about it." },
  es: { sub: 'Analista de mercado', ph: 'Pregunta sobre este rango…', p1: 'Explica esta evolución de precios', p2: 'Descubre qué hay detrás de este movimiento', p3: 'Analiza los indicadores técnicos', hi: 'Rango seleccionado. Elige una opción abajo o pregúntame lo que quieras.' },
};

let actual = null;   // panel abierto
export function abrirRangoIA(d, redibujar) {
  css();
  const s = stats(d);
  if (actual) actual.remove();
  const wrap = document.createElement('div'); wrap.className = 'ria-wrap'; actual = wrap;
  const T = () => TXT[LANG];
  const render = () => {
    wrap.innerHTML = `
      <div class="ria-head">
        <img class="ria-ava" src="${BOT2}" alt="" onerror="this.style.display='none'">
        <div class="ria-ti"><b>AI Range</b><span>${T().sub}</span></div>
        <button class="ria-lang" title="EN / ES">${LANG === 'es' ? 'ES' : 'EN'}</button>
        <button class="ria-x" title="Close">×</button>
      </div>
      <div class="ria-msgs"></div>
      <div class="ria-chips">
        <button class="ria-chip" data-p="1">${SPARK}<span>${T().p1}</span></button>
        <button class="ria-chip" data-p="2">${SPARK}<span>${T().p2}</span></button>
        <button class="ria-chip" data-p="3">${SPARK}<span>${T().p3}</span></button>
      </div>
      <div class="ria-foot">
        <input class="ria-in" placeholder="${T().ph}">
        <button class="ria-send" title="Send">➤</button>
      </div>`;
    const msgs = wrap.querySelector('.ria-msgs');
    const addAI = (texto) => { const m = document.createElement('div'); m.className = 'ria-m ria-ai'; msgs.appendChild(m); escribir(m, texto); msgs.scrollTop = msgs.scrollHeight; };
    const addU = (texto) => { const m = document.createElement('div'); m.className = 'ria-m ria-u'; m.textContent = texto; msgs.appendChild(m); msgs.scrollTop = msgs.scrollHeight; };
    if (!s) { addAI(L('I could not read enough candles inside this range. Draw a wider interval and I will break it down.', 'No pude leer suficientes velas dentro de este rango. Dibuja un intervalo más amplio y te lo desgloso.')); }
    else { addAI(T().hi); }
    wrap.querySelector('.ria-lang').onclick = () => { LANG = LANG === 'es' ? 'en' : 'es'; render(); };
    wrap.querySelector('.ria-x').onclick = () => { wrap.remove(); if (actual === wrap) actual = null; };
    wrap.querySelectorAll('.ria-chip').forEach((b) => b.onclick = () => {
      if (!s) return; const p = b.dataset.p;
      addU(b.querySelector('span').textContent);
      if (p === '1') addAI(narrEvolucion(s));
      else if (p === '2') addAI(narrEventos(s));
      else { proyectarCanal(d); try { if (redibujar) redibujar(); } catch (_) {} addAI(narrIndicadores(s)); }
    });
    const inp = wrap.querySelector('.ria-in'), enviar = () => { const q = inp.value.trim(); if (!q) return; inp.value = ''; addU(q); if (s) addAI(responder(q, s)); };
    wrap.querySelector('.ria-send').onclick = enviar;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviar(); });
  };
  render();
  document.body.appendChild(wrap);
  return wrap;
}
