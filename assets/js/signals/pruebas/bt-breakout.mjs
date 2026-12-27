import fs from 'fs';
import { simular, RRB } from '../motor-analistas.src.js';
const W = (s) => process.stdout.write(s + '\n');   // console.log queda anulado por el obfuscado
const COINS = ['BTC','ETH','SOL','XRP','BNB'];
let T = { n:0, w:0, l:0, dias:0, c:0, x:0 };
for (const co of COINS) {
  const f = `/tmp/sig6/${co}_5m.json`;
  if (!fs.existsSync(f)) { W(co+' (sin datos)'); continue; }
  try {
    const k = JSON.parse(fs.readFileSync(f,'utf8'));
    const r = simular(k, 'breakout');
    const dias = (k[k.length-1][0]-k[0][0])/86400000, sc = r.won + r.lost;
    W(`${co.padEnd(4)} ${String(r.señales.length).padStart(3)} sen ${(r.señales.length/dias).toFixed(2)}/d  hit ${sc?Math.round(100*r.won/sc):'--'}% (${r.won}/${sc})  exp ${r.expectR.toFixed(2)}R  canc ${r.cancelled} cad ${r.expired}`);
    T.n+=r.señales.length; T.w+=r.won; T.l+=r.lost; T.c+=r.cancelled; T.x+=r.expired; T.dias+=dias;
  } catch(e){ W(co+' ERR '+e.message); }
}
const sc=T.w+T.l;
W(`TOTAL ${T.n} sen ${(T.n/T.dias).toFixed(2)}/d/moneda  hit ${sc?Math.round(100*T.w/sc):'--'}% (${T.w}/${sc})  exp ${sc?((T.w*RRB-T.l)/sc).toFixed(2):'--'}R  (equilibrio 1:1.5 = 40%)  canc ${T.c} cad ${T.x}`);
