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
import { SETUPS, VIGILA, huecosVivos, ema, bollinger, vwapBandas, atr } from './setups.js?v=30';
import { simular, RRB, MIN_MUESTRA, MS, PARAMS } from './motor-analistas.js?v=43';
/* Apalancamiento que indican las señales de la casa, por temporalidad (decision de producto, 26 dic): en 5 m el recorrido
   es de decimas de punto y sin apalancamiento no compensa seguirlas. Es una indicacion para el seguidor: no cambia como se
   puntua (la señal gana o pierde por precio). Con 10x, una señal 1:1,5 con stop del 1,6 % es +25 % / -16 % sobre el margen. */
export const LEV_POR_TF = { '1m': 15, '5m': 10, '15m': 7 };
/* Capital de cada analista (decision de producto, 26 dic): distinto para cada uno, minimo 3.280 $. Riesgo por operacion:
   1 % del saldo del momento (el stop vale el 1 %); ganada = +1,5 % (RRB), perdida = -1 %, sin puntuar = 0. El saldo se
   recalcula desde el lanzamiento con las señales puntuadas en orden, en cada navegador, igual que el acierto. */
export const CAPITAL = { atlas: 10250, nova: 6400, helios: 3280, tide: 4750, forge: 8120, argos: 5600 };
export const RIESGO = 0.025;   // 2,5% del saldo por operacion (mismo metodo que el backtest publicado de Helios; decidido con el usuario el 28 dic)
export function saldos(id, señales) {
  let eq = CAPITAL[id] || 3280; const ini = eq; const res = [...señales].sort((x, y) => (x.tFin || x.t) - (y.tFin || y.t));
  for (const s of res) { if (s.estado === 'won' || s.estado === 'lost') { const r = eq * RIESGO; s.pnl = s.rMult != null ? +(r * s.rMult).toFixed(2) : s.estado === 'won' ? +(r * RRB).toFixed(2) : -+r.toFixed(2); eq = +(eq + s.pnl).toFixed(2); s.saldoTras = eq; s.pnlPct = +((s.pnl / (eq - s.pnl)) * 100).toFixed(2); } else { s.pnl = 0; s.riesgo = +(eq * RIESGO).toFixed(2); } }
  return { saldo0: ini, saldo: eq };
}
export const LEV = LEV_POR_TF['5m'];
/* El apalancamiento tambien depende del tamaño de la operacion: el hueco fija el stop, y un stop muy corto (0,08 %) a 10x
   es un -0,8 % que no compensa seguir; se sube a 15x o 20x. Criterio del usuario (26 dic): que la perdida al stop sobre el
   margen quede entre el 16 y el 25 %. */
export function levDe(s, iv) { const base = LEV_POR_TF[iv] || LEV; const pct = s.e ? Math.abs(s.e - s.sl) / s.e * 100 : 0; if (iv === '15m') return base; if (pct > 0 && pct < 0.08) return 25; if (pct > 0 && pct < 0.12) return 20; if (pct > 0 && pct < 0.2) return 15; return base; }   // regla: la perdida al stop sobre el margen nunca pasa del 25 %
export { RRB, MIN_MUESTRA, SETUPS };

export const PRUEBAS = true;     // CALIBRACION (28 dic, noche): en revision. Solo 50 dias cortos daban falso positivo; a 6 meses solo Helios aguanta. No se cuenta historial ni saldo hasta validar estrategias de verdad.
export const DIAS_PREVIOS = 0;   // (26 dic) sin relleno anterior al lanzamiento: el historial empieza en cero con la regla nueva
export const INICIO = Date.UTC(2026, 11, 28, 0, 0);   // EN VIVO desde hoy: el historial rodante arranca ahora (sin fechar señales viejas como si fueran en directo). La prueba historica es el panel de backtest de 6 meses.
export const DIAS_HISTORIAL = 30;                      // tope de la ventana rodante (5 m: 14 dias, 15 m: 30; PARAMS)

/* 28 dic: cada analista con la estrategia que SI es rentable en SU moneda (backtest real). Cinco operan el pullback de
   tendencia en 15 m (la regla probada de Helios), cada uno en su moneda; Argos opera VWAP reclaim en 5 m sobre ADA. Todo
   verificable en su panel de backtest. */
const bioStrendEn = (coin) => `${coin} desk. S-Trend 2.0, trend following on the 45-minute chart. You enter when the SuperTrend flips (the yellow line) and re-enter on pullbacks inside the same trend, stop always on the yellow, holding until it flips back. You win about one trade in four: losers are cut tiny (~0.2R on the yellow), winners run the whole trend (several R), so a single winner pays for a long run of small losses. Backed by a multi-month backtest you can open and verify, trade by trade.`;
export const ANALISTAS = [
  { id: 'atlas',  n: 'Atlas',  ini: 'AT', coin: 'DOT', sym: 'DOTUSDT', setup: 'strend', estrategia: 'S-Trend 2.0', lente: 'tendencia', color: '232,184,75',  bio: bioStrendEn('DOT') },
  { id: 'nova',   n: 'Nova',   ini: 'NV', coin: 'LINK', sym: 'LINKUSDT', setup: 'strend', estrategia: 'S-Trend 2.0', lente: 'tendencia', color: '136,150,190', bio: bioStrendEn('LINK') },
  { id: 'helios', n: 'Helios', ini: 'HL', coin: 'SOL', sym: 'SOLUSDT', setup: 'strend', estrategia: 'S-Trend 2.0', lente: 'tendencia', color: '122,96,255', bio: bioStrendEn('SOL') },
  { id: 'tide',   n: 'Tide',   ini: 'TD', coin: 'BTC', sym: 'BTCUSDT', setup: 'strend', estrategia: 'S-Trend 2.0', lente: 'tendencia', color: '0,170,210',  bio: bioStrendEn('BTC') },
  { id: 'argos',  n: 'Argos',  ini: 'AR', coin: 'ADA', sym: 'ADAUSDT', setup: 'strend', estrategia: 'S-Trend 2.0', lente: 'tendencia', color: '51,120,255', bio: bioStrendEn('ADA') },
  { id: 'forge',  n: 'Forge',  ini: 'FG', coin: 'AAVE', sym: 'AAVEUSDT', setup: 'strend', estrategia: 'S-Trend 2.0', lente: 'tendencia', color: '240,185,11', bio: bioStrendEn('AAVE') }
];
const bioStrendEs = (moneda) => `Mesa de ${moneda}. S-Trend 2.0, seguimiento de tendencia en el gráfico de 45 minutos. Entras cuando el SuperTrend gira (la línea amarilla) y vuelves a entrar en los retrocesos de la misma tendencia, con el stop siempre en la amarilla, hasta que gira de vuelta. Ganas una de cada cuatro operaciones: las perdedoras se cortan minúsculas (~0,2R en la amarilla) y las ganadoras corren toda la tendencia (varios R), así que una sola ganadora paga una racha larga de pérdidas pequeñas. Respaldado por un backtest verificable, operación por operación.`;
export const BIO_ES = {
  atlas: bioStrendEs('Polkadot (DOT)'),
  nova: bioStrendEs('Chainlink (LINK)'),
  helios: bioStrendEs('Solana (SOL)'),
  tide: bioStrendEs('Bitcoin (BTC)'),
  argos: bioStrendEs('Cardano (ADA)'),
  forge: bioStrendEs('Aave (AAVE)')
};

const fmtP = (v) => (v == null || isNaN(v)) ? '—' : v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : v >= 10 ? v.toFixed(2) : v.toFixed(4);   // BTC sin decimales (49,038, no 49,038.7). null -> '—' (p.ej. strend sin objetivo fijo)
const horas = (iv) => PARAMS[iv].caduca / 3600000;

