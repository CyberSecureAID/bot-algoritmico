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
   las cinco monedas juntas): FVG 44 % (63 señales), barrido 49 % (45), compresion 45 % (163),
   VWAP 43 % (152), order block 49 % (97). Equilibrio a 40 % con RRB 1:1.5. Ventaja modesta; nada de promesas. */
import { SETUPS } from './setups.js';
import { simular, RRB, MIN_MUESTRA, MS, PARAMS } from './motor-analistas.js';
export { RRB, MIN_MUESTRA, SETUPS };

export const DIAS_PREVIOS = 7;   // dias anteriores al lanzamiento cuyas señales resueltas rellenan el feed vacio (no puntuan)
export const INICIO = Date.UTC(2026, 11, 25, 18, 0);   // lanzamiento: el historial empieza aqui, desde cero (nada anterior cuenta)
export const DIAS_HISTORIAL = 60;                      // tope de la ventana rodante (en 5 m se usan 30 dias: PARAMS)

export const ANALISTAS = [
  { id: 'atlas',  n: 'Atlas',  ini: 'AT', coin: 'BTC', sym: 'BTCUSDT', setup: 'fvg',     bio: 'Bitcoin desk. Displacement fair value gaps on the 5 minute chart: the first retest of the gap, with the trend.' },
  { id: 'nova',   n: 'Nova',   ini: 'NV', coin: 'ETH', sym: 'ETHUSDT', setup: 'sweep',   bio: 'Ethereum desk. Liquidity sweeps on the 5 minute chart: the trap behind the stops, traded back with the trend.' },
  { id: 'helios', n: 'Helios', ini: 'HL', coin: 'SOL', sym: 'SOLUSDT', setup: 'squeeze', bio: 'Solana desk. Volatility compression on the 15 minute chart and the expansion that follows, with volume.' },
  { id: 'tide',   n: 'Tide',   ini: 'TD', coin: 'XRP', sym: 'XRPUSDT', setup: 'vwapr',   bio: 'XRP desk. Reclaims of the daily VWAP on the 5 minute chart, with the short moving averages in agreement.' },
  { id: 'forge',  n: 'Forge',  ini: 'FG', coin: 'BNB', sym: 'BNBUSDT', setup: 'ob',      bio: 'BNB desk. Order blocks on the 15 minute chart: where the big buyers stepped in, traded on the first return.' }
];
export const BIO_ES = {
  atlas: 'Mesa de Bitcoin. Fair value gaps de desplazamiento en 5 minutos: la primera vuelta al hueco, a favor de la tendencia.',
  nova: 'Mesa de Ethereum. Barridos de liquidez en 5 minutos: la trampa detrás de los stops, operada de vuelta con la tendencia.',
  helios: 'Mesa de Solana. Compresión de volatilidad en 15 minutos y la expansión que sigue, con volumen.',
  tide: 'Mesa de XRP. Recuperaciones del VWAP diario en 5 minutos, con las medias cortas a favor.',
  forge: 'Mesa de BNB. Order blocks en 15 minutos: donde entraron los compradores grandes, operados en la primera vuelta.'
};

const fmtP = (v) => v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 1 }) : v >= 10 ? v.toFixed(2) : v.toFixed(4);
const horas = (iv) => PARAMS[iv].caduca / 3600000;

