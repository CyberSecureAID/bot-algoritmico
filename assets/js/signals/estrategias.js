/* assets/js/signals/estrategias.js — Pagina publica de la estrategia de cada analista de la casa:
   cuatro ilustraciones dibujadas (velas con cuerpo y mecha de verdad, zonas, niveles) y los pasos en EN y ES.
   Las imagenes son esquemas del setup, no capturas de mercado: lo dice el pie de cada ventana. */

const W = 320, H = 170;
/* Escala por imagen: el rango de precios de las velas (y de los niveles anotados) llena el alto, y las velas
   el ancho. Se fija con imagen(...) antes de dibujar. */
let cur = { lo: 0, hi: 100, n: 10 };
const Y = (p) => 148 - ((p - cur.lo) / (cur.hi - cur.lo)) * 118;
const X = (i) => 16 + i * Math.min(21, (W - 40) / Math.max(1, cur.n - 1));
function imagen(vs, niveles, fn) {
  let lo = Infinity, hi = -Infinity; for (const v of vs) { lo = Math.min(lo, v[2]); hi = Math.max(hi, v[1]); } for (const p of niveles || []) { lo = Math.min(lo, p); hi = Math.max(hi, p); }
  const m = (hi - lo) * .06; cur = { lo: lo - m, hi: hi + m, n: vs.length };
  return svg(fn());
}
const UP = '#2ee86a', DN = '#ff5b6e', GOLD = '#E8B84B', INK = '#aab2bd', LINE = '#1c232d';

/* velas: [o,h,l,c] en escala 0..100. Opcional por vela: {dim:true} para atenuarla. */
function velasSVG(vs, opts = {}) {
  return vs.map((v, i) => {
    const [o, h, l, c] = v; const x = X(i), up = c >= o, col = up ? UP : DN, alpha = v[4] && v[4].dim ? .35 : 1;
    const top = Y(Math.max(o, c)), bot = Y(Math.min(o, c)), bh = Math.max(1.6, bot - top);
    return `<g opacity="${alpha}"><line x1="${x}" y1="${Y(h)}" x2="${x}" y2="${Y(l)}" stroke="${col}" stroke-width="1.3"/><rect x="${x - 3.5}" y="${top}" width="7" height="${bh}" rx="1" fill="${col}"/></g>`;
  }).join('');
}
const fondo = () => `<rect width="${W}" height="${H}" fill="#07090d"/>` + [20, 45, 70, 95].map((p) => `<line x1="8" y1="${Y(p)}" x2="${W - 8}" y2="${Y(p)}" stroke="${LINE}" stroke-dasharray="2 4"/>`).join('');
const curva = (pts, col, w = 1.6, dash = '') => `<path d="M${pts.map(([i, p]) => `${X(i)},${Y(p)}`).join(' L')}" fill="none" stroke="${col}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''} stroke-linejoin="round"/>`;
const nivel = (p, col, txt, x1 = 8, x2 = W - 8, pos = 'r') => `<line x1="${x1}" y1="${Y(p)}" x2="${x2}" y2="${Y(p)}" stroke="${col}" stroke-width="1.2" stroke-dasharray="5 4"/>` + (txt ? `<text x="${pos === 'r' ? x2 : x1}" y="${Y(p) - 4}" text-anchor="${pos === 'r' ? 'end' : 'start'}" font-family="IBM Plex Mono,monospace" font-size="9" fill="${col}">${txt}</text>` : '');
const zona = (pLo, pHi, i1, i2, col, txt) => `<rect x="${X(i1) - 6}" y="${Y(pHi)}" width="${X(i2) - X(i1) + 12}" height="${Math.max(2, Y(pLo) - Y(pHi))}" fill="${col}" fill-opacity=".16" stroke="${col}" stroke-width="1"/>` + (txt ? `<text x="${X(i1) - 2}" y="${Y(pHi) - 5}" font-family="IBM Plex Mono,monospace" font-size="9" fill="${col}">${txt}</text>` : '');
const etiqueta = (x, y, txt, col = INK) => `<text x="${x}" y="${y}" font-family="IBM Plex Mono,monospace" font-size="9" fill="${col}">${txt}</text>`;
const flecha = (i, p, up, col) => `<path d="M${X(i)},${Y(p) + (up ? 10 : -10)} l-4,${up ? 6 : -6} h8 z" fill="${col}"/>`;
const entrada = (i, pE, pS, pT, long) => {
  const x = X(i); const lab = (p, t, c) => `<text x="${W - 8}" y="${Y(p) - 3}" text-anchor="end" font-family="IBM Plex Mono,monospace" font-size="9" fill="${c}">${t}</text>`;
  return `<rect x="${x + 7}" y="${Y(Math.max(pE, pT))}" width="${W - 14 - x}" height="${Math.abs(Y(pE) - Y(pT))}" fill="${UP}" fill-opacity=".14"/>`
    + `<rect x="${x + 7}" y="${Y(Math.max(pE, pS))}" width="${W - 14 - x}" height="${Math.abs(Y(pE) - Y(pS))}" fill="${DN}" fill-opacity=".14"/>`
    + `<line x1="${x + 7}" y1="${Y(pE)}" x2="${W - 8}" y2="${Y(pE)}" stroke="#fff" stroke-width="1"/>` + lab(pE, 'ENTRY · close', '#fff')
    + `<line x1="${x + 7}" y1="${Y(pT)}" x2="${W - 8}" y2="${Y(pT)}" stroke="${UP}" stroke-width="1.2"/>` + lab(pT, 'TARGET · 1.5R', UP)
    + `<line x1="${x + 7}" y1="${Y(pS)}" x2="${W - 8}" y2="${Y(pS)}" stroke="${DN}" stroke-width="1.2"/>` + lab(pS, 'STOP · 1R', DN)
    + `<circle cx="${x}" cy="${Y(pE)}" r="3.5" fill="${GOLD}"/>`;
};
const svg = (inner) => `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${fondo()}${inner}</svg>`;

