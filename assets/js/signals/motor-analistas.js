/* assets/js/signals/motor-analistas.js — Simulador comun: aplica un setup a las velas y puntua cada señal.
   Sin DOM ni red: lo usan el navegador (analistas.js) y el banco de pruebas en node por igual. */
import { SETUPS } from './setups.js';

export const RRB = 1.5;            // objetivo a 1,5 veces el riesgo, en todos los analistas
export const MIN_MUESTRA = 10;     // el % de acierto solo se muestra con 10 señales puntuadas
export const MS = { '5m': 5 * 60000, '15m': 15 * 60000 };
/* Por temporalidad: cuanto dura una señal sin resolverse antes de caducar, separacion minima entre dos
   señales del mismo analista y maximo al dia. En 5 m la idea debe resolverse en horas, no en dias. */
export const PARAMS = {
  '5m':  { caduca: 12 * 3600000, espacio: 2 * 3600000, maxDia: 2, dias: 14, calienta: 260 },   // 14 dias de 5 m: 4 paginas de velas
  '15m': { caduca: 24 * 3600000, espacio: 4 * 3600000, maxDia: 2, dias: 30, calienta: 120 }    // 30 dias de 15 m: 3 paginas
};

/* Estado de una señal frente a las velas posteriores. Objetivo y stop en la misma vela: perdida (conservador). */
export function resolver(s, k, desde, caduca) {
  const long = s.lado === 'Long';
  for (let j = desde; j < k.length; j++) {
    const h = k[j][2], l = k[j][3];
    if (k[j][0] - s.t > caduca) return { estado: 'expired', tFin: k[j][0] };
    const tp = long ? h >= s.tp : l <= s.tp;
    const sl = long ? l <= s.sl : h >= s.sl;
    if (sl) return { estado: 'lost', tFin: k[j][0] };
    if (tp) return { estado: 'won', tFin: k[j][0] };
  }
  return { estado: 'active', tFin: null };
}

export function simular(k, setupId, opts = {}) {
  const S = SETUPS[setupId]; const P = Object.assign({}, PARAMS[S.iv], opts.params || {}); const C = Object.assign({}, S.cfg || {}, opts.cfg || {}); const p = S.prep(k);
  const out = []; let ultima = null, porDia = {}, abierta = null;
  for (let i = P.calienta; i < k.length - 1; i++) {   // la ultima vela puede estar sin cerrar: no se usa
    if (abierta && abierta.estado === 'active') { const r = resolver(abierta, k, i, P.caduca); if (r.estado !== 'active') { abierta.estado = r.estado; abierta.tFin = r.tFin; abierta = null; } else continue; }
    const t = k[i][0], dia = Math.floor(t / 86400000);
    if ((porDia[dia] || 0) >= P.maxDia) continue;
    if (ultima && t - ultima.t < P.espacio) continue;
    const x = S.senal(k, i, p, C); if (!x) continue;
    const e = k[i][4]; const riesgo = Math.abs(e - x.stop); if (!(riesgo > 0) || riesgo / e < 0.0006) continue;   // riesgo minimo 0,06 %
    const tp = x.lado === 'Long' ? e + RRB * riesgo : e - RRB * riesgo;
    const s = { t, i, lado: x.lado, e, sl: x.stop, tp, estado: 'active', tFin: null, ref: x.ref || null, iv: S.iv };
    const r = resolver(s, k, i + 1, P.caduca); s.estado = r.estado; s.tFin = r.tFin;
    out.push(s); ultima = s; porDia[dia] = (porDia[dia] || 0) + 1; if (s.estado === 'active') abierta = s;
  }
  const won = out.filter((s) => s.estado === 'won').length, lost = out.filter((s) => s.estado === 'lost').length;
  const dias = Math.max(1, (k[k.length - 1][0] - k[0][0]) / 86400000);
  return { señales: out, won, lost, expired: out.filter((s) => s.estado === 'expired').length, hit: won + lost ? won / (won + lost) : 0, porDia: out.length / dias, expectR: won + lost ? (won * RRB - lost) / (won + lost) : 0, prep: p };
}
