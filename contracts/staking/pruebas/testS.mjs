import { VM } from '@ethereumjs/vm'; import { Common, Chain, Hardfork } from '@ethereumjs/common'; import { LegacyTransaction } from '@ethereumjs/tx'; import { Block } from '@ethereumjs/block';
import { Address, hexToBytes, bytesToHex, Account } from '@ethereumjs/util'; import { ethers } from 'ethers'; import fs from 'fs';
const ART=JSON.parse(fs.readFileSync('artifactsS.json','utf8')); const common=new Common({chain:Chain.Mainnet,hardfork:Hardfork.Shanghai}); const vm=await VM.create({common});
const keys={owner:'0x'+'11'.repeat(32),o2:'0x'+'44'.repeat(32),u1:'0x'+'22'.repeat(32),u2:'0x'+'33'.repeat(32),svc:'0x'+'55'.repeat(32),otro:'0x'+'66'.repeat(32)};
const W={}; for(const k in keys){const w=new ethers.Wallet(keys[k]); W[k]={addr:w.address,pk:hexToBytes(keys[k])}; await vm.stateManager.putAccount(Address.fromString(w.address),Account.fromAccountData({balance:10n**24n}));}
let fallos=0; const ok=(c,m)=>{console.log((c?'  PASS ':'  FAIL ')+m); if(!c)fallos++;};
let NOW=1_766_000_000n; // 17 dic 2025
const blk=()=>Block.fromBlockData({header:{timestamp:NOW,gasLimit:30_000_000n}},{common});
async function tx(from,to,data,value=0n,gasLimit=8_000_000n){const acc=await vm.stateManager.getAccount(Address.fromString(from.addr));const t=LegacyTransaction.fromTxData({nonce:acc?acc.nonce:0n,gasPrice:10n,gasLimit,to:to?Address.fromString(to):undefined,value,data:hexToBytes(data)},{common}).sign(from.pk);const r=await vm.runTx({tx:t,skipBalance:true,block:blk()});return{ok:!r.execResult.exceptionError,err:r.execResult.exceptionError,ret:bytesToHex(r.execResult.returnValue),created:r.createdAddress?r.createdAddress.toString():null};}
async function call(to,data,from=W.otro.addr){const r=await vm.evm.runCall({to:Address.fromString(to),caller:Address.fromString(from),origin:Address.fromString(from),data:hexToBytes(data),gasLimit:10_000_000n,block:blk()});return{ok:!r.execResult.exceptionError,ret:bytesToHex(r.execResult.returnValue)};}
async function deploy(from,art,args=[],types=[]){const data=art.bytecode+(types.length?ethers.AbiCoder.defaultAbiCoder().encode(types,args).slice(2):'');const r=await tx(from,null,data);if(!r.ok)throw new Error('deploy '+r.err);return r.created;}
const bal=async a=>(await vm.stateManager.getAccount(Address.fromString(a)))?.balance??0n;
const iS1=new ethers.Interface(ART.S1.abi),iS2=new ethers.Interface(ART.S2.abi),iC1=new ethers.Interface(ART.C1.abi),iC2=new ethers.Interface(ART.C2.abi),iT=new ethers.Interface(ART.MockTok.abi);
const E18=10n**18n; const reason=r=>{try{return ethers.AbiCoder.defaultAbiCoder().decode(['string'],'0x'+r.ret.slice(10))[0];}catch{return (r.ret||'').slice(0,10);}};
const rd=async(at,iface,fn,args=[])=>{const r=await call(at,iface.encodeFunctionData(fn,args));if(!r.ok)throw new Error('call '+fn+' '+r.ret);return iface.decodeFunctionResult(fn,r.ret);};

// ── Despliegue como en produccion: Staking v1 + Contabilidad v1 detras de proxies ──
const s1=await deploy(W.owner,ART.S1); const S=await deploy(W.owner,ART.Proxy1967,[s1,iS1.encodeFunctionData('initialize',[W.owner.addr])],['address','bytes']);
const c1=await deploy(W.owner,ART.C1); const C=await deploy(W.owner,ART.Proxy1967,[c1,iC1.encodeFunctionData('initialize',[ethers.ZeroAddress])],['address','bytes']);
const WB=await deploy(W.svc,ART.MockTok,[W.svc.addr,1000n*E18],['address','uint256']);  // simula WBNB
await tx(W.owner,S,iS1.encodeFunctionData('autorizarContrato',[W.svc.addr,true]));
await tx(W.owner,C,iC1.encodeFunctionData('setReportador',[W.svc.addr,true]));
// algo acumulado en v1 (plataformaAcumulada) como hoy en produccion
let r=await tx(W.svc,S,iS1.encodeFunctionData('depositarRecompensaBNB',[10000]),E18/100n);
ok(r.ok&&(await rd(S,iS1,'plataformaAcumulada',[ethers.ZeroAddress]))[0]===E18/100n,'v1: sin stakers, 0.01 BNB queda en plataformaAcumulada (como hoy)');

