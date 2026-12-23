/* Rewards · la antigua sección Staking. Lee el contrato de Recompensas (mismo proxy del Staking) y
   Contabilidad. Hasta que el upgrade de 48 h se ejecute, el contrato vivo es v1 y las lecturas nuevas
   fallan: la página lo dice con fecha en vez de inventar cifras. */
import * as ethers from './vendor/ethers-6.13.4.min.js?v=129';
import * as wallet from './wallet.js?v=130';

const REWARDS='0xdC4802d8871cEf57A34e4e0E3b1a87226a4A84C4';
const CONTAB ='0x7FdE85E0bD53208F380980cfE317A9D4982434Ab';
const ORACULO='0xf51bf11D8C8905bc044B7Fb3B002Bf3F84c977f3';
const WBNB='0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', CERO='0x0000000000000000000000000000000000000000';
const LANZAMIENTO=Date.UTC(2026,11,25,23,0,0);   // ejecutable desde 25 dic 2026 22:57 UTC
const RPCS=['https://bsc-dataseed.binance.org','https://bsc-rpc.publicnode.com','https://rpc.ankr.com/bsc'];
const ABI=[
  'function mesActual() view returns (uint256)','function totalMes(uint256) view returns (uint256)','function fondoMes(uint256,address) view returns (uint256)',
  'function pesoMes(uint256,address) view returns (uint256)','function nParticipantes() view returns (uint256)',
  'function libro(address token,uint256 desde,uint256 n) view returns (address[] ws,uint256[] usdPagado,uint256[] cobrado)',
  'function pendienteRecompensas(address) view returns (address[] tokens,uint256[] montos)',
  'function estimacionMesActual(address) view returns (uint256 mes,uint256 peso,uint256 total,address[] tokens,uint256[] montos)',
  'function pagadoA(address,address) view returns (uint256)','function pagadoUSDHist(address) view returns (uint256)','function deudaToken(address) view returns (uint256)',
  'function reclamarRecompensas()','function owner1() view returns (address)'];
