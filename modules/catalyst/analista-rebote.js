/* analista-rebote.js — Analista ESPECIALIZADO de la estrategia "Rebote en punto medio" (Bounce, 3 y 4).
 *
 * Un analista por estrategia. Jesus NO repite la checklist: LEE el estado del motor (estrategia-rebote.js)
 * y dice, SIN rodeos, que esta pasando y QUE HACER AHORA. Regla de oro: NUNCA dice "no hay nada / no hay
 * entrada". SIEMPRE senala DONDE esta la entrada = la LINEA CENTRAL de Bollinger (la MM20), que es una
 * linea que se MUEVE con el precio, nunca un precio fijo. Si cita un numero es el valor ACTUAL de esa
 * linea, no un precio al que "hay que volver".
 *
 * Devuelve la MISMA forma que el resto de analistas de Catalyst:
 *   { escena, titulo:{en,es}, txt:{en,es}, hacer:{en,es}, prox }   (+ lado/entrada en 'confirmada')
 * escena mapea a las etiquetas del panel (lejos/vigilar/cerca/listo/entra/invalida).
 */

const dos = (en, es) => ({ en, es });
function fmt(p) {
  if (p == null || !isFinite(p)) return '—';
  const a = Math.abs(p);
  return p.toLocaleString('en-US', { maximumFractionDigits: a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 5 : 7 });
}

