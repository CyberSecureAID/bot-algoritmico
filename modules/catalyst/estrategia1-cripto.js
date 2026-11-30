/* estrategia1-cripto.js — VOZ del analista 1 (Jesús) para CRIPTO / FOREX / ORO.
 *
 * NO calcula ninguna línea: la detección de cripto vive en su módulo propio (linea-cripto.js)
 * y el dibujo/animación/edición en el motor compartido (estrategia1.js). Este módulo solo adapta
 * la VOZ: lee el estado del motor (S1) y habla como un analista REAL, en términos de cripto
 * (LONG / SHORT, media 20, SL, TP).
 *
 * BIDIRECCIONAL: el motor detecta el giro AL ALZA (LONG) y el giro A LA BAJA (SHORT). La voz
 * habla en el sentido correcto según S1.nuevo ('alcista' -> long; 'bajista' -> short).
 *
 * REGLAS DE LA VOZ: DECIDIDO siempre (entra / prepárate / espera / fuera) con su razón, sin
 * "dame un momento" ni info ambigua, y sin revelar la secuencia interna de la estrategia.
 * Reacciona a lo que el usuario hace con la línea (si la mueve, lo reconoce y la relee).
 */

import { S1 } from './estrategia1.js?v=29';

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

/* Lectura de ESTRUCTURA: para NO dejar al cliente en el aire cuando no hay linea limpia. Mira los
   pivotes recientes y dice que hace el precio AHORA (minimos/maximos, compresion/rango/tendencia,
   posicion respecto a la media 20 y al rango). Solo describe lo que ve, sin inventar un setup. */
function leerEstructura(velas, ma20) {
  const n = velas ? velas.length : 0; if (n < 30) return null;
  const R = 3, W = Math.min(70, n), s0 = n - W, lows = [], highs = [];
  for (let i = s0 + R; i < n - R; i++) {
    let lo = true, hi = true;
    for (let k = i - R; k <= i + R; k++) { if (k === i) continue; if (velas[k].low < velas[i].low) lo = false; if (velas[k].high > velas[i].high) hi = false; }
    if (lo) lows.push(velas[i].low); if (hi) highs.push(velas[i].high);
  }
  const tramo = (a) => a.length >= 2 ? (a[a.length - 1] - a[0]) / (Math.abs(a[0]) || 1) : 0;
  const TH = 0.0015, tLow = tramo(lows), tHigh = tramo(highs);
  const subLow = tLow > TH, bajaLow = tLow < -TH, subHigh = tHigh > TH, bajaHigh = tHigh < -TH;
  let tipo;
  if (subLow && subHigh) tipo = 'subida'; else if (bajaLow && bajaHigh) tipo = 'bajada';
  else if (subLow && bajaHigh) tipo = 'compresion'; else if (bajaLow && subHigh) tipo = 'expansion';
  else tipo = 'rango';
  const px = velas[n - 1].close, mLast = (ma20 && ma20[n - 1] && ma20[n - 1].value) || null;
  const relMa = mLast ? ((px - mLast) / mLast) * 100 : null;
  let hi = -Infinity, lo = Infinity; for (let i = s0; i < n; i++) { if (velas[i].high > hi) hi = velas[i].high; if (velas[i].low < lo) lo = velas[i].low; }
  const rPos = (hi > lo) ? (px - lo) / (hi - lo) : 0.5, zona = rPos > 0.66 ? 'alta' : rPos < 0.34 ? 'baja' : 'media';
  return { tipo, relMa, zona };
}

