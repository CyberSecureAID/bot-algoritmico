/* estrategia1-cripto.js — VOZ del analista 1 (Jesús) para CRIPTO / FOREX / ORO.
 *
 * YA NO calcula ninguna línea ni detección propia: en cripto se usa EXACTAMENTE el mismo
 * motor de línea de tendencia de las acciones (estrategia1.js) — misma línea, misma
 * animación, misma edición en tiempo real (el usuario la mueve y se recalcula). Este módulo
 * solo adapta la VOZ: lee el estado del motor (S1) y habla en términos de cripto (long/short,
 * explicando la MM20, el SL y el TP), de forma DECIDIDA y reaccionando a lo que el usuario
 * hace con la línea. Nada de "no hay datos" por miedo a equivocarse: siempre dice algo útil.
 *
 * El motor (estrategia1.js) cachea un GIRO AL ALZA desde una tendencia BAJISTA: línea bajista
 * que el precio rompe hacia arriba + ruptura de la MM20 + vela de confirmación -> LONG.
 */

import { S1 } from './estrategia1.js?v=25';

const dec = (x) => { const a = Math.abs(+x || 0); return a >= 1 ? 2 : a >= 0.1 ? 4 : a >= 0.01 ? 5 : a >= 0.0001 ? 6 : 8; };
const P = (x) => (x == null ? '' : '$' + Number(x).toLocaleString('en-US', { minimumFractionDigits: dec(x), maximumFractionDigits: dec(x) }));

/* Colchón del SL respecto a la MM20 por temporalidad (el colega citó ~2.5% en 15m). */
function slDist(tf) {
  switch (tf) {
    case '1m': case '3m': case '5m': return 0.012;
    case '15m': return 0.025;
    case '30m': return 0.03;
    case '1h': case '2h': return 0.04;
    case '4h': case '6h': return 0.06;
    default: return 0.08;
  }
}

/* Mensaje del analista cripto, mismo contrato que s1Mensaje del motor de acciones:
   { escena, prox, lado, nivel, entrada, titulo:{en,es}, txt:{en,es}, hacer:{en,es} }.
   `velas` y `ma20` (crudo, alineado) sirven para el SL/TP. Lee S1 (estado del motor compartido). */
