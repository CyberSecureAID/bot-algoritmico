/* Rewards · la antigua sección Staking. Panel de datos: lee el contrato de Recompensas (mismo proxy del
   Staking) y Contabilidad. Hasta que el upgrade de 48 h se ejecute (25 dic 2026) el contrato vivo es v1:
   entonces se enseñan las cifras REALES de Contabilidad y una proyección etiquetada como tal. Nunca inventa. */
import * as ethers from './vendor/ethers-6.13.4.min.js?v=129';
import * as wallet from './wallet.js?v=130';

const REWARDS='0xdC4802d8871cEf57A34e4e0E3b1a87226a4A84C4';
const CONTAB ='0x7FdE85E0bD53208F380980cfE317A9D4982434Ab';
const ORACULO='0xf51bf11D8C8905bc044B7Fb3B002Bf3F84c977f3';
const WBNB='0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', CERO='0x0000000000000000000000000000000000000000';
const RPCS=['https://bsc-dataseed.binance.org','https://bsc-rpc.publicnode.com','https://rpc.ankr.com/bsc'];
const ABI=['function mesActual() view returns (uint256)','function totalMes(uint256) view returns (uint256)','function fondoMes(uint256,address) view returns (uint256)',
  'function pesoMes(uint256,address) view returns (uint256)','function nParticipantes() view returns (uint256)','function deudaToken(address) view returns (uint256)',
  'function libro(address token,uint256 desde,uint256 n) view returns (address[] ws,uint256[] usdPagado,uint256[] cobrado)',
  'function pendienteRecompensas(address) view returns (address[] tokens,uint256[] montos)',
  'function estimacionMesActual(address) view returns (uint256 mes,uint256 peso,uint256 total,address[] tokens,uint256[] montos)',
  'function pagadoA(address,address) view returns (uint256)','function pagadoUSDHist(address) view returns (uint256)','function reclamarRecompensas()'];
const ABI_C=['function generadoTotalUSD() view returns (uint256)','function aStakingTotalUSD() view returns (uint256)','function operacionesTotal() view returns (uint256)','function walletsUnicas() view returns (uint256)','function generadoEnMes(uint256) view returns (uint256)','function operacionesEnMes(uint256) view returns (uint256)'];
const ABI_O=['function precioUSD(address) view returns (uint256)'];
const $=id=>document.getElementById(id);
let _prov=null;
/* Primer RPC que responda; si falla a mitad, se vuelve a elegir. */
function lector(){ if(_prov)return _prov; return (_prov=new ethers.JsonRpcProvider(RPCS[0],56,{staticNetwork:true})); }
async function elegirRPC(){ for(const u of RPCS){ try{ const p=new ethers.JsonRpcProvider(u,56,{staticNetwork:true}); await Promise.race([p.getBlockNumber(),new Promise((_,r)=>setTimeout(()=>r(new Error('t')),3500))]); _prov=p; return p; }catch(_){} } return lector(); }
const cuenta=()=>wallet.cuentaActual();
const usd=v=>'$'+Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const bnb=v=>Number(v).toLocaleString('en-US',{maximumFractionDigits:5})+' BNB';
const pct=v=>(Number(v)).toFixed(2)+'%';
const corto=a=>a.slice(0,6)+'…'+a.slice(-4);
const MES=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const nomMes=k=>MES[(Number(k)%100)-1]+' '+String(Math.floor(Number(k)/100)).slice(2);
const mesKey=d=>d.getUTCFullYear()*100+(d.getUTCMonth()+1);
const ultimosMeses=n=>{const d=new Date(),o=[];for(let i=n-1;i>=0;i--)o.push(mesKey(new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-i,1))));return o;};
const diaDelMes=()=>new Date().getUTCDate(), diasMes=()=>{const d=new Date();return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();};
let _px=0,_v2=null;

