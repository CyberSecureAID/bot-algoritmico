/* analista-acciones.js — VOZ del analista 1 (Jesús) para ACCIONES (opciones). MODULO INDEPENDIENTE.
 *
 * Experto en acciones + estrategia 1 (Trend Shift), con su propio criterio. NO calcula ni dibuja la
 * linea: eso vive en el motor compartido (estrategia1.js). Este modulo solo adapta la VOZ: lee el
 * estado del motor (S1) y habla en terminos de OPCIONES para quien no es experto: CALL al alza (long),
 * PUT a la baja (short). Dice que hacer, cuantas condiciones faltan (sin nombrarlas) y en que punto
 * del procedimiento va.
 *
 * NUNCA deja al cliente en el aire: cuando no hay un setup limpio, describe la ESTRUCTURA del precio
 * (modulo estructura.js, el MISMO ojo que el analista cripto) con su plan 1:2, en vez de callar.
 */

import { S1 } from './estrategia1.js?v=44';
import { leerEstructura, fraseEstructura } from './estructura.js?v=1';

/* Coherente con lo que se ve. ACCIONES = opciones: CALL al alza (long), PUT a la baja (short).
   `baja` dirige el texto en espejo segun el sentido detectado. */
export function mensajeAcciones(sym, velas, ma20) {
  // Direccion del escenario: ya detectada (S1.nuevo) tras la rotura; antes (fase 'linea') aun no se fija,
  // asi que sale de la PENDIENTE de la linea igual que s1Evaluar (m>0 soporte alcista -> PUT; m<0 resistencia -> CALL),
  // para que el analista diga el lado correcto desde que se arma, sin caer siempre en "al alza".
  const baja = S1.nuevo ? (S1.nuevo === 'bajista') : !!(S1.linea && S1.linea.m > 0), lado = baja ? 'put' : 'call', pos = baja ? 'SHORT' : 'LONG', opt = baja ? 'PUT' : 'CALL';
  const dirEn = baja ? 'down' : 'up', dirEs = baja ? 'a la baja' : 'al alza';
  const glEn = baja ? 'it profits if the stock falls' : 'it profits if the stock rises';
  const glEs = baja ? 'gana si la acción baja' : 'gana si la acción sube';
  // Recencia (sin revelar nada): cuantas velas de 1h hace que se completo. "en vivo" / "ahora" / "hace N velas".
  const hc = S1.confirm ? (S1.confirm.hace || 0) : 0, viva = S1.confirm && S1.confirm.live;
  const recEn = viva ? 'on the candle forming right now' : (hc <= 1 ? 'just now' : `${hc} candles ago`);
  const recEs = viva ? 'en la vela que se forma ahora mismo' : (hc <= 1 ? 'ahora mismo' : `hace ${hc} velas`);
  // Temporalidad de la DINAMICA (1h por defecto; en "cualquier temporalidad" la que mira el usuario).
  const tfD = (S1.tfLinea || '1h').toUpperCase();
  const M = {
    leyendo:       { escena: 'vigilar', prox: .12, t: ['No valid entry now', 'Sin entrada válida ahora'], x: [`No entry worth taking on ${sym} (${tfD}) right now. The moment a setup forms I will give you the exact level and the side, CALL or PUT.`, `Ahora mismo no hay entrada que valga la pena en ${sym} (${tfD}). En cuanto se arme un escenario te doy el nivel exacto y el lado, CALL o PUT.`], d: ['Stay out for now.', 'Mantente fuera por ahora.'] },
    sinSetup:      { escena: 'vigilar', prox: .08, t: ['No trend to trade yet', 'Sin tendencia que operar aún'], x: [`${sym} has no clear trend here, so there is nothing to trade. This play catches the REVERSAL of a trend, up or down, so I will wait for one to set up and tell you the side.`, `${sym} no tiene una tendencia clara aquí, así que no hay nada que operar. Esta jugada caza el GIRO de una tendencia, al alza o a la baja, así que espero a que se forme una y te digo el lado.`], d: ['Wait for a trend to form.', 'Espera a que se forme una tendencia.'] },
    linea:         { escena: 'vigilar', prox: .25, t: [`${tfD} · ${dirEn} turn forming`, `${tfD} · giro ${dirEs} formándose`], x: [`A turn ${dirEn} is setting up on ${sym} (${tfD}), pointing to a ${opt}. Not an entry yet: a couple of conditions still have to land. I will tell you as each one does. ~25%.`, `Se está formando un giro ${dirEs} en ${sym} (${tfD}), apuntando a un ${opt}. Aún no es entrada: faltan un par de condiciones. Te aviso según caiga cada una. ~25%.`], d: ['Wait. Nothing to do yet.', 'Espera. Nada que hacer aún.'] },
    rotura:        { escena: 'cerca', prox: .5, t: [`${tfD} · 1 condition to go`, `${tfD} · falta 1 condición`], x: [`First trigger on ${sym} (${tfD}): the turn ${dirEn} is underway. One condition left; it is not an entry yet. Get ready for a ${opt}. ~50%.`, `Primer detonante en ${sym} (${tfD}): el giro ${dirEs} está en marcha. Falta una condición; aún no es entrada. Prepárate para un ${opt}. ~50%.`], d: ['Stay sharp. Do not act yet.', 'Atento. No actúes todavía.'] },
    confirmada:    { escena: 'listo', prox: .8,
      t: [viva ? `${tfD} set · forming right now` : (hc <= 1 ? `${tfD} set · last step on 15m` : `${tfD} set · ${hc} candles ago`),
          viva ? `${tfD} listo · se forma ahora` : (hc <= 1 ? `${tfD} listo · último paso en 15m` : `${tfD} listo · hace ${hc} velas`)],
      x: [`Everything on the ${tfD} timeframe is set on ${sym} (${recEn}) for a ${opt}, exactly as you see it. One step left: switch to 15m and validate it there. If it holds, that is your ${opt} (${pos}).`,
          `Todo en ${tfD} está listo en ${sym} (${recEs}) para un ${opt}, tal como lo ves. Falta un paso: cambia a 15m y valídalo allí. Si aguanta, es tu ${opt} (${pos}).`],
      d: ['Switch to 15m now.', 'Cambia a 15m ahora.'] },
    noCorresponde: { escena: 'vigilar', prox: .55, t: ['15m does not agree yet', '15m no corresponde aún'], x: [`The hour is done on ${sym}, but 15m does not agree with the ${dirEn} move yet. Do not force it; wait for 15m to confirm.`, `La hora está hecha en ${sym}, pero 15m aún no acompaña el movimiento ${dirEs}. No lo fuerces; espera a que 15m confirme.`], d: ['Wait for 15m to agree.', 'Espera a que 15m coincida.'] },
    valida:        { escena: 'entra', prox: 1, t: [`Validated · ${opt} ${pos}`, `Validado · ${opt} ${pos}`], x: [`This is it on ${sym}: every condition is met for a ${opt} (${pos}). Take the ${opt} now; ${glEn}.`, `Es el momento en ${sym}: todas las condiciones se cumplen para un ${opt} (${pos}). Toma el ${opt} ahora: ${glEs}.`], d: [`Take the ${opt} now.`, `Toma el ${opt} ahora.`] }
  };
  // ESTRUCTURA: cuando no hay setup (leyendo / sin tendencia), el analista describe lo que hace la
  // accion con su plan 1:2 (el mismo ojo que el de cripto), en vez de soltar un generico y callar.
  const eF = fraseEstructura(leerEstructura(velas, ma20), sym, tfD, 'acciones');
  const estruct = {
    escena: 'vigilar', prox: .12,
    t: ['Reading the structure', 'Leyendo la estructura'],
    x: eF ? [
      `${eF.en} No clean entry yet, but that is what the stock is doing. This play catches the reversal, up or down: the moment one sets up I give you the exact level and the side, CALL or PUT.`,
      `${eF.es} Aún no hay entrada limpia, pero eso es lo que hace la acción. Esta jugada caza el giro, al alza o a la baja: en cuanto se arme te doy el nivel exacto y el lado, CALL o PUT.`
    ] : [
      `${sym} has no clear trend on ${tfD} right now, so there is no clean entry. This play catches the reversal of a trend, up or down: I will tell you the moment one sets up and which side, CALL or PUT.`,
      `${sym} no trae una tendencia clara en ${tfD} ahora mismo, así que no hay entrada limpia. Esta jugada caza el giro de una tendencia, al alza o a la baja: te aviso en cuanto se arme una y de qué lado, CALL o PUT.`
    ],
    d: ['Watch the structure with me.', 'Vigila la estructura conmigo.']
  };
  M.leyendo = estruct; M.sinSetup = estruct;
  // fuera de la hora sin confirmacion: el procedimiento vive en 1h, se le dice sin revelar nada mas.
  // Si el usuario eligio OTRA temporalidad, ademas se avisa de la ruptura de la media 20 AHI,
  // sin mandar a 15m (el sistema entiende que no es la temporalidad de la dinamica).
  const fuera = !!S1._fuera;   // solo cuando corre la vigilancia fuera de la dinamica (sin anyTf)
  const F = S1._fuera, tfTxt = (S1.tfLinea || '').toUpperCase();
  let m;
  if (fuera && F && (F.roto || F.cruce >= 0)) {
    const alcF = F.dir === 'alcista', sideEn = alcF ? 'above' : 'below', sideEs = alcF ? 'por encima de' : 'por debajo de';
    const rec = (F.cruce >= 0 && F.hace != null) ? (F.hace <= 1 ? 'just broke it' : `broke it ${F.hace} candles ago`) : 'and holding';
    const recE = (F.cruce >= 0 && F.hace != null) ? (F.hace <= 1 ? 'la acaba de romper' : `la rompió hace ${F.hace} velas`) : 'y se sostiene';
    m = { escena: 'cerca', prox: .55,
      t: [`20 MA broken on ${tfTxt}`, `Media 20 rota en ${tfTxt}`],
      x: [`On ${sym} the price is ${sideEn} the 20 MA here on ${tfTxt} (${rec}), in line with the trend line. This is not the strategy timeframe (the full setup runs on 1h, go there to follow it), but the move lines up. Keep an eye on it.`,
          `En ${sym} el precio está ${sideEs} la media 20 aquí en ${tfTxt} (${recE}), en línea con la línea de tendencia. Esta no es la temporalidad de la estrategia (el procedimiento corre en 1h, ve allí para seguirlo), pero el movimiento coincide. Mantente atento.`],
      d: ['Watch. Not the strategy timeframe.', 'Vigila. No es la temporalidad de la estrategia.'] };
  } else if (fuera) {
    m = { escena: 'vigilar', prox: .2, t: [`On ${tfTxt} · 20 MA not broken yet`, `En ${tfTxt} · media 20 sin romper`], x: [`On ${sym} the price has not broken the 20 MA in the trend direction here on ${tfTxt}. The full procedure runs on the 1h chart; go there to follow it.`, `En ${sym} el precio aún no rompe la media 20 en la dirección de la tendencia aquí en ${tfTxt}. El procedimiento completo corre en la gráfica de 1h; ve allí para seguirlo.`], d: ['Watch, or go back to 1h.', 'Vigila, o vuelve a 1h.'] };
  } else {
    m = (M[S1.fase] || M.leyendo);
  }
  /* RUTA ACCIONABLE: cuando hay una linea viva, el analista NO se queda en "espera". Da el NIVEL
     clave (donde esta la linea ahora), el DETONANTE (cierre a traves) y la INVALIDACION (el pivote
     que mata la idea). Es informacion que el usuario no ve de un vistazo, no un consejo de compra. */
  let sufEn = '', sufES = '';
  if (S1.linea && velas && velas.length) {
    const iA = velas.findIndex((v) => v.time === S1.linea.tA);
    if (iA >= 0 && isFinite(S1.linea.m) && isFinite(S1.linea.pA)) {
      const nivel = S1.linea.pA + S1.linea.m * (velas.length - 1 - iA);
      const dec = Math.abs(nivel) >= 100 ? 2 : Math.abs(nivel) >= 1 ? 3 : 5;
      const fp = (p) => p.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
      const piv = baja ? (S1._piv && S1._piv.altos) : (S1._piv && S1._piv.bajos);
      const inval = (piv && piv.length) ? piv[piv.length - 1].p : null;
      const invEn = inval != null ? ` Idea off on a ${tfD} close ${baja ? 'above' : 'below'} ${fp(inval)}.` : '';
      const invES = inval != null ? ` Se invalida con un cierre de ${tfD} ${baja ? 'por encima de' : 'por debajo de'} ${fp(inval)}.` : '';
      sufEn = ` Key level ${fp(nivel)} — the trigger is a ${tfD} close ${baja ? 'below' : 'above'} it.${invEn}`;
      sufES = ` Nivel clave ${fp(nivel)}: el detonante es un cierre de ${tfD} ${baja ? 'por debajo de' : 'por encima de'} él.${invES}`;
    }
  }
  return { escena: m.escena, prox: m.prox, lado, nivel: null, entrada: (S1.fase === 'valida' && S1.entrada) ? S1.entrada : null, titulo: { en: m.t[0], es: m.t[1] }, txt: { en: m.x[0] + sufEn, es: m.x[1] + sufES }, hacer: { en: m.d[0], es: m.d[1] } };
}
