/* assets/js/signals/analistas.js — Analistas de la casa (DecFreedom Analysts).
   Cinco analistas, cinco estrategias DISTINTAS (setups.js), una moneda cada uno, sobre velas publicas de
   Binance SPOT en 5 o 15 minutos. No hay servidor: cualquier navegador que descargue las mismas velas
   obtiene las mismas señales, el mismo historial y el mismo conteo de ganadas y perdidas.
   Reglas de producto:
     - RRB fijo 1:1.5. Maximo 2 señales al dia por analista, una posicion a la vez, separacion minima
       (2 h en 5 m, 4 h en 15 m). Nunca "esperar": si no hay setup, no hay señal.
     - Se puntua solo: objetivo tocado = ganada; stop tocado = perdida; misma vela ambos = perdida. Si no toca
       ninguno en 12 h (5 m) o 24 h (15 m), caduca sin puntuar.
     - El % de acierto solo se muestra con MIN_MUESTRA señales puntuadas.
   Resultados sobre velas reales (25 dic 2026, pruebas/backtest-analistas.mjs; 17 dias en 5 m, 52 en 15 m,
   las cinco monedas juntas): FVG 49 % (165 publicadas, la mitad confirma), barrido 50 % (45, 84 % ejecutadas),
   compresion 51 % (163, 54 % confirman), VWAP 47 % (144, 79 % ejecutadas), order block 47 % (340 publicadas, 29 %
   confirman). TODAS las señales se publican ANTES de la entrada, en cuanto aparece el setup (motor-analistas.js). Equilibrio a 40 % con RRB 1:1.5. Ventaja modesta; nada de promesas. */
import { SETUPS, VIGILA, huecosVivos, ema, bollinger, vwapBandas, atr } from './setups.js?v=6';
import { simular, RRB, MIN_MUESTRA, MS, PARAMS } from './motor-analistas.js?v=6';
/* Apalancamiento que indican las señales de la casa. En 5 y 15 minutos el recorrido es de decimas de punto; 3x deja el
   riesgo por señal en el entorno del 1-2 % del margen con los stops de estos setups. Es una indicacion para el seguidor:
   no cambia como se puntua (la señal gana o pierde por precio). */
export const LEV = 3;
export { RRB, MIN_MUESTRA, SETUPS };

export const DIAS_PREVIOS = 7;   // dias anteriores al lanzamiento cuyas señales resueltas rellenan el feed vacio (no puntuan)
export const INICIO = Date.UTC(2026, 11, 25, 18, 0);   // lanzamiento: el historial empieza aqui, desde cero (nada anterior cuenta)
export const DIAS_HISTORIAL = 30;                      // tope de la ventana rodante (5 m: 14 dias, 15 m: 30; PARAMS)

/* Los cinco operan la MISMA regla (hueco de desplazamiento, 5 m), cada uno en su moneda. Lo que cambia es el contexto que
   cada uno dibuja y comenta (lente) y el color de sus huecos. Se dice asi, sin disfraz, en la pagina de estrategia. */
export const ANALISTAS = [
  { id: 'atlas',  n: 'Atlas',  ini: 'AT', coin: 'BTC', sym: 'BTCUSDT', setup: 'fvg', lente: 'estructura', color: '232,184,75',  bio: 'Bitcoin desk. Displacement fair value gaps on the 5 minute chart, read against market structure: the 50 and 200 EMAs and the last swing high and low.' },
  { id: 'nova',   n: 'Nova',   ini: 'NV', coin: 'ETH', sym: 'ETHUSDT', setup: 'fvg', lente: 'liquidez',   color: '136,150,190', bio: 'Ethereum desk. Displacement fair value gaps on the 5 minute chart, read against liquidity: the highs and lows of the last 60 candles where the stops sit.' },
  { id: 'helios', n: 'Helios', ini: 'HL', coin: 'SOL', sym: 'SOLUSDT', setup: 'fvg', lente: 'volatilidad', color: '122,96,255', bio: 'Solana desk. Displacement fair value gaps on the 5 minute chart, read against volatility: the Bollinger bands and how far price has stretched from its mean.' },
  { id: 'tide',   n: 'Tide',   ini: 'TD', coin: 'XRP', sym: 'XRPUSDT', setup: 'fvg', lente: 'vwap',       color: '0,170,210',  bio: 'XRP desk. Displacement fair value gaps on the 5 minute chart, read against the daily VWAP: the average price the market paid today and its bands.' },
  { id: 'forge',  n: 'Forge',  ini: 'FG', coin: 'BNB', sym: 'BNBUSDT', setup: 'fvg', lente: 'bloques',    color: '240,185,11', bio: 'BNB desk. Displacement fair value gaps on the 5 minute chart, read against the order blocks: the last opposite candle before each impulse.' }
];
export const BIO_ES = {
  atlas: 'Mesa de Bitcoin. Fair value gaps de desplazamiento en 5 minutos, leídos sobre la estructura: las EMA 50 y 200 y el último máximo y mínimo relevantes.',
  nova: 'Mesa de Ethereum. Fair value gaps de desplazamiento en 5 minutos, leídos sobre la liquidez: los máximos y mínimos de las últimas 60 velas, donde están los stops.',
  helios: 'Mesa de Solana. Fair value gaps de desplazamiento en 5 minutos, leídos sobre la volatilidad: las bandas de Bollinger y cuánto se ha estirado el precio de su media.',
  tide: 'Mesa de XRP. Fair value gaps de desplazamiento en 5 minutos, leídos sobre el VWAP diario: el precio medio que pagó el mercado hoy y sus bandas.',
  forge: 'Mesa de BNB. Fair value gaps de desplazamiento en 5 minutos, leídos sobre los order blocks: la última vela contraria antes de cada impulso.'
};

