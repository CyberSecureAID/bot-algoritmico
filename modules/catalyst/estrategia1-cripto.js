/* estrategia1-cripto.js — VOZ del analista 1 (Jesús) para CRIPTO / FOREX / ORO.
 *
 * NO calcula ninguna línea: la detección de cripto vive en su módulo propio (linea-cripto.js)
 * y el dibujo/animación/edición en el motor compartido (estrategia1.js). Este módulo solo adapta
 * la VOZ: lee el estado del motor (S1) y habla como un analista REAL, en términos de cripto
 * (long/short, media 20, SL, TP).
 *
 * REGLAS DE LA VOZ (lo que pidió el usuario):
 *  - DECIDIDO siempre: cada mensaje da una postura clara — entra / prepárate / espera / fuera —
 *    con su razón. Nunca "dame un momento" ni información que da lo mismo tenerla o no.
 *  - Dice QUÉ hacer y SI falta algo, pero NO revela la estrategia interna (ni la secuencia de
 *    condiciones). Habla de comportamiento de mercado y de la entrada, no del procedimiento.
 *  - Reacciona a lo que el usuario hace con la línea (si la mueve, lo reconoce y la relee).
 */

import { S1 } from './estrategia1.js?v=27';

const dec = (x) => { const a = Math.abs(+x || 0); return a >= 1 ? 2 : a >= 0.1 ? 4 : a >= 0.01 ? 5 : a >= 0.0001 ? 6 : 8; };
const P = (x) => (x == null ? '' : '$' + Number(x).toLocaleString('en-US', { minimumFractionDigits: dec(x), maximumFractionDigits: dec(x) }));

/* Colchón del SL respecto a la media 20 por temporalidad (más holgado en marcos cortos). */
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
   { escena, prox, lado, nivel, entrada, titulo:{en,es}, txt:{en,es}, hacer:{en,es} }. */