/* Textos de cada señal, escritos desde los valores reales de esa vela y de su setup. */
export function textos(s, k, p, coin, setup) {
  const long = s.lado === 'Long', iv = s.iv, ref = s.ref || {}, tfEn = iv === '5m' ? '5 minute' : '15 minute', tfEs = iv === '5m' ? '5 minutos' : '15 minutos';
  const e = fmtP(s.e), lado = long ? 'Long' : 'Short';
  let title, short, title_es, short_es;
  if (setup === 'fvg') {
    title = `${coin} ${long ? 'bullish' : 'bearish'} fair value gap, first retest`;
    short = `A displacement candle left a ${long ? 'bullish' : 'bearish'} gap between ${fmtP(ref.lo)} and ${fmtP(ref.hi)} on the ${tfEn} chart. Price came back into it for the first time and closed back ${long ? 'above' : 'below'} it, with the trend (50 EMA ${long ? 'above' : 'below'} 200 EMA). ${lado} from ${e}, stop just ${long ? 'under' : 'over'} the gap.`;
    title_es = `${coin}: fair value gap ${long ? 'alcista' : 'bajista'}, primera vuelta`;
    short_es = `Una vela de desplazamiento dejó un hueco ${long ? 'alcista' : 'bajista'} entre ${fmtP(ref.lo)} y ${fmtP(ref.hi)} en ${tfEs}. El precio volvió a él por primera vez y cerró de nuevo por ${long ? 'encima' : 'debajo'}, con la tendencia (EMA 50 ${long ? 'sobre' : 'bajo'} EMA 200). ${lado} desde ${e}, stop justo ${long ? 'bajo' : 'sobre'} el hueco.`;
  } else if (setup === 'sweep') {
    title = `${coin} liquidity sweep ${long ? 'under the lows' : 'over the highs'}`;
    short = `Price pierced the ${long ? 'low' : 'high'} of the last 60 candles at ${fmtP(ref.nivel)}, where the stops were, and the ${tfEn} candle closed back ${long ? 'above' : 'below'} it in its ${long ? 'upper' : 'lower'} half, with RSI ${Math.round(p.r[s.i])} and price ${long ? 'above' : 'below'} the 200 EMA. ${lado} from ${e}, stop beyond the wick.`;
    title_es = `${coin}: barrido de liquidez ${long ? 'bajo los mínimos' : 'sobre los máximos'}`;
    short_es = `El precio perforó el ${long ? 'mínimo' : 'máximo'} de las últimas 60 velas en ${fmtP(ref.nivel)}, donde estaban los stops, y la vela de ${tfEs} cerró de vuelta por ${long ? 'encima' : 'debajo'} en su mitad ${long ? 'superior' : 'inferior'}, con RSI ${Math.round(p.r[s.i])} y precio ${long ? 'sobre' : 'bajo'} la EMA 200. ${lado} desde ${e}, stop más allá de la mecha.`;
  } else if (setup === 'squeeze') {
    title = `${coin} squeeze breakout ${long ? 'upward' : 'downward'}`;
    short = `The Bollinger bands (20, 2) reached their tightest width of the last 60 candles and this ${tfEn} candle closed ${long ? 'above the upper' : 'below the lower'} band (${fmtP(long ? ref.up : ref.lo)}) with volume 1.6 times the average. Compression first, expansion next. ${lado} from ${e}, stop 1.2 ATR ${long ? 'below' : 'above'}.`;
    title_es = `${coin}: ruptura de compresión ${long ? 'al alza' : 'a la baja'}`;
    short_es = `Las bandas de Bollinger (20, 2) llegaron a su anchura mínima de las últimas 60 velas y esta vela de ${tfEs} cerró ${long ? 'sobre la banda superior' : 'bajo la banda inferior'} (${fmtP(long ? ref.up : ref.lo)}) con volumen 1,6 veces la media. Primero compresión, luego expansión. ${lado} desde ${e}, stop a 1,2 ATR ${long ? 'por debajo' : 'por encima'}.`;
  } else if (setup === 'vwapr') {
    title = `${coin} reclaims the daily VWAP ${long ? 'from below' : 'from above'}`;
    short = `The ${tfEn} candle closed back ${long ? 'above' : 'below'} the day's VWAP (${fmtP(ref.w)}), the average price the market paid today, with the 9 EMA ${long ? 'above' : 'below'} the 21 EMA. ${lado} from ${e}, stop 1 ATR ${long ? 'below' : 'above'}.`;
    title_es = `${coin}: recupera el VWAP diario ${long ? 'desde abajo' : 'desde arriba'}`;
    short_es = `La vela de ${tfEs} cerró de vuelta por ${long ? 'encima' : 'debajo'} del VWAP del día (${fmtP(ref.w)}), el precio medio que pagó el mercado hoy, con la EMA 9 ${long ? 'sobre' : 'bajo'} la EMA 21. ${lado} desde ${e}, stop a 1 ATR ${long ? 'por debajo' : 'por encima'}.`;
  } else {
    title = `${coin} ${long ? 'bullish' : 'bearish'} order block, first retest`;
    short = `The last ${long ? 'bearish' : 'bullish'} candle before an impulse marked an order block between ${fmtP(ref.lo)} and ${fmtP(ref.hi)} on the ${tfEn} chart. Price returned to it for the first time and closed back ${long ? 'above' : 'below'} it, with the trend (21 EMA ${long ? 'above' : 'below'} 55 EMA). ${lado} from ${e}, stop ${long ? 'under' : 'over'} the block.`;
    title_es = `${coin}: order block ${long ? 'alcista' : 'bajista'}, primera vuelta`;
    short_es = `La última vela ${long ? 'bajista' : 'alcista'} antes de un impulso marcó un order block entre ${fmtP(ref.lo)} y ${fmtP(ref.hi)} en ${tfEs}. El precio volvió a él por primera vez y cerró de nuevo por ${long ? 'encima' : 'debajo'}, con la tendencia (EMA 21 ${long ? 'sobre' : 'bajo'} EMA 55). ${lado} desde ${e}, stop ${long ? 'bajo' : 'sobre'} el bloque.`;
  }
  const full = `${short} Invalidation: a touch of ${fmtP(s.sl)} closes the idea as a loss. Target ${fmtP(s.tp)} is 1.5 times the risk. Valid for ${horas(iv)} hours from the signal candle; if neither level is touched it expires with no score. One position at a time and at most two ideas a day on ${coin}.`;
  const full_es = `${short_es} Invalidación: tocar ${fmtP(s.sl)} cierra la idea como pérdida. El objetivo ${fmtP(s.tp)} está a 1,5 veces el riesgo. Válida ${horas(iv)} horas desde la vela de la señal; si no toca ninguno de los dos niveles, caduca sin puntuar. Una posición a la vez y como mucho dos ideas al día en ${coin}.`;
  return { title, short, full, title_es, short_es, full_es };
}

