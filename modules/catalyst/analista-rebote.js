/* analista-rebote.js — Analista ESPECIALIZADO de la estrategia "Rebote en punto medio" (Bounce, 3 y 4).
 *
 * Un analista por estrategia. Jesus NO repite la checklist: LEE el estado del motor (estrategia-rebote.js)
 * y dice, SIN rodeos, que esta pasando y que hacer AHORA: el nivel exacto (MM20 diaria), a que distancia
 * esta el precio, el disparador concreto y donde se entra. Nada de "ten paciencia" a secas: cada mensaje
 * da informacion que cambia la decision (el nivel, el %, la vela que falta).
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

  switch (R.fase) {
    case 'confirmada':
      return {
        escena: 'entra', prox: 1, lado: R.lado, entrada: R.entrada,   // lado/entrada -> la marca de entrada del grafico

        titulo: dos(`Enter ${ladoC} now`, `Entra ${ladoC} ahora`),
        txt: dos(`Done. Daily ${fondoEN}, price tagged the midpoint ${ma} and respected it, and the hour just closed a ${velaEN} candle back ${ladoDe} it with 15m already turning. This is the entry the strategy waits for.`,
               `Hecho. Diario ${fondoES}, el precio tocó el punto medio ${ma} y lo respetó, y la hora acaba de cerrar una vela ${velaES} de vuelta ${ladoDeES} con el 15m ya girando. Esta es la entrada que la estrategia espera.`),
        hacer: dos(`Take ${ladoC}. It is marked on the chart. Invalidation is ${ma}: a close back through it and you are out.`,
                 `Toma ${ladoC}. Está marcada en la gráfica. Tu invalidación es ${ma}: un cierre de vuelta a través de él y te sales.`)
      };
    case 'rebote':
      return {
        escena: 'listo', prox: 0.82,
        titulo: dos('Bounce underway on 15m', 'El rebote ya arranca en 15m'),
        txt: dos(`Price respected the daily MA20 at ${ma} and the 15m is already bouncing ${fondoEN}. Only the hour trigger is missing.`,
               `El precio respetó la MM20 diaria en ${ma} y el 15m ya rebota en sentido ${fondoES}. Solo falta el disparador de la hora.`),
        hacer: dos(`Move to the hour. Your entry is the moment a ${velaEN} candle closes ${ladoDe} ${ma}. That close is the trigger, not a second before.`,
                 `Pásate a la hora. Tu entrada es el momento en que una vela ${velaES} cierre ${ladoDeES} de ${ma}. Ese cierre es el disparador, ni un segundo antes.`)
      };
    case 'toque':
      return {
        escena: 'cerca', prox: 0.62,
        titulo: dos(`Midpoint ${ma} tagged and holding`, `Punto medio ${ma} tocado y aguantando`),
        txt: dos(`Price reached the daily MA20 at ${ma} and is respecting it: no close through it. This is exactly the rebound level of the strategy.`,
               `El precio llegó a la MM20 diaria en ${ma} y lo está respetando: ningún cierre a través. Este es exactamente el nivel de rebote de la estrategia.`),
        hacer: dos(`Go to 15m now and wait for the bounce to START. Your entry will be the next ${velaEN} hour candle closing ${ladoDe} ${ma}. Do not jump in early.`,
                 `Ve a 15m ahora y espera a que el rebote ARRANQUE. Tu entrada será la próxima vela ${velaES} de la hora que cierre ${ladoDeES} de ${ma}. No te adelantes.`)
      };
    case 'vigilar':
      if (R.sinHora) return {
        escena: 'vigilar', prox: 0.45,
        titulo: dos('At the midpoint, but the hour did not correct first', 'En el punto medio, pero la hora no corrigió antes'),
        txt: dos(`Price is at the daily MA20 (${ma}), but the hour is not ${up ? 'bearish' : 'bullish'} into it. The strategy needs the hour ${corrEN} INTO the midpoint first; without that, this touch does not count.`,
               `El precio está en la MM20 diaria (${ma}), pero la hora no viene ${up ? 'bajista' : 'alcista'} hacia él. La estrategia exige que la hora llegue ${corrES} HASTA el punto medio primero; sin eso, este toque no cuenta.`),
        hacer: dos(`Do not enter. Wait for the hour to correct down to ${ma}; only then is the bounce valid.`,
                 `No entres. Espera a que la hora corrija hasta ${ma}; solo entonces el rebote es válido.`)
      };
      return {
        escena: 'vigilar', prox: 0.42,
        titulo: dos(`Closing in on the midpoint ${ma}`, `Acercándose al punto medio ${ma}`),
        txt: dos(`Daily is ${fondoEN} and the hour is ${corrEN} into the daily MA20 at ${ma}. Price ${px} is ${distPct} away. The trade exists ONLY at ${ma}.`,
               `Diario ${fondoES} y la hora viene ${corrES} hacia la MM20 diaria en ${ma}. El precio ${px} está a ${distPct}. El trade existe SOLO en ${ma}.`),
        hacer: dos(`Set your alert at ${ma}. The play is a bounce OFF it, never a break through it. No entry until it tags and respects.`,
                 `Pon tu alerta en ${ma}. La jugada es el rebote EN él, nunca una ruptura. No hay entrada hasta que lo toque y lo respete.`)
      };
    case 'roto':
      return {
        escena: 'invalida', prox: 0,
        titulo: dos(`Midpoint ${ma} gave way`, `El punto medio ${ma} cedió`),
        txt: dos(`Price closed through the daily MA20 at ${ma} instead of respecting it. The level did not hold, so this bounce is off. No trade here.`,
               `El precio cerró a través de la MM20 diaria en ${ma} en vez de respetarlo. El nivel no aguantó, así que este rebote queda anulado. Aquí no hay trade.`),
        hacer: dos(`Stand aside. The next setup is the daily trend intact and price coming back to ${ma} to try again.`,
                 `Quédate fuera. El próximo setup es la tendencia diaria intacta y el precio volviendo a ${ma} para intentarlo otra vez.`)
      };
    case 'lejos':
      return {
        escena: 'lejos', prox: 0.2,
        titulo: dos(`Daily ${fondoEN} — ${ladoC} setup forming`, `Diario ${fondoES} — setup de ${ladoC} formándose`),
        txt: dos(`The background is right: daily is ${fondoEN}, this is a valid ${ladoC} setup. But price ${px} is still ${distPct} from the daily MA20 at ${ma}, so there is no bounce to trade yet.`,
               `El fondo es correcto: diario ${fondoES}, este es un setup de ${ladoC} válido. Pero el precio ${px} está todavía a ${distPct} de la MM20 diaria en ${ma}, así que aún no hay rebote que operar.`),
        hacer: dos(`The only entry is at ${ma}. Put your alert there; without price at the midpoint there is no trade.`,
                 `La única entrada es en ${ma}. Pon tu alerta ahí; sin el precio en el punto medio no hay trade.`)
      };
    default:   // 'leyendo'
      return {
        escena: 'lejos', prox: 0.1,
        titulo: dos('No bounce setup right now', 'Sin setup de rebote ahora'),
        txt: dos(`The daily is ${dirDiaEN}, so there is no scenario. This strategy needs a clearly trending daily plus a pullback to the daily MA20 to even start.`,
               `El diario está ${dirDiaES}, así que no hay escenario. Esta estrategia necesita un diario claramente en tendencia más una corrección hasta la MM20 diaria para siquiera empezar.`),
        hacer: dos(`Nothing to trade until the daily picks a clear trend and price returns to its midpoint.`,
                 `Nada que operar hasta que el diario tome una tendencia clara y el precio vuelva a su punto medio.`)
      };
  }
}
