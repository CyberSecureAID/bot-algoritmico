/* Banco de pruebas de los analistas sobre velas reales (node). Uso:
     node backtest-analistas.mjs /ruta/velas   (archivos COIN_5m.json y COIN_15m.json: [[t,o,h,l,c,v],...])
   Imprime, por setup y moneda: señales, señales/dia, acierto, expectativa en R, duracion mediana y p90. */
import fs from 'fs';
import { SETUPS } from '../setups.js';
import { simular, RRB, PARAMS } from '../motor-analistas.js';
const dir = process.argv[2] || '/tmp/sig6';
const COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB'];
const med = (arr, q = .5) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const fmtH = (ms) => (ms / 3600000).toFixed(1) + 'h';
for (const id of Object.keys(SETUPS)) {
  const S = SETUPS[id]; let tot = { n: 0, w: 0, l: 0, x: 0, d: [], dias: 0 };
  console.log(`\n== ${id} (${S.nombre}, ${S.iv}) caduca ${PARAMS[S.iv].caduca / 3600000}h, espacio ${PARAMS[S.iv].espacio / 3600000}h, max ${PARAMS[S.iv].maxDia}/dia`);
  for (const c of COINS) {
    const f = `${dir}/${c}_${S.iv}.json`; if (!fs.existsSync(f)) continue;
    const k = JSON.parse(fs.readFileSync(f, 'utf8'));
    const r = simular(k, id);
    const dias = (k[k.length - 1][0] - k[0][0]) / 86400000;
    const dur = r.señales.filter((s) => s.tFin && s.tFill).map((s) => s.tFin - s.tFill); const esp = r.señales.filter((s) => s.tFill).map((s) => s.tFill - s.t);
    const n = r.señales.length, sc = r.won + r.lost;
    console.log(`  ${c.padEnd(4)} ${String(n).padStart(3)} señales  ${(n / dias).toFixed(2)}/dia  llenas ${n ? Math.round(100 * (n - r.cancelled) / n) : 0}%  hit ${sc ? Math.round(100 * r.won / sc) : '--'}% (${r.won}/${sc})  exp ${r.expectR.toFixed(2)}R  cad ${r.expired} canc ${r.cancelled}  espera ${fmtH(med(esp))}  dura ${fmtH(med(dur))} p90 ${fmtH(med(dur, .9))}`);
    tot.n += n; tot.w += r.won; tot.l += r.lost; tot.x += r.expired; tot.c = (tot.c || 0) + r.cancelled; tot.d.push(...dur); tot.e = (tot.e || []).concat(esp); tot.dias += dias;
  }
  const sc = tot.w + tot.l;
  console.log(`  TOTAL ${tot.n} señales  ${(tot.n / tot.dias).toFixed(2)}/dia por moneda  llenas ${tot.n ? Math.round(100 * (tot.n - (tot.c || 0)) / tot.n) : 0}%  hit ${sc ? Math.round(100 * tot.w / sc) : '--'}%  exp ${sc ? ((tot.w * RRB - tot.l) / sc).toFixed(2) : '--'}R  caducan ${tot.x}  espera ${fmtH(med(tot.e || []))}  dura ${fmtH(med(tot.d))} p90 ${fmtH(med(tot.d, .9))}`);
}