/* ── Secuencias de velas (dibujadas a mano para que se vea el patron con claridad) ── */
const TEND = [[30, 36, 28, 34], [34, 39, 33, 37], [37, 38, 32, 33], [33, 41, 32, 40], [40, 45, 39, 44], [44, 46, 40, 41], [41, 49, 40, 48], [48, 53, 47, 52], [52, 54, 47, 49], [49, 57, 48, 56], [56, 61, 55, 60], [60, 62, 56, 57], [57, 65, 56, 64], [64, 69, 63, 68], [68, 70, 64, 66], [66, 73, 65, 72], [72, 76, 71, 75], [75, 77, 70, 71], [71, 79, 70, 78], [78, 83, 77, 82], [82, 84, 78, 80], [80, 86, 79, 85]];

const FVG_IMP = [[40, 43, 37, 38], [38, 42, 36, 41], [41, 44, 39, 40], [40, 45, 38, 44], [44, 46, 42, 43], [43, 71, 42, 69], [69, 76, 66, 74], [74, 79, 72, 77], [77, 80, 74, 76], [76, 82, 75, 81]];
const FVG_RET = [[43, 71, 42, 69], [69, 76, 66, 74], [74, 79, 72, 77], [77, 80, 74, 76], [76, 82, 75, 81], [81, 83, 77, 78], [78, 79, 72, 73], [73, 74, 68, 69], [69, 70, 63, 64], [64, 65, 57, 58], [58, 66, 54, 65], [65, 71, 64, 70], [70, 76, 69, 75], [75, 81, 74, 80], [80, 86, 79, 85]];

const SW_RANGO = [[52, 58, 50, 55], [55, 59, 48, 50], [50, 53, 41, 43], [43, 47, 40, 46], [46, 52, 45, 51], [51, 57, 50, 56], [56, 60, 54, 58], [58, 59, 51, 52], [52, 54, 44, 46], [46, 48, 40, 41], [41, 46, 40, 45], [45, 52, 44, 51], [51, 56, 50, 55], [55, 58, 50, 51], [51, 53, 46, 47], [47, 49, 43, 44]];
const SW_BARR = [[47, 49, 43, 44], [44, 46, 41, 42], [42, 51, 29, 50], [50, 56, 49, 55], [55, 60, 54, 59], [59, 63, 57, 62], [62, 66, 61, 65], [65, 69, 63, 68], [68, 72, 67, 71], [71, 74, 69, 72]];

const SQ_COMP = [[50, 58, 44, 46], [46, 53, 42, 51], [51, 56, 46, 48], [48, 53, 45, 52], [52, 55, 47, 49], [49, 53, 46, 51], [51, 54, 48, 50], [50, 53, 48, 52], [52, 53, 49, 50], [50, 52, 49, 51], [51, 52, 50, 50.5], [50.5, 52, 49.5, 51], [51, 51.8, 50.2, 50.6], [50.6, 51.5, 50, 51], [51, 51.6, 50.4, 50.8], [50.8, 51.4, 50.2, 51]];
const SQ_ROMP = [[51, 51.8, 50.2, 50.6], [50.6, 51.5, 50, 51], [51, 51.6, 50.4, 50.8], [50.8, 51.4, 50.2, 51], [51, 64, 50.8, 63], [63, 69, 61, 67], [67, 73, 66, 72], [72, 75, 69, 70], [70, 78, 69, 77], [77, 82, 76, 81]];

const VW_DIA = [[60, 62, 55, 56], [56, 58, 50, 51], [51, 54, 46, 47], [47, 50, 42, 44], [44, 48, 41, 46], [46, 49, 43, 45], [45, 47, 40, 41], [41, 45, 39, 44], [44, 48, 43, 47], [47, 49, 44, 45], [45, 50, 44, 49], [49, 52, 48, 51], [51, 54, 50, 53], [53, 55, 50, 51], [51, 56, 50, 55], [55, 60, 54, 59]];
const VW_REC = [[45, 47, 40, 41], [41, 45, 39, 44], [44, 48, 43, 47], [47, 49, 44, 45], [45, 50, 44, 49], [49, 57, 48, 56], [56, 61, 55, 60], [60, 63, 58, 62], [62, 67, 61, 66], [66, 70, 65, 69]];

const OB_IMP = [[52, 55, 48, 49], [49, 52, 46, 51], [51, 53, 47, 48], [48, 50, 44, 45], [45, 46, 41, 42], [42, 56, 41, 55], [55, 66, 54, 65], [65, 74, 64, 73], [73, 76, 70, 72], [72, 78, 71, 77]];
const OB_RET = [[42, 56, 41, 55], [55, 66, 54, 65], [65, 74, 64, 73], [73, 76, 70, 72], [72, 78, 71, 77], [77, 79, 72, 73], [73, 74, 66, 67], [67, 68, 59, 60], [60, 61, 52, 53], [53, 54, 46, 47], [47, 55, 44, 54], [54, 61, 53, 60], [60, 66, 59, 65], [65, 71, 64, 70], [70, 76, 69, 75]];

