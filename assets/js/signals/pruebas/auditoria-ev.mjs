import fs from 'fs';
import { SETUPS } from '../setups.js?v=13';
import { simular, RRB } from '../motor-analistas.js?v=16';
export const COINS=['BTC','ETH','SOL','XRP','BNB','DOGE','ADA','LINK','AVAX','SUI'];
export function evalua(id, iv='5m', opts={}, quiet=false){
  let w=0,l=0,n=0,canc=0,exp=0,porMoneda=[];
  for (const c of COINS){ const k=JSON.parse(fs.readFileSync(`/tmp/sig6/${c}_${iv}.json`,'utf8')); const r=simular(k,id,{iv,...opts}); let cw=0,cl=0; for(const s of r.señales){ n++; if(s.estado==='won'){w++;cw++;} else if(s.estado==='lost'){l++;cl++;} else if(s.estado==='cancelled')canc++; else if(s.estado==='expired')exp++; } porMoneda.push(`${c} ${cw}/${cw+cl}`); }
  const dias=iv==='15m'?52:17; const out=`${id.padEnd(10)} pub ${String(n).padStart(4)} (${(n/COINS.length/dias).toFixed(2)}/dia) punt ${String(w+l).padStart(4)} hit ${(100*w/Math.max(1,w+l)).toFixed(0)}% exp ${((w*RRB-l)/Math.max(1,w+l)).toFixed(2)}R canc ${canc} cad ${exp}`;
  if(!quiet) console.log(out+'  | '+porMoneda.join(' '));
  return {n,w,l,hit:w/Math.max(1,w+l),expR:(w*RRB-l)/Math.max(1,w+l)};
}
if (process.argv[1].endsWith('ev.mjs')) for (const id of Object.keys(SETUPS)) evalua(id,'5m');