const fmtP = (v) => v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 1 }) : v >= 10 ? v.toFixed(2) : v.toFixed(4);
const horas = (iv) => PARAMS[iv].caduca / 3600000;

/* Textos de cada señal, escritos desde los valores reales de esa vela y de su setup. */
export function textos(s, k, p, coin, setup) {
  const long = s.lado === 'Long', iv = s.iv, ref = s.ref || {}, tfEn = iv === '5m' ? '5 minute' : '15 minute', tfEs = iv === '5m' ? '5 minutos' : '15 minutos';
  const e = fmtP(s.e), lado = long ? 'Long' : 'Short';
  let title, detalle, title_es, detalle_es, short, short_es;
  if (setup === 'fvg') {
    const zona = `${fmtP(Math.min(ref.lo, ref.hi))} to ${fmtP(Math.max(ref.lo, ref.hi))}`, zonaEs = `${fmtP(Math.min(ref.lo, ref.hi))} a ${fmtP(Math.max(ref.lo, ref.hi))}`;
    title = `${coin} ${long ? 'bullish' : 'bearish'} fair value gap at ${fmtP(long ? ref.hi : ref.lo)}`;
    detalle = `A displacement candle just left a ${long ? 'bullish' : 'bearish'} gap (${zona}) on the ${tfEn} chart. Plan: ${lado} on the first return to the gap, entry zone from ${fmtP(long ? ref.hi : ref.lo)}, confirmed by the first candle that dips in and closes back ${long ? 'above' : 'below'}. Stop 0.4 ATR ${long ? 'under' : 'over'} the gap. If price runs through the gap to the stop before confirming, the idea is withdrawn without a score.`;
    title_es = `${coin}: fair value gap ${long ? 'alcista' : 'bajista'} en ${fmtP(long ? ref.hi : ref.lo)}`;
    detalle_es = `Una vela de desplazamiento acaba de dejar un hueco ${long ? 'alcista' : 'bajista'} (${zonaEs}) en ${tfEs}. Plan: ${lado} en la primera vuelta al hueco, zona de entrada desde ${fmtP(long ? ref.hi : ref.lo)}, confirmada por la primera vela que entra y cierra de nuevo por ${long ? 'encima' : 'debajo'}. Stop a 0,4 ATR ${long ? 'bajo' : 'sobre'} el hueco. Si el precio atraviesa el hueco hasta el stop antes de confirmar, la idea se retira sin puntuar.`;
    short = `${long ? 'Bullish' : 'Bearish'} gap left by a displacement candle. ${lado} on the first return to the gap; stop beyond it.`;
    short_es = `Hueco ${long ? 'alcista' : 'bajista'} dejado por una vela de desplazamiento. ${lado} en la primera vuelta al hueco; stop más allá.`;
  } else if (setup === 'sweep') {
    title = `${coin} liquidity sweep ${long ? 'under the lows' : 'over the highs'}`;
    detalle = `Price pierced the ${long ? 'low' : 'high'} of the last 60 candles at ${fmtP(ref.nivel)}, where the stops were, and the ${tfEn} candle closed back ${long ? 'above' : 'below'} it in its ${long ? 'upper' : 'lower'} half, with RSI ${Math.round(p.r[s.i])} and price ${long ? 'above' : 'below'} the 200 EMA. ${lado} with a resting entry at the swept level ${fmtP(s.e)}: price usually comes back to test it. Stop 0.4 ATR beyond the wick. If it never returns within 3 hours, the idea is withdrawn without a score.`;
    title_es = `${coin}: barrido de liquidez ${long ? 'bajo los mínimos' : 'sobre los máximos'}`;
    detalle_es = `El precio perforó el ${long ? 'mínimo' : 'máximo'} de las últimas 60 velas en ${fmtP(ref.nivel)}, donde estaban los stops, y la vela de ${tfEs} cerró de vuelta por ${long ? 'encima' : 'debajo'} en su mitad ${long ? 'superior' : 'inferior'}, con RSI ${Math.round(p.r[s.i])} y precio ${long ? 'sobre' : 'bajo'} la EMA 200. ${lado} con entrada en espera en el nivel barrido ${fmtP(s.e)}: el precio suele volver a probarlo. Stop a 0,4 ATR más allá de la mecha. Si no vuelve en 3 horas, la idea se retira sin puntuar.`;
    short = `Stops swept ${long ? 'under the 60 candle low' : 'over the 60 candle high'} at ${fmtP(ref.nivel)} and price closed back. ${lado} resting on that level.`;
    short_es = `Stops barridos ${long ? 'bajo el mínimo' : 'sobre el máximo'} de 60 velas en ${fmtP(ref.nivel)} y el precio cerró de vuelta. ${lado} esperando en ese nivel.`;
  } else if (setup === 'squeeze') {
    title = `${coin} squeeze breakout ${long ? 'upward' : 'downward'}`;
    detalle = `The Bollinger bands (20, 2) reached their tightest width of the last 60 candles and this ${tfEn} candle just closed ${long ? 'above the upper' : 'below the lower'} band (${fmtP(long ? ref.up : ref.lo)}) with volume 1.6 times the average, in the direction of the 200 EMA. Compression first, expansion next. Plan: ${lado} on the pullback, entry zone between the band and that close, confirmed by the first candle that dips in and closes back ${long ? 'above' : 'below'}. Stop 0.8 ATR ${long ? 'under' : 'over'} the band. If price never pulls back within 6 hours, the idea is withdrawn without a score.`;
    title_es = `${coin}: ruptura de compresión ${long ? 'al alza' : 'a la baja'}`;
    detalle_es = `Las bandas de Bollinger (20, 2) llegaron a su anchura mínima de las últimas 60 velas y esta vela de ${tfEs} acaba de cerrar ${long ? 'sobre la banda superior' : 'bajo la banda inferior'} (${fmtP(long ? ref.up : ref.lo)}) con volumen 1,6 veces la media, a favor de la EMA 200. Primero compresión, luego expansión. Plan: ${lado} en el retroceso, zona de entrada entre la banda y ese cierre, confirmada por la primera vela que entra y cierra de nuevo por ${long ? 'encima' : 'debajo'}. Stop a 0,8 ATR ${long ? 'bajo' : 'sobre'} la banda. Si el precio no retrocede en 6 horas, la idea se retira sin puntuar.`;
    short = `Tightest Bollinger bands in 60 candles, then a close ${long ? 'above' : 'below'} the band with volume, with the 200 EMA. ${lado} on the pullback to the band.`;
    short_es = `Bollinger en su mínimo de 60 velas y cierre ${long ? 'sobre' : 'bajo'} la banda con volumen, a favor de la EMA 200. ${lado} en el retroceso a la banda.`;
  } else if (setup === 'vwapr') {
    title = `${coin} reclaims the daily VWAP ${long ? 'from below' : 'from above'}`;
    detalle = `The ${tfEn} candle just closed back ${long ? 'above' : 'below'} the day's VWAP (${fmtP(ref.w)}), the average price the market paid today, with the 9 EMA ${long ? 'above' : 'below'} the 21 EMA and price ${long ? 'above' : 'below'} the 200 EMA (the day's drift is ${long ? 'up' : 'down'}). Plan: ${lado} with the entry resting on the VWAP itself at ${fmtP(s.e)}, where price usually comes back to test. Stop 2 ATR ${long ? 'below' : 'above'}. If price runs through the gap to the stop before coming back, or never returns within 12 hours, the idea is withdrawn without a score.`;
    title_es = `${coin}: recupera el VWAP diario ${long ? 'desde abajo' : 'desde arriba'}`;
    detalle_es = `La vela de ${tfEs} acaba de cerrar de vuelta por ${long ? 'encima' : 'debajo'} del VWAP del día (${fmtP(ref.w)}), el precio medio que pagó el mercado hoy, con la EMA 9 ${long ? 'sobre' : 'bajo'} la EMA 21 y el precio ${long ? 'sobre' : 'bajo'} la EMA 200 (la deriva del día es ${long ? 'alcista' : 'bajista'}). Plan: ${lado} con la entrada esperando en el propio VWAP, en ${fmtP(s.e)}, donde el precio suele volver a probar. Stop a 2 ATR ${long ? 'por debajo' : 'por encima'}. Si el precio atraviesa el hueco hasta el stop antes de volver, o no vuelve en 12 horas, la idea se retira sin puntuar.`;
    short = `Close back ${long ? 'above' : 'below'} the day's VWAP (${fmtP(ref.w)}) with the 9 and 21 EMAs aligned. ${lado} resting on the VWAP; stop 2 ATR.`;
    short_es = `Cierre de vuelta ${long ? 'sobre' : 'bajo'} el VWAP del día (${fmtP(ref.w)}) con las EMA 9 y 21 alineadas. ${lado} esperando en el VWAP; stop 2 ATR.`;
  } else {
    title = `${coin} ${long ? 'bullish' : 'bearish'} order block, first retest`;
    detalle = `An impulse just completed on the ${tfEn} chart and the last ${long ? 'bearish' : 'bullish'} candle before it marks an order block between ${fmtP(ref.lo)} and ${fmtP(ref.hi)}, with the trend (21 EMA ${long ? 'above' : 'below'} 55 EMA). Plan: ${lado} on the first return to the block, entry zone from ${fmtP(long ? ref.hi : ref.lo)}, confirmed by the first candle that touches it and closes back ${long ? 'above' : 'below'}. Stop 0.4 ATR ${long ? 'under' : 'over'} the block. If price never returns within 6 hours, the idea is withdrawn without a score.`;
    title_es = `${coin}: order block ${long ? 'alcista' : 'bajista'}, primera vuelta`;
    detalle_es = `Acaba de completarse un impulso en ${tfEs} y la última vela ${long ? 'bajista' : 'alcista'} antes de él marca un order block entre ${fmtP(ref.lo)} y ${fmtP(ref.hi)}, con la tendencia (EMA 21 ${long ? 'sobre' : 'bajo'} EMA 55). Plan: ${lado} en la primera vuelta al bloque, zona de entrada desde ${fmtP(long ? ref.hi : ref.lo)}, confirmada por la primera vela que lo toca y cierra de nuevo por ${long ? 'encima' : 'debajo'}. Stop a 0,4 ATR ${long ? 'bajo' : 'sobre'} el bloque. Si el precio no vuelve en 6 horas, la idea se retira sin puntuar.`;
    short = `Impulse completed; the last ${long ? 'bearish' : 'bullish'} candle before it is the order block (${fmtP(ref.lo)} to ${fmtP(ref.hi)}). ${lado} on the return to the block.`;
    short_es = `Impulso completado; la última vela ${long ? 'bajista' : 'alcista'} antes de él es el order block (${fmtP(ref.lo)} a ${fmtP(ref.hi)}). ${lado} en la vuelta al bloque.`;
  }
  const full = `${detalle} Invalidation: a touch of ${fmtP(s.sl)} closes the idea as a loss. Target ${fmtP(s.tp)} is 1.5 times the risk${s.modo === 'confirm' && s.estado === 'pending' ? ' (both provisional until the entry is confirmed)' : ''}. Valid for ${horas(iv)} hours from the signal candle; if neither level is touched it expires with no score. One position at a time and at most two ideas a day on ${coin}.`;
  const full_es = `${detalle_es} Invalidación: tocar ${fmtP(s.sl)} cierra la idea como pérdida. El objetivo ${fmtP(s.tp)} está a 1,5 veces el riesgo${s.modo === 'confirm' && s.estado === 'pending' ? ' (ambos provisionales hasta confirmar la entrada)' : ''}. Válida ${horas(iv)} horas desde la vela de la señal; si no toca ninguno de los dos niveles, caduca sin puntuar. Una posición a la vez y como mucho dos ideas al día en ${coin}.`;
  return { title, short, full, title_es, short_es, full_es };
}