function estilos(){ if($('rw-css'))return; const s=document.createElement('style'); s.id='rw-css'; s.textContent=`
  #rw{color:#eaecef;font-family:var(--display);text-align:left}
  #rw .rw-top{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin:4px 0 16px}
  #rw .rw-eye{font-family:var(--mono);font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:var(--gold);margin:0 0 8px}
  #rw h1{font-size:clamp(26px,3vw,36px);line-height:1.05;margin:0;letter-spacing:-.02em}
  #rw .rw-sub{font-size:13.5px;color:#9aa4af;margin:8px 0 0;max-width:70ch;line-height:1.5}
  #rw .rw-pill{display:inline-flex;align-items:center;height:38px;padding:0 14px;border-radius:10px;border:1px solid var(--line);background:rgba(8,11,15,.9);font-size:12.5px;color:#c9d1d9;white-space:nowrap}
  #rw .rw-pill.wait{color:#f7db8d;border-color:rgba(232,184,75,.35)}
  #rw .rw-bell{display:inline-grid;place-items:center;width:38px;height:38px;border-radius:10px;border:1px solid rgba(232,184,75,.45);background:transparent;color:var(--gold);cursor:pointer}
  #rw .rw-bell.on{background:rgba(232,184,75,.14);box-shadow:0 0 14px rgba(232,184,75,.25)}
  #rw .rw-bell svg{width:18px;height:18px}
  #rw .rw-btn{display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 16px;border-radius:10px;border:1px solid #c79426;background:linear-gradient(180deg,#f7db8d,#E8B84B 46%,#c79426);color:#241900;font-weight:700;font-size:13px;cursor:pointer;box-shadow:0 4px 0 #8f6a1a,inset 0 1px 0 rgba(255,255,255,.5);text-shadow:0 1px 0 rgba(255,255,255,.28);white-space:nowrap}
  #rw .rw-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #8f6a1a}
  #rw .rw-btn.g{background:transparent;color:var(--gold);box-shadow:none;border-color:rgba(232,184,75,.45);text-shadow:none}
  #rw .rw-btn:disabled{opacity:.45;cursor:default;transform:none}
  #rw .rw-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
  #rw .rw-k{position:relative;border:1px solid rgba(232,184,75,.22);border-radius:14px;padding:16px 16px 14px;background:linear-gradient(160deg,rgba(14,17,22,.94),rgba(5,7,10,.96));box-shadow:0 18px 40px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.05);overflow:hidden}
  #rw .rw-k::after{content:"";position:absolute;right:-30px;top:-30px;width:110px;height:110px;border-radius:50%;background:radial-gradient(circle,rgba(232,184,75,.14),transparent 65%)}
  #rw .rw-k small{display:block;font-family:var(--mono);font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#7d8794}
  #rw .rw-k b{display:block;font-family:var(--mono);font-size:clamp(20px,2vw,27px);color:var(--gold);margin-top:8px;letter-spacing:-.01em;line-height:1.1}
  #rw .rw-k span{display:block;font-size:12px;color:#9aa4af;margin-top:6px}
  #rw .rw-mid{display:grid;grid-template-columns:1.25fr .75fr;gap:10px;margin-top:10px}
  #rw .rw-card{border:1px solid var(--line);border-radius:14px;background:rgba(8,11,15,.9);padding:16px;backdrop-filter:blur(6px)}
  #rw .rw-card h3{margin:0;font-size:14px;display:flex;align-items:center;justify-content:space-between;gap:10px}
  #rw .rw-card h3 em{font-style:normal;font-family:var(--mono);font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:#7d8794;font-weight:500}
  #rw .rw-chart{display:grid;grid-template-columns:repeat(12,1fr);gap:6px;align-items:end;height:150px;margin-top:14px;padding-bottom:18px;position:relative}
  #rw .rw-bar{position:relative;height:100%;display:flex;flex-direction:column;justify-content:flex-end}
  #rw .rw-bar i{display:block;border-radius:4px 4px 2px 2px;background:linear-gradient(180deg,#f7db8d,#c79426);box-shadow:0 0 12px rgba(232,184,75,.25);min-height:2px;transition:height .6s cubic-bezier(.22,.85,.3,1)}
  #rw .rw-bar i.p{background:linear-gradient(180deg,#5fe39a,#1f8f55)}
  #rw .rw-bar u{position:absolute;left:0;right:0;bottom:-18px;text-align:center;font-family:var(--mono);font-size:9.5px;color:#6b7580;text-decoration:none}
  #rw .rw-bar b{position:absolute;left:0;right:0;top:-16px;text-align:center;font-family:var(--mono);font-size:9.5px;color:#c9d1d9;font-weight:500;opacity:0;transition:opacity .2s}
  #rw .rw-bar:hover b{opacity:1}
  #rw .rw-leg{display:flex;gap:14px;margin-top:10px;font-family:var(--mono);font-size:10.5px;color:#7d8794}
  #rw .rw-leg i{display:inline-block;width:10px;height:10px;border-radius:3px;vertical-align:-1px;margin-right:5px;background:linear-gradient(180deg,#f7db8d,#c79426)}
  #rw .rw-leg i.p{background:linear-gradient(180deg,#5fe39a,#1f8f55)}
  #rw .rw-you{display:flex;flex-direction:column;gap:0}
  #rw .rw-kv{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.05);font-size:12.5px}
  #rw .rw-kv span{color:#9aa4af}#rw .rw-kv b{font-family:var(--mono);color:#eaecef;font-weight:600}#rw .rw-kv b.g{color:var(--gold)}
  #rw .rw-kv.big b{font-size:22px;color:var(--gold)}
  #rw .rw-ledger{margin-top:10px}
  #rw table{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:12px}
  #rw th{font-family:var(--mono);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#6b7580;text-align:left;padding:8px;border-bottom:1px solid var(--line);font-weight:600}
  #rw td{padding:10px 8px;border-bottom:1px solid rgba(255,255,255,.05);font-family:var(--mono)}
  #rw td.r,#rw th.r{text-align:right}#rw td.g{color:var(--gold)}#rw td.d{color:#9aa4af}
  #rw tr.me td{background:rgba(232,184,75,.07)}
  #rw .rw-rank{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:7px;background:rgba(232,184,75,.12);color:var(--gold);font-size:11px;margin-right:8px}
  #rw .rw-track{display:inline-block;width:70px;height:5px;border-radius:999px;background:rgba(255,255,255,.07);vertical-align:middle;margin-right:8px;overflow:hidden}
  #rw .rw-track i{display:block;height:100%;background:linear-gradient(90deg,var(--gold),#f7db8d)}
  #rw .rw-empty{padding:26px 10px;color:#9aa4af;font-size:13px;text-align:center;line-height:1.6}
  #rw .rw-foot{margin-top:12px;font-size:11.5px;line-height:1.6;color:#6b7580}
  #rw .rw-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:999;padding:12px 18px;border-radius:12px;background:#0c0d11;border:1px solid var(--line);color:#eaecef;font-size:13px;box-shadow:0 18px 44px rgba(0,0,0,.6)}
  #cco-volver #cco-wallet button.rw-chip{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 12px;border-radius:9px;border:1px solid rgba(232,184,75,.45);background:rgba(232,184,75,.08);color:#f7db8d;font-family:var(--mono);font-size:12px;cursor:pointer}
  #cco-volver #cco-wallet button.rw-chip i{width:7px;height:7px;border-radius:50%;background:#5fe39a;box-shadow:0 0 8px #5fe39a}
  @media(max-width:980px){#rw .rw-kpis{grid-template-columns:1fr 1fr}#rw .rw-mid{grid-template-columns:1fr}}
  @media(max-width:560px){#rw .rw-kpis{grid-template-columns:1fr 1fr;gap:8px}#rw .rw-k{padding:12px}#rw .rw-chart{grid-template-columns:repeat(6,1fr)}#rw .rw-chart .rw-bar:nth-child(-n+6){display:none}#rw th:nth-child(3),#rw td:nth-child(3){display:none}}
`; document.head.appendChild(s); }