/* R = estado del motor rebote; cripto solo cambia el matiz de la voz (mismo procedimiento). */
export function mensajeRebote(R, cripto) {
  if (!R) return null;
  const up = R.lado === 'call';
  const lado = up ? 'CALL' : 'PUT';
  const ladoC = cripto ? (up ? 'LONG' : 'SHORT') : lado;
  const fondoEN = up ? 'bullish' : 'bearish', fondoES = up ? 'alcista' : 'bajista';
  const corrEN = up ? 'pulling back' : 'rallying', corrES = up ? 'corrigiendo a la baja' : 'subiendo';
  const ladoDe = up ? 'above' : 'below', ladoDeES = up ? 'por encima' : 'por debajo';
  const velaEN = up ? 'bullish' : 'bearish', velaES = up ? 'alcista' : 'bajista';
  const ma = fmt(R.maDia), px = fmt(R.precio);
  const distPct = R.dist != null ? (Math.abs(R.dist) * 100).toFixed(2) + '%' : '—';
  const dirDiaES = R.dirDia === 'alcista' ? 'alcista' : R.dirDia === 'bajista' ? 'bajista' : 'sin tendencia clara';
  const dirDiaEN = R.dirDia === 'alcista' ? 'bullish' : R.dirDia === 'bajista' ? 'bearish' : 'not clearly trending';
  // La ENTRADA siempre es la LINEA CENTRAL de Bollinger (la MM20): una linea que se MUEVE, no un precio fijo.
  const lineaEN = 'the central Bollinger line (daily MA20)';
  const lineaES = 'la línea central de Bollinger (la MM20 diaria)';
  const maPartEN = R.maDia != null ? `, now at ${ma}` : '';
  const maPartES = R.maDia != null ? `, ahora en ${ma}` : '';

  switch (R.fase) {
    case 'confirmada':
      return {
        escena: 'entra', prox: 1, lado: R.lado, entrada: R.entrada,   // lado/entrada -> la marca de entrada del grafico

        titulo: dos(`Enter ${ladoC} now`, `Entra ${ladoC} ahora`),
        txt: dos(`Done. Daily ${fondoEN}, price tagged ${lineaEN} at ${ma} and respected it, and the hour just closed a ${velaEN} confirmation candle back ${ladoDe} it with the 15m already turning. This is the entry the strategy waits for.`,
               `Hecho. Diario ${fondoES}, el precio tocó ${lineaES} en ${ma} y la respetó, y la hora acaba de cerrar una vela de confirmación ${velaES} de vuelta ${ladoDeES} con el 15m ya girando. Esta es la entrada que la estrategia espera.`),
        hacer: dos(`Every condition is met — this setup is 100% in. Take ${ladoC} now; it is marked on the chart. Invalidation: a close back through ${lineaEN}.`,
                 `Todas las condiciones están cumplidas: el setup está al 100%. Toma ${ladoC} ahora; está marcada en la gráfica. Invalidación: un cierre de vuelta a través de ${lineaES}.`)
      };
    case 'rebote':
      return {
        escena: 'listo', prox: 0.82,
        titulo: dos('Bounce underway on 15m', 'El rebote ya arranca en 15m'),
        txt: dos(`Price respected ${lineaEN} at ${ma} and the 15m is already bouncing ${fondoEN}. Only the hour's confirmation candle is missing.`,
               `El precio respetó ${lineaES} en ${ma} y el 15m ya rebota en sentido ${fondoES}. Solo falta la vela de confirmación de la hora.`),
        hacer: dos(`Move to the hour. Your entry is the moment a ${velaEN} candle closes back ${ladoDe} ${lineaEN}. That close is the trigger, not a second before.`,
                 `Pásate a la hora. Tu entrada es el momento en que una vela ${velaES} cierre de vuelta ${ladoDeES} de ${lineaES}. Ese cierre es el disparador, ni un segundo antes.`)
      };
    case 'toque':
      return {
        escena: 'cerca', prox: 0.62,
        titulo: dos(`Midpoint ${ma} tagged and holding`, `Punto medio ${ma} tocado y aguantando`),
        txt: dos(`Price reached ${lineaEN} at ${ma} and is respecting it: no close through it. This is exactly the rebound level of the strategy.`,
               `El precio llegó a ${lineaES} en ${ma} y la está respetando: ningún cierre a través. Este es exactamente el nivel de rebote de la estrategia.`),
        hacer: dos(`Go to 15m now and wait for the bounce to START. Your entry is the next ${velaEN} hour candle that closes ${ladoDe} the line. Do not jump in early.`,
                 `Ve a 15m ahora y espera a que el rebote ARRANQUE. Tu entrada es la próxima vela ${velaES} de la hora que cierre ${ladoDeES} de la línea. No te adelantes.`)
      };
    case 'vigilar':
      if (R.sinHora) return {
        escena: 'vigilar', prox: 0.45,
        titulo: dos('At the midpoint, but the hour has not corrected', 'En el punto medio, pero la hora no corrigió'),
        txt: dos(`Price is on ${lineaEN} (${ma}), but the hour is not ${up ? 'bearish' : 'bullish'} into it yet. The strategy needs the hour ${corrEN} INTO the line first, or this touch does not count.`,
               `El precio está en ${lineaES} (${ma}), pero la hora aún no viene ${up ? 'bajista' : 'alcista'} hacia ella. La estrategia exige que la hora llegue ${corrES} HASTA la línea primero, o este toque no cuenta.`),
        hacer: dos(`Hold. Your entry is still ${lineaEN}; wait for the hour to correct into it, then for the bounce to start.`,
                 `Aguanta. Tu entrada sigue siendo ${lineaES}; espera a que la hora corrija hacia ella y luego a que arranque el rebote.`)
      };
      return {
        escena: 'vigilar', prox: 0.42,
        titulo: dos(`Closing in on the midpoint ${ma}`, `Acercándose al punto medio ${ma}`),
        txt: dos(`Daily is ${fondoEN} and the hour is ${corrEN} into ${lineaEN}, now at ${ma}. Price ${px} is ${distPct} away. The trade is at the line.`,
               `Diario ${fondoES} y la hora viene ${corrES} hacia ${lineaES}, ahora en ${ma}. El precio ${px} está a ${distPct}. El trade está en la línea.`),
        hacer: dos(`Your entry is ${lineaEN}. Set your alert there: the play is a bounce OFF it, never a break through it.`,
                 `Tu entrada es ${lineaES}. Pon tu alerta ahí: la jugada es el rebote EN ella, nunca una ruptura a través.`)
      };
    case 'roto':
      return {
        escena: 'invalida', prox: 0,
        titulo: dos('Midpoint gave way', 'El punto medio cedió'),
        txt: dos(`Price closed through ${lineaEN} instead of respecting it, so this bounce is off: you do not enter a broken level.`,
               `El precio cerró a través de ${lineaES} en vez de respetarla, así que este rebote queda anulado: no se entra en un nivel roto.`),
        hacer: dos(`Stand aside. Your next entry is a fresh pullback to ${lineaEN}, wherever it sits by then (it moves with price), with the daily trend intact.`,
                 `Quédate fuera. Tu próxima entrada es una nueva corrección hasta ${lineaES}, donde quiera que esté entonces (se mueve con el precio), con la tendencia diaria intacta.`)
      };
    case 'lejos':
      return {
        escena: 'lejos', prox: 0.2,
        titulo: dos(`Daily ${fondoEN} — ${ladoC} setup forming`, `Diario ${fondoES} — setup de ${ladoC} formándose`),
        txt: dos(`The background is right: daily is ${fondoEN}, a valid ${ladoC} setup. Price ${px} is still ${distPct} from ${lineaEN} at ${ma}.`,
               `El fondo es correcto: diario ${fondoES}, un setup de ${ladoC} válido. El precio ${px} está todavía a ${distPct} de ${lineaES} en ${ma}.`),
        hacer: dos(`Your entry is ${lineaEN}. Put your alert there and wait for price to pull back to it; the line moves, so the alert follows it.`,
                 `Tu entrada es ${lineaES}. Pon tu alerta ahí y espera a que el precio corrija hasta ella; la línea se mueve, así que la alerta la sigue.`)
      };
    default:   // 'leyendo'
      return {
        escena: 'lejos', prox: 0.1,
        titulo: dos('Daily has no clear trend yet', 'El diario aún no tiene tendencia clara'),
        txt: dos(`Your entry is always ${lineaEN}${maPartEN}. The daily is ${dirDiaEN} right now, so the direction is not armed yet: a clearly trending daily decides CALL (up) or PUT (down).`,
               `Tu entrada es siempre ${lineaES}${maPartES}. El diario está ${dirDiaES} ahora, así que la dirección aún no está armada: un diario claramente en tendencia define si es CALL (al alza) o PUT (a la baja).`),
        hacer: dos(`Watch ${lineaEN} and let the daily pick a clear trend; your level is already there.`,
                 `Vigila ${lineaES} y deja que el diario tome una tendencia clara; tu nivel ya está ahí.`)
      };
  }
}
