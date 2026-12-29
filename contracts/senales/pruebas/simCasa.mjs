// v2.1 · Simulación en BSC REAL con eth_call + state override: nueva implementación detrás del proxy real (slot ERC-1967)
// y este helper como owner2 (solo dentro de la simulación). No firma ni envía nada.
import { ethers } from 'ethers'; import fs from 'fs';
const RPC = process.env.BSC_RPC || 'https://bsc-rpc.publicnode.com';
const prov = new ethers.JsonRpcProvider(RPC, 56, { staticNetwork: true });
const H = JSON.parse(fs.readFileSync('simHelper.json','utf8')); const ART = JSON.parse(fs.readFileSync('artifactsSe.json','utf8'));
const PROXY='0x74a12c374f9bc02f79db053e4e47de54c42d1092', STK='0xdC4802d8871cEf57A34e4e0E3b1a87226a4A84C4', OWNER='0x97e01a1C430E0cC826AcA6e9BE643721e45BCA7d';
const HELPER='0x00000000000000000000000000000000005e5a1e', CALLER='0x4b38ab60f87184bedcdeae098555e13674632b44', IMPL21='0x00000000000000000000000000000000002100c1';
const ESOWNER_SLOT=4;
const SLOT1967='0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';
const pad=a=>ethers.zeroPadValue(a,32);
const slotMap=(addr,i)=>ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(['address','uint256'],[addr,i]));   // mapping(address=>bool) en slot i
const ids=['atlas','nova','helios','tide','argos','forge'];
const dirs=ids.map(id=>ethers.getAddress('0x'+ethers.id('decfreedom:casa:'+id).slice(26)));
const E18=10n**18n; const precios=ids.map(()=>[3n*E18,15n*E18,99n*E18]); const alias_=ids.map(i=>i[0].toUpperCase()+i.slice(1));
const iface=new ethers.Interface(H.abi);
const overrides={ [HELPER]:{code:H.deployed}, [IMPL21]:{code:ART.S.deployed}, [CALLER]:{balance:'0x'+(10n**21n).toString(16)},
  [PROXY]:{ stateDiff:{ [SLOT1967]: pad(IMPL21), ['0x'+(1).toString(16).padStart(64,'0')]: pad(HELPER), [slotMap(HELPER,ESOWNER_SLOT)]: '0x'+'1'.padStart(64,'0') } } };   // slot 1 = owner2, esOwner[helper]=true
const iS=new ethers.Interface(ART.S.abi);
const call=async(to,data,from=CALLER)=>prov.send('eth_call',[{from,to,data,gas:'0x1312D00'},'latest',overrides]);
try {
  const implViva=await prov.getStorage(PROXY,SLOT1967); console.log('impl viva en cadena:', '0x'+implViva.slice(26), '→ simulada:', IMPL21);
  // 1) el owner REAL (0x97e0) da de alta a la casa en una eth_call aparte (prueba de autorización real)
  const dAlta=iS.encodeFunctionData('registrarAnalistasCasa',[dirs,precios,alias_]);
  await call(PROXY,dAlta,OWNER); console.log('PASS el owner real puede dar de alta a los 6 (eth_call desde 0x97e0)');
  let noOwner=false; try{ await call(PROXY,dAlta,'0x000000000000000000000000000000000000dEaD'); }catch(e){ noOwner=true; } console.log((noOwner?'PASS':'FAIL')+' un tercero no puede dar de alta');
  // 2) flujo completo con el helper como owner2
  const ret=await prov.send('eth_call',[{from:CALLER,to:HELPER,data:iface.encodeFunctionData('runCasa',[PROXY,STK,OWNER,dirs,precios,alias_]),value:'0x'+(E18).toString(16),gas:'0x1312D00'},'latest',overrides]);
  const c=iface.decodeFunctionResult('runCasa',ret)[0];
  const f=w=>ethers.formatEther(w);
  console.log(`analistas: ${c.nAntes} → ${c.nDespues} · esCasa ${c.esCasa} · licencia válida ${c.licenciaOk} · mensual ${f(c.pMes)} BNB`);
  console.log(`la dirección de la casa recibió ${f(c.casaDelta)} · owner1 real ${f(c.ownerDelta)} · owner2 (helper) ${f(c.helperDelta)} · staking +${f(c.stkDelta)} · acceso ${c.acceso}`);
  let fallos=0; const ok=(b,m)=>{console.log((b?'  PASS ':'  FAIL ')+m); if(!b)fallos++;};
  ok(c.nDespues-c.nAntes===6n,'6 analistas de la casa dados de alta');
  ok(c.esCasa&&c.licenciaOk,'marcados como casa y con licencia que no caduca');
  ok(c.casaDelta===0n,'la dirección de la casa no recibe nada');
  ok(c.stkDelta===c.pMes/10n,'10 % al staking real');
  ok(c.helperDelta>=c.pMes*45n/100n-2n&&c.helperDelta<=c.pMes*45n/100n+2n,'owner2 recibe 45 % (mitad del 75 % + 15 %)');
  ok(c.ownerDelta>=c.pMes*45n/100n-2n,'owner1 recibe 45 % (+ lo que le reparte el staking real)');
  ok(c.acceso,'el pagador queda con acceso');
  console.log(fallos?'\nHAY FALLOS: '+fallos:'\nTODO OK (v2.1 simulada detrás del proxy real)'); if(fallos)process.exit(1);
} catch(e){ console.error('eth_call falló:', e.shortMessage||e.message, e.info?.error?.data||e.error?.data||''); process.exit(1); }
