import { SETUPS, atr, ema, vwapBandas } from '../setups.js?v=15';
import { evalua } from './auditoria-ev.mjs';
// pivots: fractal 2/2
function pivots(k, L=2){ const ph=[],pl=[]; for(let i=L;i<k.length-L;i++){ let h=true,l=true; for(let j=1;j<=L;j++){ if(!(k[i][2]>k[i-j][2]&&k[i][2]>=k[i+j][2]))h=false; if(!(k[i][3]<k[i-j][3]&&k[i][3]<=k[i+j][3]))l=false; } if(h)ph.push(i); if(l)pl.push(i);} return {ph,pl}; }
// niveles tocados >=2 veces (pivots dentro de tol*ATR) en ventana look, sin cierres mas alla
function nivelTocado(k, p, i, lado, C){ const piv = lado==='sup'? p.piv.pl : p.piv.ph; const cand = piv.filter(j=>j<=i-C.L && j>=i-C.look); const a=p.a[i]; for(let x=cand.length-1;x>=0;x--){ const j=cand[x]; const lv = lado==='sup'?k[j][3]:k[j][2]; const toques = cand.filter(q=> Math.abs((lado==='sup'?k[q][3]:k[q][2])-lv) <= C.tol*a); if(toques.length>=C.minToques){ const j0=Math.min(...toques); let roto=false; for(let q=j0;q<i;q++){ if(lado==='sup'? k[q][4] < lv - C.tol*a : k[q][4] > lv + C.tol*a){roto=true;break;} } if(!roto) return {lv, toques:toques.length, j0}; } } return null; }
const base = { iv:'5m', prep:(k)=>({a:atr(k,14), e200:ema(k.map(x=>x[4]),200), e50:ema(k.map(x=>x[4]),50), e20:ema(k.map(x=>x[4]),20), piv:pivots(k,2), vb:vwapBandas(k)}) };
// A) S/R flip: nivel con >=2 toques rompe con cierre; entrada limit en el retest
SETUPS.srflip = { nombre:'Break and retest', cfg:{L:2,look:120,tol:0.25,minToques:2,rotura:0.3,cuerpo:0.5,stop:0.7,tend:false}, ...base,
  senal:(k,i,p,C)=>{ const a=p.a[i]; if(!a)return null; const c=k[i][4],o=k[i][1],rg=k[i][2]-k[i][3]; if(!rg)return null;
    const sup=nivelTocado(k,p,i-1,'sup',C); if(sup && c < sup.lv - C.rotura*a && (o-c)/rg>=C.cuerpo && (!C.tend || c<p.e200[i])) return {lado:'Short', modo:'limit', entrada:sup.lv, stop:sup.lv + C.stop*a, nota:{lv:sup.lv,toques:sup.toques,j0:sup.j0}};
    const res=nivelTocado(k,p,i-1,'res',C); if(res && c > res.lv + C.rotura*a && (c-o)/rg>=C.cuerpo && (!C.tend || c>p.e200[i])) return {lado:'Long', modo:'limit', entrada:res.lv, stop:res.lv - C.stop*a, nota:{lv:res.lv,toques:res.toques,j0:res.j0}};
    return null; } };
// E) Rebote en nivel probado: nivel con >=2 toques aguanta de nuevo con vela de rechazo -> market
SETUPS.bounce = { nombre:'Tested level bounce', cfg:{L:2,look:120,tol:0.25,minToques:2,mecha:0.5,stop:0.3,tend:false}, ...base,
  senal:(k,i,p,C)=>{ const a=p.a[i]; if(!a)return null; const [t,o,h,l,c]=k[i]; const rg=h-l; if(!rg)return null;
    const sup=nivelTocado(k,p,i-1,'sup',C); if(sup && l <= sup.lv + C.tol*a && c > sup.lv && (Math.min(o,c)-l)/rg>=C.mecha && c>o && (!C.tend || c>p.e200[i])) return {lado:'Long', modo:'market', stop:l - C.stop*a, nota:{lv:sup.lv,toques:sup.toques}};
    const res=nivelTocado(k,p,i-1,'res',C); if(res && h >= res.lv - C.tol*a && c < res.lv && (h-Math.max(o,c))/rg>=C.mecha && c<o && (!C.tend || c<p.e200[i])) return {lado:'Short', modo:'market', stop:h + C.stop*a, nota:{lv:res.lv,toques:res.toques}};
    return null; } };
// B) Pullback a la EMA 20 en tendencia (EMA20>EMA50, precio sobre VWAP) con vela de rechazo -> market
SETUPS.pullback = { nombre:'Trend pullback', cfg:{mecha:0.4,stop:0.3,vwap:true,tend:true}, ...base,
  senal:(k,i,p,C)=>{ const a=p.a[i]; if(!a||isNaN(p.e50[i]))return null; const [t,o,h,l,c]=k[i]; const rg=h-l; if(!rg)return null; const w=p.vb.w[i];
    const up = p.e20[i]>p.e50[i] && (!C.tend||c>p.e200[i]) && (!C.vwap||c>w); const dn = p.e20[i]<p.e50[i] && (!C.tend||c<p.e200[i]) && (!C.vwap||c<w);
    if(up && l<=p.e20[i] && c>p.e20[i] && c>o && (Math.min(o,c)-l)/rg>=C.mecha && k[i-1][3]>p.e20[i-1]) return {lado:'Long',modo:'market',stop:l-C.stop*a};
    if(dn && h>=p.e20[i] && c<p.e20[i] && c<o && (h-Math.max(o,c))/rg>=C.mecha && k[i-1][2]<p.e20[i-1]) return {lado:'Short',modo:'market',stop:h+C.stop*a};
    return null; } };
// C) Sweep + reclaim con desplazamiento (engulfing) -> market al cierre
SETUPS.sweep2 = { nombre:'Sweep and reclaim', cfg:{n:60,stop:0.3,tend:false,minProf:0.1}, ...base,
  senal:(k,i,p,C)=>{ const a=p.a[i]; if(!a||i<C.n+2)return null; const [t,o,h,l,c]=k[i]; let lo=Infinity,hi=-Infinity; for(let j=i-C.n;j<i;j++){lo=Math.min(lo,k[j][3]);hi=Math.max(hi,k[j][2]);}
    if(l<lo-C.minProf*a && c>lo && c>k[i-1][2] && c>o && (!C.tend||c>p.e200[i])) return {lado:'Long',modo:'market',stop:l-C.stop*a,nota:{lv:lo}};
    if(h>hi+C.minProf*a && c<hi && c<k[i-1][3] && c<o && (!C.tend||c<p.e200[i])) return {lado:'Short',modo:'market',stop:h+C.stop*a,nota:{lv:hi}};
    return null; } };
const IV=process.argv[2]||'5m';
for (const id of Object.keys(SETUPS)) { if(SETUPS[id].iv!==IV) SETUPS[id]={...SETUPS[id], iv:IV}; }
SETUPS.srflip.cfg.stop=1.0; SETUPS.bounce.cfg.stop=0.6;
for (const id of ['fvg','sweep','squeeze','vwapr','ob','srflip','bounce','pullback','sweep2']) evalua(id,IV);