const ABI_C=['function generadoTotalUSD() view returns (uint256)','function operacionesTotal() view returns (uint256)','function walletsUnicas() view returns (uint256)'];
const ABI_O=['function precioUSD(address) view returns (uint256)'];
const $=id=>document.getElementById(id);
const lector=()=>new ethers.JsonRpcProvider(RPCS[Math.floor(Math.random()*RPCS.length)],56,{staticNetwork:true});
const cuenta=()=>wallet.cuentaActual();
const fmtUSD=v=>'$'+Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtBNB=v=>Number(v).toLocaleString('en-US',{maximumFractionDigits:5});
const corto=a=>a.slice(0,6)+'…'+a.slice(-4);
const nomMes=k=>['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][(Number(k)%100)-1]+' '+Math.floor(Number(k)/100);
let _px=0, _v2=null;

function estilos(){ if($('rw-css'))return; const s=document.createElement('style'); s.id='rw-css'; s.textContent=`
  #rw{color:#eaecef;font-family:var(--display)}
  #rw .rw-hero{position:relative;text-align:left;border:1px solid rgba(232,184,75,.28);border-radius:18px;padding:30px 30px 30px;overflow:hidden;
    background:linear-gradient(160deg,rgba(14,17,22,.92),rgba(5,7,10,.96));box-shadow:0 30px 70px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.05)}
  #rw .rw-hero::before{content:"";position:absolute;inset:-40% -10% auto auto;width:520px;height:520px;border-radius:50%;background:radial-gradient(circle,rgba(232,184,75,.18),transparent 62%);pointer-events:none}
  #rw .rw-eye{font-family:var(--mono);font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:var(--gold);margin:0 0 12px}
  #rw h1{font-size:clamp(28px,3.4vw,42px);line-height:1.06;margin:0 0 12px;letter-spacing:-.02em;text-align:left}
  #rw .rw-lead{font-size:15.5px;line-height:1.65;color:#aab3bd;max-width:62ch;margin:0;text-align:left}
  #rw .rw-hero .rw-row{display:flex;gap:10px;flex-wrap:wrap;margin-top:22px;align-items:center;justify-content:flex-start}
  #rw .rw-btn{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 16px;border-radius:10px;border:1px solid rgba(232,184,75,.45);background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#1a1205;font-weight:700;font-size:13.5px;cursor:pointer;box-shadow:0 8px 22px rgba(232,184,75,.22)}
  #rw .rw-btn.g{background:transparent;color:var(--gold);box-shadow:none}
  #rw .rw-btn:disabled{opacity:.5;cursor:default}
  #rw .rw-pill{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 11px;border-radius:999px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);font-family:var(--mono);font-size:11px;color:#9aa4af}
  #rw .rw-pill i{width:6px;height:6px;border-radius:50%;background:#5fe39a;box-shadow:0 0 8px #5fe39a}
  #rw .rw-pill.wait i{background:var(--gold);box-shadow:0 0 8px var(--gold)}
  #rw .rw-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:14px}
  #rw .rw-st{border:1px solid var(--line);border-radius:14px;padding:16px 16px 14px;background:rgba(10,14,19,.86);backdrop-filter:blur(6px)}
  #rw .rw-st b{display:block;font-family:var(--mono);font-size:24px;color:var(--gold);letter-spacing:-.01em}
  #rw .rw-st span{display:block;font-size:12px;color:var(--ink3);margin-top:4px;line-height:1.4}
  #rw .rw-st small{display:block;font-family:var(--mono);font-size:11px;color:#6b7580;margin-top:6px}
  #rw .rw-grid{display:grid;grid-template-columns:1.15fr .85fr;gap:14px;margin-top:14px;align-items:start}
  #rw .rw-box{border:1px solid var(--line);border-radius:16px;background:rgba(10,14,19,.9);padding:18px}
  #rw .rw-box h3{margin:0 0 4px;font-size:15px}
  #rw .rw-box .rw-sub{font-size:12.5px;color:var(--ink3);margin:0 0 14px;line-height:1.5}
  #rw table{width:100%;border-collapse:collapse;font-size:13px}
  #rw th{font-family:var(--mono);font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:#6b7580;text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);font-weight:600}
  #rw td{padding:9px 8px;border-bottom:1px solid rgba(255,255,255,.05);font-family:var(--mono);font-size:12.5px}
  #rw td.w{color:#eaecef}#rw td.n{text-align:right;color:#c9d1d9}#rw td.g{text-align:right;color:var(--gold)}
  #rw tr.me td{background:rgba(232,184,75,.06)}
  #rw .rw-rank{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:7px;background:rgba(232,184,75,.12);color:var(--gold);font-size:11px;margin-right:8px}
  #rw .rw-you .rw-kv{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid rgba(255,255,255,.05);font-size:13px}
  #rw .rw-you .rw-kv b{font-family:var(--mono);color:var(--gold);font-weight:600}
  #rw .rw-you .rw-kv span{color:#9aa4af}
  #rw .rw-empty{padding:18px 6px;color:var(--ink3);font-size:13px;text-align:center;line-height:1.6}
  #rw .rw-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:14px}
  #rw .rw-step{border:1px solid var(--line);border-radius:14px;padding:16px;background:rgba(10,14,19,.86)}
  #rw .rw-step i{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:9px;background:rgba(232,184,75,.12);color:var(--gold);font-family:var(--mono);font-style:normal;font-size:12px;margin-bottom:10px}
  #rw .rw-step b{display:block;font-size:14px;margin-bottom:4px}
  #rw .rw-step p{margin:0;font-size:12.5px;line-height:1.55;color:#9aa4af}
  #rw .rw-note{margin-top:14px;font-size:12px;line-height:1.6;color:var(--ink3);border-top:1px dashed rgba(255,255,255,.08);padding-top:12px}
  #rw .rw-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:999;padding:12px 18px;border-radius:12px;background:#0c0d11;border:1px solid var(--line);color:#eaecef;font-size:13px;box-shadow:0 18px 44px rgba(0,0,0,.6)}
  @media(max-width:900px){#rw .rw-stats{grid-template-columns:1fr 1fr}#rw .rw-grid,#rw .rw-steps{grid-template-columns:1fr}#rw .rw-hero{padding:22px}}
`; document.head.appendChild(s); }

export function montarRewards(cont){
  estilos();
  const antes=Date.now()<LANZAMIENTO;
  cont.innerHTML=`<div id="rw">
    <section class="rw-hero">
      <p class="rw-eye">Rewards</p>
      <h1>Use the platform.<br>Share in what it earns.</h1>
      <p class="rw-lead">Every month, half of what DecFreedom charges across all its services goes into a pool. It is split among the wallets that paid for a service that month, in proportion to what they paid. No deposits, no lock, nothing to stake: the contract never holds your money.</p>
      <div class="rw-row">
        <button class="rw-btn" id="rw-claim">Claim my rewards</button>
        <button class="rw-btn g" id="rw-how">How it works</button>
        <span class="rw-pill ${antes?'wait':''}" id="rw-state"><i></i>${antes?'Launches 25 Dec 2026, after the 48 hour upgrade timelock':'Live · reading the chain'}</span>
      </div>
    </section>
    <div class="rw-stats">
      <div class="rw-st"><b id="rw-pool">…</b><span>This month's pool</span><small id="rw-pool2"></small></div>
      <div class="rw-st"><b id="rw-paid">…</b><span>Paid by users this month, USD</span><small id="rw-mes"></small></div>
      <div class="rw-st"><b id="rw-n">…</b><span>Wallets in the ledger</span><small>since launch</small></div>
      <div class="rw-st"><b id="rw-out">…</b><span>Paid out to users, total</span><small id="rw-out2"></small></div>
    </div>
    <div class="rw-grid">
      <div class="rw-box">
        <h3>Public ledger</h3>
        <p class="rw-sub">Who is earning and how much. Read live from the contract; anyone can verify it on BscScan.</p>
        <div id="rw-tabla"><div class="rw-empty">Reading the chain…</div></div>
      </div>
      <div class="rw-box rw-you">
        <h3>Your rewards</h3>
        <p class="rw-sub">Connect your wallet to see your share of this month and what you can claim.</p>
        <div id="rw-you"><div class="rw-empty"><button class="rw-btn" id="rw-conn">Connect wallet</button></div></div>
      </div>
    </div>
    <div class="rw-steps">
      <div class="rw-step"><i>1</i><b>Pay for any service</b><p>Analysis pass, Shield, Terminal, Launchpad, List Your Token, Swap. Each payment is credited to your wallet by the accounting contract.</p></div>
      <div class="rw-step"><i>2</i><b>The month closes</b><p>Half of everything the platform charged that month is in the pool. Your share is your payments divided by everyone's payments.</p></div>
      <div class="rw-step"><i>3</i><b>Claim, in your wallet</b><p>One click, one signature. You receive BNB directly. Months you did not claim stay yours and are paid together.</p></div>
    </div>
    <p class="rw-note">Rewards depend entirely on real activity: if the platform charges little, the pool is small. This is not a yield product and no return is promised. Contract: ${REWARDS} (Rewards, formerly Staking). Payments credited by Contabilidad ${CONTAB}.</p>
  </div>`;
  $('rw-how').onclick=como; $('rw-conn').onclick=async()=>{try{await wallet.conectar();}catch(_){}tu();};
  $('rw-claim').onclick=reclamar;
  cargar(); tu();
  if(wallet.alCambiar) wallet.alCambiar(()=>tu());
}
async function precioBNB(){ if(_px)return _px; try{ const o=new ethers.Contract(ORACULO,ABI_O,lector()); _px=Number(ethers.formatUnits(await o.precioUSD(CERO),18)); }catch(_){ _px=0; } return _px; }
async function esV2(){ if(_v2!==null)return _v2; try{ const c=new ethers.Contract(REWARDS,ABI,lector()); await c.nParticipantes(); _v2=true; }catch(_){ _v2=false; } return _v2; }
async function cargar(){
  const c=new ethers.Contract(REWARDS,ABI,lector());
  if(!(await esV2())){ ['rw-pool','rw-paid','rw-n','rw-out'].forEach(id=>$(id).textContent='—'); $('rw-tabla').innerHTML='<div class="rw-empty">The Rewards contract goes live on 25 Dec 2026, when the 48 hour upgrade timelock ends. Until then there is nothing to show, and we would rather show nothing than invent it.</div>'; return; }
  try{
    const mes=await c.mesActual(); const [tot,fB,fW,n]=await Promise.all([c.totalMes(mes),c.fondoMes(mes,CERO),c.fondoMes(mes,WBNB),c.nParticipantes()]);
    const px=await precioBNB(); const pool=Number(ethers.formatEther(fB+fW));
    $('rw-pool').textContent=fmtBNB(pool)+' BNB'; $('rw-pool2').textContent=px?('≈ '+fmtUSD(pool*px)):''; $('rw-paid').textContent=fmtUSD(ethers.formatEther(tot)); $('rw-mes').textContent=nomMes(mes)+' · closes at month end'; $('rw-n').textContent=String(n);
    const N=Number(n); let rows=[]; for(let d=0; d<N; d+=100){ const [ws,usd,cb]=await c.libro(CERO,d,100); const [, ,cw]=await c.libro(WBNB,d,100); ws.forEach((w,i)=>rows.push({w,usd:Number(ethers.formatEther(usd[i])),bnb:Number(ethers.formatEther(cb[i]+cw[i]))})); }
    const out=rows.reduce((a,r)=>a+r.bnb,0); $('rw-out').textContent=fmtBNB(out)+' BNB'; $('rw-out2').textContent=px?('≈ '+fmtUSD(out*px)):'';
    rows.sort((a,b)=>b.usd-a.usd); const me=(cuenta()||'').toLowerCase();
    $('rw-tabla').innerHTML=rows.length?`<table><thead><tr><th>#</th><th>Wallet</th><th style="text-align:right">Paid to the platform</th><th style="text-align:right">Received</th></tr></thead><tbody>${rows.slice(0,50).map((r,i)=>`<tr class="${r.w.toLowerCase()===me?'me':''}"><td><span class="rw-rank">${i+1}</span></td><td class="w"><a href="https://bscscan.com/address/${r.w}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">${corto(r.w)}</a></td><td class="n">${fmtUSD(r.usd)}</td><td class="g">${fmtBNB(r.bnb)} BNB</td></tr>`).join('')}</tbody></table>`:'<div class="rw-empty">No paying wallets yet this cycle. The first payment opens the ledger.</div>';
  }catch(e){ console.warn('[rewards]',e); $('rw-tabla').innerHTML='<div class="rw-empty">Could not read the chain right now. Try again in a moment.</div>'; }
}
async function tu(){
  const box=$('rw-you'); if(!box)return; const a=cuenta();
  if(!a){ box.innerHTML='<div class="rw-empty"><button class="rw-btn" id="rw-conn">Connect wallet</button></div>'; $('rw-conn').onclick=async()=>{try{await wallet.conectar();}catch(_){}tu();}; return; }
  if(!(await esV2())){ box.innerHTML='<div class="rw-empty">Connected as '+corto(a)+'. Your rewards appear here from 25 Dec 2026.</div>'; return; }
  try{ const c=new ethers.Contract(REWARDS,ABI,lector()); const px=await precioBNB();
    const [est,pen,hist,pB,pW]=await Promise.all([c.estimacionMesActual(a),c.pendienteRecompensas(a),c.pagadoUSDHist(a),c.pagadoA(a,CERO),c.pagadoA(a,WBNB)]);
    const estB=est.montos.reduce((s,v)=>s+v,0n), penB=pen.montos.reduce((s,v)=>s+v,0n);
    const share=est.total>0n?Number(est.peso*10000n/est.total)/100:0;
    box.innerHTML=`<div class="rw-kv"><span>Wallet</span><b>${corto(a)}</b></div>
      <div class="rw-kv"><span>Paid this month</span><b>${fmtUSD(ethers.formatEther(est.peso))}</b></div>
      <div class="rw-kv"><span>Your share this month</span><b>${share.toFixed(2)}%</b></div>
      <div class="rw-kv"><span>Estimated for ${nomMes(est.mes)}</span><b>${fmtBNB(ethers.formatEther(estB))} BNB${px?' · '+fmtUSD(Number(ethers.formatEther(estB))*px):''}</b></div>
      <div class="rw-kv"><span>Claimable now</span><b>${fmtBNB(ethers.formatEther(penB))} BNB</b></div>
      <div class="rw-kv"><span>Received so far</span><b>${fmtBNB(ethers.formatEther(pB+pW))} BNB</b></div>
      <div class="rw-kv"><span>Paid to the platform, total</span><b>${fmtUSD(ethers.formatEther(hist))}</b></div>
      <div style="margin-top:12px"><button class="rw-btn" id="rw-claim2" ${penB>0n?'':'disabled'}>${penB>0n?'Claim '+fmtBNB(ethers.formatEther(penB))+' BNB':'Nothing to claim yet'}</button></div>
      <p class="rw-sub" style="margin:10px 0 0">The month in progress is an estimate and changes with every payment. It becomes claimable when the month closes.</p>`;
    $('rw-claim2').onclick=reclamar;
  }catch(e){ console.warn('[rewards]',e); box.innerHTML='<div class="rw-empty">Could not read your data right now.</div>'; }
}
async function reclamar(){
  if(!cuenta()){ try{await wallet.conectar();}catch(_){ } if(!cuenta())return; }
  if(!(await esV2())){ toast('Rewards go live on 25 Dec 2026.'); return; }
  try{ const signer=await new ethers.BrowserProvider(window.ethereum).getSigner(); const c=new ethers.Contract(REWARDS,ABI,signer);
    const pen=await c.pendienteRecompensas(cuenta()); if(!pen.montos.some(v=>v>0n)){ toast('Nothing to claim yet. Rewards are claimable once the month closes.'); return; }
    toast('Confirm in your wallet…'); const tx=await c.reclamarRecompensas(); toast('Sent. Waiting for confirmation…'); await tx.wait(); toast('Rewards received in your wallet.'); cargar(); tu();
  }catch(e){ toast((e&&(e.shortMessage||e.reason||e.message)||'Could not claim').slice(0,120)); }
}
function toast(t){ let e=document.querySelector('#rw .rw-toast'); if(!e){ e=document.createElement('div'); e.className='rw-toast'; document.getElementById('rw').appendChild(e); } e.textContent=t; clearTimeout(e._t); e._t=setTimeout(()=>e.remove(),4200); }
function como(){
  if($('rw-modal'))return; const m=document.createElement('div'); m.id='rw-modal'; m.style.cssText='position:fixed;inset:0;z-index:998;background:rgba(0,0,0,.72);display:grid;place-items:center;padding:20px';
  m.innerHTML=`<div style="max-width:620px;width:100%;background:#0b0d10;border:1px solid rgba(232,184,75,.35);border-radius:16px;padding:24px 24px 18px;color:#eaecef;font-size:14px;line-height:1.65;box-shadow:0 30px 80px rgba(0,0,0,.7)">
    <h3 style="margin:0 0 10px;color:#E8B84B">How Rewards works</h3>
    <p><b>Where the money comes from.</b> Every DecFreedom contract that charges something (Analysis pass, Shield, Terminal, Launchpad, List Your Token, Swap) sends part of that charge to the Rewards contract. The contract splits it the moment it arrives: half to the platform team, half to the month's pool. Nothing stays in anyone's hands.</p>
    <p><b>Who participates.</b> Any wallet that paid for a service during the month. The accounting contract credits each payment in USD at the time it happens. Team wallets pay nothing, so they never participate.</p>
    <p><b>How it is split.</b> Your share of the pool = what you paid that month ÷ what everyone paid that month. If a month has no paying wallets, its pool carries over to the next.</p>
    <p><b>How you get it.</b> After the month closes, press Claim. One signature, BNB sent to your wallet. Unclaimed months accumulate and are paid together.</p>
    <p><b>What it is not.</b> Not a deposit, not staking, not a yield product. Nobody can lock, hold or move your money, and no return is promised: if the platform charges little, the pool is small. The team cannot withdraw the pool: the contract itself refuses.</p>
    <div style="text-align:right;margin-top:8px"><button class="rw-btn" id="rw-cerrar" style="height:36px;padding:0 14px;border-radius:9px;border:1px solid rgba(232,184,75,.45);background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#1a1205;font-weight:700;cursor:pointer">Got it</button></div></div>`;
  document.body.appendChild(m); m.onclick=e=>{ if(e.target===m||e.target.id==='rw-cerrar') m.remove(); };
}
