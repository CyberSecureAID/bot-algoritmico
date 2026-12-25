import fs from 'fs';
import { SETUPS } from '../setups.js';
import { simular, RRB } from '../motor-analistas.js';
const dir = '/tmp/sig6', COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB'];
const K = {}; for (const c of COINS) for (const iv of ['5m', '15m']) K[c + iv] = JSON.parse(fs.readFileSync(`${dir}/${c}_${iv}.json`, 'utf8'));
const prod = (o) => Object.entries(o).reduce((acc, [k, vs]) => acc.flatMap((a) => vs.map((v) => ({ ...a, [k]: v }))), [{}]);
const GRID = {
  fvg: { imp: [1.3, 1.5, 1.8], cuerpo: [0.5, 0.6, 0.7], gap: [0.15, 0.25, 0.35], aire: [0.2, 0.4], tend: [true, false] },
  sweep: { n: [30, 40, 60], rsi: [40, 45, 50], aire: [0.15, 0.4, 0.7], rango: [0, 0.8, 1.1], tend: [0, 1, -1] },
  squeeze: { vol: [1.0, 1.3, 1.6], stop: [1.0, 1.2, 1.6], base: [40, 60, 90], tol: [1.0, 1.05, 1.15] },
  vwap: { sig: [2, 2.5, 3], rsi: [30, 35, 40], aire: [0.3, 0.6, 1.0], minIdx: [12, 36] },
  vwapr: { stop: [0.8, 1.0, 1.5], minIdx: [12, 36], ema: [true, false] },
  orb: { velas: [6, 12], horas: [6, 10], vol: [1.0, 1.2, 1.5], stop: [0.8, 1.0, 1.5] },
  ob: { imp: [1.0, 1.2, 1.5], look: [48, 96], aire: [0.2, 0.5], salto: [true, false], tend: [true, false] }
};
const solo = process.argv[2];
for (const id of Object.keys(GRID)) {
  if (solo && id !== solo) continue;
  const S = SETUPS[id]; const res = [];
  for (const cfg of prod(GRID[id])) {
    let n = 0, w = 0, l = 0, dias = 0, perCoin = [];
    for (const c of COINS) { const k = K[c + S.iv]; const r = simular(k, id, { cfg }); n += r.señales.length; w += r.won; l += r.lost; dias += (k[k.length - 1][0] - k[0][0]) / 86400000; perCoin.push(r.won + r.lost ? r.won / (r.won + r.lost) : 0); }
    const sc = w + l; res.push({ cfg, n, hit: sc ? w / sc : 0, exp: sc ? (w * RRB - l) / sc : 0, dia: n / dias, minCoin: Math.min(...perCoin) });
  }
  res.sort((a, b) => b.exp - a.exp);
  console.log(`\n== ${id}`); for (const r of res.slice(0, 8)) console.log(`  exp ${r.exp.toFixed(2)}R hit ${Math.round(r.hit * 100)}% n ${r.n} ${r.dia.toFixed(2)}/dia minCoin ${Math.round(r.minCoin * 100)}%  ${JSON.stringify(r.cfg)}`);
  const base = res.find((r) => JSON.stringify(r.cfg) === JSON.stringify({ ...S.cfg, ...Object.fromEntries(Object.keys(GRID[id]).map((k) => [k, S.cfg[k]])) }));
}
