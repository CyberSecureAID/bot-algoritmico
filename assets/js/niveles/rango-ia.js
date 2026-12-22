/* niveles/rango-ia.js — "AI Range": seleccionas un intervalo y una IA (avatar Bot 2, texto que se escribe
   solo) lo analiza SIN IA externa. Entiende qué pasa AHORA si el rango toca la vela actual, propone cómo
   aprovechar la entrada, proyecta canal + soportes/resistencias + FVGs no vulnerados, y responde cientos de
   escenarios por palabras clave en inglés y español (EN por defecto, botón EN/ES). Panel arrastrable; al
   cerrarlo o borrar el rango se eliminan también sus proyecciones. */
import { N } from './estado.js?v=1';
import { _tfMs } from './dibujo.js?v=30';

const BOT2 = new URL('../../img/file_1-sellada.webp', import.meta.url).href;   // avatar del Bot 2 (assets/img)
let LANG = 'en';
let UID = 0;

const nf = (x, d = 2) => { if (!isFinite(x)) return '—'; const a = Math.abs(x); const dd = a >= 1000 ? 0 : a >= 1 ? d : 6; return x.toLocaleString('en-US', { maximumFractionDigits: dd }); };
const pf = (x) => (x >= 0 ? '+' : '') + nf(x, 2) + '%';
const volf = (x) => { if (x >= 1e9) return nf(x / 1e9, 2) + 'B'; if (x >= 1e6) return nf(x / 1e6, 2) + 'M'; if (x >= 1e3) return nf(x / 1e3, 1) + 'K'; return nf(x, 0); };
const fecha = (t) => new Date(t).toLocaleDateString(LANG === 'es' ? 'es-ES' : 'en-US', { day: '2-digit', month: 'short' });
const L = (en, es) => (LANG === 'es' ? es : en);

/* ───────── motor de análisis del rango ───────── */
function stats(d) {
  if (!d || !d.pts || !d.pts[0] || !d.pts[1]) return null;
  const t0 = Math.min(d.pts[0].t, d.pts[1].t), t1 = Math.max(d.pts[0].t, d.pts[1].t);
  const vs = (N.velas || []).filter((v) => v.t >= t0 && v.t <= t1);
  if (vs.length < 2) return { thin: true, n: vs.length };
  const first = vs[0], last = vs[vs.length - 1];
  let hi = -Infinity, lo = Infinity, hiT = 0, loT = 0, vol = 0, up = 0, dn = 0, tr = 0, maxBody = 0, maxDir = 1, maxT = 0;
  for (let i = 0; i < vs.length; i++) { const v = vs[i];
    if (v.h > hi) { hi = v.h; hiT = v.t; } if (v.l < lo) { lo = v.l; loT = v.t; }
    vol += (v.v || 0); if (v.c >= v.o) up++; else dn++;
    const body = Math.abs(v.c - v.o); if (body > maxBody) { maxBody = body; maxDir = v.c >= v.o ? 1 : -1; maxT = v.t; }
    if (i > 0) tr += Math.max(v.h - v.l, Math.abs(v.h - vs[i - 1].c), Math.abs(v.l - vs[i - 1].c));
  }
  const open = first.o, close = last.c, netChg = close - open, netPct = (netChg / open) * 100;
  const rallyLo = ((close - lo) / lo) * 100, dropHi = ((close - hi) / hi) * 100;
  const atr = tr / (vs.length - 1), atrPct = (atr / close) * 100;
  const rangePct = ((hi - lo) / lo) * 100;
  const posInRange = (close - lo) / ((hi - lo) || 1);
  const dir = (posInRange > 0.6 || netPct > 3) ? 'up' : (posInRange < 0.4 || netPct < -3) ? 'down' : 'flat';
  // momentum de las últimas velas (último quinto del rango)
  const k = Math.max(1, Math.floor(vs.length / 5)); const recent = vs.slice(-k);
  const momPct = ((last.c - recent[0].o) / recent[0].o) * 100;
  // ¿el rango llega a la vela actual (en vivo)?
  const ultima = (N.velas || [])[N.velas.length - 1];
  const live = ultima && (t1 >= ultima.t - _tfMs() * 1.5);
  const durDays = (t1 - t0) / 86400000, durH = (t1 - t0) / 3600000;
  const a = dir === 'down' ? hi : lo, b = dir === 'down' ? lo : hi; const fib = (f) => a + (b - a) * f;
  return { thin: false, vs, n: vs.length, open, close, hi, lo, hiT, loT, vol, up, dn, netChg, netPct, rallyLo, dropHi, atr, atrPct, rangePct, posInRange, dir, momPct, live, durDays, durH, maxDir, maxT, fib, t0, t1 };
}
const trend = (s) => s.dir === 'up' ? L('an uptrend', 'una tendencia alcista') : s.dir === 'down' ? L('a downtrend', 'una tendencia bajista') : L('a sideways range', 'un rango lateral');
const bias = (s) => s.up > s.dn ? L('buyers', 'compradores') : s.dn > s.up ? L('sellers', 'vendedores') : L('both sides', 'ambos lados');
const dur = (s) => s.durDays >= 1 ? nf(s.durDays, 0) + L(' days', ' días') : nf(Math.max(1, s.durH), 0) + L(' hours', ' horas');