/* "Mesa en vivo": que esta vigilando el analista en la ultima vela cerrada y cuanto falta, al ritmo medio actual
   (distancia al disparador dividida entre el ATR de la vela: es una estimacion de ritmo, no una prediccion). */
const minTxt = (min, es) => min < 1 ? (es ? 'menos de 1 min' : 'under 1 min') : min < 60 ? Math.round(min) + ' min' : (Math.round(min / 60 * 10) / 10) + ' h';
/* Marcas del analisis para la grafica (ventana Ver analisis): la estructura en la que se apoya la entrada, no una caja
   suelta. zona = rectangulo [lo,hi] desde una vela; serie = linea (nivel, media, banda, VWAP); marca = etiqueta en una vela. */
/* Contexto de cada analista para la ventana Ver analisis. Todos dibujan los huecos de desplazamiento VIVOS en el color de
   su moneda (el que vigila, resaltado); cada uno añade su lente: estructura (EMA 50/200 y ultimo swing), liquidez (maximo y
   minimo de 60 velas), volatilidad (Bollinger), VWAP (con bandas) o bloques (ultima vela contraria antes de cada impulso).
   Nada de esto se escribe en Chart ni en Analysis: vive solo en la grafica de la ventana. */
function marcasFVG(k, p, i, v, lado, a) {
  const M = []; const T = (j) => k[Math.max(0, Math.min(k.length - 1, j))][0]; const c = k.map((x) => x[4]);
  const serie = (arr, desde, color, texto, ancho = 1, punteada = false) => { const pts = []; for (let j = Math.max(0, desde); j <= i; j++) if (!isNaN(arr[j])) pts.push([k[j][0], arr[j]]); if (pts.length > 1) M.push({ tipo: 'serie', pts, color, texto, ancho, punteada }); };
  const col = a.color || '232,184,75';
  // Huecos vivos (misma regla que la señal), el vigilado/operado mas opaco
  let vivos = []; try { vivos = huecosVivos(k, i, p); } catch (_) {}
  const esEl = (h) => v && v.j != null && h.j === v.j;
  for (const h of vivos.slice(-8)) M.push({ tipo: 'zona', lo: h.lo, hi: h.hi, desde: T(h.j - 1), color: col, alfa: esEl(h) ? 0.34 : 0.14, texto: null });
  if (vivos.length) M.push({ tipo: 'leyenda', color: col, texto: { en: `${a.coin} displacement gaps (${vivos.length} live)`, es: `Huecos de desplazamiento de ${a.coin} (${vivos.length} vivos)` } });
  if (v && v.j != null) { M.push({ tipo: 'marca', t: T(v.j), pos: lado === 'Long' ? 'below' : 'above', color: `rgb(${col})`, texto: { en: 'Impulse', es: 'Impulso' } }); }
  const L = a.lente;
  if (L === 'estructura') {
    serie(ema(c, 50), i - 200, '#8a93a0', { en: 'EMA 50', es: 'EMA 50' }); serie(ema(c, 200), i - 200, '#5b8def', { en: 'EMA 200', es: 'EMA 200' }, 1.5);
    let hi = -Infinity, lo = Infinity, jh = i, jl = i; for (let j = Math.max(0, i - 80); j <= i; j++) { if (k[j][2] > hi) { hi = k[j][2]; jh = j; } if (k[j][3] < lo) { lo = k[j][3]; jl = j; } }
    M.push({ tipo: 'serie', pts: [[T(jh), hi], [T(i), hi]], color: '#ff5b6e', texto: { en: 'Swing high', es: 'Máximo relevante' }, ancho: 1, punteada: true });
    M.push({ tipo: 'serie', pts: [[T(jl), lo], [T(i), lo]], color: '#2ee86a', texto: { en: 'Swing low', es: 'Mínimo relevante' }, ancho: 1, punteada: true });
  } else if (L === 'liquidez') {
    let hi = -Infinity, lo = Infinity; for (let j = Math.max(0, i - 60); j <= i; j++) { hi = Math.max(hi, k[j][2]); lo = Math.min(lo, k[j][3]); }
    M.push({ tipo: 'serie', pts: [[T(i - 60), hi], [T(i), hi]], color: '#ff5b6e', texto: { en: '60 candle high · stops above', es: 'Máximo de 60 velas · stops encima' }, ancho: 2, punteada: true });
    M.push({ tipo: 'serie', pts: [[T(i - 60), lo], [T(i), lo]], color: '#2ee86a', texto: { en: '60 candle low · stops below', es: 'Mínimo de 60 velas · stops debajo' }, ancho: 2, punteada: true });
    serie(ema(c, 200), i - 200, '#8a93a0', { en: 'EMA 200', es: 'EMA 200' });
  } else if (L === 'volatilidad') {
    const b = bollinger(c, 20, 2); serie(b.up, i - 160, '#5fa8ff', { en: 'Bollinger upper', es: 'Bollinger superior' }); serie(b.mid, i - 160, '#8a93a0', { en: 'Bollinger mid', es: 'Bollinger media' }); serie(b.lo, i - 160, '#5fa8ff', { en: 'Bollinger lower', es: 'Bollinger inferior' });
  } else if (L === 'vwap') {
    const vb = vwapBandas(k); serie(vb.w, i - 300, '#e8b84b', { en: 'Daily VWAP', es: 'VWAP del día' }, 2); serie(vb.w.map((x, q) => x + vb.sd[q]), i - 300, '#8a93a0', { en: 'VWAP +1σ', es: 'VWAP +1σ' }); serie(vb.w.map((x, q) => x - vb.sd[q]), i - 300, '#8a93a0', { en: 'VWAP −1σ', es: 'VWAP −1σ' });
  } else if (L === 'bloques') {
    // ultima vela contraria antes de cada impulso vivo = order block
    for (const h of vivos.slice(-4)) { const j = h.j; let q = j - 1; while (q > 0 && q > j - 6 && ((h.lado === 'Long' && k[q][4] > k[q][1]) || (h.lado === 'Short' && k[q][4] < k[q][1]))) q--; if (q > 0) M.push({ tipo: 'zona', lo: k[q][3], hi: k[q][2], desde: T(q), color: '138,150,170', alfa: 0.18, texto: null }); }
    M.push({ tipo: 'leyenda', color: '138,150,170', texto: { en: 'Order blocks (last opposite candle)', es: 'Order blocks (última vela contraria)' } });
    serie(ema(c, 20), i - 160, '#8a93a0', { en: 'EMA 20', es: 'EMA 20' });
  }
  return M;
}

