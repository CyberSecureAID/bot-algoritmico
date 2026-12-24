import { VM } from '@ethereumjs/vm'; import { Common, Chain, Hardfork } from '@ethereumjs/common'; import { LegacyTransaction } from '@ethereumjs/tx'; import { Block } from '@ethereumjs/block';
import { Address, hexToBytes, bytesToHex, Account } from '@ethereumjs/util'; import { ethers } from 'ethers'; import fs from 'fs';
const ART=JSON.parse(fs.readFileSync('artifactsSe.json','utf8')); const common=new Common({chain:Chain.Mainnet,hardfork:Hardfork.Shanghai}); const vm=await VM.create({common});
const keys={o1:'0x'+'11'.repeat(32),o2:'0x'+'44'.repeat(32),ana:'0x'+'22'.repeat(32),ana2:'0x'+'77'.repeat(32),u1:'0x'+'33'.repeat(32),u2:'0x'+'55'.repeat(32),otro:'0x'+'66'.repeat(32)};
const W={}; for(const k in keys){const w=new ethers.Wallet(keys[k]); W[k]={addr:w.address,pk:hexToBytes(keys[k])}; await vm.stateManager.putAccount(Address.fromString(w.address),Account.fromAccountData({balance:10n**24n}));}
let fallos=0; const ok=(c,m)=>{console.log((c?'  PASS ':'  FAIL ')+m); if(!c)fallos++;};
let NOW=1_800_000_000n; const blk=()=>Block.fromBlockData({header:{timestamp:NOW,gasLimit:30_000_000n}},{common});
async function tx(from,to,data,value=0n,gasLimit=8_000_000n){const acc=await vm.stateManager.getAccount(Address.fromString(from.addr));const t=LegacyTransaction.fromTxData({nonce:acc?acc.nonce:0n,gasPrice:10n,gasLimit,to:to?Address.fromString(to):undefined,value,data:hexToBytes(data)},{common}).sign(from.pk);const r=await vm.runTx({tx:t,skipBalance:true,block:blk()});return{ok:!r.execResult.exceptionError,err:r.execResult.exceptionError,ret:bytesToHex(r.execResult.returnValue),created:r.createdAddress?r.createdAddress.toString():null};}
async function call(to,data,from=W.otro.addr){const r=await vm.evm.runCall({to:Address.fromString(to),caller:Address.fromString(from),origin:Address.fromString(from),data:hexToBytes(data),gasLimit:10_000_000n,block:blk()});return{ok:!r.execResult.exceptionError,ret:bytesToHex(r.execResult.returnValue)};}
async function deploy(from,art,args=[],types=[]){const data=art.bytecode+(types.length?ethers.AbiCoder.defaultAbiCoder().encode(types,args).slice(2):'');const r=await tx(from,null,data);if(!r.ok)throw new Error('deploy '+r.err);return r.created;}
const bal=async a=>(await vm.stateManager.getAccount(Address.fromString(a)))?.balance??0n;
const iS=new ethers.Interface(ART.S.abi);
const E18=10n**18n; const reason=r=>{const d=r.ret||'0x'; try{return ethers.AbiCoder.defaultAbiCoder().decode(['string'],'0x'+d.slice(10))[0];}catch{} try{return iS.parseError(d).name;}catch{} return d.slice(0,10);};
const rd=async(at,fn,args=[])=>{const r=await call(at,iS.encodeFunctionData(fn,args));if(!r.ok)throw new Error('call '+fn+' '+r.ret);return iS.decodeFunctionResult(fn,r.ret);};

const ora=await deploy(W.o1,ART.MockOraculo,[600n*E18],['uint256']);   // 600 USD por BNB
const cont=await deploy(W.o1,ART.MockContabilidad);
const impl=await deploy(W.o1,ART.S);
const P=await deploy(W.o1,ART.Proxy1967,[impl,iS.encodeFunctionData('initialize',[W.o1.addr,W.o2.addr,ora,cont])],['address','bytes']);
ok((await rd(P,'plataformaBps'))[0]===2000n,'init: plataforma 20%');

// alta analista
let r=await tx(W.ana,P,iS.encodeFunctionData('registrarAnalista',[0n,'X'])); ok(!r.ok&&reason(r)==='PrecioRango','precio < 1 USD: revierte');
r=await tx(W.ana,P,iS.encodeFunctionData('registrarAnalista',[10n*E18,'ProTrader'])); ok(r.ok,'alta analista a 10 USD/mes');
ok((await rd(P,'numAnalistas'))[0]===1n&&(await rd(P,'esAnalista',[W.ana.addr]))[0]===true,'queda registrado y listado');
const pw=(await rd(P,'precioWei',[W.ana.addr]))[0]; ok(pw===10n*E18/600n,'precioWei = 10 USD en BNB a 600 USD/BNB');