/* ───────── narrativas ───────── */
function narrEvolucion(s) {
  if (s.thin) return thinMsg();
  const nowline = s.live ? L(` This is live — the last candle is still printing at ${nf(s.close)}, so momentum is forming right now.`,
                            ` Está en vivo: la última vela sigue imprimiéndose en ${nf(s.close)}, así que el impulso se está formando ahora mismo.`) : '';
  return [
    L(`Across ${dur(s)} and ${s.n} candles, price swung ${pf(s.rangePct)} between the ${nf(s.lo)} low and the ${nf(s.hi)} high, inside ${trend(s)}.`,
      `En ${dur(s)} y ${s.n} velas, el precio osciló ${pf(s.rangePct)} entre el mínimo de ${nf(s.lo)} y el máximo de ${nf(s.hi)}, dentro de ${trend(s)}.`),
    L(`From the ${nf(s.lo)} low it has rallied ${pf(s.rallyLo)} to ${nf(s.close)}; net open-to-close it is ${pf(s.netPct)} (${nf(s.open)}→${nf(s.close)}).`,
      `Desde el mínimo de ${nf(s.lo)} ha subido ${pf(s.rallyLo)} hasta ${nf(s.close)}; neto de apertura a cierre es ${pf(s.netPct)} (${nf(s.open)}→${nf(s.close)}).`),
    L(`${s.up} green vs ${s.dn} red candles put ${bias(s)} in control, and it is closing in the ${s.posInRange > 0.66 ? 'upper third' : s.posInRange < 0.33 ? 'lower third' : 'middle'} of the range.${nowline}`,
      `${s.up} velas verdes contra ${s.dn} rojas ponen a los ${bias(s)} al mando, y cierra en el ${s.posInRange > 0.66 ? 'tercio superior' : s.posInRange < 0.33 ? 'tercio inferior' : 'medio'} del rango.${nowline}`),
  ].join(' ');
}
function narrEventos(s) {
  if (s.thin) return thinMsg();
  return [
    L(`Reading the tape: ${trend(s)} here. The dominant print was ${s.maxDir > 0 ? 'a strong expansion candle up' : 'a heavy distribution candle down'} on ${fecha(s.maxT)}, which set the pace.`,
      `Leyendo la cinta: ${trend(s)} aquí. El empuje dominante fue ${s.maxDir > 0 ? 'una vela de expansión fuerte al alza' : 'una vela de distribución pesada a la baja'} el ${fecha(s.maxT)}, que marcó el ritmo.`),
    L(`Participation moved ${volf(s.vol)} in volume; the ${pf(s.rangePct)} range says liquidity was ${s.rangePct > 8 ? 'aggressive, sweeping the extremes' : 'orderly, respecting the band'}.`,
      `La participación movió ${volf(s.vol)} de volumen; el rango de ${pf(s.rangePct)} dice que la liquidez fue ${s.rangePct > 8 ? 'agresiva, barriendo los extremos' : 'ordenada, respetando la banda'}.`),
    s.live
      ? L(`Right now ${s.momPct >= 0 ? `buyers are pressing — price is up ${pf(s.momPct)} in the last few candles and pushing into ${nf(s.close)}. The clean play is a pullback entry, not chasing the high.` : `sellers just stepped in — price is ${pf(s.momPct)} over the last few candles. Let it stabilize before fading.`}`,
          `Ahora mismo ${s.momPct >= 0 ? `los compradores presionan: el precio sube ${pf(s.momPct)} en las últimas velas y empuja hacia ${nf(s.close)}. La jugada limpia es entrar en el retroceso, no perseguir el máximo.` : `los vendedores acaban de entrar: el precio hizo ${pf(s.momPct)} en las últimas velas. Deja que se estabilice antes de vender.`}`)
      : L(`Net result: ${s.dir === 'up' ? 'buyers absorbed supply and lifted price into the highs' : s.dir === 'down' ? 'sellers walked price into the lows' : 'the two sides coiled'} — ${s.dir === 'flat' ? 'a consolidation waiting for a catalyst' : `a confirmed ${s.dir}trend until the opposite extreme breaks`}.`,
          `Resultado neto: ${s.dir === 'up' ? 'los compradores absorbieron oferta y llevaron el precio a los máximos' : s.dir === 'down' ? 'los vendedores empujaron el precio a los mínimos' : 'ambos lados se comprimieron'} — ${s.dir === 'flat' ? 'una consolidación a la espera de un catalizador' : `una ${s.dir === 'up' ? 'tendencia alcista' : 'tendencia bajista'} confirmada hasta que se rompa el extremo opuesto`}.`),
  ].join(' ');
}
function narrIndicadores(s, nFvg, nSr) {
  if (s.thin) return thinMsg();
  const e1 = nf(s.fib(0.618)), e2 = nf(s.fib(0.786)), tp = nf(s.fib(0));
  return [
    L(`Done — I drew it on the chart: a regression channel (mean path and ±2σ rails), ${nSr} support/resistance lines anchored to the range, and ${nFvg} unfilled fair-value gap${nFvg === 1 ? '' : 's'} left behind.`,
      `Listo, lo tracé en la gráfica: un canal de regresión (trayectoria media y raíles ±2σ), ${nSr} líneas de soporte/resistencia ancladas al rango y ${nFvg} hueco${nFvg === 1 ? '' : 's'} de valor justo (FVG) sin vulnerar.`),
    L(`Volatility runs ${nf(s.atrPct, 2)}% per candle (ATR ${nf(s.atr)}); size against that, not the full ${pf(s.rangePct)} span. Price is ${nFvg > 0 ? 'likely to revisit the nearest unfilled gap before continuation' : 'trading clean, with no gaps left to fill'}.`,
      `La volatilidad ronda ${nf(s.atrPct, 2)}% por vela (ATR ${nf(s.atr)}); dimensiona contra eso, no contra el ${pf(s.rangePct)} completo. Es probable que el precio ${nFvg > 0 ? 'revisite el hueco sin rellenar más cercano antes de continuar' : 'opere limpio, sin huecos por rellenar'}.`),
    L(`Fibonacci entries sit at ${e1} (0.618) and ${e2} (0.786), measured target at ${tp}. Invalidation is a close beyond the ${s.dir === 'down' ? 'high' : 'low'} at ${nf(s.dir === 'down' ? s.hi : s.lo)}.`,
      `Las entradas de Fibonacci están en ${e1} (0.618) y ${e2} (0.786), objetivo medido en ${tp}. La invalidación es un cierre más allá del ${s.dir === 'down' ? 'máximo' : 'mínimo'} en ${nf(s.dir === 'down' ? s.hi : s.lo)}.`),
  ].join(' ');
}
function thinMsg() {
  return L('This interval is too tight to read — only a candle or two. Draw a wider range (give me 10+ candles) and I will break down the move, the levels and where the opportunity is.',
           'Este intervalo es muy estrecho, apenas una o dos velas. Dibuja un rango más amplio (dame 10+ velas) y te desgloso el movimiento, los niveles y dónde está la oportunidad.');
}