function marcasDe(setup, k, p, i, v, lado, ms, a) {
  const M = [], T = (j) => k[Math.max(0, Math.min(k.length - 1, j))][0];
  if (setup === 'fvg' && a) return marcasFVG(k, p, i, v, lado, a);
  const serie = (arr, desde, color, texto, ancho = 1) => { const pts = []; for (let j = Math.max(0, desde); j <= i; j++) if (!isNaN(arr[j])) pts.push([k[j][0], arr[j]]); if (pts.length > 1) M.push({ tipo: 'serie', pts, color, texto, ancho }); };
  const up = lado === 'Long';
  if (setup === 'fvg' && v.j != null) {
    M.push({ tipo: 'zona', lo: Math.min(v.nivel, v.hasta), hi: Math.max(v.nivel, v.hasta), desde: T(v.j - 1), color: up ? '46,232,106' : '255,59,82', texto: { en: 'Fair value gap', es: 'Hueco de valor' } });
    M.push({ tipo: 'marca', t: T(v.j), pos: up ? 'below' : 'above', color: up ? '#2ee86a' : '#ff3b52', texto: { en: 'Impulse', es: 'Impulso' } });
  } else if (setup === 'ob' && v.j != null) {
    M.push({ tipo: 'zona', lo: Math.min(v.nivel, v.hasta), hi: Math.max(v.nivel, v.hasta), desde: T(v.j), color: up ? '46,232,106' : '255,59,82', texto: { en: 'Order block', es: 'Order block' } });
    M.push({ tipo: 'marca', t: T(v.j), pos: up ? 'below' : 'above', color: '#e8b84b', texto: { en: 'Last opposite candle', es: 'Última vela contraria' } });
    M.push({ tipo: 'marca', t: T(v.j + 3), pos: up ? 'below' : 'above', color: up ? '#2ee86a' : '#ff3b52', texto: { en: 'Impulse', es: 'Impulso' } });
  } else if (setup === 'sweep') {
    const n = SETUPS.sweep.cfg.n; const pts = []; for (let j = Math.max(0, i - n); j <= i; j++) pts.push([k[j][0], v.nivel]);
    M.push({ tipo: 'serie', pts, color: '#e8b84b', texto: { en: `${n} candle ${up ? 'low' : 'high'} · stops`, es: `${up ? 'Mínimo' : 'Máximo'} de ${n} velas · stops` }, ancho: 2, punteada: true });
    if (p.e200) serie(p.e200, i - 160, '#8a93a0', { en: 'EMA 200', es: 'EMA 200' });
  } else if (setup === 'squeeze' && p.b) {
    serie(p.b.up, i - 120, '#5fa8ff', { en: 'Bollinger upper', es: 'Bollinger superior' });
    serie(p.b.mid, i - 120, '#8a93a0', { en: 'Bollinger mid', es: 'Bollinger media' });
    serie(p.b.lo, i - 120, '#5fa8ff', { en: 'Bollinger lower', es: 'Bollinger inferior' });
  } else if (setup === 'vwapr' && p.vb) {
    serie(p.vb.w, i - 300, '#e8b84b', { en: 'Daily VWAP', es: 'VWAP del día' }, 2);
    if (p.e21) serie(p.e21, i - 120, '#8a93a0', { en: 'EMA 21', es: 'EMA 21' });
  }
  return M;
}