// ── Upgrade Contabilidad (inmediato) ──
const c2=await deploy(W.owner,ART.C2); r=await tx(W.owner,C,iC1.encodeFunctionData('upgradeToAndCall',[c2,'0x'])); ok(r.ok,'Contabilidad: upgradeToAndCall OK');
ok((await rd(C,iC2,'operacionesTotal'))[0]===0n&&(await rd(C,iC2,'reportador',[W.svc.addr]))[0]===true,'Contabilidad: storage preservado (reportador sigue)');
r=await tx(W.owner,C,iC2.encodeFunctionData('setRecompensas',[S])); ok(r.ok,'Contabilidad.setRecompensas(staking)');

// ── Upgrade Staking con espera de 48h ──
const s2=await deploy(W.owner,ART.S2);
r=await tx(W.owner,S,iS1.encodeFunctionData('upgradeToAndCall',[s2,'0x'])); ok(!r.ok,'Staking: upgrade sin proponer -> revierte');
r=await tx(W.owner,S,iS1.encodeFunctionData('proponerUpgrade',[s2])); ok(r.ok,'Staking: proponerUpgrade');
r=await tx(W.owner,S,iS1.encodeFunctionData('upgradeToAndCall',[s2,'0x'])); ok(!r.ok,'Staking: antes de 48h -> revierte');
NOW+=48n*3600n+60n;
r=await tx(W.otro,S,iS1.encodeFunctionData('upgradeToAndCall',[s2,'0x'])); ok(!r.ok,'Staking: un extraño no puede ejecutar el upgrade');
r=await tx(W.owner,S,iS1.encodeFunctionData('upgradeToAndCall',[s2,'0x'])); ok(r.ok,'Staking: upgrade ejecutado tras 48h');
ok((await rd(S,iS2,'principal'))[0]===W.owner.addr&&(await rd(S,iS2,'contratoAutorizado',[W.svc.addr]))[0]===true&&(await rd(S,iS2,'plataformaAcumulada',[ethers.ZeroAddress]))[0]===E18/100n,'Staking: storage preservado (principal, autorizados, acumulado)');
r=await tx(W.owner,S,iS2.encodeFunctionData('setOwners',[W.owner.addr,W.o2.addr])); ok(r.ok,'setOwners');
r=await tx(W.owner,S,iS2.encodeFunctionData('setContabilidad',[C])); ok(r.ok,'setContabilidad');
r=await tx(W.u1,S,iS2.encodeFunctionData('stake',[WB,E18,2592000n,false])); ok(!r.ok,'stake() retirado: revierte');

// ── Mes 1: dos usuarios pagan (via Contabilidad.reportar), entran recompensas ──
const mes1=(await rd(S,iS2,'mesActual'))[0];
const SERV=ethers.id('terminal');
r=await tx(W.svc,C,iC2.encodeFunctionData('reportar',[W.u1.addr,SERV,30n*E18,0n,30n*E18])); ok(r.ok,'u1 paga 30 USD (reportado por un servicio)');
r=await tx(W.svc,C,iC2.encodeFunctionData('reportar',[W.u2.addr,SERV,10n*E18,0n,10n*E18])); ok(r.ok,'u2 paga 10 USD');
r=await tx(W.svc,C,iC2.encodeFunctionData('reportar',[ethers.ZeroAddress,SERV,5n*E18,0n,5n*E18])); ok(r.ok,'reporte sin wallet: no rompe');
ok((await rd(S,iS2,'pesoMes',[mes1,W.u1.addr]))[0]===30n*E18&&(await rd(S,iS2,'totalMes',[mes1]))[0]===40n*E18,'pesos del mes: u1 30 / total 40');
ok((await rd(S,iS2,'nParticipantes'))[0]===2n,'2 participantes en el libro');
r=await tx(W.otro,S,iS2.encodeFunctionData('acreditar',[W.otro.addr,100n*E18])); ok(!r.ok,'acreditar directo (no Contabilidad): revierte');
const bo1=await bal(W.owner.addr),bo2=await bal(W.o2.addr);
r=await tx(W.svc,S,iS2.encodeFunctionData('depositarRecompensaBNB',[10000]),E18); ok(r.ok,'entra 1 BNB de comisiones');
ok((await bal(W.owner.addr))-bo1===E18/4n&&(await bal(W.o2.addr))-bo2===E18/4n,'50% a owners al instante (0.25 + 0.25)');
ok((await rd(S,iS2,'fondoMes',[mes1,ethers.ZeroAddress]))[0]===E18/2n&&(await rd(S,iS2,'deudaToken',[ethers.ZeroAddress]))[0]===E18/2n,'50% al fondo del mes (0.5 BNB), contado como deuda');
await tx(W.svc,WB,iT.encodeFunctionData('approve',[S,ethers.MaxUint256]));
r=await tx(W.svc,S,iS2.encodeFunctionData('depositarRecompensa',[WB,E18/10n,10000])); ok(r.ok&&(await rd(WB,iT,'balanceOf',[W.o2.addr]))[0]===E18/40n,'entra 0.1 WBNB: owner2 recibe 0.025');
ok((await rd(S,iS2,'rescatable',[ethers.ZeroAddress]))[0]===0n,'rescatable = 0: el admin no puede tocar el fondo de los participantes');
r=await tx(W.owner,S,iS2.encodeFunctionData('rescatar',[ethers.ZeroAddress,W.owner.addr,1n])); ok(!r.ok,'rescatar del fondo: revierte');
r=await tx(W.owner,S,iS2.encodeFunctionData('retirarPlataforma',[ethers.ZeroAddress,W.owner.addr,E18/100n])); ok(r.ok,'retirarPlataforma de lo acumulado en v1 (0.01) sigue funcionando');
r=await tx(W.u1,S,iS2.encodeFunctionData('reclamarRecompensas',[])); ok(!r.ok,'reclamar en el mes en curso: nada que cobrar (revierte SinFondos)');
let est=await rd(S,iS2,'estimacionMesActual',[W.u1.addr]); ok(est.montos[0]===E18/2n*30n/40n,'estimación del mes en curso para u1 = 0.375 BNB');