/* ───────── entrada libre: cientos de escenarios por palabras clave (detecta ES/EN) ───────── */
function responder(q, s) {
  const t = (q || '').toLowerCase();
  const esQ = /[áéíóúñ¿¡]|precio|tendenc|soporte|resisten|entrada|riesgo|volumen|compra|vend|qué|que esta|pasa|ahora|objetivo/.test(t);
  const lp = LANG; if (esQ && !/the|price|what|trend|support|entry|risk|volume|buy|sell|target|now/.test(t)) LANG = 'es';
  const r = (() => {
    if (s.thin) return thinMsg();
    const has = (...ws) => ws.some((w) => t.includes(w));
    const soporte = nf(s.lo), resist = nf(s.hi), e1 = nf(s.fib(0.618)), e2 = nf(s.fib(0.786)), tp = nf(s.fib(0));
    if (has('now', 'ahora', 'happening', 'pasando', 'está pas', 'esta pas', 'what is', 'qué pasa', 'que pasa'))
      return s.live
        ? L(`Right now price is ${s.momPct >= 0 ? 'pumping' : 'selling off'}: ${pf(s.rallyLo)} off the ${soporte} low to ${nf(s.close)}, ${pf(s.momPct)} in the last few candles, closing in the ${s.posInRange > 0.66 ? 'highs' : s.posInRange < 0.33 ? 'lows' : 'middle'}. To catch it, wait for a pullback toward ${e1}; chasing ${nf(s.close)} into resistance ${resist} is the worse entry.`,
             `Ahora mismo el precio está ${s.momPct >= 0 ? 'disparándose' : 'cayendo'}: ${pf(s.rallyLo)} desde el mínimo de ${soporte} hasta ${nf(s.close)}, ${pf(s.momPct)} en las últimas velas, cerrando en ${s.posInRange > 0.66 ? 'los máximos' : s.posInRange < 0.33 ? 'los mínimos' : 'la mitad'}. Para aprovecharlo, espera un retroceso hacia ${e1}; perseguir ${nf(s.close)} hacia la resistencia ${resist} es la peor entrada.`)
        : L(`In this range price ended ${pf(s.netPct)} (${nf(s.open)}→${nf(s.close)}) in ${trend(s)}. It is not the live candle, so this is history — mark the range up to the current bar to read what is happening now.`,
             `En este rango el precio terminó ${pf(s.netPct)} (${nf(s.open)}→${nf(s.close)}) en ${trend(s)}. No es la vela actual, así que esto es historia: marca el rango hasta la vela en curso para leer lo que pasa ahora.`);
    if (has('trend', 'tendenc', 'bull', 'bear', 'alcist', 'bajist', 'direc'))
      return L(`${trend(s)[0].toUpperCase() + trend(s).slice(1)}: ${pf(s.netPct)} net, ${pf(s.rallyLo)} off the low, ${bias(s)} in control (${s.up} up / ${s.dn} down candles).`,
               `${trend(s)[0].toUpperCase() + trend(s).slice(1)}: ${pf(s.netPct)} neto, ${pf(s.rallyLo)} desde el mínimo, ${bias(s)} al mando (${s.up} al alza / ${s.dn} a la baja).`);
    if (has('support', 'soporte', 'floor', 'piso', 'bottom', 'suelo'))
      return L(`Support is the ${soporte} low (${fecha(s.loT)}). Above it, the 0.618/0.786 pullbacks at ${e1}/${e2} are the first demand shelves. A close below ${soporte} invalidates the long idea.`,
               `El soporte es el mínimo de ${soporte} (${fecha(s.loT)}). Por encima, los retrocesos 0.618/0.786 en ${e1}/${e2} son las primeras repisas de demanda. Un cierre por debajo de ${soporte} invalida la idea alcista.`);
    if (has('resist', 'techo', 'ceiling', 'top', 'máx', 'max'))
      return L(`Resistance is the ${resist} high (${fecha(s.hiT)}). A clean close above flips structure bullish and opens the ${tp} extension; until then it caps rallies.`,
               `La resistencia es el máximo de ${resist} (${fecha(s.hiT)}). Un cierre claro por encima gira la estructura a alcista y abre la extensión ${tp}; hasta entonces frena los rebotes.`);
    if (has('entry', 'entrada', 'buy', 'comprar', 'long', 'enter', 'aprovech', 'catch'))
      return L(`For a ${s.dir === 'down' ? 'short' : 'long'} with the trend, best entries are the 0.618 ${e1} and 0.786 ${e2} pullbacks, target ${tp}, stop beyond ${nf(s.dir === 'down' ? s.hi : s.lo)}. ${s.live && s.momPct >= 0 ? 'Since it is pumping live, do not chase — let it retrace into those levels.' : ''}`,
               `Para una ${s.dir === 'down' ? 'venta' : 'compra'} con la tendencia, las mejores entradas son los retrocesos 0.618 ${e1} y 0.786 ${e2}, objetivo ${tp}, stop más allá de ${nf(s.dir === 'down' ? s.hi : s.lo)}. ${s.live && s.momPct >= 0 ? 'Como está subiendo en vivo, no persigas: deja que retroceda a esos niveles.' : ''}`);
    if (has('risk', 'riesgo', 'stop', 'sl', 'reward', 'rr', 'beneficio'))
      return L(`Stop beyond the ${s.dir === 'down' ? 'high' : 'low'} at ${nf(s.dir === 'down' ? s.hi : s.lo)}, entry near ${e1}, target ${tp}. With ATR ${nf(s.atr)} (${nf(s.atrPct, 2)}%/candle) that is a controlled-risk setup — size by ATR, not by the full range.`,
               `Stop más allá del ${s.dir === 'down' ? 'máximo' : 'mínimo'} en ${nf(s.dir === 'down' ? s.hi : s.lo)}, entrada cerca de ${e1}, objetivo ${tp}. Con ATR ${nf(s.atr)} (${nf(s.atrPct, 2)}%/vela) es un setup de riesgo controlado: dimensiona por ATR, no por el rango completo.`);
    if (has('volume', 'volumen', 'liquid'))
      return L(`Traded volume is ${volf(s.vol)}. The ${pf(s.rangePct)} span with that flow reads ${s.rangePct > 8 ? 'aggressive and liquidity-seeking' : 'orderly'} — ${bias(s)} are absorbing more.`,
               `El volumen negociado es ${volf(s.vol)}. El recorrido de ${pf(s.rangePct)} con ese flujo se lee ${s.rangePct > 8 ? 'agresivo y buscando liquidez' : 'ordenado'}: los ${bias(s)} absorben más.`);
    if (has('fvg', 'gap', 'hueco', 'imbalance', 'desequilibrio'))
      return L(`Fair-value gaps are 3-candle imbalances price tends to revisit. Hit "Analyze the technical indicators" and I will mark every unfilled gap left in this range as a magnet for the next move.`,
               `Los FVG son desequilibrios de 3 velas que el precio tiende a revisitar. Pulsa "Analiza los indicadores técnicos" y te marco cada hueco sin rellenar de este rango como imán del siguiente movimiento.`);
    if (has('volat', 'atr', 'move'))
      return L(`Volatility is ATR ${nf(s.atr)} (${nf(s.atrPct, 2)}% per candle); the full range stretched ${pf(s.rangePct)}.`,
               `La volatilidad es ATR ${nf(s.atr)} (${nf(s.atrPct, 2)}% por vela); el rango completo se estiró ${pf(s.rangePct)}.`);
    if (has('reversal', 'revers', 'turn', 'giro'))
      return L(`A reversal needs ${s.dir === 'down' ? `a close back above ${resist}` : `a close back below ${soporte}`}. Until then the ${s.dir}trend holds and pullbacks are continuation.`,
               `Una reversión necesita ${s.dir === 'down' ? `un cierre de vuelta por encima de ${resist}` : `un cierre de vuelta por debajo de ${soporte}`}. Hasta entonces la tendencia aguanta y los retrocesos son continuación.`);
    if (has('breakout', 'ruptura', 'break', 'romper', 'target', 'objetivo', 'tp'))
      return L(`Breakout levels: ${resist} up, ${soporte} down. Measured target on a break is ${tp}, extension ${nf(s.fib(-0.27))}. Confirm with volume above ${volf(s.vol / Math.max(1, s.n))}/candle.`,
               `Niveles de ruptura: ${resist} arriba, ${soporte} abajo. Objetivo medido en la ruptura es ${tp}, extensión ${nf(s.fib(-0.27))}. Confirma con volumen por encima de ${volf(s.vol / Math.max(1, s.n))}/vela.`);
    if (has('fib', 'retrace', 'retroceso'))
      return L(`Fibonacci: entries 0.618 ${e1} / 0.786 ${e2}; target ${tp}; extension ${nf(s.fib(-0.27))}.`,
               `Fibonacci: entradas 0.618 ${e1} / 0.786 ${e2}; objetivo ${tp}; extensión ${nf(s.fib(-0.27))}.`);
    return L(`In this range price went ${pf(s.netPct)} (${nf(s.open)}→${nf(s.close)}) — ${pf(s.rallyLo)} off the ${soporte} low — in ${trend(s)}, with ${bias(s)} in control. Ask me about what's happening now, entries, support/resistance, volume, risk, FVGs or targets.`,
             `En este rango el precio hizo ${pf(s.netPct)} (${nf(s.open)}→${nf(s.close)}) — ${pf(s.rallyLo)} desde el mínimo de ${soporte} — en ${trend(s)}, con los ${bias(s)} al mando. Pregúntame qué pasa ahora, entradas, soporte/resistencia, volumen, riesgo, FVGs u objetivos.`);
  })();
  LANG = lp; return r;
}