export function montarRewards(cont){
  estilos();
  cont.innerHTML=`<div id="rw">
    <div class="rw-top">
      <div><p class="rw-eye">Rewards</p><h1>Revenue shared with the wallets that use the platform.</h1>
        <p class="rw-sub">Every service sends part of its fee to this contract. Half goes to the team at once; the other half is the month's pool, split among the wallets that paid that month in proportion to what they paid. No deposits, nothing locked.</p></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="rw-pill" id="rw-state">Reading the chain…</span><button class="rw-btn g" id="rw-how">How it works</button><button class="rw-btn" id="rw-claim">Claim</button><button class="rw-bell" id="rw-bell" title="Notify me in this browser when I receive a payment"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 20a2 2 0 0 0 4 0"/></svg></button></div>
    </div>
    <div class="rw-kpis">
      <div class="rw-k"><small id="rw-k1t">Distributed · last 7 days</small><b id="rw-k1">…</b><span id="rw-k1s"></span></div>
      <div class="rw-k"><small id="rw-k2t">Distributed · this month</small><b id="rw-k2">…</b><span id="rw-k2s"></span></div>
      <div class="rw-k"><small id="rw-k3t">Distributed · last 12 months</small><b id="rw-k3">…</b><span id="rw-k3s"></span></div>
      <div class="rw-k"><small id="rw-k4t">Return on spend</small><b id="rw-k4">…</b><span id="rw-k4s"></span></div>
    </div>
    <div class="rw-mid">
      <div class="rw-card"><h3>Month by month <em id="rw-ch-t">pool and platform revenue</em></h3><div class="rw-chart" id="rw-chart"></div><div class="rw-leg"><span><i></i>Platform revenue, USD</span><span><i class="p"></i>Pool for participants, USD</span></div></div>
      <div class="rw-card rw-you"><h3>Your month <em id="rw-you-t"></em></h3><div id="rw-you"></div></div>
    </div>
    <div class="rw-card rw-ledger"><h3>Who is earning <em id="rw-led-t">public ledger, live</em></h3><div id="rw-tabla"><div class="rw-empty">Reading the chain…</div></div></div>
  </div>`;
  $('rw-how').onclick=como; $('rw-claim').onclick=reclamar; $('rw-bell').onclick=campana; pintarCampana(); setInterval(vigilar,60000);
  chipWallet();
  (async()=>{ await elegirRPC(); cargar(); tu(); })();
  (async()=>{ try{ if(!cuenta()&&wallet.reconectarSiProcede) await wallet.reconectarSiProcede(); }catch(_){} chipWallet(); tu(); })();
  if(wallet.alCambiar) wallet.alCambiar(()=>{chipWallet();tu();cargar();pintarCampana();vigilar(true);});
}
function chipWallet(){ const h=$('cco-wallet'); if(!h)return; const a=cuenta();
  h.innerHTML=a?`<button class="rw-chip" id="rw-chip" title="Disconnect"><i></i>${corto(a)}</button>`:`<button class="rw-chip" id="rw-chip">Connect wallet</button>`;
  $('rw-chip').onclick=async()=>{ try{ if(cuenta()){ if(wallet.desconectar) await wallet.desconectar(); } else await wallet.conectar(); }catch(_){} chipWallet(); tu(); }; }
