// Laboratorio: hueco de desplazamiento con entradas, stops, objetivos y filtros alternativos sobre 7 meses × 12 monedas.
import fs from 'fs';
import { atr, ema } from '../setups.js?v=15';
const COINS=fs.readdirSync('/tmp/sigL').map(f=>f.split('_')[0]);
const K={}, P={};
for(const c of COINS){ const k=JSON.parse(fs.readFileSync(`/tmp/sigL/${c}_5m.json`,'utf8')); K[c]=k; const cl=k.map(x=>x[4]); P[c]={a:atr(k,14), e200:ema(cl,200), e50:ema(cl,50), e600:ema(cl,600) /* ~EMA50 de 1h */, e2400:ema(cl,2400) /* ~EMA200 de 1h */}; }
// huecos al formarse (vela i cierra el hueco; j=i-1 impulso)
function huecos(k,p,C){ const out=[]; for(let i=260;i<k.length-1;i++){ const j=i-1; const aj=p.a[j]; if(!aj)continue; const rj=k[j][2]-k[j][3], bj=Math.abs(k[j][4]-k[j][1]); if(!(rj>=C.imp*aj && bj>=C.cuerpo*rj))continue;
  if(k[j][4]>k[j][1]){ const lo=k[j-1][2], hi=k[i][3]; if(hi-lo>=C.gap*aj) out.push({i,j,lado:1,lo,hi,aj}); } else { const lo=k[i][2], hi=k[j-1][3]; if(hi-lo>=C.gap*aj) out.push({i,j,lado:-1,lo,hi,aj}); } } return out; }
// simula una señal: entrada (modo), stop, RR; devuelve 'won'|'lost'|'canc'|'exp'
function sim(k,h,O){ const L=h.lado===1; const aj=h.aj; const sl = L ? h.lo - O.aire*aj : h.hi + O.aire*aj;
  const edge = L? h.hi : h.lo, ce=(h.lo+h.hi)/2; let e=null, fill=-1; const maxEsp=O.espera||144;
  for(let q=h.i+1; q<Math.min(k.length-1,h.i+1+maxEsp); q++){ const [t,o,hh,ll,c]=k[q];
    // (corregido) orden limit: si la vela pasa por la entrada, se llena; si ademas toca el stop en esa misma vela, es perdida.
    if(O.modo!=='confirm'){ const px = O.modo==='ce'? ce : edge; const marg=(O.margenFill||0)*aj; if(L? ll<=px-marg : hh>=px+marg){ e=px; fill=q; break; } }
    if(L? ll<=sl : hh>=sl) return 'canc';
    if(O.modo==='confirm'){ const toca = L? (ll<=h.hi && ll>=h.lo-0.1*aj) : (hh>=h.lo && hh<=h.hi+0.1*aj); const fuera = L? (c>h.hi && c>o):(c<h.lo && c<o); if(toca&&fuera){ e=c; fill=q; break; } }
  }
  if(fill<0) return 'canc';
  const riesgo=Math.abs(e-sl); const tp = L? e+O.rr*riesgo : e-O.rr*riesgo;
  if(O.modo!=='confirm'){ const q=fill; if(L? k[q][3]<=sl : k[q][2]>=sl) return 'lost'; }
  for(let q=fill+1; q<Math.min(k.length-1, fill+1+(O.maxDur||576)); q++){ const hh=k[q][2], ll=k[q][3]; const slh = L? ll<=sl : hh>=sl, tph = L? hh>=tp : ll<=tp; if(slh) return 'lost'; if(tph) return 'won'; }
  return 'exp'; }
function corre(O, filtro){ let w=0,l=0,n=0,canc=0; for(const c of COINS){ const k=K[c], p=P[c]; const H=huecos(k,p,O); let ultimo=-1e9; const porDia={}; for(const h of H){ if(filtro && !filtro(k,p,h,c)) continue; const dia=Math.floor(k[h.i][0]/86400000); const key=dia+':'+h.lado; if((porDia[key]||0)>=(O.porLado||2)) continue; if(k[h.i][0]-ultimo < (O.espacio||0)) continue; const r=sim(k,h,O); n++; porDia[key]=(porDia[key]||0)+1; ultimo=k[h.i][0]; if(r==='won')w++; else if(r==='lost')l++; else if(r==='canc')canc++; } }
  const hit=w/(w+l); const exp=(w*O.rr-l)/(w+l); return `pub ${String(n).padStart(5)} punt ${String(w+l).padStart(5)} hit ${(100*hit).toFixed(1)}% (eq ${(100/(1+O.rr)).toFixed(0)}%) exp ${(exp>=0?'+':'')+exp.toFixed(3)}R canc ${canc}`; }
const B={imp:1.5,cuerpo:0.7,gap:0.4,aire:0.3,modo:'confirm',rr:1.5};
console.log('confirm (como estaba):', corre(B));
for(const modo of ['edge','ce']) for(const aire of [0.3,0.8,1.5]) for(const rr of [1,1.5,2]) console.log(`  ${modo} aire ${aire} rr ${rr}:`, corre({...B,modo,aire,rr}));
const hora=(k,h)=>new Date(k[h.i][0]).getUTCHours();
console.log('  ce aire .8 rr 1.5 07-16:', corre({...B,modo:'ce',aire:0.8},(k,p,h)=>hora(k,h)>=7&&hora(k,h)<16));
console.log('--- combinaciones sobre confirm');
const tH1=(k,p,h)=>h.lado===1? k[h.i][4]>p.e600[h.i] && p.e600[h.i]>p.e2400[h.i] : k[h.i][4]<p.e600[h.i] && p.e600[h.i]<p.e2400[h.i];
console.log('  tendencia 1h + NY 13-16:', corre(B,(k,p,h)=>tH1(k,p,h)&&hora(k,h)>=13&&hora(k,h)<16));
console.log('  tendencia 1h + hueco>=.8:', corre({...B,gap:0.8},tH1));
console.log('  NY 13-16 + hueco>=.8:', corre({...B,gap:0.8},(k,p,h)=>hora(k,h)>=13&&hora(k,h)<16));
console.log('  confirm + rr 1 + aire .8:', corre({...B,rr:1,aire:0.8}));