// suscripcion
r=await tx(W.u1,P,iS.encodeFunctionData('suscribir',[W.ana.addr]),pw-1n); ok(!r.ok&&reason(r)==='PagoInsuf','pago por debajo del precio: revierte');
const ba=await bal(W.ana.addr),b1=await bal(W.o1.addr),b2=await bal(W.o2.addr);
r=await tx(W.u1,P,iS.encodeFunctionData('suscribir',[W.ana.addr]),pw); ok(r.ok,'u1 se suscribe un mes '+(r.ok?'':reason(r)));
const aPlat=pw*2000n/10000n, aAna=pw-aPlat;
ok((await bal(W.ana.addr))-ba===aAna,'analista recibe 80% al instante');
const platO=(await bal(W.o1.addr))-b1+((await bal(W.o2.addr))-b2); ok(platO===aPlat,'plataforma (owners) recibe 20%');
ok((await rd(P,'tieneAcceso',[W.u1.addr,W.ana.addr]))[0]===true,'u1 tiene acceso');
ok((await rd(P,'tieneAcceso',[W.u2.addr,W.ana.addr]))[0]===false,'u2 no tiene acceso');
ok((await rd(P,'diasRestantes',[W.u1.addr,W.ana.addr]))[0]===30n,'u1: 30 dias');
// Contabilidad recibio solo el 20% en USD
const cg=await call(cont,new ethers.Interface(['function generado() view returns (uint256)']).encodeFunctionData('generado')); 
ok(BigInt(cg.ret)===aPlat*600n,'Contabilidad: reportado solo el 20% en USD');

// acumulacion + multiplos
r=await tx(W.u1,P,iS.encodeFunctionData('suscribir',[W.ana.addr]),pw*3n); ok(r.ok&&(await rd(P,'diasRestantes',[W.u1.addr,W.ana.addr]))[0]===120n,'renueva x3: 30+90=120 dias');
ok((await rd(P,'nSuscriptores',[W.ana.addr]))[0]===1n,'sigue contando 1 suscriptor (no duplica)');

// el analista no se suscribe a si mismo
r=await tx(W.ana,P,iS.encodeFunctionData('suscribir',[W.ana.addr]),pw); ok(!r.ok,'analista no se suscribe a si mismo');
ok((await rd(P,'tieneAcceso',[W.ana.addr,W.ana.addr]))[0]===true,'el analista siempre ve sus propias senales');

// sellar senales
r=await tx(W.u1,P,iS.encodeFunctionData('sellarSenal',[ethers.id('x')])); ok(!r.ok&&reason(r)==='NoAnalista','no-analista no puede sellar');
r=await tx(W.ana,P,iS.encodeFunctionData('sellarSenal',[ethers.id('BTC long 46000 TP 48000 SL 45000')])); ok(r.ok,'analista sella una senal');
r=await tx(W.ana,P,iS.encodeFunctionData('sellarSenal',[ethers.id('ETH short')])); ok(r.ok&&(await rd(P,'analistas',[W.ana.addr])).nSenales===2n,'contador de senales = 2');

// cambiar precio y pausar
r=await tx(W.ana,P,iS.encodeFunctionData('setPrecioAnalista',[25n*E18])); ok(r.ok&&(await rd(P,'precioWei',[W.ana.addr]))[0]===25n*E18/600n,'cambia su precio a 25 USD');
r=await tx(W.ana,P,iS.encodeFunctionData('setActivoAnalista',[false])); r=await tx(W.u2,P,iS.encodeFunctionData('suscribir',[W.ana.addr]),25n*E18/600n);
ok(!r.ok&&reason(r)==='Inactivo','analista en pausa: nadie se suscribe');
await tx(W.ana,P,iS.encodeFunctionData('setActivoAnalista',[true]));

// segundo analista + pagina
r=await tx(W.ana2,P,iS.encodeFunctionData('registrarAnalista',[500n*E18,'Whale'])); ok(r.ok,'segundo analista a 500 USD');
const pg=await rd(P,'pagina',[0,10]); ok(pg.addr.length===2&&pg.aliases[1]==='Whale'&&pg.precioUSD[1]===500n*E18,'pagina lista 2 analistas con alias y precio');

// bloqueo por owner
r=await tx(W.o1,P,iS.encodeFunctionData('setAnalistaBloqueado',[W.ana2.addr,true]));
r=await tx(W.u1,P,iS.encodeFunctionData('suscribir',[W.ana2.addr]),500n*E18/600n); ok(!r.ok&&reason(r)==='Inactivo','analista bloqueado por owner: no cobra');

// pausa global y upgrade owner-only
r=await tx(W.o1,P,iS.encodeFunctionData('setPausa',[true])); r=await tx(W.u2,P,iS.encodeFunctionData('suscribir',[W.ana.addr]),25n*E18/600n);
ok(!r.ok&&reason(r)==='Pausado','pausa global: no se cobra'); await tx(W.o1,P,iS.encodeFunctionData('setPausa',[false]));
r=await tx(W.u1,P,iS.encodeFunctionData('setPlataformaBps',[9999])); ok(!r.ok,'no-owner no cambia la comision');
r=await tx(W.o1,P,iS.encodeFunctionData('setPlataformaBps',[5000])); ok(!r.ok&&reason(r)==='Params','comision > 30%: revierte');
r=await tx(W.o1,P,iS.encodeFunctionData('setPlataformaBps',[2500])); ok(r.ok,'owner baja comision a 25%');
const impl2=await deploy(W.o1,ART.S);
r=await tx(W.u1,P,iS.encodeFunctionData('upgradeToAndCall',[impl2,'0x'])); ok(!r.ok,'no-owner no puede hacer upgrade');
r=await tx(W.o1,P,iS.encodeFunctionData('upgradeToAndCall',[impl2,'0x'])); ok(r.ok,'owner hace upgrade sin espera');
console.log(fallos?`\n${fallos} FALLOS`:'\nTODO OK');