async function precioBNB(){ if(_px)return _px; try{ _px=Number(ethers.formatUnits(await new ethers.Contract(ORACULO,ABI_O,lector()).precioUSD(CERO),18)); }catch(_){ _px=0; } return _px; }
async function esV2(){ if(_v2!==null)return _v2; try{ await new ethers.Contract(REWARDS,ABI,lector()).nParticipantes(); _v2=true; }catch(_){ _v2=false; } return _v2; }
const k=(n,v,s,t)=>{ $('rw-k'+n).textContent=v; $('rw-k'+n+'s').textContent=s||''; if(t)$('rw-k'+n+'t').textContent=t; };

async function cargar(){
  const prov=lector(), c=new ethers.Contract(REWARDS,ABI,prov), cb=new ethers.Contract(CONTAB,ABI_C,prov); const px=await precioBNB(); const meses=ultimosMeses(12);
  let rev=[]; try{ rev=await Promise.all(meses.map(m=>cb.generadoEnMes(m))); }catch(_){ rev=meses.map(()=>0n); }
  const revN=rev.map(v=>Number(ethers.formatEther(v)));
  if(await esV2()){
    $('rw-state').textContent='Live. Read from the contract.';
    const mes=await c.mesActual();
    const pools=await Promise.all(meses.map(async m=>{ const [a,b]=await Promise.all([c.fondoMes(m,CERO),c.fondoMes(m,WBNB)]); return Number(ethers.formatEther(a+b)); }));
    const poolsUSD=pools.map(v=>v*px); const i=meses.indexOf(Number(mes)); const mesPool=pools[i]||0, mesUSD=poolsUSD[i]||0;
    const d=diaDelMes(); const semana=mesPool*Math.min(7,d)/Math.max(1,d);
    const anio=pools.reduce((a,v)=>a+v,0), anioUSD=poolsUSD.reduce((a,v)=>a+v,0);
    const tot=await c.totalMes(mes); const paidMes=Number(ethers.formatEther(tot));
    const prevIdx=i-1; let ros=null; if(prevIdx>=0){ const tp=Number(ethers.formatEther(await c.totalMes(meses[prevIdx]))); if(tp>0) ros=poolsUSD[prevIdx]/tp*100; }
    k(1,bnb(semana),px?('≈ '+usd(semana*px)+' · pro rata of this month'):'pro rata of this month');
    k(2,bnb(mesPool),(px?'≈ '+usd(mesUSD)+' · ':'')+'closes '+nomMes(mes)+' · '+usd(paidMes)+' paid by users');
    k(3,bnb(anio),(px?'≈ '+usd(anioUSD)+' · ':'')+'pool created across the last 12 months');
    k(4,ros==null?'first month running':pct(ros),ros==null?'available once a full month closes':'last closed month: pool ÷ what users paid','Return on spend');
    grafica(meses,revN,poolsUSD);
    await libro(c,px,mes);
  } else {
    const dias=Math.round((Date.UTC(2026,11,25,23,0,0)-Date.now())/864e5);
    $('rw-state').className='rw-pill wait'; $('rw-state').textContent='Goes live on 25 Dec 2026, when the 48 hour upgrade timelock ends'+(dias>0?' ('+dias+' day'+(dias===1?'':'s')+' left)':'')+'.';
    let gen=0n,stk=0n,ops=0n,wal=0n; try{ [gen,stk,ops,wal]=await Promise.all([cb.generadoTotalUSD(),cb.aStakingTotalUSD(),cb.operacionesTotal(),cb.walletsUnicas()]); }catch(_){}
    const genN=Number(ethers.formatEther(gen)), stkN=Number(ethers.formatEther(stk));
    const mesesAct=Math.max(1,revN.filter(v=>v>0).length); const poolMes=stkN/2/mesesAct;
    k(1,usd(poolMes*7/30),'projection from activity to date','Projected pool · 7 days');
    k(2,usd(poolMes),'projection: half of what services sent to Rewards, per active month','Projected pool · monthly');
    k(3,usd(poolMes*12),'projection at current activity','Projected pool · 12 months');
    k(4,genN>0?pct(stkN/2/genN*100):'0.00%','projected: pool ÷ what users paid, to date','Projected return on spend');
    const share=genN>0?stkN/2/genN:0; grafica(meses,revN,revN.map(v=>v*share));
    $('rw-ch-t').textContent='platform revenue (real) and projected pool';
    $('rw-led-t').textContent='opens with the first payment after 25 Dec';
    $('rw-tabla').innerHTML=`<div class="rw-empty">${Number(ops).toLocaleString()} payments from ${Number(wal)} wallets have been recorded so far (${usd(genN)}). From 25 Dec every new payment credits its wallet here, and this table shows each wallet, what it paid and what it received.</div>`;
  }
}
function grafica(meses,rev,pool){ const box=$('rw-chart'); if(!box)return; const mx=Math.max(1e-9,...rev,...pool);
  box.innerHTML=meses.map((m,i)=>`<div class="rw-bar"><b>${usd(rev[i])}</b><div style="display:flex;gap:2px;align-items:flex-end;height:100%"><i style="flex:1;height:${Math.max(1.5,rev[i]/mx*100)}%"></i><i class="p" style="flex:1;height:${Math.max(1.5,pool[i]/mx*100)}%"></i></div><u>${nomMes(m)}</u></div>`).join(''); }
