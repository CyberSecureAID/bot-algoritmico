/* estrategia1-cripto.js — Analista 1 (Jesús) para CRIPTO / FOREX / ORO.
 *
 * Mismo analista "Jesús" a la vista, pero MÓDULO aparte del motor de acciones
 * (estrategia1.js): así se trabaja cada uno sin cruzar cables. Este motor NO toca
 * nada del de acciones; solo se usa cuando el activo es cripto/forex/oro y está
 * seleccionada la Estrategia 1.
 *
 * REGLA de la Estrategia 1 en cripto (definida por el colega, SIMPLE, sin refinar):
 *   LONG  = precio POR ENCIMA de la línea de tendencia (alcista) + ruptura de la
 *           MM20 (amarilla central de Bollinger) AL ALZA + vela VERDE de confirmación.
 *           La ENTRADA es la primera vela verde al romper la MM20; "la próxima vela
 *           verde que salga", no 10 velas después.
 *   SHORT = espejo: precio POR DEBAJO de la tendencial (bajista) + ruptura MM20 a la
 *           BAJA + vela ROJA.
 *   Recencia: ruptura en la vela actual/última -> entrada ÓPTIMA ("entra ya"); hace
 *   2-3 velas -> TARDÍA (se puede, arriesgando menos). Más de 4 -> ya no es fresca.
 *   SL: al otro lado de la MM20. TP: relación riesgo-beneficio 1:2 (o 1:1).
 *
 * TODO en % y en cruces, NUNCA en umbrales de precio fijos: funciona igual con BTC
 * a 60000 que con DOGE a 0.06. A diferencia de las acciones (estrategia de pago, no se
 * revela), en cripto el colega SÍ quiere que el analista explique MM20, SL y TP.
 */

export const S1C = { lado: null, nivel: null, entrada: null, hace: 0, calidad: null, tf: null, sl: null, tp: null, dist: 0, linea: null };

function reset() { S1C.lado = null; S1C.nivel = null; S1C.entrada = null; S1C.hace = 0; S1C.calidad = null; S1C.sl = null; S1C.tp = null; S1C.dist = 0; S1C.linea = null; S1C._pendiente = null; }

/* Línea de tendencia tipo SOPORTE/RESISTENCIA (no regresión por el medio): la que el precio
   "pisa" por debajo (soporte, para long) o "techa" por arriba (resistencia, para short).
   Se traza entre el mínimo (o máximo) de la primera mitad de la ventana y el de la segunda:
   así queda pegada a los extremos y el precio se mantiene por encima (o por debajo) de ella.
   `lado`:'low' soporte por mínimos · 'high' resistencia por máximos. Independiente de escala. */
function tendencia(velas, win, lado) {
  const n = velas.length, ini = Math.max(0, n - win), mid = Math.floor((ini + n) / 2);
  if (n - ini < 8 || mid <= ini || mid >= n) return null;
  const low = lado === 'low';
  const pick = (a, b) => { let bi = a, bv = low ? velas[a].low : velas[a].high; for (let i = a; i < b; i++) { const v = low ? velas[i].low : velas[i].high; if (low ? v < bv : v > bv) { bv = v; bi = i; } } return { i: bi, v: bv }; };
  const p1 = pick(ini, mid), p2 = pick(mid, n);
  if (p2.i === p1.i) return null;
  const m = (p2.v - p1.v) / (p2.i - p1.i);
  return { m, p1i: p1.i, p1v: p1.v, valEn: (i) => p1.v + m * (i - p1.i) };
}

/* Evalúa el estado actual. Llena S1C. `ma20` es el array crudo alineado por índice
   (ma20[i].value = MM20 en la vela i), tal como lo pasa Catalyst (S._r20). */