/* ───────── proyección: canal + soportes/resistencias + FVGs no vulnerados ───────── */
function fvgsNoVulnerados(vs) {
  const out = [];
  for (let i = 1; i < vs.length - 1; i++) {
    const a = vs[i - 1], c = vs[i + 1];
    let g = null;
    if (a.h < c.l) g = { dir: 1, lo: a.h, hi: c.l, t: vs[i].t };
    else if (a.l > c.h) g = { dir: -1, lo: c.h, hi: a.l, t: vs[i].t };
    if (!g) continue;
    let fill = false; for (const v of vs) { if (v.t > g.t && v.l <= g.hi && v.h >= g.lo) { fill = true; break; } }
    if (!fill) out.push(g);
  }
  return out.sort((x, y) => (y.hi - y.lo) - (x.hi - x.lo)).slice(0, 4);   // los 4 mayores
}
function proyectar(d) {
  const s = stats(d); if (!s || s.thin) return { nFvg: 0, nSr: 0 };
  N.dibujos = N.dibujos || [];
  const own = d._id;
  // 1) canal de regresión
  if (!N.dibujos.some((x) => x._owner === own && x.tipo === 'regresion'))
    N.dibujos.push({ tipo: 'regresion', _owner: own, color: '#a78bfa', rgb: '167,139,250', grosor: 2, pts: [{ t: s.vs[0].t, p: s.vs[0].c }, { t: s.vs[s.vs.length - 1].t, p: s.vs[s.vs.length - 1].c }] });
  // 2) soporte y resistencia anclados (nacen en el swing y conectan con el borde derecho del rango)
  const sr = [{ p: s.hi, t: s.hiT, c: '#ff5c7a', r: '255,92,122' }, { p: s.lo, t: s.loT, c: '#2bd47a', r: '43,212,122' }];
  for (const e of sr) if (!N.dibujos.some((x) => x._owner === own && x.tipo === 'linea' && Math.abs(x.pts[0].p - e.p) < 1e-9))
    N.dibujos.push({ tipo: 'linea', _owner: own, color: e.c, rgb: e.r, grosor: 1.4, pts: [{ t: e.t, p: e.p }, { t: s.t1, p: e.p }] });
  // 3) FVGs no vulnerados (rectángulos de zona hasta el borde del rango)
  const gaps = fvgsNoVulnerados(s.vs); let nF = 0;
  for (const g of gaps) { if (N.dibujos.some((x) => x._owner === own && x.tipo === 'rect' && Math.abs(x.pts[0].p - g.hi) < 1e-9)) continue;
    const c = g.dir > 0 ? '#2bd47a' : '#ff5c7a', r = g.dir > 0 ? '43,212,122' : '255,92,122';
    N.dibujos.push({ tipo: 'rect', _owner: own, color: c, rgb: r, grosor: 1, pts: [{ t: g.t, p: g.hi }, { t: s.t1, p: g.lo }] }); nF++;
  }
  try { if (window.__nvGuardarDib) window.__nvGuardarDib(); } catch (_) {}
  return { nFvg: gaps.length, nSr: sr.length };
}