export function s1cMensaje(sym, velas, ma20) {
  const tfD = (S1.tfLinea || '1h').toUpperCase();
  const manual = !!(S1.linea && S1.linea.manual);           // ¿el usuario movió/trazó la línea a mano?
  const n = velas ? velas.length : 0;
  const mLast = (ma20 && ma20[n - 1] && ma20[n - 1].value) || null;
  const px = (velas && n) ? velas[n - 1].close : null;
  // reactividad: si acaba de acomodar la línea, lo reconoce (frase corta que se antepone).
  const vi = manual ? ' I see you placed the line, I am reading it.' : '';
  const ve = manual ? ' Veo que acomodaste la línea, la estoy leyendo.' : '';

  // SL/TP para el long (giro al alza): SL bajo la media 20, objetivo 1:2.
  let sl = null, tp = null;
  if (mLast && px) { sl = mLast * (1 - slDist(S1.tfLinea || '1h')); const r = px - sl; tp = px + 2 * r; }
  const slT = P(sl), tpT = P(tp), pxT = P(px);

  // Recencia de la señal (sin detallar la mecánica): "ahora mismo" / "hace N velas".
  const hc = S1.confirm ? (S1.confirm.hace || 0) : 0, viva = S1.confirm && S1.confirm.live;
  const recEn = viva ? 'right now' : (hc <= 1 ? 'just now' : `${hc} candles ago`);
  const recEs = viva ? 'ahora mismo' : (hc <= 1 ? 'ahora mismo' : `hace ${hc} velas`);

  // Momentum a favor en otra temporalidad (NO es la entrada: el procedimiento corre en 1h).
  const F = S1._fuera;
  if (F && (F.roto || F.cruce >= 0)) {
    const alc = F.dir === 'alcista';
    return {
      escena: 'cerca', prox: .5, lado: alc ? 'call' : 'put', nivel: mLast, entrada: null,
      titulo: { en: `Momentum with the trend on ${tfD}`, es: `Momentum a favor en ${tfD}` },
      txt: {
        en: `On ${sym} the momentum on ${tfD} lines up with the move.${vi} Good sign, but this is NOT your entry yet: the precise signal is set on 1h. Go to 1h and I will give you the exact level.`,
        es: `En ${sym} el momentum en ${tfD} va a favor del movimiento.${ve} Buena señal, pero esto AÚN no es tu entrada: la señal precisa se arma en 1h. Ve a 1h y te doy el nivel exacto.`
      },
      hacer: { en: 'Go to 1h for the signal.', es: 'Ve a 1h para la señal.' }
    };
  }

  switch (S1.fase) {
    case 'valida': {   // ENTRADA validada -> LONG, decidido, con SL/TP. NO se detalla la mecánica.
      return {
        escena: 'entra', prox: 1, lado: 'call', nivel: mLast, entrada: (S1.entrada || null),
        titulo: { en: `This is the moment · LONG`, es: `Este es el momento · LONG` },
        txt: {
          en: `${sym}: the turn up is confirmed on ${tfD} (${recEn}).${vi} This is your entry — go LONG near ${pxT}. Stop under the 20 MA at ${slT}; target ${tpT} (1:2). Conditions are met, do not overthink it.`,
          es: `${sym}: el giro al alza quedó confirmado en ${tfD} (${recEs}).${ve} Es tu entrada: LONG cerca de ${pxT}. Stop bajo la media 20 en ${slT}; objetivo ${tpT} (1:2). Las condiciones están, no lo pienses de más.`
        },
        hacer: { en: 'Take the LONG now.', es: 'Entra LONG ahora.' }
      };
    }
    case 'confirmada': {   // listo en la TF de la dinámica; falta la confirmación final
      return {
        escena: 'listo', prox: .8, lado: 'call', nivel: mLast, entrada: (S1.entrada || null),
        titulo: { en: `${tfD} ready · confirm on 15m`, es: `${tfD} listo · confirma en 15m` },
        txt: {
          en: `${sym}: the scenario on ${tfD} is complete (${recEn}).${vi} One step left — switch to 15m and check it holds. If it holds, that is your LONG near ${pxT}, stop under the 20 MA (~${slT}), target ~${tpT} (1:2). You almost have it.`,
          es: `${sym}: el escenario en ${tfD} está completo (${recEs}).${ve} Falta un paso: cambia a 15m y comprueba que aguanta. Si aguanta, es tu LONG cerca de ${pxT}, stop bajo la media 20 (~${slT}), objetivo ~${tpT} (1:2). Ya casi lo tienes.`
        },
        hacer: { en: 'Switch to 15m now.', es: 'Cambia a 15m ahora.' }
      };
    }
    case 'rotura': {   // arrancó el giro; falta la confirmación final
      return {
        escena: 'cerca', prox: .55, lado: 'call', nivel: mLast, entrada: null,
        titulo: { en: `${tfD} · almost there`, es: `${tfD} · ya casi` },
        txt: {
          en: `${sym}: the turn up has started on ${tfD}.${vi} The final confirmation is missing — do NOT enter yet. The next green signal is your entry. Get ready, it is close.`,
          es: `${sym}: el giro al alza ya arrancó en ${tfD}.${ve} Falta la confirmación final: NO entres todavía. La próxima señal verde es tu entrada. Prepárate, está cerca.`
        },
        hacer: { en: 'Get ready for the entry.', es: 'Prepárate para la entrada.' }
      };
    }
    case 'linea': {   // setup en formación: todavía NO es entrada
      return {
        escena: 'vigilar', prox: .28, lado: 'call', nivel: mLast, entrada: null,
        titulo: { en: `${tfD} · setup forming`, es: `${tfD} · setup en formación` },
        txt: {
          en: `${sym}: a turn up is setting up on ${tfD}, but it is NOT an entry yet.${vi} Stay out for now — I will tell you the exact level the moment it is ready. If the line does not match what you see, drag it and I will re-read it instantly.`,
          es: `${sym}: hay un giro al alza preparándose en ${tfD}, pero AÚN no es entrada.${ve} Por ahora, fuera: te doy el nivel exacto en cuanto esté listo. Si la línea no cuadra con lo que ves, muévela y la releo al instante.`
        },
        hacer: { en: 'Wait for my signal (or fix the line).', es: 'Espera mi señal (o acomoda la línea).' }
      };
    }
    case 'noCorresponde': {
      return {
        escena: 'vigilar', prox: .5, lado: 'call', nivel: mLast, entrada: null,
        titulo: { en: '15m not aligned yet', es: '15m aún no acompaña' },
        txt: {
          en: `${sym}: the hour is ready, but 15m is not confirming yet.${vi} Do not force the entry — wait until 15m agrees. I will let you know.`,
          es: `${sym}: la hora está lista, pero 15m todavía no confirma.${ve} No fuerces la entrada: espera a que 15m acompañe. Yo te aviso.`
        },
        hacer: { en: 'Wait for 15m to confirm.', es: 'Espera la confirmación de 15m.' }
      };
    }
    case 'sinSetup': {   // precio ya en tendencia alcista: no hay giro desde abajo que cazar
      return {
        escena: 'vigilar', prox: .12, lado: 'call', nivel: mLast, entrada: null,
        titulo: { en: 'No entry here · already trending up', es: 'Sin entrada aquí · ya viene subiendo' },
        txt: {
          en: `${sym} is already trending up on ${tfD}, so there is no turn to catch from below.${vi} The only clean entry would be a pullback to the 20 MA that holds and bounces (LONG, stop just under it). If instead the trend is DOWN, chasing longs here is risky. Draw the line on the move you see and I will tell you exactly.`,
          es: `${sym} ya viene en tendencia alcista en ${tfD}, así que no hay giro desde abajo que cazar.${ve} La única entrada limpia sería un retroceso a la media 20 que la respete y rebote (LONG, stop justo debajo). Si en cambio la tendencia es BAJISTA, perseguir largos aquí es arriesgado. Traza la línea sobre el movimiento que ves y te digo exacto.`
        },
        hacer: { en: 'Wait for a pullback to the 20 MA.', es: 'Espera un retroceso a la media 20.' }
      };
    }
    default:   // 'leyendo' u otros: DECIDIDO, sin "dame un momento"
      return {
        escena: 'vigilar', prox: .12, lado: 'call', nivel: mLast, entrada: null,
        titulo: { en: 'No valid entry right now', es: 'Sin entrada válida ahora' },
        txt: {
          en: `${sym} on ${tfD}: there is no entry worth taking right now.${vi} Do not go in blind — the moment a setup forms I will give you the exact level and stop. Want me to read a specific move? Draw or adjust the line.`,
          es: `${sym} en ${tfD}: ahora mismo no hay una entrada que valga la pena.${ve} No entres a ciegas: en cuanto se arme un escenario te doy el nivel exacto y el stop. ¿Quieres que lea un movimiento concreto? Traza o acomoda la línea.`
        },
        hacer: { en: 'Stay out for now.', es: 'Mantente fuera por ahora.' }
      };
  }
}