/* ── Imagen 4, comun: como se puntua ── */
const GESTION_V = [[40, 44, 38, 43], [43, 47, 42, 46], [46, 48, 43, 44], [44, 50, 43, 49], [49, 53, 48, 52], [52, 56, 50, 55], [55, 60, 54, 59], [59, 64, 58, 63], [63, 72, 62, 71], [71, 74, 68, 70]];
const GESTION = imagen(GESTION_V, [], () =>
  velasSVG([[40, 44, 38, 43], [43, 47, 42, 46], [46, 48, 43, 44], [44, 50, 43, 49], [49, 53, 48, 52], [52, 56, 50, 55], [55, 60, 54, 59], [59, 64, 58, 63], [63, 72, 62, 71], [71, 74, 68, 70]])
  + entrada(3, 49, 40, 62.5, true)
  + `<path d="M${X(8)},${Y(62.5)} l-5,-9 h10 z" fill="${UP}"/>` + etiqueta(X(8) - 42, Y(62.5) - 14, 'target first = WON', UP)
  + etiqueta(10, 164, '12 h (5 m) · 24 h (15 m) · one at a time · max 2 a day', INK)
);

/* Lo que cada mesa añade a la MISMA regla (solo lectura del contexto; la señal es el hueco). */
export const LENTES = {
  atlas:  { en: 'Atlas reads each gap against market structure: the 50 and 200 EMAs and the last swing high and low.', es: 'Atlas lee cada hueco sobre la estructura: las EMA 50 y 200 y el último máximo y mínimo relevantes.' },
  nova:   { en: 'Nova reads each gap against liquidity: the highs and lows of the last 60 candles, where the stops sit.', es: 'Nova lee cada hueco sobre la liquidez: los máximos y mínimos de las últimas 60 velas, donde están los stops.' },
  helios: { en: 'Helios reads each gap against volatility: the Bollinger bands and how stretched price is from its mean.', es: 'Helios lee cada hueco sobre la volatilidad: las bandas de Bollinger y cuánto se ha estirado el precio de su media.' },
  tide:   { en: 'Tide reads each gap against the daily VWAP and its bands: the average price the market paid today.', es: 'Tide lee cada hueco sobre el VWAP diario y sus bandas: el precio medio que pagó el mercado hoy.' },
  forge:  { en: 'Forge reads the gaps as an imbalance map: each gap with its midline, the balanced ranges where gaps overlap, structure breaks and the EMA ribbon.', es: 'Forge lee los huecos como mapa de desequilibrios: cada hueco con su línea media, los rangos equilibrados donde se solapan, las rupturas de estructura y la cinta de medias.' }
};
export function textoEstrategia(E, lang, coin, id) { const X = E[lang] || E.en; const L = LENTES[id] || { en: '', es: '' }; return { ...X, intro: X.intro.replace('{COIN}', coin).replace('{LENTE_EN}', L.en).replace('{LENTE_ES}', L.es) }; }