/* Frase bilingue de la estructura (sin guiones largos): que hace el precio + un plan 1:2 segun el caso. */
function fraseEstructura(e, sym, tfD) {
  if (!e) return null;
  const maEn = e.relMa == null ? '' : ` Price sits ${Math.abs(e.relMa).toFixed(2)}% ${e.relMa >= 0 ? 'above' : 'below'} the 20 MA`;
  const maEs = e.relMa == null ? '' : ` El precio va ${Math.abs(e.relMa).toFixed(2)}% ${e.relMa >= 0 ? 'por encima' : 'por debajo'} de la media 20`;
  const zEn = e.zona === 'alta' ? ', near the top of the recent range' : e.zona === 'baja' ? ', near the bottom of the recent range' : ', in the middle of the recent range';
  const zEs = e.zona === 'alta' ? ', cerca del techo del rango reciente' : e.zona === 'baja' ? ', cerca del piso del rango reciente' : ', en el medio del rango reciente';
  const M = {
    subida: { en: `${sym} is trending up on ${tfD}: higher highs and higher lows.`, es: `${sym} viene subiendo en ${tfD}: máximos y mínimos más altos.`, pEn: `I would wait for a pullback into the 20 MA to join the move with a 1:2 risk, not chase it up here.`, pEs: `Yo esperaría un retroceso a la media 20 para sumarme con riesgo 1:2, no perseguirlo aquí arriba.` },
    bajada: { en: `${sym} is trending down on ${tfD}: lower highs and lower lows.`, es: `${sym} viene bajando en ${tfD}: máximos y mínimos más bajos.`, pEn: `I would wait for a bounce into the 20 MA for a short with a 1:2 risk, not sell into the hole.`, pEs: `Yo esperaría un rebote a la media 20 para un corto con riesgo 1:2, no vender en el hueco.` },
    compresion: { en: `${sym} is compressing on ${tfD}: higher lows but lower highs, buyers and sellers squeezing together.`, es: `${sym} está en compresión en ${tfD}: mínimos más altos pero máximos más bajos, compradores y vendedores se aprietan.`, pEn: `The clean move comes when one side gives way. I will call the side the moment it breaks; the break and its retest is the 1:2 entry.`, pEs: `El movimiento limpio llega cuando un lado cede. Te canto el lado en cuanto rompa; la ruptura y su retest es la entrada 1:2.` },
    expansion: { en: `${sym} is expanding on ${tfD}: wider swings, lower lows and higher highs. Choppy and risky.`, es: `${sym} está en expansión en ${tfD}: swings más amplios, mínimos más bajos y máximos más altos. Errático y arriesgado.`, pEn: `I would stay patient and let the range settle before risking a 1:2.`, pEs: `Yo tendría paciencia y dejaría que el rango se ordene antes de arriesgar un 1:2.` },
    rango: { en: `${sym} is ranging on ${tfD}: no clear direction, highs and lows roughly flat.`, es: `${sym} está en rango en ${tfD}: sin dirección clara, máximos y mínimos van parejos.`, pEn: `In a range the edges pay: I would watch the floor for a long or the ceiling for a short, 1:2, and skip the middle.`, pEs: `En rango pagan los bordes: yo vigilaría el piso para un largo o el techo para un corto, 1:2, y me saltaría el medio.` }
  }[e.tipo] || null;
  if (!M) return null;
  return { en: `${M.en}${maEn}${zEn}. ${M.pEn}`, es: `${M.es}${maEs}${zEs}. ${M.pEs}` };
}

/* Mensaje del analista cripto, mismo contrato que s1Mensaje del motor de acciones:
   { escena, prox, lado, nivel, entrada, titulo:{en,es}, txt:{en,es}, hacer:{en,es} }. */