/* ───────── efecto de escritura ───────── */
function escribir(el, texto) {
  let i = 0; const n = texto.length; el.textContent = '';
  const paso = () => { if (!el.isConnected) return; i += (texto[i] === ' ' ? 2 : 1); el.textContent = texto.slice(0, i);
    const c = el.closest('.ria-msgs'); if (c) c.scrollTop = c.scrollHeight;
    if (i < n) setTimeout(paso, /[.!?,]/.test(texto[i - 1]) ? 46 : 11); };
  paso();
}

/* ───────── CSS ───────── */
const CSS = `
.ria-wrap{position:fixed;top:92px;right:18px;z-index:2147483000;width:336px;max-width:92vw;max-height:72vh;
  display:flex;flex-direction:column;background:rgba(14,17,24,.97);border:1px solid rgba(167,139,250,.5);border-radius:16px;
  box-shadow:0 20px 60px rgba(0,0,0,.6),0 0 0 1px rgba(167,139,250,.12);overflow:hidden;color:#eaecef;
  font-family:"Plus Jakarta Sans",system-ui,sans-serif;animation:riaIn .2s ease}
@keyframes riaIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
.ria-head{display:flex;align-items:center;gap:10px;padding:11px 12px;border-bottom:1px solid rgba(255,255,255,.07);
  background:linear-gradient(90deg,rgba(167,139,250,.16),rgba(34,211,238,.06));cursor:grab;user-select:none}
.ria-head.drag{cursor:grabbing}
.ria-ava{width:34px;height:34px;border-radius:50%;object-fit:cover;border:1.5px solid rgba(167,139,250,.7);flex:0 0 auto;background:#20242e}
.ria-ti{flex:1 1 auto;min-width:0}
.ria-ti b{font-size:13px;display:block}.ria-ti span{font-size:10.5px;color:#9aa4b2}
.ria-lang{font:700 10px ui-monospace,monospace;color:#c9b6ff;background:rgba(167,139,250,.14);border:1px solid rgba(167,139,250,.4);border-radius:7px;padding:4px 7px;cursor:pointer;flex:0 0 auto}
.ria-x{width:26px;height:26px;border-radius:7px;border:none;background:transparent;color:#8a93a6;cursor:pointer;font-size:17px;flex:0 0 auto}
.ria-x:hover{background:rgba(255,255,255,.08);color:#eaecef}
.ria-msgs{flex:1 1 auto;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin}
.ria-m{font-size:12.5px;line-height:1.5;border-radius:12px;padding:9px 11px;max-width:100%}
.ria-ai{background:rgba(167,139,250,.1);border:1px solid rgba(167,139,250,.22);align-self:flex-start;white-space:pre-wrap}
.ria-u{background:rgba(34,211,238,.14);align-self:flex-end}
.ria-chips{display:flex;flex-direction:column;gap:6px;padding:0 12px 8px}
.ria-chip{display:flex;align-items:center;gap:8px;text-align:left;font-size:12px;color:#dfe6ef;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);border-radius:10px;padding:9px 10px;cursor:pointer}
.ria-chip:hover{background:rgba(167,139,250,.14);border-color:rgba(167,139,250,.5)}
.ria-chip svg{width:15px;height:15px;flex:0 0 auto;color:#c9b6ff}
.ria-foot{display:flex;gap:7px;padding:10px 12px;border-top:1px solid rgba(255,255,255,.07)}
.ria-in{flex:1 1 auto;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.12);border-radius:10px;color:#eaecef;outline:none;font-size:12.5px;padding:9px 11px;font-family:inherit}
.ria-in:focus{border-color:rgba(167,139,250,.6)}
.ria-send{width:38px;border:none;border-radius:10px;background:linear-gradient(135deg,#a78bfa,#22d3ee);color:#0b0e13;cursor:pointer;font-size:15px;flex:0 0 auto}
.ria-hint{position:fixed;left:50%;bottom:54px;transform:translateX(-50%);z-index:2147483000;background:rgba(14,17,24,.96);border:1px solid rgba(167,139,250,.5);color:#dcd4ff;font:600 12px "Plus Jakarta Sans",system-ui,sans-serif;padding:8px 14px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.5);pointer-events:none;animation:riaIn .2s ease}
`;
function css() { if (document.getElementById('ria-css')) return; const s = document.createElement('style'); s.id = 'ria-css'; s.textContent = CSS; document.head.appendChild(s); }
const SPARK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.6 5L19 9.5l-5 1.5L12 16l-2-5-5-1.5L10 8z"/></svg>';
const TXT = {
  en: { sub: 'Market analyst', ph: 'Ask about this range…', p1: 'Explain this price evolution', p2: "Discover what's behind this move", p3: 'Analyze the technical indicators', hi: 'Range selected. Pick one below, or ask me anything — including what is happening right now.' },
  es: { sub: 'Analista de mercado', ph: 'Pregunta sobre este rango…', p1: 'Explica esta evolución de precios', p2: 'Descubre qué hay detrás de este movimiento', p3: 'Analiza los indicadores técnicos', hi: 'Rango seleccionado. Elige una opción o pregúntame lo que quieras, incluso qué está pasando ahora mismo.' },
};