export function s1cMensaje(sym, velas, ma20) {
  const tfD = (S1.tfLinea || '1h').toUpperCase();
  const manual = !!(S1.linea && S1.linea.manual);           // ¿el usuario movió/trazó la línea a mano?
  const n = velas ? velas.length : 0;
  const mLast = (ma20 && ma20[n - 1] && ma20[n - 1].value) || null;
  const px = (velas && n) ? velas[n - 1].close : null;
  // reconocer que acabas de acomodar la línea (reactividad): se antepone una frase corta.
  const vi = manual ? ' I see you placed the trend line.' : '';
  const ve = manual ? ' Veo que acomodaste la línea de tendencia.' : '';

  // SL/TP para el long (la estrategia 1 es un giro AL ALZA): SL por debajo de la MM20, TP 1:2.
  let sl = null, tp = null;
  if (mLast && px) { sl = mLast * (1 - slDist(S1.tfLinea || '1h')); const r = px - sl; tp = px + 2 * r; }
  const slT = P(sl), tpT = P(tp), pxT = P(px);

  // Recencia de la confirmación (cuántas velas hace), igual que el motor de acciones.
  const hc = S1.confirm ? (S1.confirm.hace || 0) : 0, viva = S1.confirm && S1.confirm.live;
  const recEn = viva ? 'on the candle forming right now' : (hc <= 1 ? 'just now' : `${hc} candles ago`);
  const recEs = viva ? 'en la vela que se forma ahora mismo' : (hc <= 1 ? 'ahora mismo' : `hace ${hc} velas`);

  // Vigilancia fuera de la temporalidad de la dinámica (otra TF): ruptura de la MM20 ahí.
  const F = S1._fuera;
  if (F && (F.roto || F.cruce >= 0)) {
    const alc = F.dir === 'alcista';
    return {
      escena: 'cerca', prox: .55, lado: alc ? 'call' : 'put', nivel: mLast, entrada: null,
      titulo: { en: `20 MA broken on ${tfD}`, es: `Media 20 rota en ${tfD}` },
      txt: {
        en: `On ${sym} price is ${alc ? 'above' : 'below'} the 20 MA on ${tfD}, in line with the trend line.${vi} It lines up, but the full setup runs on 1h. Keep an eye on it.`,
        es: `En ${sym} el precio está ${alc ? 'por encima' : 'por debajo'} de la media 20 en ${tfD}, en línea con la línea de tendencia.${ve} Coincide, pero el procedimiento completo corre en 1h. Mantente atento.`
      },
      hacer: { en: 'Watch, or go to 1h.', es: 'Vigila, o ve a 1h.' }
    };
  }

  switch (S1.fase) {
    case 'valida': {   // ENTRADA validada -> LONG, decidido, con SL/TP
      return {
        escena: 'entra', prox: 1, lado: 'call', nivel: mLast, entrada: (S1.entrada || null),
        titulo: { en: `This is the moment · LONG`, es: `Este es el momento · LONG` },
        txt: {
          en: `${sym} completed the turn on ${tfD}: it broke the downtrend line, crossed the 20 MA and closed a bullish candle (${recEn}).${vi} This is your LONG, take it near ${pxT}. Stop loss below the 20 MA around ${slT}; take profit around ${tpT} (1:2).`,
          es: `${sym} completó el giro en ${tfD}: rompió la línea bajista, cruzó la media 20 y cerró vela alcista (${recEs}).${ve} Este es tu LONG, tómalo cerca de ${pxT}. Stop loss bajo la media 20 en ${slT}; toma ganancia en ${tpT} (1:2).`
        },
        hacer: { en: 'Take the LONG now.', es: 'Toma el LONG ahora.' }
      };
    }
    case 'confirmada': {   // 1h hecho, falta validar en 15m
      return {
        escena: 'listo', prox: .8, lado: 'call', nivel: mLast, entrada: (S1.entrada || null),
        titulo: { en: `${tfD} complete · confirm on 15m`, es: `${tfD} completa · confirma en 15m` },
        txt: {
          en: `On ${sym} the ${tfD} setup is complete (${recEn}): downtrend line broken, 20 MA crossed, bullish candle, just like you see on the chart.${vi} One step: switch to 15m and check it stays bullish. If it holds, LONG near ${pxT}, SL below the 20 MA ~${slT}, TP ~${tpT} (1:2).`,
          es: `En ${sym} el escenario en ${tfD} está completo (${recEs}): línea bajista rota, media 20 cruzada, vela alcista, tal como lo ves.${ve} Un paso: cambia a 15m y revisa que siga alcista. Si aguanta, LONG cerca de ${pxT}, SL bajo la media 20 ~${slT}, TP ~${tpT} (1:2).`
        },
        hacer: { en: 'Switch to 15m now.', es: 'Cambia a 15m ahora.' }
      };
    }
    case 'rotura': {   // rompió la línea, falta la MM20 + vela
      return {
        escena: 'cerca', prox: .5, lado: 'call', nivel: mLast, entrada: null,
        titulo: { en: `${tfD} · one step left`, es: `${tfD} · falta un paso` },
        txt: {
          en: `${sym} already broke the downtrend line on ${tfD}.${vi} One thing left: it has to break the 20 MA and close a green confirmation candle. The next green candle that does it is the LONG. Get ready.`,
          es: `${sym} ya rompió la línea bajista en ${tfD}.${ve} Falta una cosa: que rompa la media 20 y cierre una vela verde de confirmación. La próxima vela verde que lo haga es el LONG. Prepárate.`
        },
        hacer: { en: 'Get ready for the green candle.', es: 'Prepárate para la vela verde.' }
      };
    }
    case 'linea': {   // línea bajista armada, esperando ruptura
      return {
        escena: 'vigilar', prox: .28, lado: 'call', nivel: mLast, entrada: null,
        titulo: { en: `${tfD} · trend line set`, es: `${tfD} · línea trazada` },
        txt: {
          en: `On ${sym} there is a downtrend line set on ${tfD}.${vi} The play is a turn UP: wait for price to BREAK that line and then the 20 MA with a green candle. If the line does not fit what you see, drag it to the real downtrend and I will re-read it.`,
          es: `En ${sym} hay una línea bajista trazada en ${tfD}.${ve} La jugada es un giro AL ALZA: espera a que el precio ROMPA esa línea y luego la media 20 con una vela verde. Si la línea no cuadra con lo que ves, muévela a la bajada real y la vuelvo a leer.`
        },
        hacer: { en: 'Wait for the break (or fix the line).', es: 'Espera la ruptura (o acomoda la línea).' }
      };
    }
    case 'noCorresponde': {
      return {
        escena: 'vigilar', prox: .5, lado: 'call', nivel: mLast, entrada: null,
        titulo: { en: '15m does not line up yet', es: '15m no corresponde aún' },
        txt: {
          en: `On ${sym} the hour is done but 15m is not bullish yet.${vi} Do not force it: wait for 15m to agree before the LONG.`,
          es: `En ${sym} la hora está hecha pero 15m aún no se ve alcista.${ve} No lo fuerces: espera a que 15m coincida antes del LONG.`
        },
        hacer: { en: 'Wait for 15m to agree.', es: 'Espera a que 15m coincida.' }
      };
    }
    case 'sinSetup': {   // precio en tendencia alcista: no hay giro-al-alza que cazar. DECIDIDO y útil.
      return {
        escena: 'vigilar', prox: .12, lado: 'call', nivel: mLast, entrada: null,
        titulo: { en: 'Uptrend here · the play is a pullback', es: 'Alcista aquí · la jugada es un retroceso' },
        txt: {
          en: `${sym} is already trending up on ${tfD}, so there is no turn to catch from below.${vi} Here the only clean entry is a pullback to the 20 MA that holds and bounces (LONG, SL just under the 20 MA). If instead the trend is DOWN, a bounce into the 20 MA is where it tends to get rejected, and chasing longs is risky. Draw the trend line on the move you see and I will tell you exactly.`,
          es: `${sym} ya viene en tendencia alcista en ${tfD}, así que no hay giro que cazar desde abajo.${ve} Aquí la única entrada limpia es un retroceso a la media 20 que la respete y rebote (LONG, SL justo bajo la media 20). Si en cambio la tendencia es BAJISTA, un rebote hasta la media 20 es donde suele rechazar, y perseguir largos es arriesgado. Traza la línea de tendencia sobre el movimiento que ves y te digo exacto.`
        },
        hacer: { en: 'Draw the line on the real trend.', es: 'Traza la línea sobre la tendencia real.' }
      };
    }
    default:   // 'leyendo' u otros
      return {
        escena: 'vigilar', prox: .15, lado: 'call', nivel: mLast, entrada: null,
        titulo: { en: 'Reading the tape', es: 'Leyendo el precio' },
        txt: {
          en: `Give me a moment to read ${sym} on the ${tfD} timeframe.${vi} Draw or adjust the trend line and I will read the setup around it.`,
          es: `Dame un momento para leer ${sym} en la temporalidad de ${tfD}.${ve} Traza o acomoda la línea de tendencia y leo el escenario a partir de ella.`
        },
        hacer: { en: 'Hold on.', es: 'Espera.' }
      };
  }
}