export const ESTRATEGIAS = {
  fvg: {
    svgs: [
      imagen(FVG_IMP, [], () => velasSVG(FVG_IMP) + flecha(5, 71, false, GOLD) + etiqueta(10, 20, 'a single candle moves 1.5 ATR with a 70 % body: displacement', INK) + etiqueta(X(6) + 6, Y(55), 'the big players just moved', GOLD) + etiqueta(X(6) + 6, Y(55) + 11, 'the price; direction = this candle', GOLD)),
      imagen(FVG_IMP, [], () => velasSVG(FVG_IMP) + zona(46, 66, 4, 9, GOLD, '') + flecha(5, 71, false, GOLD) + etiqueta(10, 20, 'displacement: range 1.5 ATR, body 70 %', INK) + etiqueta(X(7) - 2, Y(56) + 3, 'FVG', GOLD) + etiqueta(X(4) + 14, Y(46) + 12, 'high of the candle before', INK) + etiqueta(X(6) + 12, Y(66) - 5, 'low of the candle after', INK)),
      imagen(FVG_RET, [44, 96.5], () => velasSVG(FVG_RET) + zona(46, 66, 0, 14, GOLD, '') + entrada(10, 65, 44, 96.5, true) + etiqueta(X(1), Y(66) - 5, 'FVG, untouched until now', GOLD) + etiqueta(X(3), Y(50), 'first dip into the gap,', GOLD) + etiqueta(X(3), Y(50) + 11, 'close back above it', GOLD)),
      GESTION
    ],
    en: { intro: '{COIN} on the 5 minute chart. One written rule, the same every time. Nothing is decided by hand: every browser recomputes the same history from the same public candles. {LENTE_EN}', pasos: [
      ['Step 1 · Displacement', 'One candle that moves the market', 'Most candles are noise. Once in a while a single 5 minute candle travels at least 1.5 ATR with a body of 70 % or more of its range: someone big just moved the price. That candle sets the direction. No other filter: in the test, adding a trend filter only cut good trades.'],
      ['Step 2 · The gap', 'The hole it leaves behind', 'When price moves that fast it leaves a hole: the space between the high of the candle before the impulse and the low of the candle after it. Nobody traded there. That hole is the fair value gap (FVG) and it has to be at least 0.25 ATR tall. Price tends to come back to fill it, and the first visit is where the buyers who missed the move step in.'],
      ['Step 3 · The signal goes out early', 'Published when the gap forms, entry waiting at its edge', 'The signal is published the moment the gap is complete, before price comes back: entry zone from the near edge of the gap, stop just beyond the far edge (0.3 ATR), target at 1.5 times the risk. It activates on the first candle that dips into the gap and closes back out (scored from that close). If price runs through the gap to the stop first, or never returns within 12 hours, the idea is withdrawn without a score: in the test that happened to about 45 % of the gaps.'],
      ['Step 4 · Management and scoring', '12 hours, one long and one short a day', 'Target touched first: won. Stop touched first: lost. Both in the same candle: lost. Nothing in 12 hours: expired, no score. Verified against Binance spot candles by every browser.']],
      fin: 'Tested on 17 days of real 5 minute candles across ten coins (339 signals published, 187 confirmed): 50 % hit rate on the confirmed ones; on 15 minute candles the same rule does not work (34 %), which is why every desk runs on 5 minutes. Break even at 40 % with RRB 1x1.5. A modest edge, not a promise. Images are diagrams of the setup, not market screenshots. Signals are analysis, not financial advice.' },
    es: { intro: '{COIN} en la gráfica de 5 minutos. Una regla escrita, la misma siempre. Nada se decide a mano: cada navegador recalcula el mismo historial con las mismas velas públicas. {LENTE_ES}', pasos: [
      ['Paso 1 · Desplazamiento', 'Una vela que mueve el mercado', 'La mayoría de las velas son ruido. De vez en cuando una sola vela de 5 minutos recorre al menos 1,5 ATR con un cuerpo del 70 % o más de su rango: alguien grande acaba de mover el precio. Esa vela marca la dirección. Sin más filtros: en la prueba, añadir un filtro de tendencia solo quitaba operaciones buenas.'],
      ['Paso 2 · El hueco', 'El agujero que deja atrás', 'Cuando el precio se mueve tan rápido deja un agujero: el espacio entre el máximo de la vela anterior al impulso y el mínimo de la vela siguiente. Ahí nadie operó. Ese agujero es el fair value gap (FVG) y debe medir al menos 0,25 ATR. El precio tiende a volver a rellenarlo, y la primera visita es donde entran los compradores que se perdieron el movimiento.'],
      ['Paso 3 · La señal sale antes', 'Publicada al formarse el hueco, con la entrada esperando en su borde', 'La señal se publica en cuanto el hueco queda completo, antes de que el precio vuelva: zona de entrada desde el borde cercano del hueco, stop justo tras el borde lejano (0,3 ATR), objetivo a 1,5 veces el riesgo. Se activa con la primera vela que entra en el hueco y cierra de vuelta fuera (se puntúa desde ese cierre). Si el precio atraviesa el hueco hasta el stop antes, o no vuelve en 12 horas, la idea se retira sin puntuar: en la prueba le pasó a cerca del 45 % de los huecos.'],
      ['Paso 4 · Gestión y puntuación', '12 horas, un largo y un corto al día', 'Objetivo tocado primero: ganada. Stop tocado primero: perdida. Ambos en la misma vela: perdida. Nada en 12 horas: caduca, sin puntuar. Verificado contra las velas spot de Binance por cada navegador.']],
      fin: 'Probada sobre 17 días de velas reales de 5 minutos en diez monedas (339 señales publicadas, 187 confirmadas): 50 % de acierto en las confirmadas; en velas de 15 minutos la misma regla no funciona (34 %), por eso todas las mesas van en 5 minutos. Equilibrio al 40 % con RRB 1x1.5. Una ventaja modesta, no una promesa. Las imágenes son esquemas del setup, no capturas de mercado. Las señales son análisis, no asesoría financiera.' }
  },
  sweep: {
    svgs: [
      imagen(SW_RANGO, [], () => velasSVG(SW_RANGO) + nivel(40, DN, '', 8, W - 8, 'l') + etiqueta(10, Y(40) + 13, '60 candle low: where the stops sit', DN) + curva(SW_RANGO.map((v, i) => [i, 36 + i * .3]), '#5b8def', 1.4) + etiqueta(10, 20, 'price above the 200 EMA (blue): longs only', INK)),
      imagen(SW_BARR, [27, 84.5], () => velasSVG(SW_BARR) + nivel(41, DN, '', 8, W - 8, 'l') + `<rect x="${X(2) - 7}" y="${Y(41)}" width="14" height="${Y(29) - Y(41)}" fill="${DN}" fill-opacity=".25"/>` + flecha(2, 29, true, GOLD) + etiqueta(X(2) + 12, Y(35), 'wick under the low,', GOLD) + etiqueta(X(2) + 12, Y(35) + 11, 'close back above it, upper half', GOLD) + etiqueta(10, Y(41) + 13, 'low swept', DN) + etiqueta(10, 20, 'the sweep: a trap for the sellers of the breakdown', INK)),
      imagen(SW_BARR, [27, 84.5], () => velasSVG(SW_BARR) + entrada(2, 50, 27, 84.5, true) + etiqueta(X(2) - 6, Y(27) + 12, 'stop 0.4 ATR under the wick', DN)),
      GESTION
    ],
    en: { intro: 'ETH on the 5 minute chart. One written rule, the same every time. Nothing is decided by hand: every browser recomputes the same history from the same public candles.', pasos: [
      ['Step 1 · Where the stops are', 'The low of the last 60 candles', 'Think of the lowest low of the last five hours (60 candles of 5 minutes). Everyone who bought in that range put their stop loss just under it. That pile of stops is liquidity, and the market goes to get it. We only look for longs when price is above the 200 EMA (the bigger drift is up), and only for shorts, at the highs, when it is below.'],
      ['Step 2 · The sweep', 'Pierce the low, close back above it', 'One candle dips under that low (by 0.1 to 1.5 ATR), triggers the stops, and then closes back above the level, in the upper half of its own range, with RSI under 45. That is the tell: the break down had no follow through. Whoever sold the breakdown is now trapped and has to buy back. We buy with them.'],
      ['Step 3 · Entry, stop, target', 'Resting entry at the swept level', 'The signal is published when the sweep candle closes, with the entry resting at the level that was swept (price usually comes back to test it), stop 0.4 ATR under the wick and target at 1.5 times the risk. If price never returns to the entry within 3 hours, the idea is withdrawn without a score.'],
      ['Step 4 · Management and scoring', '12 hours, one at a time, max 2 a day', 'Target touched first: won. Stop touched first: lost. Both in the same candle: lost. Nothing in 12 hours: expired, no score. Verified against Binance spot candles by every browser.']],
      fin: 'Tested on 17 days of real 5 minute candles across the five coins (45 signals, 38 filled): 50 % hit rate. Break even at 40 % with RRB 1x1.5. A small sample: treat it as a start, not a promise. Images are diagrams of the setup, not market screenshots. Signals are analysis, not financial advice.' },
    es: { intro: 'ETH en la gráfica de 5 minutos. Una regla escrita, la misma siempre. Nada se decide a mano: cada navegador recalcula el mismo historial con las mismas velas públicas.', pasos: [
      ['Paso 1 · Dónde están los stops', 'El mínimo de las últimas 60 velas', 'Piensa en el mínimo más bajo de las últimas cinco horas (60 velas de 5 minutos). Todos los que compraron en ese rango pusieron su stop justo debajo. Ese montón de stops es liquidez, y el mercado va a buscarla. Solo buscamos largos cuando el precio está sobre la EMA 200 (la deriva grande es alcista), y solo cortos, en los máximos, cuando está debajo.'],
      ['Paso 2 · El barrido', 'Perforar el mínimo y cerrar de vuelta por encima', 'Una vela baja de ese mínimo (entre 0,1 y 1,5 ATR), dispara los stops y después cierra de vuelta sobre el nivel, en la mitad superior de su propio rango, con RSI bajo 45. Esa es la pista: la ruptura a la baja no tuvo continuación. Quien vendió la ruptura quedó atrapado y tiene que recomprar. Compramos con ellos.'],
      ['Paso 3 · Entrada, stop, objetivo', 'Entrada en espera en el nivel barrido', 'La señal se publica al cerrar la vela del barrido, con la entrada esperando en el nivel barrido (el precio suele volver a probarlo), stop a 0,4 ATR bajo la mecha y objetivo a 1,5 veces el riesgo. Si el precio no vuelve a la entrada en 3 horas, la idea se retira sin puntuar.'],
      ['Paso 4 · Gestión y puntuación', '12 horas, una a la vez, máximo 2 al día', 'Objetivo tocado primero: ganada. Stop tocado primero: perdida. Ambos en la misma vela: perdida. Nada en 12 horas: caduca, sin puntuar. Verificado contra las velas spot de Binance por cada navegador.']],
      fin: 'Probada sobre 17 días de velas reales de 5 minutos en las cinco monedas (45 señales, 38 ejecutadas): 50 % de acierto. Equilibrio al 40 % con RRB 1x1.5. Muestra pequeña: tómalo como un comienzo, no como una promesa. Las imágenes son esquemas del setup, no capturas de mercado. Las señales son análisis, no asesoría financiera.' }
  },
  squeeze: {
    svgs: [
      imagen(SQ_COMP, [38, 62], () => velasSVG(SQ_COMP) + curva(SQ_COMP.map((v, i) => [i, 62 - i * .75]), '#5b8def', 1.4) + curva(SQ_COMP.map((v, i) => [i, 38 + i * .75]), '#5b8def', 1.4) + curva(SQ_COMP.map((v, i) => [i, 50]), '#5b8def', 1, '3 3') + etiqueta(10, 20, 'Bollinger (20, 2) at their tightest width in 60 candles', INK) + etiqueta(X(11), Y(44) + 14, 'compression', GOLD)),
      imagen(SQ_ROMP, [84], () => velasSVG(SQ_ROMP) + curva(SQ_ROMP.slice(0, 8).map((v, i) => [i, 52 + (i > 3 ? (i - 3) * 3.2 : 0)]), '#5b8def', 1.4) + curva(SQ_ROMP.slice(0, 8).map((v, i) => [i, 48 - (i > 3 ? (i - 3) * 2.2 : 0)]), '#5b8def', 1.4) + flecha(4, 64, false, GOLD) + etiqueta(X(4) + 9, Y(68), 'close above the upper band', GOLD) + [0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${X(i) - 3.5}" y="${162 - (i === 4 ? 14 : 5)}" width="7" height="${i === 4 ? 14 : 5}" fill="${i === 4 ? GOLD : '#2a3340'}"/>`).join('') + etiqueta(X(5) + 4, 160, 'volume 1.6x average', GOLD)),
      imagen(SQ_ROMP, [84], () => velasSVG(SQ_ROMP) + entrada(4, 63, 49, 84, true) + etiqueta(X(4) - 6, Y(49) + 12, 'entry zone: band to close · stop 0.8 ATR under the band', DN)),
      GESTION
    ],
    en: { intro: 'SOL on the 15 minute chart. One written rule, the same every time. Nothing is decided by hand: every browser recomputes the same history from the same public candles.', pasos: [
      ['Step 1 · Compression', 'The quietest the market has been in 15 hours', 'The Bollinger bands measure how much price is moving: wide bands, big moves; narrow bands, a market going sideways. When the bands are the narrowest they have been in the last 60 candles (15 hours), the market is coiled like a spring. Quiet never lasts: compression is followed by expansion.'],
      ['Step 2 · Expansion', 'The first close outside the band, with volume', 'The spring releases: a 15 minute candle closes above the upper band (long) or below the lower band (short), with volume at least 1.6 times the average of the last 20 candles, and only in the direction of the 200 EMA: no shorting a band that is holding an uptrend, no buying a breakout against a downtrend. The volume is the proof that real money is behind the move, not a single stray order. That is the signal candle.'],
      ['Step 3 · The signal goes out early', 'Published at the breakout, entry waiting on the pullback', 'The signal is published the moment the breakout candle closes, before the pullback: entry zone between the broken band and that close, stop 0.8 ATR beyond the band, target at 1.5 times the risk. It activates on the first candle that pulls back into the zone and closes back out (scored from that close). If price never pulls back within 6 hours, the idea is withdrawn without a score: about half of the breakouts in the test.'],
      ['Step 4 · Management and scoring', '24 hours, one at a time, max 2 a day', 'Target touched first: won. Stop touched first: lost. Both in the same candle: lost. Nothing in 24 hours: expired, no score. Verified against Binance spot candles by every browser.']],
      fin: 'Tested on 52 days of real 15 minute candles across the five coins (125 signals published, 67 confirmed): 54 % hit rate on the confirmed ones. Break even at 40 % with RRB 1x1.5. A modest edge, not a promise. Images are diagrams of the setup, not market screenshots. Signals are analysis, not financial advice.' },
    es: { intro: 'SOL en la gráfica de 15 minutos. Una regla escrita, la misma siempre. Nada se decide a mano: cada navegador recalcula el mismo historial con las mismas velas públicas.', pasos: [
      ['Paso 1 · Compresión', 'Lo más quieto que ha estado el mercado en 15 horas', 'Las bandas de Bollinger miden cuánto se mueve el precio: bandas anchas, movimientos grandes; bandas estrechas, un mercado de lado. Cuando las bandas están en su punto más estrecho de las últimas 60 velas (15 horas), el mercado está comprimido como un resorte. La calma nunca dura: a la compresión le sigue la expansión.'],
      ['Paso 2 · Expansión', 'El primer cierre fuera de la banda, con volumen', 'El resorte se suelta: una vela de 15 minutos cierra sobre la banda superior (largo) o bajo la inferior (corto), con volumen de al menos 1,6 veces la media de las últimas 20 velas, y solo a favor de la EMA 200: no se vende en corto una banda que sostiene una tendencia alcista, ni se compra una ruptura contra una bajista. El volumen es la prueba de que hay dinero real detrás del movimiento, no una orden suelta. Esa es la vela de señal.'],
      ['Paso 3 · La señal sale antes', 'Publicada en la ruptura, con la entrada esperando el retroceso', 'La señal se publica en cuanto cierra la vela de la ruptura, antes del retroceso: zona de entrada entre la banda rota y ese cierre, stop a 0,8 ATR más allá de la banda, objetivo a 1,5 veces el riesgo. Se activa con la primera vela que retrocede a la zona y cierra de vuelta fuera (se puntúa desde ese cierre). Si el precio no retrocede en 6 horas, la idea se retira sin puntuar: cerca de la mitad de las rupturas en la prueba.'],
      ['Paso 4 · Gestión y puntuación', '24 horas, una a la vez, máximo 2 al día', 'Objetivo tocado primero: ganada. Stop tocado primero: perdida. Ambos en la misma vela: perdida. Nada en 24 horas: caduca, sin puntuar. Verificado contra las velas spot de Binance por cada navegador.']],
      fin: 'Probada sobre 52 días de velas reales de 15 minutos en las cinco monedas (125 señales publicadas, 67 confirmadas): 54 % de acierto en las confirmadas. Equilibrio al 40 % con RRB 1x1.5. Una ventaja modesta, no una promesa. Las imágenes son esquemas del setup, no capturas de mercado. Las señales son análisis, no asesoría financiera.' }
  },
  vwapr: {
    svgs: [
      imagen(VW_DIA, [], () => velasSVG(VW_DIA) + curva(VW_DIA.map((v, i) => [i, 56 - Math.min(i, 6) * 1.2 + Math.max(0, i - 6) * .3]), GOLD, 1.8) + etiqueta(10, 20, 'daily VWAP (gold): the average price the market paid today', INK) + etiqueta(X(9), Y(41), 'price below VWAP', INK)),
      imagen(VW_REC, [71], () => velasSVG(VW_REC) + curva(VW_REC.map((v, i) => [i, 50 + i * .4]), GOLD, 1.8) + curva(VW_REC.map((v, i) => [i, 44 + i * 2.4]), UP, 1.2) + curva(VW_REC.map((v, i) => [i, 46 + i * 1.5]), '#5b8def', 1.2) + flecha(5, 57, false, GOLD) + etiqueta(X(5) + 9, Y(61), 'close back above VWAP', GOLD) + etiqueta(10, 20, '9 EMA (green) above 21 EMA (blue) · price above 200 EMA', INK)),
      imagen(VW_REC, [71], () => velasSVG(VW_REC) + entrada(5, 56, 46, 71, true) + etiqueta(X(5) - 6, Y(46) + 12, 'entry resting on the VWAP · stop 2 ATR', DN)),
      GESTION
    ],
    en: { intro: 'XRP on the 5 minute chart. One written rule, the same every time. Nothing is decided by hand: every browser recomputes the same history from the same public candles.', pasos: [
      ['Step 1 · The reference', 'The daily VWAP', 'The volume weighted average price of the day (UTC) is the price the market, on average, has paid today. Below it the buyers of the day are losing; above it they are winning. Nothing is traded in the first hour of the day, while the line is still unstable.'],
      ['Step 2 · The reclaim', 'Close back above VWAP, with the drift', 'The previous candle closed under the VWAP and this one closes above it: the day\'s buyers are back in control. Two checks so we do not buy a dead cat bounce: the 9 EMA is above the 21 EMA (the short term already turned up) and price is above the 200 EMA (the bigger drift is up). Short: the mirror image.'],
      ['Step 3 · The signal goes out early', 'Published at the reclaim, entry resting on the VWAP', 'The signal is published the moment the reclaim candle closes, with the entry resting on the VWAP itself (price usually comes back to test it), stop 2 ATR away and target at 1.5 times the risk. It activates when price touches the VWAP again. If it never does within 3 hours, the idea is withdrawn without a score (about one in five in the test).'],
      ['Step 4 · Management and scoring', '12 hours, one at a time, max 2 a day', 'Target touched first: won. Stop touched first: lost. Both in the same candle: lost. Nothing in 12 hours: expired, no score. Verified against Binance spot candles by every browser.']],
      fin: 'Tested on 17 days of real 5 minute candles across the five coins (144 signals published, 114 filled): 47 % hit rate on the filled ones. Break even at 40 % with RRB 1x1.5. Fast ideas that usually resolve within the hour. A modest edge, not a promise. Images are diagrams of the setup, not market screenshots. Signals are analysis, not financial advice.' },
    es: { intro: 'XRP en la gráfica de 5 minutos. Una regla escrita, la misma siempre. Nada se decide a mano: cada navegador recalcula el mismo historial con las mismas velas públicas.', pasos: [
      ['Paso 1 · La referencia', 'El VWAP diario', 'El precio medio ponderado por volumen del día (UTC) es el precio que el mercado, en promedio, ha pagado hoy. Debajo, los compradores del día pierden; encima, ganan. No se opera en la primera hora del día, cuando la línea aún es inestable.'],
      ['Paso 2 · La recuperación', 'Cierre de vuelta sobre el VWAP, con la deriva a favor', 'La vela anterior cerró bajo el VWAP y esta cierra encima: los compradores del día recuperan el control. Dos comprobaciones para no comprar un rebote muerto: la EMA 9 sobre la EMA 21 (el corto plazo ya giró) y el precio sobre la EMA 200 (la deriva grande es alcista). Corto: la imagen espejo.'],
      ['Paso 3 · La señal sale antes', 'Publicada en la recuperación, con la entrada esperando en el VWAP', 'La señal se publica en cuanto cierra la vela de la recuperación, con la entrada esperando en el propio VWAP (el precio suele volver a probarlo), stop a 2 ATR y objetivo a 1,5 veces el riesgo. Se activa cuando el precio vuelve a tocar el VWAP. Si no lo hace en 3 horas, la idea se retira sin puntuar (una de cada cinco en la prueba).'],
      ['Paso 4 · Gestión y puntuación', '12 horas, una a la vez, máximo 2 al día', 'Objetivo tocado primero: ganada. Stop tocado primero: perdida. Ambos en la misma vela: perdida. Nada en 12 horas: caduca, sin puntuar. Verificado contra las velas spot de Binance por cada navegador.']],
      fin: 'Probada sobre 17 días de velas reales de 5 minutos en las cinco monedas (144 señales publicadas, 114 ejecutadas): 47 % de acierto en las ejecutadas. Equilibrio al 40 % con RRB 1x1.5. Ideas rápidas que suelen resolverse en menos de una hora. Una ventaja modesta, no una promesa. Las imágenes son esquemas del setup, no capturas de mercado. Las señales son análisis, no asesoría financiera.' }
  },
  ob: {
    svgs: [
      imagen(OB_IMP, [], () => velasSVG(OB_IMP) + zona(41, 45, 4, 9, GOLD, '') + flecha(4, 41, true, GOLD) + etiqueta(10, 20, 'last bearish candle before an impulse (1.2 ATR in 3 candles)', INK) + etiqueta(X(6) + 8, Y(62), 'impulse', UP) + etiqueta(X(0), Y(43) + 3, 'order block', GOLD)),
      imagen(OB_RET, [75], () => velasSVG(OB_RET) + zona(41, 45, 0, 14, GOLD, '') + etiqueta(X(0), Y(45) - 5, 'order block, untouched until now', GOLD) + curva(OB_RET.map((v, i) => [i, 50 + i * 1.3]), GOLD, 1.2, '3 3') + curva(OB_RET.map((v, i) => [i, 46 + i * 1.0]), '#5b8def', 1.2, '3 3') + flecha(10, 44, true, GOLD) + etiqueta(X(6), Y(70) - 6, 'price comes back to the block', INK) + etiqueta(10, 20, '21 EMA (gold) above 55 EMA (blue): longs only', INK)),
      imagen(OB_RET, [75], () => velasSVG(OB_RET) + zona(41, 45, 0, 14, GOLD, '') + entrada(10, 54, 40, 75, true) + etiqueta(X(2), Y(60), 'first touch of the block,', GOLD) + etiqueta(X(2), Y(60) + 11, 'close back above it', GOLD)),
      GESTION
    ],
    en: { intro: 'BNB on the 15 minute chart. One written rule, the same every time. Nothing is decided by hand: every browser recomputes the same history from the same public candles.', pasos: [
      ['Step 1 · The block', 'The last bearish candle before an impulse', 'Big buyers cannot buy everything at once: they fill their orders in a zone, and the price takes off from there. On the chart that zone is the last red candle right before a rise of at least 1.2 ATR in three candles. Its range from low to open is the order block: the footprint of where they bought. Mirror image for shorts: the last green candle before an impulsive drop.'],
      ['Step 2 · The signal goes out early', 'Published the moment the impulse completes', 'As soon as the three impulse candles close above the block, with the 21 EMA above the 55 EMA (uptrend) and the block within 2.5 ATR of price, the signal is published: entry zone at the top of the block, stop 0.4 ATR under it, target at 1.5 times the risk. From that moment you can see the block on the chart and how far price is from it.'],
      ['Step 3 · Activation', 'First touch of the block that closes back above it', 'The pending signal activates on the first candle that touches the block and closes back above its top (scored from that close). If price runs through the block to the stop first, or never comes back within 6 hours, the idea is withdrawn without a score: that happened to about 7 in 10 blocks in the test, which is why Forge publishes more ideas than the rest.'],
      ['Step 4 · Management and scoring', '24 hours, one at a time, max 2 a day', 'Target touched first: won. Stop touched first: lost. Both in the same candle: lost. Nothing in 24 hours: expired, no score. Verified against Binance spot candles by every browser.']],
      fin: 'Tested on 52 days of real 15 minute candles across the five coins (340 signals published, 99 confirmed): 47 % hit rate on the confirmed ones. Break even at 40 % with RRB 1x1.5. A modest edge, not a promise. Images are diagrams of the setup, not market screenshots. Signals are analysis, not financial advice.' },
    es: { intro: 'BNB en la gráfica de 15 minutos. Una regla escrita, la misma siempre. Nada se decide a mano: cada navegador recalcula el mismo historial con las mismas velas públicas.', pasos: [
      ['Paso 1 · El bloque', 'La última vela bajista antes de un impulso', 'Los compradores grandes no pueden comprar todo de golpe: llenan sus órdenes en una zona y el precio despega desde ahí. En la gráfica esa zona es la última vela roja justo antes de una subida de al menos 1,2 ATR en tres velas. Su rango del mínimo a la apertura es el order block: la huella de dónde compraron. Espejo para cortos: la última vela verde antes de una caída impulsiva.'],
      ['Paso 2 · La señal sale antes', 'Publicada en cuanto se completa el impulso', 'En cuanto las tres velas del impulso cierran sobre el bloque, con la EMA 21 sobre la EMA 55 (tendencia alcista) y el bloque a menos de 2,5 ATR del precio, se publica la señal: zona de entrada en el techo del bloque, stop a 0,4 ATR debajo, objetivo a 1,5 veces el riesgo. Desde ese momento ves el bloque en la gráfica y a cuánto está el precio.'],
      ['Paso 3 · Activación', 'Primer toque del bloque que cierra de nuevo encima', 'La señal pendiente se activa con la primera vela que toca el bloque y cierra de nuevo sobre su techo (se puntúa desde ese cierre). Si el precio atraviesa el bloque hasta el stop antes, o no vuelve en 6 horas, la idea se retira sin puntuar: le pasó a unos 7 de cada 10 bloques en la prueba, por eso Forge publica más ideas que el resto.'],
      ['Paso 4 · Gestión y puntuación', '24 horas, una a la vez, máximo 2 al día', 'Objetivo tocado primero: ganada. Stop tocado primero: perdida. Ambos en la misma vela: perdida. Nada en 24 horas: caduca, sin puntuar. Verificado contra las velas spot de Binance por cada navegador.']],
      fin: 'Probada sobre 52 días de velas reales de 15 minutos en las cinco monedas (340 señales publicadas, 99 confirmadas): 47 % de acierto en las confirmadas. Equilibrio al 40 % con RRB 1x1.5. Una ventaja modesta, no una promesa. Las imágenes son esquemas del setup, no capturas de mercado. Las señales son análisis, no asesoría financiera.' }
  }
};