async function libro(c,px,mes){
  try{ const N=Number(await c.nParticipantes()); let rows=[];
    for(let d=0; d<N; d+=100){ const [ws,usdP,cbB]=await c.libro(CERO,d,100); const [, ,cbW]=await c.libro(WBNB,d,100); ws.forEach((w,i)=>rows.push({w,usd:Number(ethers.formatEther(usdP[i])),bnb:Number(ethers.formatEther(cbB[i]+cbW[i]))})); }
    const tot=Number(ethers.formatEther(await c.totalMes(mes)));
    const pesos=await Promise.all(rows.map(r=>c.pesoMes(mes,r.w))); rows.forEach((r,i)=>{ r.mes=Number(ethers.formatEther(pesos[i])); r.share=tot>0?r.mes/tot*100:0; });
    rows.sort((a,b)=>b.bnb-a.bnb||b.usd-a.usd); const me=(cuenta()||'').toLowerCase(); const maxB=Math.max(1e-9,...rows.map(r=>r.bnb));
    $('rw-led-t').textContent=rows.length+' wallet'+(rows.length===1?'':'s')+' · live';
    $('rw-tabla').innerHTML=rows.length?`<table><thead><tr><th>#</th><th>Wallet</th><th class="r">Paid, total</th><th class="r">Share this month</th><th class="r">Received</th></tr></thead><tbody>${rows.slice(0,100).map((r,i)=>`<tr class="${r.w.toLowerCase()===me?'me':''}"><td><span class="rw-rank">${i+1}</span></td><td><a href="https://bscscan.com/address/${r.w}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">${corto(r.w)}</a>${r.w.toLowerCase()===me?' <span style="color:var(--gold)">you</span>':''}</td><td class="r d">${usd(r.usd)}</td><td class="r d">${pct(r.share)}</td><td class="r g"><span class="rw-track"><i style="width:${r.bnb/maxB*100}%"></i></span>${bnb(r.bnb)}${px?' <span class="d">'+usd(r.bnb*px)+'</span>':''}</td></tr>`).join('')}</tbody></table>`:'<div class="rw-empty">No paying wallets yet this cycle. The first payment opens the ledger.</div>';
  }catch(e){ console.warn('[rewards]',e); $('rw-tabla').innerHTML='<div class="rw-empty">Could not read the ledger right now.</div>'; }
}
async function tu(){
  const box=$('rw-you'); if(!box)return; const a=cuenta();
  if(!a){ $('rw-you-t').textContent='no wallet'; box.innerHTML='<div class="rw-empty">Connect your wallet (top right) to see your share, your estimate and what you can claim.</div>'; return; }
  if(!(await esV2())){ $('rw-you-t').textContent=corto(a); box.innerHTML='<div class="rw-empty">Your participation starts with your first payment after 25 Dec 2026.</div>'; return; }
  try{ const c=new ethers.Contract(REWARDS,ABI,lector()); const px=await precioBNB();
    const [est,pen,hist,pB,pW]=await Promise.all([c.estimacionMesActual(a),c.pendienteRecompensas(a),c.pagadoUSDHist(a),c.pagadoA(a,CERO),c.pagadoA(a,WBNB)]);
    const estB=Number(ethers.formatEther(est.montos.reduce((s,v)=>s+v,0n))), penB=Number(ethers.formatEther(pen.montos.reduce((s,v)=>s+v,0n))), rec=Number(ethers.formatEther(pB+pW));
    const share=est.total>0n?Number(est.peso*10000n/est.total)/100:0;
    $('rw-you-t').textContent=corto(a);
    box.innerHTML=`<div class="rw-kv big"><span>Claimable now</span><b>${bnb(penB)}</b></div>
      <div class="rw-kv"><span>Paid this month</span><b>${usd(ethers.formatEther(est.peso))}</b></div>
      <div class="rw-kv"><span>Your share of the pool</span><b class="g">${pct(share)}</b></div>
      <div class="rw-kv"><span>Estimate for ${nomMes(est.mes)}</span><b>${bnb(estB)}${px?' <span style="color:#9aa4af">'+usd(estB*px)+'</span>':''}</b></div>
      <div class="rw-kv"><span>Received so far</span><b class="g">${bnb(rec)}</b></div>
      <div class="rw-kv"><span>Paid to the platform, total</span><b>${usd(ethers.formatEther(hist))}</b></div>
      <div style="margin-top:12px;display:flex;gap:8px;align-items:center"><button class="rw-btn" id="rw-claim2" ${penB>0?'':'disabled'}>${penB>0?'Claim '+bnb(penB):'Nothing to claim yet'}</button><span style="font-size:11.5px;color:#7d8794">Estimates move with every payment until the month closes.</span></div>`;
    $('rw-claim2').onclick=reclamar;
  }catch(e){ console.warn('[rewards]',e); box.innerHTML='<div class="rw-empty">Could not read your data right now.</div>'; }
}
async function reclamar(){
  if(!cuenta()){ try{await wallet.conectar();}catch(_){ } chipWallet(); if(!cuenta())return; }
  if(!(await esV2())){ toast('Rewards go live on 25 Dec 2026.'); return; }
  try{ const signer=await new ethers.BrowserProvider(window.ethereum).getSigner(); const c=new ethers.Contract(REWARDS,ABI,signer);
    const pen=await c.pendienteRecompensas(cuenta()); if(!pen.montos.some(v=>v>0n)){ toast('Nothing to claim yet. Rewards are claimable once the month closes.'); return; }
    toast('Confirm in your wallet…'); const tx=await c.reclamarRecompensas(); toast('Sent. Waiting for confirmation…'); await tx.wait(); toast('Rewards received in your wallet.'); cargar(); tu();
  }catch(e){ toast((e&&(e.shortMessage||e.reason||e.message)||'Could not claim').slice(0,120)); }
}
/* Aviso en el navegador cuando la wallet conectada recibe un pago (reclamable o cobrado sube). Solo mientras la
   pestaña exista: no hay servidor detrás. Preferencia por wallet en localStorage. */
