import fs from 'fs';
import { SETUPS } from '../setups.js?v=14';
import { simular, RRB } from '../motor-analistas.js?v=17';
const COINS=['BTC','ETH','SOL','XRP','BNB','DOGE','ADA','LINK','AVAX','SUI','TRX','DOT','LTC','BCH','NEAR','APT','ARB','OP','INJ','UNI','ATOM','FIL','AAVE','WIF','SEI','TIA','RENDER'];
const K={}; for(const c of COINS){ try{K[c]=JSON.parse(fs.readFileSync(`/tmp/sig6/${c}_5m.json`,'utf8'));}catch(_){} }
const corre=(cfg={},params={},filtro=null)=>{ let w=0,l=0,n=0,canc=0; const porC={}; for(const c of Object.keys(K)){ const r=simular(K[c],'fvg',{cfg,params}); let cw=0,cl=0; for(const s of r.señales){ if(filtro&&!filtro(s))continue; n++; if(s.estado==='won'){w++;cw++;} else if(s.estado==='lost'){l++;cl++;} else if(s.estado==='cancelled')canc++; } porC[c]=[cw,cl]; } return {w,l,n,canc,porC,hit:w/(w+l),exp:(w*RRB-l)/(w+l)}; };
const f=(r)=>`pub ${r.n} punt ${r.w+r.l} hit ${(100*r.hit).toFixed(1)}% exp ${r.exp.toFixed(2)}R canc ${r.canc}`;
console.log('monedas',Object.keys(K).length);
const base=corre(); console.log('BASE 27 monedas 17 dias:', f(base));
console.log('por moneda:', Object.entries(base.porC).map(([c,[w,l]])=>`${c} ${w}/${w+l}`).join(' '));
const T0=Math.min(...Object.values(K).map(k=>k[0][0])), T1=Math.max(...Object.values(K).map(k=>k[k.length-1][0])); const mid=(T0+T1)/2;
console.log('mitad 1 (ajuste):', f(corre({}, {}, (s)=>s.t<mid)));
console.log('mitad 2 (validacion):', f(corre({}, {}, (s)=>s.t>=mid)));
// sensibilidad
for (const [imp,cuerpo,gap,aire] of [[1.2,0.7,0.4,0.3],[1.5,0.6,0.4,0.3],[1.5,0.7,0.3,0.3],[1.5,0.7,0.4,0.5],[1.5,0.7,0.4,0.8],[1.8,0.7,0.4,0.3]]) console.log(`imp ${imp} cuerpo ${cuerpo} gap ${gap} aire ${aire}:`, f(corre({imp,cuerpo,gap,aire})));
// sesion: solo señales publicadas en Londres+NY (07-16 UTC) vs resto
const hora=(s)=>new Date(s.t).getUTCHours();
console.log('solo 07-16 UTC:', f(corre({}, {}, (s)=>hora(s)>=7&&hora(s)<16)));
console.log('resto horas:', f(corre({}, {}, (s)=>!(hora(s)>=7&&hora(s)<16))));
// lado
console.log('solo largos:', f(corre({}, {}, (s)=>s.lado==='Long'))); console.log('solo cortos:', f(corre({}, {}, (s)=>s.lado==='Short')));
// top5 vs resto
const top=['BTC','ETH','SOL','XRP','BNB']; console.log('las 5 de la casa:', f((()=>{const r=corre(); let w=0,l=0; for(const c of top){ if(r.porC[c]){w+=r.porC[c][0];l+=r.porC[c][1];} } return {w,l,n:0,canc:0,hit:w/(w+l),exp:(w*RRB-l)/(w+l)};})()));
console.log('--- 1 por lado/dia (maxDia 2):', f(corre({}, {maxDia:2})));
console.log('1 por lado + 07-16 UTC:', f(corre({}, {maxDia:2}, (s)=>hora(s)>=7&&hora(s)<16)));
console.log('2 por lado + aire .8 + 07-16:', f(corre({aire:0.8}, {}, (s)=>hora(s)>=7&&hora(s)<16)));
const r1=corre({}, {maxDia:2}, (s)=>s.t<mid), r2=corre({}, {maxDia:2}, (s)=>s.t>=mid); console.log('1 por lado mitad1:', f(r1), '| mitad2:', f(r2));