export function s1cEvaluar(velas, ma20, tf) {
  reset(); S1C.tf = tf;
  if (!velas || velas.length < 30 || !ma20) return;
  const n = velas.length, last = velas[n - 1];
  const m20 = (i) => (ma20[i] && ma20[i].value);
  const mLast = m20(n - 1); if (mLast == null || !(last.close > 0)) return;

  // ── TENDENCIA por PENDIENTE de la MM20 con ZONA MUERTA ──────────────────────────────
  // La dirección la manda la MM20 (suave), no dos líneas sueltas: en lateral NO hay tendencia
  // y por tanto NO hay señal, así se evitan las incongruencias (long y short en velas seguidas).
  // Up y Down son EXCLUYENTES: la media no puede subir y bajar a la vez.
  const K = 6, mThen = m20(n - 1 - K);
  const maSlope = (mThen && mThen > 0) ? (mLast - mThen) / mThen : 0;   // cuánto se movió la MM20 en K velas
  const DB = dbTf(tf);
  const trendUp = maSlope > DB, trendDn = maSlope < -DB;

  // Línea de tendencia (soporte por mínimos para long / resistencia por máximos para short): sirve
  // para "precio por encima/por debajo de la línea" y para DIBUJARLA. No decide la dirección (eso es la MM20).
  const sup = tendencia(velas, 24, 'low'), res = tendencia(velas, 24, 'high');
  if (trendUp) S1C.linea = sup ? { m: sup.m, p1i: sup.p1i, p1v: sup.p1v, lado: 'low' } : null;
  else if (trendDn) S1C.linea = res ? { m: res.m, p1i: res.p1i, p1v: res.p1v, lado: 'high' } : null;
  const aboveLine = !sup || last.close > sup.valEn(n - 1);    // por ENCIMA de la línea de soporte
  const belowLine = !res || last.close < res.valEn(n - 1);    // por DEBAJO de la línea de resistencia
  if (!trendUp && !trendDn) return;                           // lateral: nada que señalar (ni long ni short)

  // Ruptura de la MM20 (cruce de cierre abajo->arriba / arriba->abajo) en la ventana reciente.
  const R = 6, W = Math.max(1, n - 1 - R);
  let crossUp = -1, crossDn = -1;
  for (let i = n - 1; i >= W; i--) {
    const mi = m20(i), mp = m20(i - 1); if (mi == null || mp == null) continue;
    if (crossUp < 0 && velas[i - 1].close <= mp && velas[i].close > mi) crossUp = i;
    if (crossDn < 0 && velas[i - 1].close >= mp && velas[i].close < mi) crossDn = i;
  }
  const verde = (c) => c.close >= c.open, roja = (c) => c.close < c.open;

  // LONG: MM20 subiendo + precio sobre la MM20 y sobre la línea + ruptura reciente + la VELA ACTUAL es verde.
  if (trendUp && last.close > mLast && aboveLine && crossUp >= 0 && verde(last)) {
    const hace = (n - 1) - crossUp;
    if (hace <= 5) {
      S1C.lado = 'call'; S1C.hace = hace; S1C.calidad = hace <= 2 ? 'optima' : 'tardia';
      S1C.nivel = mLast; S1C.entrada = { price: last.close, time: last.time };
      S1C.dist = (last.close - mLast) / mLast;                 // % por encima de la MM20
      S1C.sl = mLast * (1 - slDist(tf));                        // SL por debajo de la MM20
      const riesgo = last.close - S1C.sl; S1C.tp = last.close + 2 * riesgo;   // R:R 1:2
    }
    return;
  }
  // SHORT: espejo.
  if (trendDn && last.close < mLast && belowLine && crossDn >= 0 && roja(last)) {
    const hace = (n - 1) - crossDn;
    if (hace <= 5) {
      S1C.lado = 'put'; S1C.hace = hace; S1C.calidad = hace <= 2 ? 'optima' : 'tardia';
      S1C.nivel = mLast; S1C.entrada = { price: last.close, time: last.time };
      S1C.dist = (mLast - last.close) / mLast;
      S1C.sl = mLast * (1 + slDist(tf));                        // SL por encima de la MM20
      const riesgo = S1C.sl - last.close; S1C.tp = last.close - 2 * riesgo;
    }
    return;
  }
  // Se está formando (hay ruptura y contexto, pero la vela actual aún no confirma el color).
  if (trendUp && aboveLine && crossUp >= 0) S1C._pendiente = 'long';
  else if (trendDn && belowLine && crossDn >= 0) S1C._pendiente = 'short';
}
/* Zona muerta de la pendiente de la MM20 (sobre K velas): por debajo se considera LATERAL y no hay señal.
   TFs bajas (más ruido por vela) un poco más holgadas en proporción. */
function dbTf(tf) {
  switch (tf) {
    case '1m': case '3m': case '5m': return 0.0008;
    case '15m': case '30m': return 0.0011;
    case '1h': case '2h': return 0.0014;
    default: return 0.0018;   // 4h, 6h, 12h, 1D, 1W
  }
}

/* Distancia típica del SL respecto a la MM20, por temporalidad (el colega citó ~2.5% en 15m).
   Es un colchón adicional por DEBAJO/ENCIMA de la MM20; TFs más altas, un poco más. */
function slDist(tf) {
  switch (tf) {
    case '1m': case '3m': case '5m': return 0.012;
    case '15m': return 0.025;        // el colega: ~2.5% en 15m, siempre bajo la MM20
    case '30m': return 0.03;
    case '1h': case '2h': return 0.04;
    case '4h': case '6h': return 0.06;
    default: return 0.08;            // 12h, 1D, 1W
  }
}

const P = (x) => (x == null ? '' : '$' + Number(x).toLocaleString('en-US', { minimumFractionDigits: dec(x), maximumFractionDigits: dec(x) }));
function dec(x) { const a = Math.abs(x); return a >= 1 ? 2 : a >= 0.1 ? 4 : a >= 0.01 ? 5 : a >= 0.0001 ? 6 : 8; }

/* Mensaje del analista, mismo contrato que s1Mensaje:
   { escena, prox, lado, nivel, entrada, titulo:{en,es}, txt:{en,es}, hacer:{en,es} } */