/* Velas de Binance SPOT desde `desde` hasta ahora (paginadas de 1000), solo cerradas, con cache local por
   simbolo e intervalo. El shim reescribe api.binance.com al espejo abierto. */
async function klinesDesde(sym, iv, desde) {
  const ms = MS[iv], KEY = 'sg-k:' + iv + ':' + sym; let cache = null;
  try { cache = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
  let arr = (cache && cache.desde === desde && Array.isArray(cache.k)) ? cache.k : [];
  let start = arr.length ? arr[arr.length - 1][0] + ms : desde;
  const ahora = Date.now();
  for (let n = 0; n < 40 && start < ahora - ms; n++) {
    const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=${sym}&interval=${iv}&startTime=${start}&limit=1000`);
    if (!r.ok) throw new Error('klines ' + r.status);
    const d = await r.json(); if (!d.length) break;
    for (const x of d) { const t = +x[0]; if (t + ms > ahora) break; arr.push([t, +x[1], +x[2], +x[3], +x[4], +x[5]]); }
    start = +d[d.length - 1][0] + ms;
    if (d.length < 1000) break;
  }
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
      const conTexto = (s) => ({ ...s, ...textos(s, k, p, a.coin, a.setup), rrb: '1:' + RRB, coin: a.coin, analista: a.id, iv: S.iv });
      const señales = sim.señales.filter((s) => s.t >= desde).map(conTexto);
      const previas = sim.señales.filter((s) => s.t < desde && s.t >= desdePrevias && (s.estado === 'won' || s.estado === 'lost')).slice(-12).map((s) => ({ ...conTexto(s), previa: true }));
      const won = señales.filter((s) => s.estado === 'won').length, lost = señales.filter((s) => s.estado === 'lost').length;
      const sem = Date.now() - 7 * 86400000;
      const rSemana = señales.filter((s) => s.t >= sem).reduce((acc, s) => acc + (s.estado === 'won' ? RRB : s.estado === 'lost' ? -1 : 0), 0);
      const ultimo = k.length ? k[k.length - 1][4] : null;
      const puntuadas = won + lost;
      return { ...a, iv: S.iv, estrategia: S.nombre, señales, previas, won, lost, puntuadas, hit: puntuadas >= MIN_MUESTRA ? Math.round(100 * won / puntuadas) : null, rSemana, ultimo, velas: k.length };
    } catch (e) { return { ...a, iv: S.iv, estrategia: S.nombre, señales: [], previas: [], won: 0, lost: 0, puntuadas: 0, hit: null, rSemana: 0, ultimo: null, velas: 0, error: String(e && e.message || e) }; }
  }));
}