const KBELL=a=>'rw-bell-'+(a||'').toLowerCase();
function bellOn(){ const a=cuenta(); return !!(a&&localStorage.getItem(KBELL(a))==='1'&&'Notification' in window&&Notification.permission==='granted'); }
function pintarCampana(){ const b=$('rw-bell'); if(!b)return; b.classList.toggle('on',bellOn()); b.title=bellOn()?'Notifications on for this wallet in this browser. Click to turn off.':'Notify me in this browser when this wallet receives a payment'; }
async function campana(){
  const a=cuenta(); if(!a){ try{await wallet.conectar();}catch(_){ } chipWallet(); if(!cuenta())return; }
  if(bellOn()){ localStorage.removeItem(KBELL(cuenta())); pintarCampana(); toast('Notifications off.'); return; }
  if(!('Notification' in window)){ toast('This browser does not support notifications.'); return; }
  let p=Notification.permission; if(p!=='granted') p=await Notification.requestPermission();
  if(p!=='granted'){ toast('Notifications are blocked for this site in your browser.'); return; }
  localStorage.setItem(KBELL(cuenta()),'1'); pintarCampana(); toast('You will be notified here when this wallet receives a payment.'); vigilar(true);
}
let _ultimo=null;
async function vigilar(reset){
  if(!bellOn()||!(await esV2()))return; const a=cuenta();
  try{ const c=new ethers.Contract(REWARDS,ABI,lector()); const [pen,pB,pW]=await Promise.all([c.pendienteRecompensas(a),c.pagadoA(a,CERO),c.pagadoA(a,WBNB)]);
    const claim=pen.montos.reduce((s,v)=>s+v,0n), rec=pB+pW; const key=a.toLowerCase();
    if(reset||!_ultimo||_ultimo.key!==key){ _ultimo={key,claim,rec}; return; }
    if(rec>_ultimo.rec) new Notification('DecFreedom Rewards',{body:'Payment received: '+bnb(ethers.formatEther(rec-_ultimo.rec))+' sent to '+corto(a)+'.',icon:'/assets/img/cco-32.png'});
    else if(claim>_ultimo.claim) new Notification('DecFreedom Rewards',{body:'You can claim '+bnb(ethers.formatEther(claim))+'. Open Rewards and press Claim.',icon:'/assets/img/cco-32.png'});
    _ultimo={key,claim,rec};
  }catch(_){}
}
function toast(t){ let e=document.querySelector('#rw .rw-toast'); if(!e){ e=document.createElement('div'); e.className='rw-toast'; $('rw').appendChild(e); } e.textContent=t; clearTimeout(e._t); e._t=setTimeout(()=>e.remove(),4200); }
function como(){
  if($('rw-modal'))return; const m=document.createElement('div'); m.id='rw-modal'; m.style.cssText='position:fixed;inset:0;z-index:998;background:rgba(0,0,0,.72);display:grid;place-items:center;padding:20px';
  m.innerHTML=`<div style="max-width:600px;width:100%;background:#0b0d10;border:1px solid rgba(232,184,75,.35);border-radius:16px;padding:22px 22px 16px;color:#eaecef;font-size:13.5px;line-height:1.6;box-shadow:0 30px 80px rgba(0,0,0,.7)">
    <h3 style="margin:0 0 10px;color:#E8B84B">How Rewards works</h3>
    <p style="margin:0 0 8px"><b>Source.</b> Every DecFreedom contract that charges something sends part of that charge to the Rewards contract. On arrival it is split: half to the team wallets, half to the month's pool.</p>
    <p style="margin:0 0 8px"><b>Participants.</b> Any wallet that paid for a service during the month. The accounting contract credits each payment in USD when it happens. Team wallets pay nothing, so they never participate.</p>
    <p style="margin:0 0 8px"><b>Split.</b> Your share = what you paid that month ÷ what everyone paid that month. A month with no paying wallets carries its pool to the next.</p>
    <p style="margin:0 0 8px"><b>Claim.</b> After the month closes, one signature sends your BNB to your wallet. Unclaimed months accumulate.</p>
    <p style="margin:0 0 8px"><b>Contracts.</b> Rewards ${REWARDS} (formerly Staking) · Contabilidad ${CONTAB}. Every figure on this page is read from them in your browser.</p>
    <p style="margin:0"><b>What it is not.</b> Not a deposit, not staking, not a yield product. Nobody can hold or move your money and no return is promised. The team cannot withdraw the pool: the contract refuses.</p>
    <div style="text-align:right;margin-top:12px"><button id="rw-cerrar" style="height:36px;padding:0 14px;border-radius:9px;border:1px solid #c79426;background:linear-gradient(180deg,#f7db8d,#E8B84B 46%,#c79426);color:#241900;font-weight:700;cursor:pointer">Got it</button></div></div>`;
  document.body.appendChild(m); m.onclick=e=>{ if(e.target===m||e.target.id==='rw-cerrar') m.remove(); };
}