let actual = null;
function cerrar(borrarRango) {
  if (!actual) return; const w = actual; const own = w._own, redib = w._redib;
  try { if (w._cleanDrag) w._cleanDrag(); } catch (_) {}
  w.remove(); actual = null;
  if (borrarRango && N.dibujos) { N.dibujos = N.dibujos.filter((x) => x._id !== own && x._owner !== own); try { if (window.__nvGuardarDib) window.__nvGuardarDib(); } catch (_) {} try { if (redib) redib(); } catch (_) {} }
}
export function cerrarRangoIA(d) { if (actual && (!d || actual._own === (d && d._id))) cerrar(false); }   // llamada externa al borrar el rango
/* Tras cualquier borrado (goma, etc.): quita proyecciones huérfanas y cierra el panel si su rango ya no existe. */
export function verificarRangoIA() {
  if (!N.dibujos) return;
  const ids = new Set(N.dibujos.filter((x) => x.tipo === 'rangoia').map((x) => x._id));
  N.dibujos = N.dibujos.filter((x) => x._owner == null || ids.has(x._owner));
  if (actual && !ids.has(actual._own)) cerrar(false);
}

export function abrirRangoIA(d, redibujar) {
  css();
  if (!d._id) d._id = ++UID;
  const s = stats(d);
  cerrar(false);
  const wrap = document.createElement('div'); wrap.className = 'ria-wrap'; wrap._own = d._id; wrap._redib = redibujar; actual = wrap;
  const T = () => TXT[LANG];
  const render = () => {
    wrap.innerHTML = `
      <div class="ria-head">
        <img class="ria-ava" src="${BOT2}" alt="">
        <div class="ria-ti"><b>AI Range</b><span>${T().sub}</span></div>
        <button class="ria-lang" title="EN / ES">${LANG === 'es' ? 'EN' : 'ES'}</button>
        <button class="ria-x" title="Close">×</button>
      </div>
      <div class="ria-msgs"></div>
      <div class="ria-chips">
        <button class="ria-chip" data-p="1">${SPARK}<span>${T().p1}</span></button>
        <button class="ria-chip" data-p="2">${SPARK}<span>${T().p2}</span></button>
        <button class="ria-chip" data-p="3">${SPARK}<span>${T().p3}</span></button>
      </div>
      <div class="ria-foot"><input class="ria-in" placeholder="${T().ph}"><button class="ria-send" title="Send">➤</button></div>`;
    const msgs = wrap.querySelector('.ria-msgs');
    const addAI = (x) => { const m = document.createElement('div'); m.className = 'ria-m ria-ai'; msgs.appendChild(m); escribir(m, x); msgs.scrollTop = msgs.scrollHeight; };
    const addU = (x) => { const m = document.createElement('div'); m.className = 'ria-m ria-u'; m.textContent = x; msgs.appendChild(m); msgs.scrollTop = msgs.scrollHeight; };
    addAI(s && !s.thin ? T().hi : thinMsg());
    wrap.querySelector('.ria-lang').onclick = () => { LANG = LANG === 'es' ? 'en' : 'es'; render(); };
    wrap.querySelector('.ria-x').onclick = () => cerrar(true);
    wrap.querySelectorAll('.ria-chip').forEach((b) => b.onclick = () => {
      const p = b.dataset.p; addU(b.querySelector('span').textContent);
      if (p === '1') addAI(narrEvolucion(s));
      else if (p === '2') addAI(narrEventos(s));
      else { const pr = proyectar(d); try { if (redibujar) redibujar(); } catch (_) {} addAI(narrIndicadores(s, pr.nFvg, pr.nSr)); }
    });
    const inp = wrap.querySelector('.ria-in'), enviar = () => { const q = inp.value.trim(); if (!q) return; inp.value = ''; addU(q); addAI(responder(q, s)); };
    wrap.querySelector('.ria-send').onclick = enviar;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') enviar(); });
  };
  render();
  arrastrable(wrap);   // una sola vez (sobrevive a los re-render del toggle de idioma)
  document.body.appendChild(wrap);
  return wrap;
}
/* arrastrar el panel por su cabecera (attach único al contenedor; se limpia al cerrar) */
function arrastrable(el) {
  let sx = 0, sy = 0, ox = 0, oy = 0, on = false;
  el.addEventListener('mousedown', (e) => { const h = e.target.closest('.ria-head'); if (!h || e.target.closest('.ria-x,.ria-lang')) return;
    on = true; h.classList.add('drag'); const r = el.getBoundingClientRect(); el.style.right = 'auto'; el.style.left = r.left + 'px'; el.style.top = r.top + 'px';
    sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top; e.preventDefault(); });
  const mm = (e) => { if (!on) return; el.style.left = Math.max(2, Math.min(innerWidth - 60, ox + e.clientX - sx)) + 'px'; el.style.top = Math.max(2, Math.min(innerHeight - 40, oy + e.clientY - sy)) + 'px'; };
  const mu = () => { on = false; const h = el.querySelector('.ria-head'); if (h) h.classList.remove('drag'); };
  window.addEventListener('mousemove', mm); window.addEventListener('mouseup', mu);
  el._cleanDrag = () => { window.removeEventListener('mousemove', mm); window.removeEventListener('mouseup', mu); };
}

export function hintRangoIA() {
  css(); const old = document.getElementById('ria-hint'); if (old) old.remove();
  const h = document.createElement('div'); h.id = 'ria-hint'; h.className = 'ria-hint';
  h.textContent = 'Click to set the start and end of the interval';   // siempre en inglés (instrucción del sistema)
  document.body.appendChild(h); setTimeout(() => { if (h.isConnected) h.remove(); }, 4500);
}