/* Textos de cada señal, escritos desde los valores reales de esa vela y de su setup. */
export function textos(s, k, p, coin, setup) {
  const long = s.lado === 'Long', iv = s.iv, ref = s.ref || {}, tfEn = iv === '5m' ? '5 minute' : '15 minute', tfEs = iv === '5m' ? '5 minutos' : '15 minutos';
  const e = fmtP(s.e), lado = long ? 'Long' : 'Short';
  let title, detalle, title_es, detalle_es, short, short_es;
  if (setup === 'pullback') {
    title = `${coin} trend pullback, ${lado}`;
    detalle = `The trend on the ${tfEn} chart is aligned ${long ? 'up' : 'down'}: the 20, 50 and 200 averages are stacked in order and ${long ? 'rising' : 'falling'}. A ${lado} limit waits at the 20 EMA (${e}) to buy the pullback into the trend instead of chasing price. Stop ${fmtP(s.sl)} at 2x ATR beyond the average; target ${fmtP(s.tp)}, two times the risk. If price never pulls back to the average, the order does not fill and nothing is lost.`;
    title_es = `${coin}: pullback de tendencia, ${lado}`;
    detalle_es = `La tendencia en ${tfEs} está alineada ${long ? 'al alza' : 'a la baja'}: las medias de 20, 50 y 200 están apiladas en orden y ${long ? 'subiendo' : 'bajando'}. Un ${lado} límite espera en la EMA 20 (${e}) para comprar el retroceso a favor de la tendencia en vez de perseguir el precio. Stop ${fmtP(s.sl)} a 2x ATR pasada la media; objetivo ${fmtP(s.tp)}, dos veces el riesgo. Si el precio no retrocede a la media, la orden no se llena y no se pierde nada.`;
    short = `Aligned ${long ? 'up' : 'down'}trend. ${lado} limit at the 20 EMA (${e}), stop 2x ATR, target 1:2. Fills only on the pullback.`;
    short_es = `Tendencia ${long ? 'alcista' : 'bajista'} alineada. ${lado} límite en la EMA 20 (${e}), stop 2x ATR, objetivo 1:2. Solo se llena en el retroceso.`;
    const full = `${detalle} A disciplined, verifiable framework validated on 6 months of real candles (open the strategy to see every operation). Valid for ${horas(iv)} hours from the signal.`;
    const full_es = `${detalle_es} Un marco disciplinado y verificable, validado en 6 meses de velas reales (abre la estrategia para ver cada operación). Válida ${horas(iv)} horas desde la señal.`;
    return { title, short, full, title_es, short_es, full_es };
  }
  if (setup === 'breakout') {
    const toques = ref.toques || 3;
    const linEn = long ? 'descending resistance' : 'rising support', linEs = long ? 'resistencia descendente' : 'soporte ascendente';
    title = `${coin} trendline breakout, ${lado}`;
    detalle = `A ${linEn} trendline on the ${tfEn} chart, touched ${toques} times, just broke ${long ? 'up' : 'down'}: one candle closed ${long ? 'above' : 'below'} it and the next confirmed. Plan: ${lado} with the entry waiting at the retest of the broken line (${e}); it fills if price comes back to it. Stop ${fmtP(s.sl)} just past the candle that broke the line.`;
    title_es = `${coin}: ruptura de línea de tendencia, ${lado}`;
    detalle_es = `Una línea de tendencia ${linEs} en ${tfEs}, tocada ${toques} veces, acaba de romperse ${long ? 'al alza' : 'a la baja'}: una vela cerró ${long ? 'por encima' : 'por debajo'} y la siguiente confirmó. Plan: ${lado} con la entrada esperando en el retesteo de la línea rota (${e}); se llena si el precio vuelve a ella. Stop ${fmtP(s.sl)} justo pasado el nacimiento de la vela que rompió.`;
    short = `${linEn} trendline (${toques} touches) broke ${long ? 'up' : 'down'}. ${lado} waiting at the retest (${e}); stop past the breakout candle.`;
    short_es = `Línea ${linEs} (${toques} toques) rota ${long ? 'al alza' : 'a la baja'}. ${lado} esperando en el retesteo (${e}); stop pasada la vela de ruptura.`;
    const full = `${detalle} Invalidation: a touch of ${fmtP(s.sl)} closes the idea as a loss. Target ${fmtP(s.tp)} is 1.5 times the risk. Valid for ${horas(iv)} hours from the signal candle; if the retest never comes it expires with no score. A trendline break tends to be followed by a move in the breakout direction; it is a disciplined, verifiable framework, not a guarantee.`;
    const full_es = `${detalle_es} Invalidación: tocar ${fmtP(s.sl)} cierra la idea como pérdida. El objetivo ${fmtP(s.tp)} está a 1,5 veces el riesgo. Válida ${horas(iv)} horas desde la vela de la señal; si el retesteo no llega, caduca sin puntuar. Una ruptura de línea de tendencia suele ir seguida de un movimiento en la dirección de la ruptura; es un marco disciplinado y verificable, no una garantía.`;
    return { title, short, full, title_es, short_es, full_es };
  }
  if (setup === 'strend') {
    const tipo = ref.diaria ? ['daily entry', 'entrada diaria'] : ref.toque ? ['reaction-line entry', 'entrada de reacción'] : ['trend flip, mother trade', 'giro de tendencia, operación madre'];
    const col = long ? ['green', 'verde'] : ['red', 'roja'];
    title = `${coin}: S-Trend 2.0 ${long ? 'LONG' : 'SHORT'}, ${tipo[0]}`;
    title_es = `${coin}: S-Trend 2.0 ${long ? 'LONG' : 'SHORT'}, ${tipo[1]}`;
    const L = long ? 'LONG' : 'SHORT';
    const donde = ref.madre ? `the mother trade opened at the flip at ${e}` : ref.toque ? `entry on the pullback to the ${col[0]} reaction line at ${e}` : `a daily entry at ${e}, with no pullback to the line today and price within 6% of the yellow threshold`;
    const dondeEs = ref.madre ? `la operación madre abierta en el giro, en ${e}` : ref.toque ? `la entrada en el retroceso a la línea de reacción ${col[1]}, en ${e}` : `una entrada diaria en ${e}, sin retroceso a la línea hoy y con el precio a menos del 6% del umbral amarillo`;
    const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    // Semilla estable por señal: la MISMA señal siempre el mismo texto, pero cada señal uno distinto (repertorio amplio; solo varía la redacción, nunca los datos).
    const sd = Math.abs((Math.floor((s.t || 0) / 60000) + ((coin || 'X').charCodeAt(0) || 88) + (long ? 17 : 41) + (ref.madre ? 5 : ref.toque ? 11 : 23)) | 0);
    const pick = (arr) => arr[sd % arr.length];
    short = pick([
      `S-Trend 2.0 ${L} on ${coin}: ${tipo[0]} at ${e}, stop on the yellow line, held to the opposite alert.`,
      `${coin} ${L} (S-Trend 2.0). ${cap(tipo[0])} at ${e}; the yellow line is the stop and there is no fixed target.`,
      `S-Trend 2.0 fires a ${L} on ${coin} — ${tipo[0]} at ${e}. It runs until the trend flips; risk capped at the yellow line.`,
      `${coin}: ${tipo[0]} ${L} at ${e}. Held to the opposite alert, stop riding the yellow threshold.`,
      `${L} on ${coin} via S-Trend 2.0, ${tipo[0]} at ${e}. No target price — out on the opposite flip, the yellow is the stop.`,
      `S-Trend 2.0 reads a ${L} cycle on ${coin}: ${tipo[0]} at ${e}. Exit only when the yellow flips; that line is also the stop.`,
      `The SuperTrend is ${L} on ${coin}. ${cap(tipo[0])} at ${e}, stop parked on the yellow, no take-profit — I ride the trend to its flip.`,
      `I am ${L} on ${coin} with S-Trend 2.0: ${tipo[0]} at ${e}. The yellow line caps my risk and I hold until it turns.`,
      `${coin} trend is ${L} (S-Trend 2.0). My order: ${tipo[0]} at ${e}, stop on the yellow, carried to the opposite mother alert.`,
      `S-Trend 2.0 keeps me ${L} on ${coin}. ${cap(tipo[0])} at ${e}; I cut only if the yellow gives way, and let the winner run.`,
      `${L} ${coin}: ${tipo[0]} at ${e}. The yellow threshold is both my line in the sand and my exit — no fixed target here.`,
      `Trend-following ${L} on ${coin} with S-Trend 2.0. ${cap(tipo[0])} at ${e}; a small stop on the yellow, open-ended upside to the flip.`,
      `${coin} ${L}. S-Trend 2.0 places ${tipo[0]} at ${e}, stop on the yellow line; the position lives until the cycle flips against it.`,
      `My S-Trend 2.0 read on ${coin} is ${L}: ${tipo[0]} at ${e}. Yellow line = stop, opposite alert = exit, no profit cap.`
    ]);
    short_es = pick([
      `S-Trend 2.0 ${L} en ${coin}: ${tipo[1]} en ${e}, stop en la línea amarilla, hasta la alerta contraria.`,
      `${coin} ${L} (S-Trend 2.0). ${cap(tipo[1])} en ${e}; la línea amarilla es el stop y no hay objetivo fijo.`,
      `S-Trend 2.0 dispara un ${L} en ${coin} — ${tipo[1]} en ${e}. Corre hasta que la tendencia gire; riesgo topado en la amarilla.`,
      `${coin}: ${tipo[1]} ${L} en ${e}. Se mantiene hasta la alerta contraria, stop sobre el umbral amarillo.`,
      `${L} en ${coin} con S-Trend 2.0, ${tipo[1]} en ${e}. Sin precio objetivo — sale en el giro contrario, la amarilla es el stop.`,
      `S-Trend 2.0 lee un ciclo ${L} en ${coin}: ${tipo[1]} en ${e}. Salida solo cuando la amarilla gira; esa línea es también el stop.`,
      `El SuperTrend está ${L} en ${coin}. ${cap(tipo[1])} en ${e}, stop pegado a la amarilla, sin take-profit — dejo correr la tendencia hasta su giro.`,
      `Voy ${L} en ${coin} con S-Trend 2.0: ${tipo[1]} en ${e}. La línea amarilla topa mi riesgo y aguanto hasta que gire.`,
      `La tendencia de ${coin} es ${L} (S-Trend 2.0). Mi orden: ${tipo[1]} en ${e}, stop en la amarilla, hasta la alerta madre contraria.`,
      `S-Trend 2.0 me mantiene ${L} en ${coin}. ${cap(tipo[1])} en ${e}; corto solo si cede la amarilla, y dejo correr la ganadora.`,
      `${L} ${coin}: ${tipo[1]} en ${e}. El umbral amarillo es mi raya y mi salida — aquí no hay objetivo fijo.`,
      `Seguimiento de tendencia ${L} en ${coin} con S-Trend 2.0. ${cap(tipo[1])} en ${e}; stop pequeño en la amarilla, recorrido abierto hasta el giro.`,
      `${coin} ${L}. S-Trend 2.0 pone ${tipo[1]} en ${e}, stop en la amarilla; la posición vive hasta que el ciclo gire en contra.`,
      `Mi lectura S-Trend 2.0 en ${coin} es ${L}: ${tipo[1]} en ${e}. Amarilla = stop, alerta contraria = salida, sin tope de ganancia.`
    ]);
    detalle = pick([
      `S-Trend 2.0 on the 45-minute chart: the yellow threshold (SuperTrend, ATR 2 mult 19) marks a ${L} cycle, and this is ${donde}. The stop sits on the yellow line (${fmtP(s.sl)}); there is no fixed target, the trade is held until the opposite alert, when price crosses the yellow and the cycle flips.`,
      `On the 45-minute chart, S-Trend 2.0 reads a ${L} cycle off the yellow SuperTrend threshold (ATR 2, mult 19). This one is ${donde}. No profit target is set: the position runs until price closes back across the yellow and the cycle flips, which is also where the stop lives (${fmtP(s.sl)}).`,
      `${cap(donde)}. S-Trend 2.0 (45-minute, SuperTrend ATR 2 mult 19) is in a ${L} cycle: the yellow line doubles as the stop (${fmtP(s.sl)}) and as the exit, so the trade is carried to the opposite alert rather than to any fixed price.`,
      `A ${L} cycle on the 45-minute S-Trend 2.0 (yellow threshold = SuperTrend, ATR 2 mult 19), with ${donde}. The idea has no fixed target; it is held until the cycle flips across the yellow, and the stop rests on that same yellow line (${fmtP(s.sl)}).`,
      `The machine is ${L} on ${coin}. S-Trend 2.0 (45-minute SuperTrend, ATR 2 mult 19) turned the yellow line in my favour, and ${donde}. I place the stop on that yellow (${fmtP(s.sl)}) and set no target: the trade is carried until a 45-minute close crosses the yellow back the other way.`,
      `Reading ${coin} on the 45-minute S-Trend 2.0: the yellow SuperTrend (ATR 2, mult 19) holds a ${L} bias. ${cap(donde)}. There is no profit cap — I let the trend pay and exit only on the opposite mother alert, with the stop resting on the yellow (${fmtP(s.sl)}).`,
      `${cap(donde)}. On ${coin} the 45-minute SuperTrend (ATR 2 mult 19) is ${L}; the yellow line is both my stop (${fmtP(s.sl)}) and my signal to leave. Small risk, open reward: held to the flip, never to a fixed price.`,
      `S-Trend 2.0 frames a ${L} cycle on ${coin} (45-minute, ATR 2 mult 19). ${cap(donde)}. I do not chase a target; the winner runs the whole trend and closes when the yellow flips, where the stop also sits (${fmtP(s.sl)}).`
    ]);
    detalle_es = pick([
      `S-Trend 2.0 en 45 minutos: el umbral amarillo (SuperTrend, ATR 2 mult 19) marca un ciclo ${L}, y esta es ${dondeEs}. El stop va en la línea amarilla (${fmtP(s.sl)}); no hay objetivo fijo, la operación se mantiene hasta la alerta contraria, cuando el precio cruza el amarillo y el ciclo gira.`,
      `En 45 minutos, S-Trend 2.0 lee un ciclo ${L} desde el umbral amarillo SuperTrend (ATR 2, mult 19). Esta es ${dondeEs}. No se fija objetivo: la posición corre hasta que el precio cierre de vuelta cruzando el amarillo y el ciclo gire, que es también donde está el stop (${fmtP(s.sl)}).`,
      `${cap(dondeEs)}. S-Trend 2.0 (45 minutos, SuperTrend ATR 2 mult 19) está en un ciclo ${L}: la línea amarilla es a la vez el stop (${fmtP(s.sl)}) y la salida, así que la operación se lleva hasta la alerta contraria, no a un precio fijo.`,
      `Un ciclo ${L} en el S-Trend 2.0 de 45 minutos (umbral amarillo = SuperTrend, ATR 2 mult 19), con ${dondeEs}. La idea no tiene objetivo fijo; se mantiene hasta que el ciclo gira cruzando el amarillo, y el stop descansa en esa misma línea amarilla (${fmtP(s.sl)}).`,
      `La máquina está ${L} en ${coin}. S-Trend 2.0 (SuperTrend de 45 minutos, ATR 2 mult 19) giró la línea amarilla a mi favor, y ${dondeEs}. Pongo el stop en esa amarilla (${fmtP(s.sl)}) y no fijo objetivo: la operación se lleva hasta que un cierre de 45 minutos cruce el amarillo del otro lado.`,
      `Leyendo ${coin} en el S-Trend 2.0 de 45 minutos: el SuperTrend amarillo (ATR 2, mult 19) sostiene un sesgo ${L}. ${cap(dondeEs)}. No hay tope de ganancia — dejo que la tendencia pague y salgo solo en la alerta madre contraria, con el stop en la amarilla (${fmtP(s.sl)}).`,
      `${cap(dondeEs)}. En ${coin} el SuperTrend de 45 minutos (ATR 2 mult 19) está ${L}; la línea amarilla es a la vez mi stop (${fmtP(s.sl)}) y mi señal de salida. Riesgo pequeño, recompensa abierta: hasta el giro, nunca a un precio fijo.`,
      `S-Trend 2.0 enmarca un ciclo ${L} en ${coin} (45 minutos, ATR 2 mult 19). ${cap(dondeEs)}. No persigo objetivo; la ganadora corre toda la tendencia y cierra cuando el amarillo gira, donde también está el stop (${fmtP(s.sl)}).`
    ]);
    const regla = ' **Rule: the mother trade (the flip) is held to the opposite alert and exits on the yellow line, which is also the stop. Every added entry (reaction-line touch or daily) closes earlier, when price loses the reaction line. A minimum of one trade a day while the trend is active and price is within 6% of the yellow.**';
    const regla_es = ' **Regla: la operación madre (el giro) se mantiene hasta la alerta contraria y sale en la línea amarilla, que es también el stop. Cada entrada añadida (toque a la reacción o diaria) cierra antes, al perder la línea de reacción. Mínimo una operación al día mientras la tendencia esté activa y el precio a menos del 6% del amarillo.**';
    return { title, short, full: detalle + regla, title_es, short_es, full_es: detalle_es + regla_es };
  }
  if (setup === 'verdict' && ref.retroceso) {
    const turno = ref.turno === 'am' ? ['morning', 'mañana'] : ['afternoon', 'tarde'];
    const title = `${coin}: pullback order, ${lado} with the trend`, title_es = `${coin}: orden de retroceso, ${lado} a favor de la tendencia`;
    const detalle = `The Verdict trend on ${coin} is ${long ? 'LONG' : 'SHORT'} (the last tag). New York ${turno[0]} order: a ${lado} limit resting at ${fmtP(s.e)}, in the reaction zone half a percent from the white 200 average (${fmtP(ref.blanca)}), on the side price is coming from. The idea is simple: trade with the hierarchical trend, from a place where price tends to react, instead of chasing it. Stop just past the white average at ${fmtP(s.sl)}; target ${fmtP(s.tp)}, one times the risk. The order lives 24 hours.`;
    const detalle_es = `La tendencia de The Verdict en ${coin} es ${long ? 'LONG' : 'SHORT'} (la última etiqueta). Orden de la ${turno[1]} de Nueva York: un ${lado} limit esperando en ${fmtP(s.e)}, en la zona de reacción a medio punto de la media blanca de 200 (${fmtP(ref.blanca)}), del lado por el que viene el precio. La idea es simple: operar a favor de la tendencia jerárquica desde un sitio donde el precio suele reaccionar, en vez de perseguirlo. Stop justo pasada la media blanca, en ${fmtP(s.sl)}; objetivo ${fmtP(s.tp)}, una vez el riesgo. La orden vive 24 horas.`;
    const short = `New York ${turno[0]}: ${lado} limit at ${fmtP(s.e)}, half a percent from the white average, with the trend. Stop past the average, target 1:1.`;
    const short_es = `${turno[1] === 'mañana' ? 'Mañana' : 'Tarde'} de Nueva York: ${lado} limit en ${fmtP(s.e)}, a medio punto de la media blanca, a favor de la tendencia. Stop pasada la media, objetivo 1:1.`;
    const regla = ' **Mandatory rule: if The Verdict prints an opposite tag, this order is cancelled (or closed if it already filled, in profit or in loss) and I open in the new direction.** That is what this analyst does; it is not advice.';
    const regla_es = ' **Regla obligatoria: si The Verdict imprime una etiqueta contraria, esta orden se cancela (o se cierra si ya se llenó, en ganancia o en pérdida) y abro en la nueva dirección.** Es lo que hace este analista; no es una recomendación.';
    return { title, short, full: detalle + regla, title_es, short_es, full_es: detalle_es + regla_es };
  }
  if (setup === 'verdict') {
    const k0 = ref.etiqueta, nK = (ref.k || 0) + 1; const rrV = s.rrbNum || 1; const rrTxt = rrV === 1 ? 'one times' : 'one and a half times', rrTxtEs = rrV === 1 ? 'una vez' : 'una vez y media';
    title = k0 ? `${coin}: The Verdict flips ${long ? 'LONG' : 'SHORT'}` : `${coin}: The Verdict diamond ${nK} of 5, ${lado}`;
    detalle = k0 ? `The Verdict just printed a ${long ? 'LONG' : 'SHORT'} tag on the ${tfEn} chart: price ${long ? 'reclaimed' : 'lost'} the fast average with the white 200 average ${long ? 'below' : 'above'}, so the trend flips ${long ? 'up' : 'down'}. First trade of the new run at market (${e}); every open trade against it was closed at this candle.`
      : `The Verdict printed diamond ${nK - 1} of the current ${long ? 'LONG' : 'SHORT'} run on the ${tfEn} chart: price touched the fast average and ${long ? 'held above' : 'stayed below'} it. Trade ${nK} of 5 at market (${e}).`;
    title_es = k0 ? `${coin}: The Verdict gira a ${long ? 'LONG' : 'SHORT'}` : `${coin}: The Verdict, rombo ${nK} de 5, ${lado}`;
    detalle_es = k0 ? `The Verdict acaba de imprimir una etiqueta ${long ? 'LONG' : 'SHORT'} en ${tfEs}: el precio ${long ? 'recuperó' : 'perdió'} la media rápida con la media blanca de 200 ${long ? 'por debajo' : 'por encima'}, así que la tendencia gira ${long ? 'al alza' : 'a la baja'}. Primera operación de la racha a mercado (${e}); todo lo abierto en contra se cerró en esta vela.`
      : `The Verdict imprimió el rombo ${nK - 1} de la racha ${long ? 'LONG' : 'SHORT'} en ${tfEs}: el precio tocó la media rápida y ${long ? 'aguantó por encima' : 'se quedó por debajo'}. Operación ${nK} de 5 a mercado (${e}).`;
    short = k0 ? `The Verdict ${long ? 'LONG' : 'SHORT'} tag: trend flip. Trade 1 of 5 at market, stop at the white 200 average, target 1:${rrV}.` : `The Verdict diamond: trade ${nK} of 5 ${lado} at market, stop at the white 200 average, target 1:${rrV}.`;
    short_es = k0 ? `Etiqueta ${long ? 'LONG' : 'SHORT'} de The Verdict: giro de tendencia. Operación 1 de 5 a mercado, stop en la media blanca de 200, objetivo 1:${rrV}.` : `Rombo de The Verdict: operación ${nK} de 5 ${lado} a mercado, stop en la media blanca de 200, objetivo 1:${rrV}.`;
    const fullV = `${detalle} Stop ${fmtP(s.sl)} just beyond the white 200 average, the trend invalidation: a pullback to the average does not take you out, only reclaiming it does. Target ${fmtP(s.tp)}, ${rrTxt} the risk (1:1.5 when the entry sits close to the average, 1:1 when the diamond is far from it). **Mandatory rule: if The Verdict prints an opposite tag, I close every open trade at that candle, in profit or in loss, whatever it holds, and I open in the new direction.** That is what this analyst does; it is not advice. The trade is taken at market when the signal prints; if you arrive later, it is still the same trade while price sits within 0.15 % of the entry, and the next diamond fires on the next pullback to the fast average. Turn on the bell to catch the next one as it opens.`;
    const fullV_es = `${detalle_es} Stop ${fmtP(s.sl)} justo pasada la media blanca de 200, la invalidación de la tendencia: un retroceso a la media no te saca, solo recuperarla lo hace. Objetivo ${fmtP(s.tp)}, ${rrTxtEs} el riesgo (1:1.5 cuando la entrada está pegada a la media, 1:1 cuando el rombo está lejos de ella). **Regla obligatoria: si The Verdict imprime una etiqueta contraria, cierro todas las operaciones abiertas en esa vela, en ganancia o en pérdida, con lo que lleven, y abro en la nueva dirección.** Es lo que hace este analista; no es una recomendación. La operación se toma a mercado al salir la señal; si llegas después, sigue siendo la misma operación mientras el precio esté a menos de 0,15 % de la entrada, y el siguiente rombo salta en la próxima vuelta a la media rápida. Activa la campana para pillar la siguiente al abrirse.`;
    return { title, short, full: fullV, title_es, short_es, full_es: fullV_es };
  }
  if (setup === 'fvg') {
    const zona = `${fmtP(Math.min(ref.lo, ref.hi))} to ${fmtP(Math.max(ref.lo, ref.hi))}`, zonaEs = `${fmtP(Math.min(ref.lo, ref.hi))} a ${fmtP(Math.max(ref.lo, ref.hi))}`;
    title = `${coin} ${long ? 'bullish' : 'bearish'} fair value gap at ${fmtP(s.e)}`;
    detalle = `A three candle ${long ? 'bullish' : 'bearish'} fair value gap is open on the ${tfEn} chart (${zona}), not closed through yet and the same gap Sweep Reversal draws. Plan: ${lado} with the entry resting on the near edge of the gap at ${fmtP(s.e)}; it fills when price comes back to it. Stop just ${long ? 'under' : 'over'} the far edge. If price closes through the gap before filling, the gap is gone and the idea is withdrawn without a score; the entry stays live as long as the gap does.`;
    title_es = `${coin}: fair value gap ${long ? 'alcista' : 'bajista'} en ${fmtP(s.e)}`;
    detalle_es = `Hay un fair value gap ${long ? 'alcista' : 'bajista'} de tres velas abierto en ${tfEs} (${zonaEs}), aún sin cerrar y el mismo hueco que dibuja Sweep Reversal. Plan: ${lado} con la entrada esperando en el borde cercano del hueco, en ${fmtP(s.e)}; se llena cuando el precio vuelve a él. Stop justo ${long ? 'bajo' : 'sobre'} el borde lejano. Si el precio cierra a través del hueco antes de llenarse, el hueco deja de valer y la idea se retira sin puntuar; la entrada sigue viva mientras lo esté el hueco.`;
    short = `${long ? 'Bullish' : 'Bearish'} gap (${zona}). ${lado} resting on its edge at ${fmtP(s.e)}; stop beyond the far edge.`;
    short_es = `Hueco ${long ? 'alcista' : 'bajista'} (${zonaEs}). ${lado} esperando en su borde, en ${fmtP(s.e)}; stop tras el borde lejano.`;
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
  const full = `${detalle} Invalidation: a touch of ${fmtP(s.sl)} closes the idea as a loss. Target ${fmtP(s.tp)} is 1.5 times the risk${s.modo === 'confirm' && s.estado === 'pending' ? ' (both provisional until the entry is confirmed)' : ''}. Valid for ${horas(iv)} hours from the signal candle; if neither level is touched it expires with no score. Up to three live ideas per side on ${coin}, one per open gap near price.`;
  const full_es = `${detalle_es} Invalidación: tocar ${fmtP(s.sl)} cierra la idea como pérdida. El objetivo ${fmtP(s.tp)} está a 1,5 veces el riesgo${s.modo === 'confirm' && s.estado === 'pending' ? ' (ambos provisionales hasta confirmar la entrada)' : ''}. Válida ${horas(iv)} horas desde la vela de la señal; si no toca ninguno de los dos niveles, caduca sin puntuar. Hasta tres ideas vivas por lado en ${coin}, una por cada hueco abierto cerca del precio.`;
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
/* Pivotes de 3 velas a cada lado en las ultimas 220 velas (indices). */
function pivotes(k, i) { const H = [], L = []; for (let x = Math.max(3, i - 220); x <= i - 3; x++) { let h = true, l = true; for (let d = 1; d <= 3; d++) { if (!(k[x][2] > k[x - d][2] && k[x][2] >= k[x + d][2])) h = false; if (!(k[x][3] < k[x - d][3] && k[x][3] <= k[x + d][3])) l = false; } if (h) H.push(x); if (l) L.push(x); } return { H, L }; }
/* Ichimoku: Senkou A y B (9/26/52) desplazados 26 velas adelante, como nube. */
function ichimoku(k, i) { const mid = (n, x) => { let h = -Infinity, l = Infinity; for (let q = Math.max(0, x - n + 1); q <= x; q++) { h = Math.max(h, k[q][2]); l = Math.min(l, k[q][3]); } return (h + l) / 2; }; const A = [], B = []; const VEL = k[i][0] - k[i - 1][0]; for (let x = Math.max(60, i - 300); x <= i; x++) { const t = k[x][0] + 26 * VEL; A.push([t, (mid(9, x) + mid(26, x)) / 2]); B.push([t, mid(52, x)]); } return { A, B }; }
function marcasFVG(k, p, i, v, lado, a, vivas = []) {
  /* Lectura limpia: los huecos vivos (la regla de Sweep Reversal) con su linea del 50 %, el hueco de la señal resaltado,
     y DOS capas de contexto por analista, nada mas. Sin cono, sin Fibonacci, sin cinta: lo que se mira, no un rayero. */
  const M = []; const T = (j) => k[Math.max(0, Math.min(k.length - 1, j))][0]; const c = k.map((x) => x[4]); const VEL = k[i][0] - k[i - 1][0];
  const serie = (arr, desde, color, texto, ancho = 1, punteada = false) => { const pts = []; for (let j = Math.max(0, desde); j <= i; j++) if (!isNaN(arr[j])) pts.push([k[j][0], arr[j]]); if (pts.length > 1) M.push({ tipo: 'serie', pts, color, texto, ancho, punteada }); };
  const nivel = (desdeJ, y, color, texto, punteada = true, ancho = 1) => M.push({ tipo: 'serie', pts: [[T(desdeJ), y], [k[i][0] + 400 * VEL, y]], color, texto, ancho, punteada });
  const col = a.color || '232,184,75';
  let vivos = []; try { vivos = huecosVivos(k, i, p); } catch (_) {}
  const esEl = (h) => v && v.j != null && h.j === v.j;
  // Solo los huecos que el analista esta TOMANDO (sus señales vivas): los demas no se pintan, para no llenar la grafica.
  const tomado = (h) => vivas.some((sg) => sg.zona && Math.abs(sg.zona.lo - h.lo) <= 1e-9 * Math.max(1, h.lo) && Math.abs(sg.zona.hi - h.hi) <= 1e-9 * Math.max(1, h.hi)) || esEl(h);
  const cerca = vivos.filter(tomado).slice(-8);
  // Huecos de señales vivas que ya no estan en el pool (el precio entro en ellos: operacion activa): se añaden desde la propia señal.
  for (const sg of vivas) { if (!sg.zona) continue; if (cerca.some((h) => Math.abs(h.lo - sg.zona.lo) <= 1e-9 * Math.max(1, h.lo) && Math.abs(h.hi - sg.zona.hi) <= 1e-9 * Math.max(1, h.hi))) continue; const jZ = Math.max(1, k.findIndex((x) => x[0] >= sg.t) - 1); cerca.push({ lo: sg.zona.lo, hi: sg.zona.hi, j: jZ, lado: sg.lado }); }
  // Los huecos van en el color del analista (el de su moneda): es SU mapa. El de la señal, mas opaco.
  for (const h of cerca) { M.push({ tipo: 'zona', lo: h.lo, hi: h.hi, desde: T(h.j - 1), color: col, alfa: esEl(h) ? 0.34 : 0.14, texto: null }); M.push({ tipo: 'serie', pts: [[T(h.j - 1), (h.lo + h.hi) / 2], [k[i][0] + 400 * VEL, (h.lo + h.hi) / 2]], color: `rgba(${col},.45)`, texto: null, ancho: 1, punteada: true }); }
  if (cerca.length) { M.push({ tipo: 'leyenda', color: col, alfa: 0.6, texto: { en: `Fair value gaps in play (${cerca.length} · dotted: 50 %)`, es: `Fair value gaps en juego (${cerca.length} · punteada: 50 %)` } }); }
  // Linea de tendencia, de atras hacia adelante: si el precio sube, la recta que apoya TODOS los minimos desde el minimo
  // de la ventana (ultimo tramo de la envolvente inferior); si baja, la que tapa todos los maximos. Proyectada a la derecha.
  try {
    const sube = ema(c, 50)[i] >= ema(c, 50)[Math.max(0, i - 40)]; const W0 = Math.max(0, i - 260);
    const val = (x) => sube ? k[x][3] : k[x][2];
    let x0 = W0; for (let x = W0; x <= i - 20; x++) if (sube ? val(x) < val(x0) : val(x) > val(x0)) x0 = x;
    // Envolvente desde x0: el punto siguiente es el que da la recta mas "pegada" (minima pendiente de apoyo).
    const hull = [x0]; let xa = x0;
    while (xa < i - 5) { let mejor = -1, mp = null; for (let x = xa + 5; x <= i - 2; x++) { const m = (val(x) - val(xa)) / (x - xa); if (mp == null || (sube ? m < mp : m > mp)) { mp = m; mejor = x; } } if (mejor < 0) break; hull.push(mejor); xa = mejor; }
    // Se usa el tramo MAS LARGO de la envolvente: la recta que mas tiempo lleva apoyando (o tapando) el precio, no la punta.
    let A = null, B = null; for (let q = 1; q < hull.length; q++) if (A == null || hull[q] - hull[q - 1] > B - A) { A = hull[q - 1]; B = hull[q]; }
    if (A != null && B != null && B > A) { const m = (val(B) - val(A)) / (B - A); const jF = i + 80; M.push({ tipo: 'serie', pts: [[k[A][0], val(A)], [k[i][0] + (jF - i) * VEL, val(A) + m * (jF - A)]], color: 'rgba(255,255,255,.75)', texto: { en: sube ? 'Trend line (support)' : 'Trend line (resistance)', es: sube ? 'Línea de tendencia (soporte)' : 'Línea de tendencia (resistencia)' }, ancho: 1.6, punteada: false }); }
  } catch (_) {}
  const L = a.lente;
  const sesion = (h0, h1, color, texto) => { const dia = Math.floor(k[i][0] / 86400000) * 86400000; const t0 = dia + h0 * 3600000, t1 = dia + h1 * 3600000; let lo = Infinity, hi = -Infinity, j0 = -1, j1 = -1; for (let x = Math.max(0, i - 400); x <= i; x++) { if (k[x][0] >= t0 && k[x][0] < t1) { lo = Math.min(lo, k[x][3]); hi = Math.max(hi, k[x][2]); if (j0 < 0) j0 = x; j1 = x; } } if (j0 >= 0 && j1 > j0) { M.push({ tipo: 'zona', lo, hi, desde: k[j0][0], hasta: k[j1][0], color, alfa: 0.09, texto: null }); M.push({ tipo: 'leyenda', color, alfa: 0.35, texto }); } };
  if (L === 'estructura') {
    /* ATLAS: rango de negociacion (techo, suelo, equilibrio) y EMA 200. */
    let hi = -Infinity, lo = Infinity, jh = i, jl = i; for (let x = Math.max(0, i - 120); x <= i; x++) { if (k[x][2] > hi) { hi = k[x][2]; jh = x; } if (k[x][3] < lo) { lo = k[x][3]; jl = x; } }
    nivel(jh, hi, '#ff5b6e', { en: 'Range high', es: 'Techo del rango' }); nivel(jl, lo, '#2ee86a', { en: 'Range low', es: 'Suelo del rango' }); nivel(Math.min(jh, jl), (hi + lo) / 2, '#e8b84b', { en: 'Equilibrium (50 %)', es: 'Equilibrio (50 %)' }, false);
    serie(ema(c, 200), i - 320, '#5b8def', { en: 'EMA 200', es: 'EMA 200' }, 1.5);
    try { const ic = ichimoku(k, i); M.push({ tipo: 'nube', a: ic.A, b: ic.B, colorUp: '46,232,106', colorDn: '255,91,110', alfa: 0.1, texto: { en: 'Ichimoku cloud (9, 26, 52)', es: 'Nube de Ichimoku (9, 26, 52)' } }); } catch (_) {}
  } else if (L === 'liquidez') {
    /* NOVA: maximo y minimo del dia anterior y barridos. */
    const dia = Math.floor(k[i][0] / 86400000); let ph = -Infinity, pl = Infinity, hayPrev = false; for (let x = i; x >= 0 && Math.floor(k[x][0] / 86400000) >= dia - 1; x--) { if (Math.floor(k[x][0] / 86400000) === dia - 1) { hayPrev = true; ph = Math.max(ph, k[x][2]); pl = Math.min(pl, k[x][3]); } }
    if (hayPrev) { nivel(i - 200, ph, '#e8b84b', { en: 'Previous day high', es: 'Máximo del día anterior' }, false); nivel(i - 200, pl, '#e8b84b', { en: 'Previous day low', es: 'Mínimo del día anterior' }, false); }
    let nS = 0; for (let x = i; x > i - 150 && x > 45 && nS < 3; x--) { let h40 = -Infinity, l40 = Infinity; for (let q = x - 40; q < x; q++) { h40 = Math.max(h40, k[q][2]); l40 = Math.min(l40, k[q][3]); } if (k[x][2] > h40 && k[x][4] < h40) { M.push({ tipo: 'marca', t: T(x), pos: 'above', color: '#ff5b6e', texto: { en: 'Sweep', es: 'Barrido' } }); nS++; } else if (k[x][3] < l40 && k[x][4] > l40) { M.push({ tipo: 'marca', t: T(x), pos: 'below', color: '#2ee86a', texto: { en: 'Sweep', es: 'Barrido' } }); nS++; } }
  } else if (L === 'volatilidad') {
    /* HELIOS: Bollinger 20/2 y los cierres fuera de banda. */
    const b = bollinger(c, 20, 2); serie(b.up, i - 320, '#5fa8ff', { en: 'Bollinger (20, 2)', es: 'Bollinger (20, 2)' }); serie(b.mid, i - 320, '#8a93a0', null); serie(b.lo, i - 320, '#5fa8ff', null);
    let nE = 0; for (let x = i; x > i - 120 && nE < 2; x--) { if (k[x][4] > b.up[x]) { M.push({ tipo: 'marca', t: T(x), pos: 'above', color: '#5fa8ff', texto: { en: 'Stretched', es: 'Estirado' } }); nE++; } else if (k[x][4] < b.lo[x]) { M.push({ tipo: 'marca', t: T(x), pos: 'below', color: '#5fa8ff', texto: { en: 'Stretched', es: 'Estirado' } }); nE++; } }
  } else if (L === 'vwap') {
    /* TIDE: VWAP del dia con ±1σ y killzone de Nueva York. */
    const vb = vwapBandas(k); serie(vb.w, i - 300, '#e8b84b', { en: 'Daily VWAP', es: 'VWAP del día' }, 2); serie(vb.w.map((x, q) => x + vb.sd[q]), i - 300, 'rgba(138,150,160,.8)', { en: 'VWAP ±1σ', es: 'VWAP ±1σ' }); serie(vb.w.map((x, q) => x - vb.sd[q]), i - 300, 'rgba(138,150,160,.8)', null);
    sesion(12, 15, '232,184,75', { en: 'New York killzone (12 to 15 UTC)', es: 'Killzone de Nueva York (12 a 15 UTC)' });
  } else if (L === 'bloques') {
    /* FORGE: rupturas de estructura y EMA 20/50. */
    const { H, L: Lw } = pivotes(k, i); let nB = 0;
    for (let x = Math.max(10, i - 150); x <= i && nB < 4; x++) { const lh = H.filter((q) => q < x - 3).pop(), ll = Lw.filter((q) => q < x - 3).pop(); if (lh != null && k[x][4] > k[lh][2] && k[x - 1][4] <= k[lh][2]) { M.push({ tipo: 'marca', t: T(x), pos: 'below', color: '#2ee86a', texto: { en: 'BOS ↑', es: 'BOS ↑' } }); nB++; } else if (ll != null && k[x][4] < k[ll][3] && k[x - 1][4] >= k[ll][3]) { M.push({ tipo: 'marca', t: T(x), pos: 'above', color: '#ff5b6e', texto: { en: 'BOS ↓', es: 'BOS ↓' } }); nB++; } }
    // Cinta de medias (Fibonacci): 8, 13, 21, 34, 55, 89, 144 y 200.
    [[8, '#ffe08a'], [13, '#f7cf5a'], [21, '#f0b90b'], [34, '#e0a20c'], [55, '#c98e12'], [89, '#a97a1a'], [144, '#8a6a22'], [200, '#5b8def']].forEach(([n, col], q) => serie(ema(c, n), i - 320, col, q === 0 ? { en: 'EMA ribbon 8 to 200', es: 'Cinta de EMAs 8 a 200' } : (n === 200 ? { en: 'EMA 200', es: 'EMA 200' } : null), n === 200 ? 1.5 : 1));
  }
  return M;
}

function marcasDe(setup, k, p, i, v, lado, ms, a, vivas = []) {
  const M = [], T = (j) => k[Math.max(0, Math.min(k.length - 1, j))][0];
  if (setup === 'fvg' && a) return marcasFVG(k, p, i, v, lado, a, vivas);
  if (setup === 'verdict' && p.st) {
    /* ARGOS: el indicador The Verdict se pinta ENTERO en la grafica (clon del pintado de la seccion, verdict-capa.js):
       aqui solo van las leyendas. */
    M.push({ tipo: 'leyenda', color: '232,184,75', alfa: 0.9, texto: { en: 'Fast average (20)', es: 'Media rápida (20)' } });
    M.push({ tipo: 'leyenda', color: '238,242,248', alfa: 0.9, texto: { en: 'White average (200)', es: 'Media blanca (200)' } });
    M.push({ tipo: 'leyenda', color: '255,0,0', alfa: 0.9, texto: { en: 'SHORT tag and red diamonds', es: 'Etiqueta SHORT y rombos rojos' } });
    M.push({ tipo: 'leyenda', color: '30,242,87', alfa: 0.9, texto: { en: 'LONG tag and green diamonds', es: 'Etiqueta LONG y rombos verdes' } });
    return M;
  }
  if (setup === 'strend' && p.st && p.st.up && p.st.dn) {
    // EL INDICADOR del S-Trend: la LINEA AMARILLA (SuperTrend de 45m, que es tendencia y stop) y la linea de reaccion.
    // st.up/dn/rx estan indexados al agregado de 45m; se reconstruyen los tiempos de esos cubos desde k (15m) para alinear.
    const st = p.st, tf = 2700000, buckets = [], seen = new Set();
    for (const r of k) { const b = Math.floor(r[0] / tf) * tf; if (!seen.has(b)) { seen.add(b); buckets.push(b); } }
    buckets.sort((x, y) => x - y);
    const n = Math.min(buckets.length, st.up.length), linea = [], reac = [];
    for (let j = 0; j < n; j++) { const yv = st.up[j] != null ? st.up[j] : (st.dn[j] != null ? st.dn[j] : null); if (yv != null) linea.push([buckets[j], yv]); if (st.rx && st.rx[j] != null) reac.push([buckets[j], st.rx[j]]); }
    if (reac.length > 1) M.push({ tipo: 'serie', pts: reac, color: '#5fa8ff', texto: { en: 'Reaction line (early exit)', es: 'Línea de reacción (salida temprana)' }, ancho: 1, punteada: true });
    if (linea.length > 1) M.push({ tipo: 'serie', pts: linea, color: '#e8b84b', texto: { en: 'SuperTrend (yellow) · trend and stop', es: 'SuperTrend (amarillo) · tendencia y stop' }, ancho: 2 });
    return M;
  }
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
  } else if (setup === 'pullback' && p.ef) {
    serie(p.et, i - 160, '#8a93a0', { en: 'EMA 200 · trend', es: 'EMA 200 · tendencia' });
    serie(p.es, i - 160, '#5fa8ff', { en: 'EMA 50', es: 'EMA 50' });
    serie(p.ef, i - 160, '#e8b84b', { en: 'EMA 20 · entry', es: 'EMA 20 · entrada' }, 2);
  }
  return M;
}

function vigilancia(a, S, k, p, señales) {
  const i = k.length - 2; if (i < 10 || (!VIGILA[a.setup] && a.setup !== 'verdict')) return null;   // la ultima vela puede estar sin cerrar
  const vivasA = señales.filter((s) => s.estado === 'pending' || s.estado === 'active'); const abierta = señales.find((s) => s.estado === 'active');
  if (abierta && a.setup !== 'verdict') return { estado: 'abierta', lado: abierta.lado, nivel: abierta.e, dist: Math.abs(k[i][4] - abierta.e) / k[i][4], plan: { e: abierta.e, sl: abierta.sl, tp: abierta.tp, lado: abierta.lado, t: abierta.t, tFill: abierta.tFill || null, lev: abierta.lev || 10, id: abierta.t, marcas: marcasDe(a.setup, k, p, i, { nivel: abierta.e, hasta: abierta.zona ? (abierta.lado === 'Long' ? abierta.zona.lo : abierta.zona.hi) : undefined, j: abierta.zona ? Math.max(1, k.findIndex((x) => x[0] >= abierta.t) - 1) : undefined }, abierta.lado, MS[S.iv], a, vivasA), otras: vivasA.filter((s) => s !== abierta).map((s) => ({ lado: s.lado, e: s.e, tp: s.tp, sl: s.sl, t: s.t, zona: s.zona || null, estado: s.estado, tFill: s.tFill || null })) }, en: `Managing an open ${abierta.lado} on ${a.coin}: ${a.setup === 'strend' ? `no fixed target, stop at the yellow line ${fmtP(abierta.sl)}. It is held until the opposite alert, a 45-minute close across the yellow.` : `target ${fmtP(abierta.tp)}, stop ${fmtP(abierta.sl)}. It runs until one of them is hit.`}${a.setup === 'fvg' ? ' A fresh gap on the other side can still be published.' : a.setup === 'pullback' ? ' It is a trend pullback: the 20, 50 and 200 averages are aligned and the entry sat at the 20 EMA, buying the dip with the trend.' : ''}`, es: `Gestionando un ${abierta.lado} abierto en ${a.coin}: ${a.setup === 'strend' ? `sin objetivo fijo, stop en la línea amarilla ${fmtP(abierta.sl)}. Se mantiene hasta la alerta contraria, un cierre de 45 minutos que cruce el amarillo.` : `objetivo ${fmtP(abierta.tp)}, stop ${fmtP(abierta.sl)}. Corre hasta que toque uno de los dos.`}${a.setup === 'fvg' ? ' Un hueco nuevo del otro lado sigue pudiendo publicarse.' : a.setup === 'pullback' ? ' Es un pullback de tendencia: las medias de 20, 50 y 200 están alineadas y la entrada estaba en la EMA 20, comprando el retroceso a favor de la tendencia.' : ''}` };
  const vivasL = señales.filter((s) => s.estado === 'pending' || s.estado === 'active');
  const cI = k[i][4]; const pend = vivasL.filter((s) => s.estado === 'pending').sort((x, y) => Math.abs(x.e - cI) - Math.abs(y.e - cI))[0];   // la mas cercana al precio
  if (pend) {
    const c0 = k[i][4], atr0 = p.a[i], d = Math.abs(c0 - pend.e) / c0, velas0 = atr0 > 0 ? (d * c0) / atr0 : 0, min0 = velas0 * MS[S.iv] / 60000;
    const pct0 = (d * 100).toFixed(2) + ' %';
    const lleg = d <= 0.0005 ? ['at the entry now', 'en la entrada ahora'] : [`about ${minTxt(min0, false)} away at today's average pace`, `a unos ${minTxt(min0, true)} al ritmo medio de hoy`];
    const iP = Math.max(0, k.findIndex((x) => x[0] >= pend.t)); const vP = pend.zona ? { nivel: pend.e, hasta: pend.lado === 'Long' ? pend.zona.lo : pend.zona.hi, j: Math.max(1, iP - 1) } : { nivel: pend.e };
    const marcasP = marcasDe(a.setup, k, p, i, vP, pend.lado, MS[S.iv], a, vivasL);
    const otrasP = vivasL.filter((s) => s !== pend).map((s) => ({ lado: s.lado, e: s.e, tp: s.tp, sl: s.sl, t: s.t, zona: s.zona || null, estado: s.estado, tFill: s.tFill || null }));
    const vsd = Math.abs((a.id.charCodeAt(0) + a.id.length * 7 + (pend.lado === 'Long' ? 3 : 11)) | 0), vpk = (arr) => arr[vsd % arr.length];
    const modoEn = pend.modo === 'confirm' ? ' It fills when price comes back to the edge of the gap.' : '', modoEs = pend.modo === 'confirm' ? ' Se activa con la primera vela que toca la zona y cierra de vuelta fuera.' : '';
    const pendEn = vpk([
      `Signal published: I am ${pend.lado} on ${a.coin}, my limit order waiting at ${fmtP(pend.e)}. Price is ${pct0} away, ${lleg[0]}. It activates the moment price connects.`,
      `My ${pend.lado} on ${a.coin} is placed but price has not connected yet — ${pct0} from my entry at ${fmtP(pend.e)}. I stay within the logical range to flow with the trend, no rushed entry.`,
      `By my strategy, ${a.coin} is ${pct0} from my limit orders right now. I am ${pend.lado}, entry at ${fmtP(pend.e)}, waiting for the activation.`,
      `I positioned ${pend.lado} on ${a.coin} at ${fmtP(pend.e)} and I am waiting: price sits ${pct0} away, ${lleg[0]}. It connects when it reaches my level.`,
      `${pend.lado} order live on ${a.coin}. I hold my entry at ${fmtP(pend.e)}, ${pct0} from price, and let it come to me rather than chase.`
    ]) + modoEn;
    const pendEs = vpk([
      `Señal publicada: voy ${pend.lado} en ${a.coin}, con mi orden límite esperando en ${fmtP(pend.e)}. El precio está a ${pct0}, ${lleg[1]}. Se activa en cuanto el precio conecta.`,
      `Mi ${pend.lado} en ${a.coin} está puesto pero el precio aún no ha conectado — a ${pct0} de mi entrada en ${fmtP(pend.e)}. Me mantengo dentro del rango lógico para fluir con la tendencia, sin entrada apresurada.`,
      `Según mi estrategia, ${a.coin} está a ${pct0} de mis órdenes límite ahora mismo. Voy ${pend.lado}, entrada en ${fmtP(pend.e)}, en espera de su activación.`,
      `Me posicioné ${pend.lado} en ${a.coin} en ${fmtP(pend.e)} y estoy en espera: el precio está a ${pct0}, ${lleg[1]}. Conecta cuando llega a mi nivel.`,
      `Orden ${pend.lado} viva en ${a.coin}. Mantengo mi entrada en ${fmtP(pend.e)}, a ${pct0} del precio, y dejo que venga a mí en vez de perseguir.`
    ]) + modoEs;
    return { estado: 'pendiente', lado: pend.lado, nivel: pend.e, dist: d, min: min0, plan: { e: pend.e, sl: pend.sl, tp: pend.tp, lado: pend.lado, t: pend.t, zona: pend.zona || null, id: pend.t, marcas: marcasP, otras: otrasP }, en: pendEn, es: pendEs };
  }
  if (a.setup === 'verdict') {
    const st = p.st; const ult = st && st.senales.length ? st.senales[st.senales.length - 1] : null; const dir = ult ? (ult.side === 'long' ? 'LONG' : 'SHORT') : null; const nK = ult ? ult.k + 1 : 0;
    const abiertasV = señales.filter((s) => s.estado === 'active'); const pendV = señales.filter((s) => s.estado === 'pending');
    const marcas = marcasDe(a.setup, k, p, i, null, 'Long', MS[S.iv], a, abiertasV.concat(pendV));
    const regla = { en: ' **Mandatory rule: if The Verdict prints an opposite tag, I close every open trade at that candle, in profit or in loss, and I open in the new direction.**', es: ' **Regla obligatoria: si The Verdict imprime una etiqueta contraria, cierro todas las operaciones abiertas en esa vela, en ganancia o en pérdida, y abro en la nueva dirección.**' };
    // Sesgo y zona de la proxima entrada: el siguiente rombo salta cuando el precio vuelve a la media rapida (EMA 20 de maximos
    // en LONG, de minimos en SHORT) y la respeta. Esa media es la zona donde dejar la orden si no se quiere esperar al aviso.
    const iS = st ? i - (k.length - st.n) : i; const zonaE = st && iS >= 0 ? (dir === 'LONG' ? st.eu[iS] : st.el[iS]) : null; const zonaTxt = zonaE != null ? fmtP(zonaE) : null;   /* st va sobre las ultimas 3000 velas */
    const sesgo = dir ? { en: ` Current bias: ${dir}. I only call ${dir === 'LONG' ? 'longs' : 'shorts'} until an opposite tag.${zonaTxt ? ` Next entry zone: the fast average, now at ${zonaTxt}; the next diamond fires when price pulls back there and holds. A limit order resting on it takes the same trade without waiting for my alert.` : ''} Turn on the bell to be notified the moment I open.`,
      es: ` Sesgo actual: ${dir}. Solo aviso ${dir === 'LONG' ? 'largos' : 'cortos'} hasta que salga una etiqueta contraria.${zonaTxt ? ` Zona de la próxima entrada: la media rápida, ahora en ${zonaTxt}; el siguiente rombo salta cuando el precio vuelve ahí y aguanta. Una orden limit apoyada en ella toma la misma operación sin esperar mi aviso.` : ''} Activa la campana para enterarte en el momento en que abro.` } : { en: '', es: '' };
    if (abiertasV.length) {
      const ultA = abiertasV[abiertasV.length - 1]; const otrasV = abiertasV.concat(pendV).filter((s) => s !== ultA).map((s) => ({ lado: s.lado, e: s.e, tp: s.tp, sl: s.sl, t: s.t, zona: null, estado: s.estado, tFill: s.tFill || null }));
      return { estado: 'abierta', lado: ultA.lado, nivel: ultA.e, dist: Math.abs(k[i][4] - ultA.e) / k[i][4], plan: { e: ultA.e, sl: ultA.sl, tp: ultA.tp, lado: ultA.lado, t: ultA.t, tFill: ultA.tFill || null, lev: ultA.lev || 10, id: ultA.t, marcas, otras: otrasV },
        en: `The Verdict run on ${a.coin} is ${dir}: ${abiertasV.length} trade${abiertasV.length > 1 ? 's' : ''} open (${Math.min(nK, 5)} of 5 entries used), each with its stop at the white 200 average (the trend invalidation).${sesgo.en}${regla.en}`,
        es: `La racha de The Verdict en ${a.coin} es ${dir}: ${abiertasV.length} operación${abiertasV.length > 1 ? 'es' : ''} abierta${abiertasV.length > 1 ? 's' : ''} (${Math.min(nK, 5)} de 5 entradas usadas), cada una con su stop en la media blanca de 200 (la invalidación de la tendencia).${sesgo.es}${regla.es}` };
    }
    if (pendV.length) {
      const cP = k[i][4]; const pr = pendV.slice().sort((x, y) => Math.abs(x.e - cP) - Math.abs(y.e - cP))[0]; const dP = Math.abs(cP - pr.e) / cP;
      const otrasP = pendV.filter((s) => s !== pr).map((s) => ({ lado: s.lado, e: s.e, tp: s.tp, sl: s.sl, t: s.t, zona: null, estado: 'pending', tFill: null }));
      const turno = pr.ref && pr.ref.turno === 'am' ? ['morning', 'mañana'] : ['afternoon', 'tarde'];
      return { estado: 'pendiente', lado: pr.lado, nivel: pr.e, dist: dP, plan: { e: pr.e, sl: pr.sl, tp: pr.tp, lado: pr.lado, t: pr.t, id: pr.t, marcas, otras: otrasP },
        en: `New York ${turno[0]} order on ${a.coin}: ${pr.lado} limit resting at ${fmtP(pr.e)}, half a percent from the white average and with the ${dir} trend. Price is ${(dP * 100).toFixed(2)} % away. Stop ${fmtP(pr.sl)}, target ${fmtP(pr.tp)} (1:1).${regla.en}`,
        es: `Orden de la ${turno[1]} de Nueva York en ${a.coin}: ${pr.lado} limit esperando en ${fmtP(pr.e)}, a medio punto de la media blanca y a favor de la tendencia ${dir}. El precio está a ${(dP * 100).toFixed(2)} %. Stop ${fmtP(pr.sl)}, objetivo ${fmtP(pr.tp)} (1:1).${regla.es}` };
    }
    // Ultima operacion cerrada de la racha: que el lector vea que SI hubo señal y como acabo.
    const ultCerr = señales.filter((s) => s.estado === 'won' || s.estado === 'lost').slice(-1)[0];
    const ultTxt = ultCerr ? { en: ` Last trade: ${ultCerr.lado} at ${fmtP(ultCerr.e)}, ${ultCerr.motivo === 'objetivo' ? 'target hit' : ultCerr.motivo === 'stop' ? 'stopped out' : 'closed by the opposite tag'} ${minTxt((Date.now() - (ultCerr.tFin || ultCerr.t)) / 60000, false)} ago (${ultCerr.rMult >= 0 ? '+' : ''}${ultCerr.rMult}R).`, es: ` Última operación: ${ultCerr.lado} en ${fmtP(ultCerr.e)}, ${ultCerr.motivo === 'objetivo' ? 'objetivo tocado' : ultCerr.motivo === 'stop' ? 'salió por stop' : 'cerrada por la etiqueta contraria'} hace ${minTxt((Date.now() - (ultCerr.tFin || ultCerr.t)) / 60000, true)} (${ultCerr.rMult >= 0 ? '+' : ''}${ultCerr.rMult}R).` } : { en: '', es: '' };
    return { estado: 'sin', marcas, en: dir ? `The Verdict run on ${a.coin} is ${dir} (${Math.min(nK, 5)} of 5 entries used).${ultTxt.en} ${sesgo.en}${regla.en}` : `No Verdict signal on ${a.coin} yet in this window.`, es: dir ? `La racha de The Verdict en ${a.coin} es ${dir} (${Math.min(nK, 5)} de 5 entradas usadas).${ultTxt.es}${sesgo.es}${regla.es}` : `Todavía no hay señal de The Verdict en ${a.coin} en esta ventana.` };
  }
  let v = null; try { v = VIGILA[a.setup](k, i, p); } catch (_) {}
  const c = k[i][4], atr = p.a[i], ms = MS[S.iv];
  if (!v) {
    let vivos = 0; try { vivos = a.setup === 'fvg' ? huecosVivos(k, i, p).length : 0; } catch (_) {}
    const marcas = marcasDe(a.setup, k, p, i, null, 'Long', MS[S.iv], a);
    const ctx = a.setup === 'fvg' ? (vivos ? { en: ` ${vivos} gap${vivos > 1 ? 's' : ''} on the chart ${vivos > 1 ? 'have' : 'has'} already been tested, so ${vivos > 1 ? 'they do' : 'it does'} not qualify.`, es: ` ${vivos} hueco${vivos > 1 ? 's' : ''} de la gráfica ya ${vivos > 1 ? 'fueron probados' : 'fue probado'}, así que no vale${vivos > 1 ? 'n' : ''}.` } : { en: '', es: '' }) : { en: '', es: '' };
    return { estado: 'sin', marcas, en: `No open gap near price on ${a.coin} right now.${ctx.en} The signal goes out the moment a displacement candle leaves a new one.`, es: `No hay ningún hueco abierto cerca del precio en ${a.coin} ahora mismo.${ctx.es} La señal sale en cuanto una vela de desplazamiento deje uno nuevo.` };
  }
  const velas = atr > 0 ? (v.dist * c) / atr : 0, min = velas * ms / 60000;
  const pct = (v.dist * 100).toFixed(2) + ' %';
  const eta = v.dist <= 0.0005 ? { en: 'at the level now, waiting for the candle to close', es: 'en el nivel ahora, esperando el cierre de la vela' } : { en: `about ${minTxt(min, false)} away at today's average pace`, es: `a unos ${minTxt(min, true)} al ritmo medio de hoy` };
  const zona = v.hasta != null ? ` (${fmtP(Math.min(v.nivel, v.hasta))} to ${fmtP(Math.max(v.nivel, v.hasta))})` : '';
  const zonaEs = v.hasta != null ? ` (${fmtP(Math.min(v.nivel, v.hasta))} a ${fmtP(Math.max(v.nivel, v.hasta))})` : '';
  const Q = {
    fvg: [`Open ${v.lado === 'Long' ? 'bullish' : 'bearish'} gap${zona}: price is ${pct} away, ${eta.en}. Not published as a signal yet: the gap is too tight for a valid stop or its side already has three live ideas.`, `Hueco ${v.lado === 'Long' ? 'alcista' : 'bajista'}${zonaEs} abierto: el precio está a ${pct}, ${eta.es}. Todavía no está publicado como señal: el hueco es demasiado estrecho para un stop válido o su lado ya tiene tres ideas vivas.`],
    sweep: [`Stops sit ${v.lado === 'Long' ? 'under' : 'over'} ${fmtP(v.nivel)} (60 candle ${v.lado === 'Long' ? 'low' : 'high'}): price is ${pct} away, ${eta.en}. A wick through it that closes back triggers.`, `Los stops están ${v.lado === 'Long' ? 'bajo' : 'sobre'} ${fmtP(v.nivel)} (${v.lado === 'Long' ? 'mínimo' : 'máximo'} de 60 velas): el precio está a ${pct}, ${eta.es}. Dispara una mecha que lo atraviese y cierre de vuelta.`],
    squeeze: [`Band width at ${Math.round((v.ratio || 1) * 100)} % of its 60 candle minimum${(v.ratio || 1) <= 1.05 ? ' (compressed)' : ''}: a close ${v.lado === 'Long' ? 'above' : 'below'} ${fmtP(v.nivel)} with volume triggers (${v.lado === 'Long' ? 'above' : 'below'} the 200 EMA, the only side he trades), ${pct} away, ${eta.en}.`, `Anchura de bandas al ${Math.round((v.ratio || 1) * 100)} % de su mínimo de 60 velas${(v.ratio || 1) <= 1.05 ? ' (comprimida)' : ''}: dispara un cierre ${v.lado === 'Long' ? 'sobre' : 'bajo'} ${fmtP(v.nivel)} con volumen (${v.lado === 'Long' ? 'sobre' : 'bajo'} la EMA 200, el único lado que opera), a ${pct}, ${eta.es}.`],
    vwapr: [`Price is ${v.lado === 'Long' ? 'below' : 'above'} the daily VWAP (${fmtP(v.nivel)}) by ${pct}, ${eta.en}. A close back ${v.lado === 'Long' ? 'above' : 'below'} it with the averages aligned triggers.`, `El precio está ${v.lado === 'Long' ? 'bajo' : 'sobre'} el VWAP diario (${fmtP(v.nivel)}) a ${pct}, ${eta.es}. Dispara un cierre de vuelta ${v.lado === 'Long' ? 'encima' : 'debajo'} con las medias a favor.`],
    ob: [`Watching a ${v.lado === 'Long' ? 'bullish' : 'bearish'} order block${zona}, untouched: price is ${pct} away, ${eta.en}. The first touch that closes back out triggers.`, `Vigilando un order block ${v.lado === 'Long' ? 'alcista' : 'bajista'}${zonaEs}, intacto: el precio está a ${pct}, ${eta.es}. Dispara el primer toque que cierre de vuelta fuera.`],
    pullback: [`Trend aligned ${v.lado === 'Long' ? 'up' : 'down'} (20, 50 and 200 stacked): the ${v.lado} entry waits at the 20 EMA (${fmtP(v.nivel)}), ${pct} away, ${eta.en}. It buys the pullback into the trend; stop 2x ATR, target 1:2.`, `Tendencia alineada ${v.lado === 'Long' ? 'al alza' : 'a la baja'} (20, 50 y 200 apiladas): la entrada ${v.lado} espera en la EMA 20 (${fmtP(v.nivel)}), a ${pct}, ${eta.es}. Compra el retroceso a favor de la tendencia; stop 2x ATR, objetivo 1:2.`],
    strend: [`S-Trend is in a ${v.lado === 'Long' ? 'LONG' : 'SHORT'} cycle on ${a.coin}: the yellow line (SuperTrend, trend and stop) sits at ${fmtP(v.nivel)}, ${pct} ${v.lado === 'Long' ? 'below' : 'above'} price. The ${v.lado} holds while price stays on this side of the line; a 45-minute close across it flips the cycle and opens a fresh signal the other way. Added entries come on pullbacks to the reaction line while the trend holds.`, `S-Trend está en un ciclo ${v.lado === 'Long' ? 'LONG' : 'SHORT'} en ${a.coin}: la línea amarilla (SuperTrend, tendencia y stop) está en ${fmtP(v.nivel)}, a ${pct} ${v.lado === 'Long' ? 'por debajo' : 'por encima'} del precio. El ${v.lado} se mantiene mientras el precio siga de este lado de la línea; un cierre de 45 minutos al otro lado gira el ciclo y abre una señal nueva al contrario. Las entradas añadidas llegan en los retrocesos a la línea de reacción mientras la tendencia aguante.`]
  }[a.setup];
  // Plan provisional que publicaria el analista si el setup se completa: entrada en el nivel vigilado, stop segun su regla.
  const AIRE = { fvg: (v) => (v.hasta != null ? v.hasta : v.nivel) + (v.lado === 'Long' ? -SETUPS.fvg.cfg.aire : SETUPS.fvg.cfg.aire) * atr, ob: (v) => (v.hasta != null ? v.hasta : v.nivel) + (v.lado === 'Long' ? -0.4 : 0.4) * atr, sweep: (v) => v.nivel + (v.lado === 'Long' ? -0.4 : 0.4) * atr, vwapr: (v) => v.nivel + (v.lado === 'Long' ? -2 : 2) * atr, squeeze: (v) => v.nivel + (v.lado === 'Long' ? -0.8 : 0.8) * atr };
  const sl = AIRE[a.setup] ? AIRE[a.setup](v) : null; const riesgo = sl != null ? Math.abs(v.nivel - sl) : 0;
  const plan = sl != null && riesgo > 0 ? { e: v.nivel, sl, tp: v.lado === 'Long' ? v.nivel + RRB * riesgo : v.nivel - RRB * riesgo, lado: v.lado, t: k[i][0], zona: v.hasta != null ? { lo: Math.min(v.nivel, v.hasta), hi: Math.max(v.nivel, v.hasta) } : null, provisional: true, marcas: marcasDe(a.setup, k, p, i, v, v.lado, ms, a), tDesde: k[Math.max(0, v.j != null ? v.j - 1 : i - 20)][0] } : null;
  return { estado: 'vigila', lado: v.lado, nivel: v.nivel, dist: v.dist, min, plan, marcas: plan ? null : marcasDe(a.setup, k, p, i, v, v.lado, ms, a), en: Q[0], es: Q[1] };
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
/* Marca de la linea de tendencia de una señal Breakout: una serie (polilinea) del ancla al punto de ruptura. */
function marcasBreakout(s, k) {
  const r = s.ref; if (!r || r.a == null || !k[r.a]) return undefined;
  const long = s.lado === 'Long';
  const va = long ? r.ha : r.la, vb = long ? r.hb : r.lb;
  if (va == null || vb == null || r.b === r.a) return undefined;
  const m = (vb - va) / (r.b - r.a);
  // se dibuja hasta xr (la vela donde se apoya el stop) si existe, si no hasta la vela de la señal
  const x2 = (r.xr != null && k[r.xr]) ? r.xr : ((s.i != null && k[s.i]) ? s.i : r.b);
  const pts = [[k[r.a][0], va], [k[x2][0], va + m * (x2 - r.a)]];
  return [
    { tipo: 'serie', color: 'rgba(0,170,210,.95)', ancho: 1.6, pts },
    { tipo: 'leyenda', color: '0,170,210', alfa: 0.9, texto: { en: 'Trendline', es: 'Línea de tendencia' } },
  ];
}

export async function cargarAnalistas() {
  return Promise.all(ANALISTAS.map(async (a) => {
    const S = SETUPS[a.setup], P = PARAMS[S.iv], ms = MS[S.iv];
    const desde = Math.max(INICIO, Date.now() - P.dias * 86400000);
    const desdePrevias = Math.max(INICIO - DIAS_PREVIOS * 86400000, Date.now() - P.dias * 86400000);
    try {
      // Velas extra para calentar los indicadores. The Verdict: las mismas 3000 velas que carga su seccion (EMA 200 convergida).
      const calienta = S.motor === 'verdict' ? 3000 : (S.calienta || P.calienta);
      const k = await klinesDesde(a.sym, S.iv, Math.min(desdePrevias, Date.now()) - calienta * ms);
      const sim = simular(k, a.setup, { params: { inicio: INICIO } }); const p = sim.prep;
      const simB = (S.iv === '5m') ? simular(k, 'breakout', { params: { inicio: INICIO } }) : { señales: [], prep: null }; const pB = simB.prep;   // Breakout GLOBAL solo en 5m (su calibracion es de 5m); los de 15m no lo corren sobre sus velas
      const tag = (arr, su) => arr.map((s) => (s.setup ? s : Object.assign(s, { setup: su })));
      const precioAhora = k.length ? k[k.length - 1][4] : null;
      const conTexto = (s) => {
        const o = { ...s, ...textos(s, k, s.setup === 'breakout' ? pB : p, a.coin, s.setup), rrb: '1:' + (s.rrbNum || RRB), coin: a.coin, analista: a.id, iv: S.iv, lev: levDe(s, S.iv), marcas: s.setup === 'breakout' ? marcasBreakout(s, k) : undefined };
        // (c) Accionabilidad: en una señal viva del S-Trend, cuanto ha corrido el precio DESDE la entrada a favor de la
        // operacion. <=2% -> todavia se puede tomar cerca de la entrada; >2% -> ya corrio, mejor esperar un retroceso o el proximo giro.
        if (s.setup === 'strend' && (s.estado === 'active' || s.estado === 'pending') && precioAhora && s.e) {
          const corrido = (s.lado === 'Long' ? (precioAhora - s.e) / s.e : (s.e - precioAhora) / s.e) * 100;
          o.entrada = corrido <= 2 ? { tomable: true } : { tomable: false, corrido: +corrido.toFixed(1) };
        }
        return o;
      };
      const crudas = [...tag(sim.señales, a.setup), ...tag(simB.señales, 'breakout')];
      // Direccion actual del SuperTrend (ultima vela de 45m). Una senal VIVA (activa o pendiente) del S-Trend en
      // direccion contraria a la tendencia actual es una sobra de un ciclo anterior que no se cerro al girar: no se
      // muestra en vivo. No toca las cerradas (won/lost) ni el backtest; es solo un filtro de visualizacion.
      const stNow = (S.motor === 'strend' && p && p.st && p.st.up && p.st.dn) ? p.st : null;
      const dirNow = stNow ? (stNow.up[stNow.up.length - 1] != null ? 'Long' : (stNow.dn[stNow.dn.length - 1] != null ? 'Short' : null)) : null;
      const señales = crudas.filter((s) => s.t >= desde).sort((x, y) => x.t - y.t).map(conTexto)
        .filter((s) => !(dirNow && s.setup === 'strend' && (s.estado === 'active' || s.estado === 'pending') && s.lado !== dirNow));
      // (c) Aviso de reemplazo: la operacion madre activa abrio cuando la anterior (del lado opuesto) cerro en el giro.
      const madreActiva = señales.find((s) => s.setup === 'strend' && s.estado === 'active' && s.ref && s.ref.madre);
      if (madreActiva) { const previa = [...señales].reverse().find((s) => s.setup === 'strend' && (s.estado === 'won' || s.estado === 'lost') && s.ref && s.ref.madre && s.lado !== madreActiva.lado && s.t < madreActiva.t); if (previa) madreActiva.reemplaza = { lado: previa.lado }; }
      const previas = DIAS_PREVIOS > 0 ? crudas.filter((s) => s.t < desde && s.t >= desdePrevias && (s.estado === 'won' || s.estado === 'lost')).sort((x, y) => x.t - y.t).slice(-12).map((s) => ({ ...conTexto(s), previa: true })) : [];
      const won = señales.filter((s) => s.estado === 'won').length, lost = señales.filter((s) => s.estado === 'lost').length;
      const sem = Date.now() - 7 * 86400000;
      const rSemana = señales.filter((s) => s.t >= sem).reduce((acc, s) => acc + (s.estado === 'won' ? RRB : s.estado === 'lost' ? -1 : 0), 0);
      const { saldo0, saldo } = saldos(a.id, señales);
      const pnlSemana = señales.filter((s) => (s.tFin || s.t) >= sem).reduce((acc, s) => acc + (s.pnl || 0), 0);
      const hoy0 = Math.floor(Date.now() / 86400000) * 86400000; const pnlHoy = señales.filter((s) => (s.tFin || s.t) >= hoy0).reduce((acc, s) => acc + (s.pnl || 0), 0);
      const ultimo = k.length ? k[k.length - 1][4] : null;
      const puntuadas = won + lost;
      const mira = vigilancia(a, S, k, p, señales.filter((s) => s.setup === a.setup));
      if (mira) mira.velas = k.slice(a.setup === 'verdict' ? -3000 : -260);   // para la grafica de Ver analisis, sin segunda descarga (The Verdict: con calentamiento de la media 200)
      if (PRUEBAS) return { ...a, iv: S.iv, estrategia: a.estrategia || S.nombre, señales: señales.map((x) => ({ ...x, pnl: 0 })), previas, won: 0, lost: 0, puntuadas: 0, mira, hit: null, rSemana: 0, saldo0, saldo: saldo0, pnlSemana: 0, pnlHoy: 0, ultimo, velas: k.length, pruebas: true };
      return { ...a, iv: S.iv, estrategia: a.estrategia || S.nombre, señales, previas, won, lost, puntuadas, mira, hit: puntuadas >= MIN_MUESTRA ? Math.round(100 * won / puntuadas) : null, rSemana, saldo0, saldo, pnlSemana: +pnlSemana.toFixed(2), pnlHoy: +pnlHoy.toFixed(2), ultimo, velas: k.length };
    } catch (e) { console.warn('[analistas]', a.id, e); return { ...a, iv: S.iv, estrategia: a.estrategia || S.nombre, señales: [], previas: [], won: 0, lost: 0, puntuadas: 0, hit: null, rSemana: 0, saldo0: CAPITAL[a.id] || 3280, saldo: CAPITAL[a.id] || 3280, pnlSemana: 0, pnlHoy: 0, ultimo: null, velas: 0, error: String(e && e.message || e) }; }
  }));
}
