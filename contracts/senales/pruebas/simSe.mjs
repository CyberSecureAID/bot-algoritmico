// Simulación en BSC mainnet REAL con eth_call + state override: oráculo, staking y contabilidad de verdad. No firma ni envía nada.
import { ethers } from 'ethers'; import fs from 'fs';
const RPC = process.env.BSC_RPC || 'https://bsc-rpc.publicnode.com';
const prov = new ethers.JsonRpcProvider(RPC, 56, { staticNetwork: true });
const H = JSON.parse(fs.readFileSync('simHelper.json','utf8'));
const ORA='0xf51bf11D8C8905bc044B7Fb3B002Bf3F84c977f3', CONT='0x7FdE85E0bD53208F380980cfE317A9D4982434Ab', STK='0xdC4802d8871cEf57A34e4e0E3b1a87226a4A84C4', USDT='0x55d398326f99059fF775485246999027B3197955', OWNER='0x97e01a1C430E0cC826AcA6e9BE643721e45BCA7d';
const HELPER='0x00000000000000000000000000000000005e5a1e', CALLER='0x4b38ab60f87184bedcdeae098555e13674632b44';
const cands=[0,1,2].map(n=>ethers.getCreateAddress({from:HELPER,nonce:n}));   // impl, proxy según nonce inicial 0 o 1
const slot=(addr,i)=>ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(['address','uint256'],[addr,i]));
const one='0x'+'1'.padStart(64,'0');
const stkState={}, contState={}; for(const c of cands){ stkState[slot(c,19)]=one; contState[slot(c,3)]=one; }
const iface=new ethers.Interface(H.abi);
const REAL=process.env.PROXY_REAL; const data=REAL?iface.encodeFunctionData('runReal',[REAL,ORA,CONT,STK,OWNER]):iface.encodeFunctionData('run',[ORA,CONT,STK,USDT,OWNER]); console.log(REAL?'MODO: proxy REAL '+REAL+' (sin desplegar nada, sin overrides de autorización)':'MODO: proxy nuevo de prueba');
const overrides={ [HELPER]:{code:H.deployed}, [CALLER]:{balance:'0x'+(10n**21n).toString(16)} };   // staking y contabilidad REALES, sin overrides (ya autorizados por el owner el 28 dic)
const value='0x'+(10n**18n).toString(16);   // 1 BNB para cubrir licencia + 2 subs + 1 señal
try {
  const ret=await prov.send('eth_call',[{from:CALLER,to:HELPER,data,value,gas:'0x1312D00'},'latest',overrides]);
  const r=iface.decodeFunctionResult(REAL?'runReal':'run',ret)[0];
  const f=x=>ethers.formatEther(x);
  const p=await (new ethers.Contract(ORA,['function precioUSD(address) view returns (uint256)'],prov)).precioUSD(ethers.ZeroAddress);
  const usd=w=>(Number(f(w))*Number(f(p))).toFixed(4);
  console.log('impl creada en', r.impl, '· proxy', r.proxy);
  console.log('BNB/USD oráculo real:', f(p));
  console.log('licencia:', f(r.licWei),'BNB =', usd(r.licWei),'USD   mensual:', f(r.pMes),'BNB =',usd(r.pMes),'USD   señal:', f(r.pSen),'BNB =',usd(r.pSen),'USD');
  console.log('staking REAL recibió (origenAportado):', f(r.stkDelta),'BNB =',usd(r.stkDelta),'USD   | fondo del mes +', f(r.fondoDelta),'BNB (50 % de lo recibido)');
  console.log('owner 0x97e0 recibió:', f(r.ownerDelta),'BNB =',usd(r.ownerDelta),'USD   | referidor recibió:', f(r.refDelta),'BNB =',usd(r.refDelta),'USD');
  console.log('Contabilidad REAL: +'+r.contOps+' operaciones, +'+Number(f(r.contUSD)).toFixed(2)+' USD brutos');
  console.log('acceso mensual a1:', r.accesoMes, '('+r.dias+' días) · acceso señal suelta a2:', r.accesoSenal, '· BNB sobrante en helper:', f(r.sobra));
  // comprobaciones
  const esp = {
    stk: r.licWei*2n/22n + r.pMes*1000n/10000n + r.pSen*1000n/10000n,          // 2 USD licencia + 10 % sub a1 + 10 % señal a2 (sin referido)
    ref: r.pMes*1000n/10000n,                                                   // 10 % de la sub de a2 (con referido)
    own: (r.licWei - r.licWei*2n/22n) + (r.pMes*1500n/10000n)*2n + r.pSen*1500n/10000n + r.stkDelta/2n, // owners: 20 USD + 15 % x3 + 50 % de lo del staking (owner1=owner2=OWNER, recibe las dos mitades)
  };
  const ok=(c,m)=>{console.log((c?'  PASS ':'  FAIL ')+m); if(!c)process.exitCode=1;};
  ok(r.stkDelta===esp.stk,'staking recibió exactamente 2 USD + 10 % + 10 %');
  const cerca=(a,b,t=4n)=>(a>b?a-b:b-a)<=t;   // tolerancia de redondeo: el staking parte cada depósito por separado
  ok(cerca(r.fondoDelta,r.stkDelta/2n),'el 50 % de lo recibido entró al fondo del mes del staking');
  ok(r.refDelta===esp.ref,'el referidor cobró el 10 % de la suscripción referida');
  console.log('  (diferencia owner real vs esperado:', (r.ownerDelta>esp.own?r.ownerDelta-esp.own:esp.own-r.ownerDelta).toString(), 'wei)'); ok(cerca(r.ownerDelta,esp.own,20n),'owner cobró 20 USD de licencia + 15 % de cada pago + su 50 % del staking');
  ok(r.contOps===4n,'Contabilidad registró 4 operaciones');
  ok(r.accesoMes&&r.accesoSenal&&r.dias===30n,'accesos correctos');
  console.log(process.exitCode?'\nHAY FALLOS':'\nTODO OK (simulación en cadena real)');
} catch(e){ console.error('eth_call falló:', e.shortMessage||e.message, e.info?.error?.data||''); process.exit(1); }