// ── Mes 2: cierra el mes 1 ──
NOW+=31n*86400n;
const mes2=(await rd(S,iS2,'mesActual'))[0]; ok(mes2>mes1,'cambió el mes');
let pen=await rd(S,iS2,'pendienteRecompensas',[W.u1.addr]); ok(pen.montos[0]===E18/2n*30n/40n,'pendiente u1 = 0.375 BNB');
const bu1=await bal(W.u1.addr); r=await tx(W.u1,S,iS2.encodeFunctionData('reclamarRecompensas',[]));
ok(r.ok&&(await bal(W.u1.addr))-bu1>E18*375n/1000n-10n**15n,'u1 cobra 0.375 BNB '+(r.ok?'':reason(r)));
ok((await rd(S,iS2,'pagadoA',[W.u1.addr,ethers.ZeroAddress]))[0]===E18*375n/1000n&&(await rd(WB,iT,'balanceOf',[W.u1.addr]))[0]===E18/20n*30n/40n,'libro: pagadoA u1 = 0.375 BNB y 0.0375 WBNB');
r=await tx(W.u1,S,iS2.encodeFunctionData('reclamarRecompensas',[])); ok(!r.ok,'u1 no puede cobrar dos veces');
const bu2=await bal(W.u2.addr); r=await tx(W.u2,S,iS2.encodeFunctionData('reclamarRecompensas',[])); ok(r.ok&&(await bal(W.u2.addr))-bu2>E18*125n/1000n-10n**15n,'u2 cobra 0.125 BNB');
ok((await rd(S,iS2,'deudaToken',[ethers.ZeroAddress]))[0]===0n,'deuda del mes 1 saldada al wei');
r=await tx(W.otro,S,iS2.encodeFunctionData('reclamarRecompensas',[])); ok(!r.ok,'quien nunca pagó no cobra');
// mes 2: entran recompensas pero nadie paga -> arrastre al mes 3
r=await tx(W.svc,S,iS2.encodeFunctionData('depositarRecompensaBNB',[10000]),E18/5n); ok(r.ok,'mes 2: entra 0.2 BNB sin pagos de usuarios');
NOW+=31n*86400n; const mes3=(await rd(S,iS2,'mesActual'))[0];
r=await tx(W.svc,C,iC2.encodeFunctionData('reportar',[W.u2.addr,SERV,12n*E18,0n,12n*E18])); ok(r.ok,'mes 3: u2 paga 12 USD');
r=await tx(W.svc,S,iS2.encodeFunctionData('depositarRecompensaBNB',[10000]),E18/10n); ok(r.ok,'mes 3: entra 0.1 BNB');
ok((await rd(S,iS2,'fondoMes',[mes3,ethers.ZeroAddress]))[0]===E18/10n+E18/20n,'fondo mes 3 = 0.05 propio + 0.1 arrastrado del mes vacío');
NOW+=31n*86400n; pen=await rd(S,iS2,'pendienteRecompensas',[W.u2.addr]); ok(pen.montos[0]===E18/10n+E18/20n,'u2 (único pagador del mes 3) tiene pendiente 0.15 BNB');
pen=await rd(S,iS2,'pendienteRecompensas',[W.u1.addr]); ok(pen.montos[0]===0n,'u1 no pagó en el mes 3: 0 pendiente');
const lib=await rd(S,iS2,'libro',[ethers.ZeroAddress,0,10]); ok(lib.ws.length===2&&lib.usdPagado[1]===22n*E18,'libro público: 2 wallets, u2 pagó 22 USD en total');
r=await tx(W.owner,S,iS2.encodeFunctionData('bloquearWallet',[W.u2.addr,true])); r=await tx(W.svc,C,iC2.encodeFunctionData('reportar',[W.u2.addr,SERV,1n*E18,0n,1n*E18]));
ok(r.ok&&(await rd(S,iS2,'pesoMes',[(await rd(S,iS2,'mesActual'))[0],W.u2.addr]))[0]===0n,'wallet bloqueada no suma peso y el reporte no se rompe');
console.log(fallos?`\n${fallos} FALLOS`:'\nTODO OK');