function vigilancia(a, S, k, p, señales) {
  const i = k.length - 2; if (i < 10 || !VIGILA[a.setup]) return null;   // la ultima vela puede estar sin cerrar
  const abierta = señales.find((s) => s.estado === 'active');
  if (abierta) return { estado: 'abierta', lado: abierta.lado, nivel: abierta.e, dist: Math.abs(k[i][4] - abierta.e) / k[i][4], plan: { e: abierta.e, sl: abierta.sl, tp: abierta.tp, lado: abierta.lado, t: abierta.t, id: abierta.t, marcas: marcasDe(a.setup, k, p, i, { nivel: abierta.e, hasta: abierta.zona ? (abierta.lado === 'Long' ? abierta.zona.lo : abierta.zona.hi) : undefined, j: abierta.zona ? Math.max(1, k.findIndex((x) => x[0] >= abierta.t) - 1) : undefined }, abierta.lado, MS[S.iv], a) }, en: `Managing an open ${abierta.lado} on ${a.coin}: no new idea until it resolves (target ${fmtP(abierta.tp)}, stop ${fmtP(abierta.sl)}).`, es: `Gestionando un ${abierta.lado} abierto en ${a.coin}: no abre otra idea hasta que se resuelva (objetivo ${fmtP(abierta.tp)}, stop ${fmtP(abierta.sl)}).` };
  const pend = señales.find((s) => s.estado === 'pending');
  if (pend) {
    const c0 = k[i][4], atr0 = p.a[i], d = Math.abs(c0 - pend.e) / c0, velas0 = atr0 > 0 ? (d * c0) / atr0 : 0, min0 = velas0 * MS[S.iv] / 60000;
    const pct0 = (d * 100).toFixed(2) + ' %';
    const lleg = d <= 0.0005 ? ['at the entry now', 'en la entrada ahora'] : [`about ${minTxt(min0, false)} away at today's average pace`, `a unos ${minTxt(min0, true)} al ritmo medio de hoy`];
    const iP = Math.max(0, k.findIndex((x) => x[0] >= pend.t)); const vP = pend.zona ? { nivel: pend.e, hasta: pend.lado === 'Long' ? pend.zona.lo : pend.zona.hi, j: Math.max(1, iP - 1) } : { nivel: pend.e };
    const marcasP = marcasDe(a.setup, k, p, i, vP, pend.lado, MS[S.iv], a);
    return { estado: 'pendiente', lado: pend.lado, nivel: pend.e, dist: d, min: min0, plan: { e: pend.e, sl: pend.sl, tp: pend.tp, lado: pend.lado, t: pend.t, zona: pend.zona || null, id: pend.t, marcas: marcasP }, en: `Signal published: ${pend.lado} on ${a.coin} with the entry waiting at ${fmtP(pend.e)}. Price is ${pct0} away, ${lleg[0]}.${pend.modo === 'confirm' ? ' It activates on the first candle that touches the zone and closes back out.' : ' It activates when price touches the level.'}`, es: `Señal publicada: ${pend.lado} en ${a.coin} con la entrada esperando en ${fmtP(pend.e)}. El precio está a ${pct0}, ${lleg[1]}.${pend.modo === 'confirm' ? ' Se activa con la primera vela que toca la zona y cierra de vuelta fuera.' : ' Se activa cuando el precio toca el nivel.'}` };
  }
  let v = null; try { v = VIGILA[a.setup](k, i, p); } catch (_) {}
  const c = k[i][4], atr = p.a[i], ms = MS[S.iv];
  if (!v) {
    let vivos = 0; try { vivos = a.setup === 'fvg' ? huecosVivos(k, i, p).length : 0; } catch (_) {}
    const marcas = marcasDe(a.setup, k, p, i, null, 'Long', MS[S.iv], a);
    const ctx = a.setup === 'fvg' ? (vivos ? { en: ` ${vivos} gap${vivos > 1 ? 's' : ''} on the chart ${vivos > 1 ? 'have' : 'has'} already been tested, so ${vivos > 1 ? 'they do' : 'it does'} not qualify.`, es: ` ${vivos} hueco${vivos > 1 ? 's' : ''} de la gráfica ya ${vivos > 1 ? 'fueron probados' : 'fue probado'}, así que no vale${vivos > 1 ? 'n' : ''}.` } : { en: '', es: '' }) : { en: '', es: '' };
    return { estado: 'sin', marcas, en: `No untouched displacement gap on ${a.coin} right now.${ctx.en} The signal goes out the moment a displacement candle leaves a new one.`, es: `No hay ningún hueco de desplazamiento intacto en ${a.coin} ahora mismo.${ctx.es} La señal sale en cuanto una vela de desplazamiento deje uno nuevo.` };
  }
  const velas = atr > 0 ? (v.dist * c) / atr : 0, min = velas * ms / 60000;
  const pct = (v.dist * 100).toFixed(2) + ' %';
  const eta = v.dist <= 0.0005 ? { en: 'at the level now, waiting for the candle to close', es: 'en el nivel ahora, esperando el cierre de la vela' } : { en: `about ${minTxt(min, false)} away at today's average pace`, es: `a unos ${minTxt(min, true)} al ritmo medio de hoy` };
  const zona = v.hasta != null ? ` (${fmtP(Math.min(v.nivel, v.hasta))} to ${fmtP(Math.max(v.nivel, v.hasta))})` : '';
  const zonaEs = v.hasta != null ? ` (${fmtP(Math.min(v.nivel, v.hasta))} a ${fmtP(Math.max(v.nivel, v.hasta))})` : '';
  const Q = {
    fvg: [`Untouched ${v.lado === 'Long' ? 'bullish' : 'bearish'} gap${zona}: price is ${pct} away, ${eta.en}. Not published as a signal: the ${v.lado} slot for today is used or it formed outside the publishing window. The next signal comes from the next fresh gap (one long and one short a day).`, `Hueco ${v.lado === 'Long' ? 'alcista' : 'bajista'}${zonaEs} intacto: el precio está a ${pct}, ${eta.es}. No está publicado como señal: el cupo ${v.lado} de hoy ya se usó o se formó fuera de la ventana de publicación. La próxima señal sale del próximo hueco nuevo (un largo y un corto al día).`],
    sweep: [`Stops sit ${v.lado === 'Long' ? 'under' : 'over'} ${fmtP(v.nivel)} (60 candle ${v.lado === 'Long' ? 'low' : 'high'}): price is ${pct} away, ${eta.en}. A wick through it that closes back triggers.`, `Los stops están ${v.lado === 'Long' ? 'bajo' : 'sobre'} ${fmtP(v.nivel)} (${v.lado === 'Long' ? 'mínimo' : 'máximo'} de 60 velas): el precio está a ${pct}, ${eta.es}. Dispara una mecha que lo atraviese y cierre de vuelta.`],
    squeeze: [`Band width at ${Math.round((v.ratio || 1) * 100)} % of its 60 candle minimum${(v.ratio || 1) <= 1.05 ? ' (compressed)' : ''}: a close ${v.lado === 'Long' ? 'above' : 'below'} ${fmtP(v.nivel)} with volume triggers (${v.lado === 'Long' ? 'above' : 'below'} the 200 EMA, the only side he trades), ${pct} away, ${eta.en}.`, `Anchura de bandas al ${Math.round((v.ratio || 1) * 100)} % de su mínimo de 60 velas${(v.ratio || 1) <= 1.05 ? ' (comprimida)' : ''}: dispara un cierre ${v.lado === 'Long' ? 'sobre' : 'bajo'} ${fmtP(v.nivel)} con volumen (${v.lado === 'Long' ? 'sobre' : 'bajo'} la EMA 200, el único lado que opera), a ${pct}, ${eta.es}.`],
    vwapr: [`Price is ${v.lado === 'Long' ? 'below' : 'above'} the daily VWAP (${fmtP(v.nivel)}) by ${pct}, ${eta.en}. A close back ${v.lado === 'Long' ? 'above' : 'below'} it with the averages aligned triggers.`, `El precio está ${v.lado === 'Long' ? 'bajo' : 'sobre'} el VWAP diario (${fmtP(v.nivel)}) a ${pct}, ${eta.es}. Dispara un cierre de vuelta ${v.lado === 'Long' ? 'encima' : 'debajo'} con las medias a favor.`],
    ob: [`Watching a ${v.lado === 'Long' ? 'bullish' : 'bearish'} order block${zona}, untouched: price is ${pct} away, ${eta.en}. The first touch that closes back out triggers.`, `Vigilando un order block ${v.lado === 'Long' ? 'alcista' : 'bajista'}${zonaEs}, intacto: el precio está a ${pct}, ${eta.es}. Dispara el primer toque que cierre de vuelta fuera.`]
  }[a.setup];
  // Plan provisional que publicaria el analista si el setup se completa: entrada en el nivel vigilado, stop segun su regla.
  const AIRE = { fvg: (v) => (v.hasta != null ? v.hasta : v.nivel) + (v.lado === 'Long' ? -SETUPS.fvg.cfg.aire : SETUPS.fvg.cfg.aire) * atr, ob: (v) => (v.hasta != null ? v.hasta : v.nivel) + (v.lado === 'Long' ? -0.4 : 0.4) * atr, sweep: (v) => v.nivel + (v.lado === 'Long' ? -0.4 : 0.4) * atr, vwapr: (v) => v.nivel + (v.lado === 'Long' ? -2 : 2) * atr, squeeze: (v) => v.nivel + (v.lado === 'Long' ? -0.8 : 0.8) * atr };
  const sl = AIRE[a.setup] ? AIRE[a.setup](v) : null; const riesgo = sl != null ? Math.abs(v.nivel - sl) : 0;
  const plan = sl != null && riesgo > 0 ? { e: v.nivel, sl, tp: v.lado === 'Long' ? v.nivel + RRB * riesgo : v.nivel - RRB * riesgo, lado: v.lado, t: k[i][0], zona: v.hasta != null ? { lo: Math.min(v.nivel, v.hasta), hi: Math.max(v.nivel, v.hasta) } : null, provisional: true, marcas: marcasDe(a.setup, k, p, i, v, v.lado, ms, a), tDesde: k[Math.max(0, v.j != null ? v.j - 1 : i - 20)][0] } : null;
  return { estado: 'vigila', lado: v.lado, nivel: v.nivel, dist: v.dist, min, plan, en: Q[0], es: Q[1] };
}

