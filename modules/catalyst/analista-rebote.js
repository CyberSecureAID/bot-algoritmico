/* analista-rebote.js — Analista ESPECIALIZADO de la estrategia "Rebote en punto medio" (3 y 4).
 *
 * Un analista por estrategia (lo pidio el usuario). Jesus NO repite la checklist: LEE el estado del
 * motor (estrategia-rebote.js) y dice que hacer AHORA en cada paso: vigilar la MM20 diaria, esperar
 * el toque, comprobar que la respeta, ir a 15m por el rebote, y la vela de confirmacion en hora.
 *
 * Devuelve la MISMA forma que el resto de analistas de Catalyst:
 *   { escena, titulo:{en,es}, txt:{en,es}, hacer:{en,es}, prox }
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
  const corrEN = up ? 'pulling back' : 'bouncing', corrES = up ? 'corrigiendo a la baja' : 'rebotando al alza';
  const ladoDe = up ? 'above' : 'below', ladoDeES = up ? 'por encima' : 'por debajo';
  const velaEN = up ? 'bullish' : 'bearish', velaES = up ? 'alcista' : 'bajista';
  const ma = fmt(R.maDia), px = fmt(R.precio);
  const distPct = R.dist != null ? (Math.abs(R.dist) * 100).toFixed(2) + '%' : '—';
  const dirDiaES = R.dirDia === 'alcista' ? 'alcista' : R.dirDia === 'bajista' ? 'bajista' : 'sin dirección clara';
  const dirDiaEN = R.dirDia === 'alcista' ? 'bullish' : R.dirDia === 'bajista' ? 'bearish' : 'not clearly trending';

  switch (R.fase) {
    case 'confirmada':
      return {
        escena: 'entra', prox: 1, lado: R.lado, entrada: R.entrada,   // lado/entrada -> la marca de entrada del grafico

        titulo: dos(`${ladoC} confirmed off the daily MA20`, `${ladoC} confirmado en la MM20 diaria`),
        txt: dos(`The daily is ${fondoEN}, price tagged the daily midpoint at ${ma} and respected it, and now a ${velaEN} confirmation candle on the hour closed back ${ladoDe} it with the 15m already turning. The rebound is on.`,
               `El diario es ${fondoES}, el precio tocó el punto medio diario en ${ma} y lo respetó, y ahora una vela de confirmación ${velaES} en la hora cerró de vuelta ${ladoDeES} con el 15m ya girando. El rebote está en marcha.`),
        hacer: dos(`Enter ${ladoC}. Your invalidation is the midpoint ${ma}: a close back through it kills the idea.`,
                 `Entra ${ladoC}. Tu invalidación es el punto medio ${ma}: un cierre de vuelta a través de él mata la idea.`)
      };
    case 'rebote':
      return {
        escena: 'listo', prox: 0.82,
        titulo: dos('Bounce starting on 15m', 'El rebote arranca en 15m'),
        txt: dos(`Price respected the daily MA20 at ${ma} and on 15m the bounce in the ${fondoEN} direction has begun. Almost there, but the hour has not confirmed yet.`,
               `El precio respetó la MM20 diaria en ${ma} y en 15m ya empezó el rebote en sentido ${fondoES}. Casi, pero la hora todavía no confirma.`),
        hacer: dos(`Switch to the hour and wait for a ${velaEN} confirmation candle closing ${ladoDe} ${ma}. That is the trigger for ${ladoC}.`,
                 `Pásate a la hora y espera una vela de confirmación ${velaES} que cierre ${ladoDeES} de ${ma}. Ese es el disparador del ${ladoC}.`)
      };
    case 'toque':
      return {
        escena: 'cerca', prox: 0.62,
        titulo: dos('Midpoint tagged and respected', 'Punto medio tocado y respetado'),
        txt: dos(`Price reached the daily MA20 at ${ma} and is respecting it (it has not closed through). This is the rebound reference the strategy waits for.`,
               `El precio llegó a la MM20 diaria en ${ma} y la está respetando (no ha cerrado a través). Esta es la referencia de rebote que la estrategia espera.`),
        hacer: dos(`Go to 15m and watch for the bounce to START before you act. Do not enter on the hour until 15m turns and the hour prints its ${velaEN} candle.`,
                 `Ve a 15m y vigila que el rebote EMPIECE antes de actuar. No entres en la hora hasta que 15m gire y la hora haga su vela ${velaES}.`)
      };
    case 'vigilar':
      if (R.sinHora) return {
        escena: 'vigilar', prox: 0.45,
        titulo: dos('At the midpoint, but the hour has not corrected', 'En el punto medio, pero la hora no ha corregido'),
        txt: dos(`Price is at the daily MA20 (${ma}), but the hour is not clearly ${up ? 'bearish' : 'bullish'} first. The procedure needs the hour to come ${corrEN} INTO the midpoint; without that correction the touch does not count.`,
               `El precio está en la MM20 diaria (${ma}), pero la hora no viene claramente ${up ? 'bajista' : 'alcista'} antes. El procedimiento exige que la hora llegue ${corrES} HASTA el punto medio; sin esa corrección el toque no cuenta.`),
        hacer: dos('Wait. Let the hour build the correction and come back to the level; then we look for the bounce.',
                 'Espera. Deja que la hora construya la corrección y vuelva al nivel; entonces buscamos el rebote.')
      };
      return {
        escena: 'vigilar', prox: 0.42,
        titulo: dos('Approaching the daily midpoint', 'Acercándose al punto medio diario'),
        txt: dos(`Daily is ${fondoEN} and the hour is ${corrEN} toward the daily MA20 at ${ma}. Price ${px} is ${distPct} away. The midpoint is the rebound level.`,
               `El diario es ${fondoES} y la hora viene ${corrES} hacia la MM20 diaria en ${ma}. El precio ${px} está a ${distPct}. El punto medio es el nivel de rebote.`),
        hacer: dos(`Wait for the touch at ${ma}. The play is a bounce OFF it, not a break through it. No trade until it tags and respects.`,
                 `Espera el toque en ${ma}. La jugada es un rebote EN él, no una ruptura. No hay trade hasta que lo toque y lo respete.`)
      };
    case 'roto':
      return {
        escena: 'invalida', prox: 0,
        titulo: dos('Midpoint gave way', 'El punto medio cedió'),
        txt: dos(`Price closed through the daily MA20 at ${ma} instead of respecting it. The midpoint did not hold, so this rebound setup is off.`,
               `El precio cerró a través de la MM20 diaria en ${ma} en vez de respetarla. El punto medio no aguantó, así que este rebote queda anulado.`),
        hacer: dos('Stand aside. Wait for a fresh setup: the daily trend intact and price coming back to the midpoint to try again.',
                 'Quédate fuera. Espera un setup nuevo: la tendencia diaria intacta y el precio volviendo al punto medio para intentarlo otra vez.')
      };
    case 'lejos':
      return {
        escena: 'lejos', prox: 0.2,
        titulo: dos(`Daily ${fondoEN}, waiting for the pullback`, `Diario ${fondoES}, esperando el ${up ? 'retroceso' : 'rebote'}`),
        txt: dos(`The background is right: daily is ${fondoEN}. But price ${px} is still ${distPct} from the daily MA20 at ${ma}. There is no rebound to trade yet.`,
               `El fondo está bien: el diario es ${fondoES}. Pero el precio ${px} está todavía a ${distPct} de la MM20 diaria en ${ma}. Aún no hay rebote que operar.`),
        hacer: dos(`Be patient. The trade only exists at the midpoint ${ma}; wait for the hour to carry price there.`,
                 `Paciencia. El trade solo existe en el punto medio ${ma}; espera a que la hora lleve el precio ahí.`)
      };
    default:   // 'leyendo'
      return {
        escena: 'lejos', prox: 0.1,
        titulo: dos('No rebote setup right now', 'Sin setup de rebote ahora'),
        txt: dos(`This strategy needs the daily clearly ${fondoEN} and the hour ${corrEN} into the daily MA20. Right now the daily is ${dirDiaEN}, so the scenario is not set.`,
               `Esta estrategia necesita el diario claramente ${fondoES} y la hora ${corrES} hacia la MM20 diaria. Ahora mismo el diario está ${dirDiaES}, así que el escenario no está.`),
        hacer: dos(`Nothing to do. Wait until the daily is clearly ${fondoEN} and price pulls back toward the daily midpoint.`,
                 `Nada que hacer. Espera a que el diario sea claramente ${fondoES} y el precio retroceda hacia el punto medio diario.`)
      };
  }
}
