/* analista-iman.js — Analista ESPECIALIZADO de "Efecto imán" (Overshoot / Oversell, tercera estrategia).
 *
 * Jesús LEE el motor (estrategia-iman.js) y dice, sin rodeos, qué pasa y qué hacer AHORA. Nunca dice
 * "no hay nada": siempre señala la entrada (el cruce del Worden tras la sobre-extensión) y el destino
 * del imán (la línea central de Bollinger = MM20), que es una línea que SE MUEVE, no un precio fijo.
 *
 * Devuelve la misma forma que el resto de analistas: { escena, titulo:{en,es}, txt, hacer, prox } (+ lado/entrada en 'confirmada').
 */
const dos = (en, es) => ({ en, es });
function fmt(p) {
  if (p == null || !isFinite(p)) return '—';
  const a = Math.abs(p);
  return p.toLocaleString('en-US', { maximumFractionDigits: a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 5 : 7 });
}

export function mensajeIman(I, cripto) {
  if (!I) return null;
  const up = I.lado === 'call';                 // reversión AL ALZA = CALL (oversell); a la baja = PUT (overshoot)
  const ladoC = cripto ? (up ? 'LONG' : 'SHORT') : (up ? 'CALL' : 'PUT');
  const fondoEN = up ? 'bearish' : 'bullish', fondoES = up ? 'bajista' : 'alcista';
  const saltoEN = up ? 'sell-off' : 'spike up', saltoES = up ? 'desplome' : 'salto al alza';
  const saltoDirEN = up ? 'down' : 'up', saltoDirES = up ? 'a la baja' : 'al alza';
  const bandaEN = up ? 'lower' : 'upper', bandaES = up ? 'inferior' : 'superior';
  const cruceEN = up ? 'up' : 'down', cruceES = up ? 'hacia arriba' : 'hacia abajo';
  const mm = fmt(I.mm20), px = fmt(I.precio);
  const distPct = I.dist != null ? (Math.abs(I.dist) * 100).toFixed(2) + '%' : '—';
  const lineaEN = 'the central Bollinger line (20 MA)';
  const lineaES = 'la línea central de Bollinger (la MM20)';
  const dirDiaES = I.dirDia === 'alcista' ? 'alcista' : I.dirDia === 'bajista' ? 'bajista' : 'sin tendencia clara';
  const dirDiaEN = I.dirDia === 'alcista' ? 'bullish' : I.dirDia === 'bajista' ? 'bearish' : 'not clearly trending';

  switch (I.fase) {
    case 'confirmada':
      return {
        escena: 'entra', prox: 1, lado: I.lado, entrada: I.entrada,
        titulo: dos(`Enter ${ladoC} now`, `Entra ${ladoC} ahora`),
        txt: dos(`The Worden %K just crossed its red line ${cruceEN}. Price overshot (${saltoEN}) ${distPct} past ${lineaEN} with a 15m candle fully outside the ${bandaEN} band; the magnet pulls it back. This is the entry.`,
               `El Worden %K acaba de cruzar su línea roja ${cruceES}. El precio se sobre-extendió (${saltoES}) ${distPct} más allá de ${lineaES} con una vela de 15m completa fuera de la banda ${bandaES}; el imán lo regresa. Esta es la entrada.`),
        hacer: dos(`Take ${ladoC}. It is marked on the chart. The target is ${lineaEN}; invalidation is price extending further ${saltoDirEN} instead of reverting.`,
                 `Toma ${ladoC}. Está marcada en la gráfica. El objetivo es ${lineaES}; tu invalidación es que el precio siga extendiéndose ${saltoDirES} en vez de regresar.`)
      };
    case 'estirado':
      return {
        escena: 'cerca', prox: 0.7,
        titulo: dos('Overshoot in place — waiting for the Worden', 'Sobre-extensión lista, esperando el Worden'),
        txt: dos(`Price is ${distPct} past ${lineaEN} with a 15m candle fully outside the ${bandaEN} Bollinger band. The setup is armed; the only trigger left is the Worden.`,
               `El precio está ${distPct} más allá de ${lineaES} con una vela de 15m completa fuera de la banda ${bandaES}. El setup está armado; solo falta el disparador: el Worden.`),
        hacer: dos(`Watch the Worden. Your entry is the moment %K crosses its red line ${cruceEN}: that is the ${ladoC}. Not before.`,
                 `Vigila el Worden. Tu entrada es el momento en que %K cruce su línea roja ${cruceES}: ese es el ${ladoC}. Ni un segundo antes.`)
      };
    case 'lejos':
      return {
        escena: 'lejos', prox: 0.25,
        titulo: dos(`Daily ${fondoEN} — ${ladoC} setup forming`, `Diario ${fondoES} — setup de ${ladoC} formándose`),
        txt: dos(`The background is right: daily is ${fondoEN}. Now wait for a strong ${saltoEN} that leaves a 15m candle completely outside the ${bandaEN} Bollinger band, far from ${lineaEN} (now at ${mm}).`,
               `El fondo es correcto: diario ${fondoES}. Ahora espera un ${saltoES} fuerte que deje una vela de 15m completamente fuera de la banda ${bandaES}, lejos de ${lineaES} (ahora en ${mm}).`),
        hacer: dos(`Your entry is the Worden cross right after that overshoot. Set your alert; nothing to take until the spike leaves a candle outside the band.`,
                 `Tu entrada es el cruce del Worden justo tras esa sobre-extensión. Pon tu alerta; no hay nada que tomar hasta que el salto deje una vela fuera de la banda.`)
      };
    default:   // 'leyendo'
      return {
        escena: 'lejos', prox: 0.1,
        titulo: dos('Daily has no clear trend yet', 'El diario aún no tiene tendencia clara'),
        txt: dos(`Your trade here is a fade back to ${lineaEN} after an overshoot. The daily is ${dirDiaEN}, so the direction is not armed: a clearly trending daily decides PUT (fade a spike up) or CALL (fade a sell-off).`,
               `Tu operación aquí es un fade de vuelta a ${lineaES} tras una sobre-extensión. El diario está ${dirDiaES}, así que la dirección no está armada: un diario claramente en tendencia define PUT (fade a un salto al alza) o CALL (fade a un desplome).`),
        hacer: dos(`Watch ${lineaEN} and let the daily pick a clear trend; your fade needs an overshoot to exist.`,
                 `Vigila ${lineaES} y deja que el diario tome una tendencia clara; tu fade necesita una sobre-extensión para existir.`)
      };
  }
}