/* Velas de Binance SPOT desde `desde` hasta ahora (paginadas de 1000), solo cerradas, con cache local por
   simbolo e intervalo. El shim reescribe api.binance.com al espejo abierto. */
async function klinesDesde(sym, iv, desde) {
  const ms = MS[iv], KEY = 'sg-k:' + iv + ':' + sym; let cache = null;
  try { cache = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
  let arr = (cache && cache.desde === desde && Array.isArray(cache.k)) ? cache.k : [];
  const ahora = Date.now();
  let start = arr.length ? arr[arr.length - 1][0] + ms : desde;
  // Todas las paginas de 1000 velas a la vez (en paralelo), no una detras de otra: la carga tarda lo que una sola.
  const inicios = []; for (let t = start, n = 0; t < ahora - ms && n < 40; t += 1000 * ms, n++) inicios.push(t);
  const paginas = await Promise.all(inicios.map(async (t) => {
    const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=${sym}&interval=${iv}&startTime=${t}&limit=1000`);
    if (!r.ok) throw new Error('klines ' + r.status);
    return r.json();
  }));
  for (const d of paginas) for (const x of d) { const t = +x[0]; if (t + ms > ahora) break; if (!arr.length || t > arr[arr.length - 1][0]) arr.push([t, +x[1], +x[2], +x[3], +x[4], +x[5]]); }
  try { localStorage.setItem(KEY, JSON.stringify({ desde, k: arr })); } catch (_) {}
  return arr;
}

/* Carga velas, simula cada analista y devuelve sus señales con texto y resultado. Si falla la descarga de
   una moneda, ese analista llega con `error`. */
export async function cargarAnalistas() {
  return Promise.all(ANALISTAS.map(async (a) => {
    const S = SETUPS[a.setup], P = PARAMS[S.iv], ms = MS[S.iv];
    const desde = Math.max(INICIO, Date.now() - P.dias * 86400000);
    const desdePrevias = Math.max(INICIO - DIAS_PREVIOS * 86400000, Date.now() - P.dias * 86400000);
    try {
      const k = await klinesDesde(a.sym, S.iv, desdePrevias - P.calienta * ms);   // velas extra para calentar los indicadores
      const sim = simular(k, a.setup); const p = sim.prep;
      const conTexto = (s) => ({ ...s, ...textos(s, k, p, a.coin, a.setup), rrb: '1:' + RRB, coin: a.coin, analista: a.id, iv: S.iv, lev: LEV });
      const señales = sim.señales.filter((s) => s.t >= desde).map(conTexto);
      const previas = sim.señales.filter((s) => s.t < desde && s.t >= desdePrevias && (s.estado === 'won' || s.estado === 'lost')).slice(-12).map((s) => ({ ...conTexto(s), previa: true }));
      const won = señales.filter((s) => s.estado === 'won').length, lost = señales.filter((s) => s.estado === 'lost').length;
      const sem = Date.now() - 7 * 86400000;
      const rSemana = señales.filter((s) => s.t >= sem).reduce((acc, s) => acc + (s.estado === 'won' ? RRB : s.estado === 'lost' ? -1 : 0), 0);
      const ultimo = k.length ? k[k.length - 1][4] : null;
      const puntuadas = won + lost;
      const mira = vigilancia(a, S, k, p, señales);
      if (mira) mira.velas = k.slice(-260);   // para la grafica de Ver analisis, sin segunda descarga
      return { ...a, iv: S.iv, estrategia: S.nombre, señales, previas, won, lost, puntuadas, mira, hit: puntuadas >= MIN_MUESTRA ? Math.round(100 * won / puntuadas) : null, rSemana, ultimo, velas: k.length };
    } catch (e) { return { ...a, iv: S.iv, estrategia: S.nombre, señales: [], previas: [], won: 0, lost: 0, puntuadas: 0, hit: null, rSemana: 0, ultimo: null, velas: 0, error: String(e && e.message || e) }; }
  }));
}
