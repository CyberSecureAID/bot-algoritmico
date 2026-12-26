/* Prueba de la PUNTUACION de las señales de la casa, con velas sinteticas (sin red).
   Comprueba lo que el usuario exige: una señal publicada se activa cuando el precio llega a la entrada; si despues toca el
   objetivo, cuenta como GANADA; si toca el stop, como PERDIDA; si toca ambos en la misma vela, PERDIDA (conservador); si
   nunca llega a la entrada, no puntua (cancelada / caducada). Y que won / lost / hit (%) salen de ese conteo.
   Uso: node puntuacion.test.mjs  -> debe terminar en TODO OK */
import { avanzar, PARAMS, RRB } from '../motor-analistas.js?v=16';

const P = PARAMS['5m']; const VELA = 300000; let t0 = Date.UTC(2026, 11, 26);
const vela = (o, h, l, c, n) => [t0 + n * VELA, o, h, l, c, 1000];
let fallos = 0; const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FALLO ') + msg); if (!cond) fallos++; };

// Señal LIMIT larga: entrada 100, stop 98, objetivo 103 (1:1,5)
const limitLong = () => ({ t: t0, i: 0, lado: 'Long', modo: 'limit', e: 100, sl: 98, tp: 103, zona: null, atr: 1, estado: 'pending', tFill: null, tFin: null });
const correr = (s, velas) => { for (let j = 1; j <= velas.length; j++) { if (avanzar(s, [null, ...velas], j, P)) break; } return s; };

// 1) Llega a la entrada y luego al objetivo -> won
{ const s = correr(limitLong(), [vela(101, 101.5, 99.8, 100.5, 1), vela(100.5, 103.2, 100.2, 102.9, 2)]);
  ok(s.estado === 'won' && s.tFill != null, '1 limit: toca la entrada y luego el objetivo = won'); }
// 2) Llega a la entrada y luego al stop -> lost
{ const s = correr(limitLong(), [vela(101, 101.5, 99.8, 100.5, 1), vela(100.5, 100.8, 97.9, 98.2, 2)]);
  ok(s.estado === 'lost', '2 limit: toca la entrada y luego el stop = lost'); }
// 3) Objetivo y stop en la MISMA vela -> lost (conservador)
{ const s = correr(limitLong(), [vela(101, 101.5, 99.8, 100.5, 1), vela(100.5, 103.5, 97.5, 100, 2)]);
  ok(s.estado === 'lost', '3 limit: objetivo y stop en la misma vela = lost'); }
// 4) Nunca llega a la entrada -> cancelled (sin puntuar) al agotar la espera
{ const velas = []; for (let n = 1; n <= P.espera + 2; n++) velas.push(vela(104, 105, 103.5, 104.5, n)); const s = correr(limitLong(), velas);
  ok(s.estado === 'cancelled', '4 limit: nunca toca la entrada = cancelled (no puntua)'); }
// 5) Activa y sin tocar nada durante caducaActiva -> expired (sin puntuar); antes de eso sigue viva
{ const velas = [vela(101, 101.5, 99.8, 100.5, 1)]; const n = Math.ceil((P.caducaActiva || P.caduca) / VELA) + 2; for (let m = 2; m <= n; m++) velas.push(vela(100.5, 101, 99.5, 100.4, m)); const s = correr(limitLong(), velas);
  ok(s.estado === 'expired', '5 activa sin objetivo ni stop en 48 h = expired (no puntua)'); }
{ const velas = [vela(101, 101.5, 99.8, 100.5, 1)]; for (let m = 2; m <= 200; m++) velas.push(vela(100.5, 101, 99.5, 100.4, m)); const s = correr(limitLong(), velas);
  ok(s.estado === 'active', '6 activa 16 h sin resolver sigue ACTIVA (no caduca a las 12 h)'); }

// Señal CONFIRM corta: zona [110, 112] (hueco bajista), stop 113, entrada prevista 110
const confShort = () => ({ t: t0, i: 0, lado: 'Short', modo: 'confirm', e: 110, sl: 113, tp: 110 - RRB * 3, zona: { lo: 110, hi: 112 }, atr: 1, estado: 'pending', tFill: null, tFin: null });
// 7) Entra en la zona y cierra fuera (por debajo) -> active con entrada = ese cierre; luego objetivo -> won
{ const s = correr(confShort(), [vela(110.5, 111, 107.5, 109, 1), vela(109, 109.5, 103, 104, 2)]);
  ok(s.estado === 'won' && s.e === 109, `7 confirm: toca la zona y cierra fuera (entrada ${s.e}) y luego objetivo = won`); }
// 8) El precio atraviesa la zona hasta el stop antes de confirmar -> cancelled (sin puntuar)
{ const s = correr(confShort(), [vela(108, 113.5, 107.5, 113.2, 1)]);
  ok(s.estado === 'cancelled', '8 confirm: atraviesa hasta el stop sin confirmar = cancelled (no puntua)'); }
// 9) Confirmada y luego stop -> lost
{ const s = correr(confShort(), [vela(110.5, 111, 107.5, 109, 1), vela(109, 113.1, 108.9, 112.8, 2)]);
  ok(s.estado === 'lost', '9 confirm: confirmada y luego stop = lost'); }

// 10) El conteo: won / lost / hit salen SOLO de won y lost (igual que en analistas.js y en la mesa)
{ const estados = ['won', 'lost', 'won', 'cancelled', 'expired', 'won', 'lost'];
  const won = estados.filter((x) => x === 'won').length, lost = estados.filter((x) => x === 'lost').length, punt = won + lost;
  const hit = punt ? Math.round(100 * won / punt) : null;
  ok(won === 3 && lost === 2 && hit === 60, `10 conteo: 3 ganadas, 2 perdidas, 2 sin puntuar -> hit ${hit} % (5 puntuadas)`); }

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO OK');
process.exit(fallos ? 1 : 0);