export function s1cMensaje(sym) {
  const tfD = (S1C.tf || '15m').toUpperCase();
  // Hay entrada válida
  if (S1C.lado) {
    const long = S1C.lado === 'call', pos = long ? 'LONG' : 'SHORT';
    const px = S1C.entrada ? S1C.entrada.price : null;
    const sl = P(S1C.sl), tp = P(S1C.tp), lado = long ? 'long' : 'short';
    const brkEn = long ? 'broke above' : 'broke below', brkEs = long ? 'rompió por encima de' : 'rompió por debajo de';
    if (S1C.calidad === 'optima') {
      return {
        escena: 'entra', prox: 1, lado: S1C.lado, nivel: S1C.nivel, entrada: S1C.entrada,
        titulo: { en: `This is the moment · ${pos}`, es: `Este es el momento · ${pos}` },
        txt: {
          en: `${sym} ${brkEn} the 20 MA on the ${tfD} timeframe with a ${long ? 'green' : 'red'} candle, above the trend line. This is your ${pos}, take it now near ${P(px)}. Stop loss ${long ? 'below' : 'above'} the 20 MA around ${sl}; take profit around ${tp} (1:2).`,
          es: `${sym} ${brkEs} la media 20 en la temporalidad de ${tfD} con una vela ${long ? 'verde' : 'roja'}, por ${long ? 'encima' : 'debajo'} de la línea de tendencia. Este es tu ${pos}, tómalo ya cerca de ${P(px)}. Stop loss ${long ? 'bajo' : 'sobre'} la media 20 en ${sl}; toma ganancia en ${tp} (1:2).`
        },
        hacer: { en: `Take the ${pos} now.`, es: `Toma el ${pos} ahora.` }
      };
    }
    // Tardía (rompió hace 2-3 velas): se puede entrar, pero arriesgando menos
    return {
      escena: 'entra', prox: .85, lado: S1C.lado, nivel: S1C.nivel, entrada: S1C.entrada,
      titulo: { en: `Valid but late · ${pos}`, es: `Válido pero tardío · ${pos}` },
      txt: {
        en: `${sym} already ${brkEn} the 20 MA ${S1C.hace} candles ago on ${tfD} and is still ${long ? 'above' : 'below'} the trend line. You can still take the ${pos}, but it is not the optimal entry: risk a bit less. Stop loss ${long ? 'below' : 'above'} the 20 MA around ${sl}; take profit around ${tp} (1:2).`,
        es: `${sym} ya ${brkEs} la media 20 hace ${S1C.hace} velas en ${tfD} y sigue por ${long ? 'encima' : 'debajo'} de la línea de tendencia. Todavía puedes tomar el ${pos}, pero no es la entrada óptima: arriesga un poco menos. Stop loss ${long ? 'bajo' : 'sobre'} la media 20 en ${sl}; toma ganancia en ${tp} (1:2).`
      },
      hacer: { en: `You can enter, risk less.`, es: `Puedes entrar, arriesga menos.` }
    };
  }
  // Se está formando (hay ruptura y contexto, falta la vela de color)
  if (S1C._pendiente) {
    const long = S1C._pendiente === 'long';
    return {
      escena: 'cerca', prox: .55, lado: long ? 'call' : 'put', nivel: S1C.nivel, entrada: null,
      titulo: { en: 'Setting up', es: 'Se está armando' },
      txt: {
        en: `${sym} is ${long ? 'above' : 'below'} the trend line and testing the 20 MA on ${tfD}. Wait for the ${long ? 'green' : 'red'} confirmation candle; that next candle is the ${long ? 'long' : 'short'}.`,
        es: `${sym} está por ${long ? 'encima' : 'debajo'} de la línea de tendencia y probando la media 20 en ${tfD}. Espera la vela de confirmación ${long ? 'verde' : 'roja'}; esa próxima vela es el ${long ? 'long' : 'short'}.`
      },
      hacer: { en: `Wait for the ${long ? 'green' : 'red'} candle.`, es: `Espera la vela ${long ? 'verde' : 'roja'}.` }
    };
  }
  // Sin escenario
  return {
    escena: 'vigilar', prox: .15, lado: 'call', nivel: null, entrada: null,
    titulo: { en: 'No clean setup', es: 'Sin escenario claro' },
    txt: {
      en: `${sym} is not giving a clean Strategy 1 setup on ${tfD} right now: I need a clear trend line and a break of the 20 MA with a matching candle. Nothing to do yet.`,
      es: `${sym} no está dando un escenario limpio de Estrategia 1 en ${tfD} ahora mismo: necesito una línea de tendencia clara y una ruptura de la media 20 con vela del mismo color. Nada que hacer todavía.`
    },
    hacer: { en: 'Wait. Stay out.', es: 'Espera. Quédate fuera.' }
  };
}

/* Clave de de-duplicación del feed (como la de acciones): cambia cuando cambia el estado. */
export function s1cKey() {
  return 'cripto:' + (S1C.lado || S1C._pendiente || 'none') + ':' + S1C.calidad + ':' + (S1C.entrada ? S1C.entrada.time : 0);
}