export function s1cMensaje(sym, velas, ma20) {
  const baja = S1.nuevo === 'bajista';                       // giro a la baja -> SHORT
  const lado = baja ? 'put' : 'call';                        // pin: call=LONG, put=SHORT
  const POS = baja ? 'SHORT' : 'LONG';
  const giroEn = baja ? 'turn down' : 'turn up', giroEs = baja ? 'giro a la baja' : 'giro al alza';
  const slRefEn = baja ? 'above the 20 MA' : 'below the 20 MA', slRefEs = baja ? 'por encima de la media 20' : 'por debajo de la media 20';
  const tfD = (S1.tfLinea || '1h').toUpperCase();
  const manual = !!(S1.linea && S1.linea.manual);
  const n = velas ? velas.length : 0;
  const mLast = (ma20 && ma20[n - 1] && ma20[n - 1].value) || null;
  const px = (velas && n) ? velas[n - 1].close : null;
  const vi = manual ? ' I see you placed the line, I am reading it.' : '';
  const ve = manual ? ' Veo que acomodaste la línea, la estoy leyendo.' : '';

  // SL/TP segun el sentido: LONG -> SL bajo la media 20, TP arriba; SHORT -> SL sobre la media 20, TP abajo. 1:2.
  let sl = null, tp = null;
  if (mLast && px) {
    const d = slDist(S1.tfLinea || '1h');
    if (baja) { sl = mLast * (1 + d); const r = sl - px; tp = px - 2 * r; }
    else { sl = mLast * (1 - d); const r = px - sl; tp = px + 2 * r; }
  }
  const slT = P(sl), tpT = P(tp), pxT = P(px);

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
    case 'valida': {   // ENTRADA validada -> LONG o SHORT, decidido, con SL/TP. NO se detalla la mecánica.
      return {
        escena: 'entra', prox: 1, lado, nivel: mLast, entrada: (S1.entrada || null),
        titulo: { en: `This is the moment · ${POS}`, es: `Este es el momento · ${POS}` },
        txt: {
          en: `${sym}: the ${giroEn} is confirmed on ${tfD} (${recEn}).${vi} This is your entry: go ${POS} near ${pxT}. Stop ${slRefEn} at ${slT}; target ${tpT} (1:2). Conditions are met, do not overthink it.`,
          es: `${sym}: el ${giroEs} quedó confirmado en ${tfD} (${recEs}).${ve} Es tu entrada: ${POS} cerca de ${pxT}. Stop ${slRefEs} en ${slT}; objetivo ${tpT} (1:2). Las condiciones están, no lo pienses de más.`
        },
        hacer: { en: `Take the ${POS} now.`, es: `Entra ${POS} ahora.` }
      };
    }
    case 'confirmada': {
      return {
        escena: 'listo', prox: .8, lado, nivel: mLast, entrada: (S1.entrada || null),
        titulo: { en: `${tfD} ready · confirm on 15m`, es: `${tfD} listo · confirma en 15m` },
        txt: {
          en: `${sym}: the scenario on ${tfD} is complete (${recEn}) for a ${POS}.${vi} One step left: switch to 15m and check it holds. If it holds, that is your ${POS} near ${pxT}, stop ${slRefEn} (~${slT}), target ~${tpT} (1:2). You almost have it.`,
          es: `${sym}: el escenario en ${tfD} está completo (${recEs}) para un ${POS}.${ve} Falta un paso: cambia a 15m y comprueba que aguanta. Si aguanta, es tu ${POS} cerca de ${pxT}, stop ${slRefEs} (~${slT}), objetivo ~${tpT} (1:2). Ya casi lo tienes.`
        },
        hacer: { en: 'Switch to 15m now.', es: 'Cambia a 15m ahora.' }
      };
    }
    case 'rotura': {
      return {
        escena: 'cerca', prox: .55, lado, nivel: mLast, entrada: null,
        titulo: { en: `${tfD} · almost there`, es: `${tfD} · ya casi` },
        txt: {
          en: `${sym}: the ${giroEn} has started on ${tfD}.${vi} The final confirmation is missing: do NOT enter yet. The next confirmation candle is your ${POS}. Get ready, it is close.`,
          es: `${sym}: el ${giroEs} ya arrancó en ${tfD}.${ve} Falta la confirmación final: NO entres todavía. La próxima vela de confirmación es tu ${POS}. Prepárate, está cerca.`
        },
        hacer: { en: 'Get ready for the entry.', es: 'Prepárate para la entrada.' }
      };
    }
    case 'linea': {
      return {
        escena: 'vigilar', prox: .28, lado, nivel: mLast, entrada: null,
        titulo: { en: `${tfD} · ${POS} setup forming`, es: `${tfD} · setup ${POS} formándose` },
        txt: {
          en: `${sym}: a ${giroEn} is setting up on ${tfD} (a ${POS}), but it is NOT an entry yet.${vi} Stay out for now: I will tell you the exact level the moment it is ready. If the line does not match what you see, drag it and I will re-read it instantly.`,
          es: `${sym}: hay un ${giroEs} preparándose en ${tfD} (un ${POS}), pero AÚN no es entrada.${ve} Por ahora, fuera: te doy el nivel exacto en cuanto esté listo. Si la línea no cuadra con lo que ves, muévela y la releo al instante.`
        },
        hacer: { en: 'Wait for my signal (or fix the line).', es: 'Espera mi señal (o acomoda la línea).' }
      };
    }
    case 'noCorresponde': {
      return {
        escena: 'vigilar', prox: .5, lado, nivel: mLast, entrada: null,
        titulo: { en: '15m not aligned yet', es: '15m aún no acompaña' },
        txt: {
          en: `${sym}: the hour is ready, but 15m is not confirming the ${giroEn} yet.${vi} Do not force the entry: wait until 15m agrees. I will let you know.`,
          es: `${sym}: la hora está lista, pero 15m todavía no confirma el ${giroEs}.${ve} No fuerces la entrada: espera a que 15m acompañe. Yo te aviso.`
        },
        hacer: { en: 'Wait for 15m to confirm.', es: 'Espera la confirmación de 15m.' }
      };
    }
    case 'sinSetup': {
      const eF = fraseEstructura(leerEstructura(velas, ma20), sym, tfD);
      return {
        escena: 'vigilar', prox: .1, lado, nivel: mLast, entrada: null,
        titulo: { en: 'Reading the structure', es: 'Leyendo la estructura' },
        txt: eF ? {
          en: `${eF.en}${vi} This play catches the reversal, so draw the line on the move you are watching and I will read it instantly.`,
          es: `${eF.es}${ve} Esta jugada caza el giro, así que traza la línea sobre el movimiento que vigilas y la leo al instante.`
        } : {
          en: `${sym} has no clear trend on ${tfD} right now, so there is no clean entry.${vi} This play catches the reversal of a trend, up or down: I will tell you the moment one sets up and which side. Draw the line on the move you see and I will read it.`,
          es: `${sym} no trae una tendencia clara en ${tfD} ahora mismo, así que no hay entrada limpia.${ve} Esta jugada caza el giro de una tendencia, al alza o a la baja: te aviso en cuanto se arme una y de qué lado. Traza la línea sobre el movimiento que ves y la leo.`
        },
        hacer: { en: 'Watch the structure, draw the line.', es: 'Vigila la estructura, traza la línea.' }
      };
    }
    default: {  // 'leyendo' u otros: DECIDIDO, describe la estructura en vez de dejar al cliente en el aire
      const eF = fraseEstructura(leerEstructura(velas, ma20), sym, tfD);
      return {
        escena: 'vigilar', prox: .12, lado, nivel: mLast, entrada: null,
        titulo: { en: 'Reading the tape', es: 'Leyendo el precio' },
        txt: eF ? {
          en: `${eF.en}${vi} No clean entry yet, but that is what the tape is doing. The moment a setup forms I give you the exact level and side; draw or adjust the line to read a specific move.`,
          es: `${eF.es}${ve} Aún no hay entrada limpia, pero eso es lo que hace el precio. En cuanto se arme un escenario te doy el nivel exacto y el lado; traza o acomoda la línea para leer un movimiento concreto.`
        } : {
          en: `${sym} on ${tfD}: there is no entry worth taking right now.${vi} Do not go in blind: the moment a setup forms I will give you the exact level, the side (LONG or SHORT) and the stop. Want me to read a specific move? Draw or adjust the line.`,
          es: `${sym} en ${tfD}: ahora mismo no hay una entrada que valga la pena.${ve} No entres a ciegas: en cuanto se arme un escenario te doy el nivel exacto, el lado (LONG o SHORT) y el stop. ¿Quieres que lea un movimiento concreto? Traza o acomoda la línea.`
        },
        hacer: { en: 'Watch these levels with me.', es: 'Vigila estos niveles conmigo.' }
      };
    }
  }
}
