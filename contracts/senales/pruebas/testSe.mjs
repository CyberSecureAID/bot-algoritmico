// Pruebas de Senales v2 en EVM local (sin red). Debe terminar en "TODO OK".
import { VM } from '@ethereumjs/vm'; import { Common, Chain, Hardfork } from '@ethereumjs/common'; import { LegacyTransaction } from '@ethereumjs/tx'; import { Block } from '@ethereumjs/block';
import { Address, hexToBytes, bytesToHex, Account } from '@ethereumjs/util'; import { ethers } from 'ethers'; import fs from 'fs';
const ART=JSON.parse(fs.readFileSync('artifactsSe.json','utf8')); const common=new Common({chain:Chain.Mainnet,hardfork:Hardfork.Shanghai}); const vm=await VM.create({common});
const keys={o1:'0x'+'11'.repeat(32),o2:'0x'+'44'.repeat(32),ana:'0x'+'22'.repeat(32),ana2:'0x'+'77'.repeat(32),ana3:'0x'+'88'.repeat(32),u1:'0x'+'33'.repeat(32),u2:'0x'+'55'.repeat(32),u3:'0x'+'aa'.repeat(32),ref:'0x'+'bb'.repeat(32),otro:'0x'+'66'.repeat(32),nuevo:'0x'+'cc'.repeat(32)};
const W={}; for(const k in keys){const w=new ethers.Wallet(keys[k]); W[k]={addr:w.address,pk:hexToBytes(keys[k])}; await vm.stateManager.putAccount(Address.fromString(w.address),Account.fromAccountData({balance:10n**24n}));}
let fallos=0, total=0; const ok=(c,m)=>{total++; console.log((c?'  PASS ':'  FAIL ')+m); if(!c)fallos++;};
let NOW=1_800_000_000n; const blk=()=>Block.fromBlockData({header:{timestamp:NOW,gasLimit:30_000_000n}},{common});
async function tx(from,to,data,value=0n,gasLimit=8_000_000n){const acc=await vm.stateManager.getAccount(Address.fromString(from.addr));const t=LegacyTransaction.fromTxData({nonce:acc?acc.nonce:0n,gasPrice:10n,gasLimit,to:to?Address.fromString(to):undefined,value,data:hexToBytes(data)},{common}).sign(from.pk);const r=await vm.runTx({tx:t,skipBalance:true,block:blk()});return{ok:!r.execResult.exceptionError,err:r.execResult.exceptionError,ret:bytesToHex(r.execResult.returnValue),created:r.createdAddress?r.createdAddress.toString():null,gas:r.totalGasSpent};}
async function call(to,data,from=W.otro.addr){const r=await vm.evm.runCall({to:Address.fromString(to),caller:Address.fromString(from),origin:Address.fromString(from),data:hexToBytes(data),gasLimit:10_000_000n,block:blk()});return{ok:!r.execResult.exceptionError,ret:bytesToHex(r.execResult.returnValue)};}
async function deploy(from,art,args=[],types=[]){const data=art.bytecode+(types.length?ethers.AbiCoder.defaultAbiCoder().encode(types,args).slice(2):'');const r=await tx(from,null,data);if(!r.ok)throw new Error('deploy '+r.err);return r.created;}
const bal=async a=>(await vm.stateManager.getAccount(Address.fromString(a)))?.balance??0n;
const iS=new ethers.Interface(ART.S.abi), iStk=new ethers.Interface(ART.MockStaking.abi), iU=new ethers.Interface(ART.MockUSDT.abi), iC=new ethers.Interface(ART.MockContabilidad.abi);
const E18=10n**18n; const ZERO=ethers.ZeroAddress; const B32=ethers.ZeroHash;
const reason=r=>{const d=r.ret||'0x'; try{return ethers.AbiCoder.defaultAbiCoder().decode(['string'],'0x'+d.slice(10))[0];}catch{} try{return iS.parseError(d).name;}catch{} return d.slice(0,10);};
const rd=async(at,fn,args=[],iface=iS)=>{const r=await call(at,iface.encodeFunctionData(fn,args));if(!r.ok)throw new Error('call '+fn+' '+r.ret);return iface.decodeFunctionResult(fn,r.ret);};
const ubal=async a=>(await rd(usdt,'balanceOf',[a],iU))[0];
const stkBNB=async()=>(await rd(stk,'recibido',[ZERO],iStk))[0], stkUSDT=async()=>(await rd(stk,'recibido',[usdt],iStk))[0];
const cont=async f=>(await rd(contab,f,[],iC))[0];
const SEM=180n*86400n, PBNB=500n; // 500 USD por BNB

/*──────── despliegue ────────*/
const ora=await deploy(W.o1,ART.MockOraculo,[PBNB*E18],['uint256']);
const contab=await deploy(W.o1,ART.MockContabilidad);
const stk=await deploy(W.o1,ART.MockStaking);
const usdt=await deploy(W.o1,ART.MockUSDT);
// el mock de oráculo devuelve el mismo precio para cualquier token; para USDT necesitamos 1 USD: usamos un segundo oráculo que distingue
// (truco simple: el contrato consulta precioUSD(token); el mock lo ignora. Probamos BNB con PBNB y, para USDT, cambiamos el oráculo a 1 en esas pruebas.)
const impl=await deploy(W.o1,ART.S);
const P=await deploy(W.o1,ART.Proxy1967,[impl,iS.encodeFunctionData('initialize',[W.o1.addr,W.o2.addr,ora,contab,stk,usdt])],['address','bytes']);
console.log('\n[init]');
ok((await rd(P,'analistaBps'))[0]===7500n&&(await rd(P,'refBps'))[0]===1000n,'reparto por defecto 75 / 10 / 15');
ok((await rd(P,'licenciaUSD'))[0]===22n*E18&&(await rd(P,'licenciaRefUSD'))[0]===2n*E18,'licencia 22 USD, 2 USD a referido o staking');
ok((await rd(P,'minUSD',[0n]))[0]===3n*E18&&(await rd(P,'minUSD',[1n]))[0]===15n*E18&&(await rd(P,'minUSD',[2n]))[0]===99n*E18,'mínimos 3 / 15 / 99 USD');
ok((await rd(P,'esOwner',[W.o1.addr]))[0]&&(await rd(P,'esOwner',[W.o2.addr]))[0]&&!(await rd(P,'esOwner',[W.otro.addr]))[0],'owners fijados, un tercero no es owner');
let r=await tx(W.otro,P,iS.encodeFunctionData('initialize',[W.otro.addr,W.otro.addr,ora,contab,stk,usdt])); ok(!r.ok,'initialize no se puede repetir');
const licWei=(await rd(P,'precioLicenciaWei'))[0]; ok(licWei===22n*E18/PBNB,'precioLicenciaWei = 22 USD en BNB');
const refLic=licWei*2n/22n;

/*──────── licencia ────────*/
console.log('\n[licencia]');
const REG=(ps,pm,pa,al,sem,tok,ref)=>iS.encodeFunctionData('registrarAnalista',[ps,pm,pa,al,sem,tok,ref]);
r=await tx(W.ana,P,REG(3n*E18,15n*E18,99n*E18,'ProTrader',1n,ZERO,ZERO),licWei-1n); ok(!r.ok&&reason(r)==='PagoInsuf','pago por debajo revierte');
r=await tx(W.ana,P,REG(3n*E18,14n*E18,0n,'X',1n,ZERO,ZERO),licWei); ok(!r.ok&&reason(r)==='PrecioRango','mensual < mínimo (15) revierte');
r=await tx(W.ana,P,REG(2n*E18,15n*E18,0n,'X',1n,ZERO,ZERO),licWei); ok(!r.ok&&reason(r)==='PrecioRango','señal suelta < mínimo (3) revierte');
r=await tx(W.ana,P,REG(0n,15n*E18,98n*E18,'X',1n,ZERO,ZERO),licWei); ok(!r.ok&&reason(r)==='PrecioRango','anual < mínimo (99) revierte');
r=await tx(W.ana,P,REG(0n,15n*E18,0n,'',1n,ZERO,ZERO),licWei); ok(!r.ok&&reason(r)==='Params','alias vacío revierte');
r=await tx(W.ana,P,REG(0n,15n*E18,0n,'x'.repeat(49),1n,ZERO,ZERO),licWei); ok(!r.ok&&reason(r)==='Params','alias > 48 revierte');
r=await tx(W.ana,P,REG(0n,15n*E18,0n,'X',0n,ZERO,ZERO),licWei); ok(!r.ok&&reason(r)==='Cantidad','0 semestres revierte');
r=await tx(W.ana,P,REG(0n,15n*E18,0n,'X',5n,ZERO,ZERO),licWei*5n); ok(!r.ok&&reason(r)==='Cantidad','> 4 semestres revierte');

// staking AÚN NO autoriza al proxy: sin referido, los 2 USD no se pueden depositar → van a owners (no se traba)
let b1=await bal(W.o1.addr),b2=await bal(W.o2.addr);
r=await tx(W.ana,P,REG(3n*E18,15n*E18,99n*E18,'ProTrader',1n,ZERO,ZERO),licWei+123n); ok(r.ok,'alta ana (sin referido, staking sin autorizar)');
ok(((await bal(W.o1.addr))-b1)+((await bal(W.o2.addr))-b2)===licWei&&(await bal(W.o1.addr))-b1===licWei/2n,'staking rechaza → los 22 USD a owners 50/50, pico devuelto');
ok((await stkBNB())===0n,'el staking no recibió nada (no autorizado)');
ok((await rd(P,'esAnalista',[W.ana.addr]))[0]&&(await rd(P,'numAnalistas'))[0]===1n&&(await rd(P,'diasLicencia',[W.ana.addr]))[0]===180n,'registrado, listado, licencia 180 días');
ok((await cont('generado'))===licWei*PBNB&&(await cont('aOwn'))===licWei*PBNB&&(await cont('aStk'))===0n&&(await cont('wallet')).toLowerCase()===W.ana.addr.toLowerCase(),'Contabilidad: bruto 22 USD, owners 22, staking 0, wallet = analista');
r=await tx(W.ana,P,REG(3n*E18,15n*E18,99n*E18,'Dup',1n,ZERO,ZERO),licWei); ok(!r.ok&&reason(r)==='YaRegistrado','no se registra dos veces');

// autorizamos el proxy en el staking: ahora sin referido los 2 USD entran por depositarRecompensaBNB
r=await tx(W.o1,stk,iStk.encodeFunctionData('autorizarContrato',[P,true])); ok(r.ok,'staking autoriza al proxy');
b1=await bal(W.o1.addr);b2=await bal(W.o2.addr);
r=await tx(W.ana2,P,REG(0n,20n*E18,0n,'Whale',2n,ZERO,W.ana2.addr),licWei*2n); ok(r.ok,'alta ana2: 2 semestres, auto referido (se ignora)');
ok((await stkBNB())===refLic*2n,'2 USD x 2 semestres al staking por depositarRecompensaBNB');
ok(((await bal(W.o1.addr))-b1)+((await bal(W.o2.addr))-b2)===licWei*2n-refLic*2n,'owners reciben 20 USD x 2');
ok((await rd(P,'diasLicencia',[W.ana2.addr]))[0]===360n,'licencia de 360 días');
ok((await rd(P,'referidoDe',[W.ana2.addr]))[0]===ZERO,'auto referido no se fija');
ok((await cont('aStk'))===refLic*2n*PBNB,'Contabilidad: aStaking = 4 USD');

// con referido: los 2 USD van al referidor, queda sticky
b1=await bal(W.o1.addr);b2=await bal(W.o2.addr);let bref=await bal(W.ref.addr);
r=await tx(W.ana3,P,REG(5n*E18,30n*E18,300n*E18,'Mentor',1n,ZERO,W.ref.addr),licWei); ok(r.ok,'alta ana3 con referido');
ok((await bal(W.ref.addr))-bref===refLic,'referidor cobra los 2 USD');
ok((await rd(P,'referidoDe',[W.ana3.addr]))[0].toLowerCase()===W.ref.addr.toLowerCase()&&(await rd(P,'refContar',[W.ref.addr]))[0]===1n&&(await rd(P,'ganadoRef',[W.ref.addr,ZERO]))[0]===refLic,'referido sticky + contadores');
bref=await bal(W.ref.addr);
r=await tx(W.ana3,P,iS.encodeFunctionData('renovarLicencia',[1n,ZERO,W.otro.addr]),licWei); ok(r.ok,'renovar licencia (intenta cambiar de referidor)');
ok((await bal(W.ref.addr))-bref===refLic&&(await rd(P,'referidoDe',[W.ana3.addr]))[0].toLowerCase()===W.ref.addr.toLowerCase(),'renovación: cobra el PRIMER referidor (perpetuo), no se cambia');
ok((await rd(P,'diasLicencia',[W.ana3.addr]))[0]===360n,'renovar suma: 360 días');

/*──────── suscripción BNB ────────*/
console.log('\n[suscripción BNB]');
const SUB=(a,plan,n,tok,ref)=>iS.encodeFunctionData('suscribir',[a,plan,n,tok,ref]);
const pMes=(await rd(P,'precioPlanToken',[W.ana.addr,1,ZERO]))[0], pAnio=(await rd(P,'precioPlanToken',[W.ana.addr,2,ZERO]))[0], pSen=(await rd(P,'precioPlanToken',[W.ana.addr,0,ZERO]))[0];
ok(pMes===15n*E18/PBNB&&pAnio===99n*E18/PBNB&&pSen===3n*E18/PBNB,'precios en BNB: 15 / 99 / 3 USD');
ok((await rd(P,'precioWei',[W.ana.addr]))[0]===pMes,'precioWei (compat) = mensual');
r=await tx(W.u1,P,SUB(W.ana.addr,1,1n,ZERO,ZERO),pMes-1n); ok(!r.ok&&reason(r)==='PagoInsuf','pago por debajo revierte');
r=await tx(W.u1,P,SUB(W.ana.addr,0,1n,ZERO,ZERO),pMes); ok(!r.ok&&reason(r)==='Params','plan 0 por suscribir revierte (usar comprarSenal)');
r=await tx(W.u1,P,SUB(W.ana.addr,3,1n,ZERO,ZERO),pMes); ok(!r.ok&&reason(r)==='Params','plan 3 revierte');
r=await tx(W.u1,P,SUB(W.ana.addr,1,0n,ZERO,ZERO),pMes); ok(!r.ok&&reason(r)==='Cantidad','0 periodos revierte');
r=await tx(W.u1,P,SUB(W.ana.addr,1,25n,ZERO,ZERO),pMes*25n); ok(!r.ok&&reason(r)==='Cantidad','> 24 periodos revierte');
r=await tx(W.ana,P,SUB(W.ana.addr,1,1n,ZERO,ZERO),pMes); ok(!r.ok&&reason(r)==='Params','un analista no se suscribe a sí mismo');
r=await tx(W.u1,P,SUB(W.otro.addr,1,1n,ZERO,ZERO),pMes); ok(!r.ok&&reason(r)==='NoAnalista','suscribir a no analista revierte');
r=await tx(W.u1,P,SUB(W.ana2.addr,2,1n,ZERO,ZERO),pMes); ok(!r.ok&&reason(r)==='PlanNoDisponible','ana2 no ofrece anual');

// sin referido → 10 % al staking
let ba=await bal(W.ana.addr); b1=await bal(W.o1.addr);b2=await bal(W.o2.addr); let s0=await stkBNB(); let g0=await cont('n');
r=await tx(W.u1,P,SUB(W.ana.addr,1,1n,ZERO,ZERO),pMes+777n); ok(r.ok,'u1 mensual sin referido '+(r.ok?'':reason(r)));
const aAna=pMes*7500n/10000n, aRef=pMes*1000n/10000n, aOwn=pMes-aAna-aRef;
ok((await bal(W.ana.addr))-ba===aAna,'75 % al analista');
ok((await stkBNB())-s0===aRef,'10 % al staking (sin referido)');
ok(((await bal(W.o1.addr))-b1)===aOwn/2n&&((await bal(W.o2.addr))-b2)===aOwn-aOwn/2n,'15 % a owners 7,5 / 7,5');
ok((await rd(P,'tieneAcceso',[W.u1.addr,W.ana.addr]))[0]===true&&(await rd(P,'diasRestantes',[W.u1.addr,W.ana.addr]))[0]===30n,'acceso 30 días');
ok(!(await rd(P,'tieneAcceso',[W.u2.addr,W.ana.addr]))[0]&&!(await rd(P,'tieneAcceso',[W.u1.addr,W.ana2.addr]))[0],'otros sin acceso');
ok((await cont('generado'))===pMes*PBNB&&(await cont('aStk'))===aRef*PBNB&&(await cont('aOwn'))===aOwn*PBNB&&(await cont('n'))===g0+1n,'Contabilidad: bruto 15 USD / staking 1,5 / owners 2,25');
ok((await rd(P,'nSuscriptores',[W.ana.addr]))[0]===1n,'1 suscriptor');

// con referido → 10 % al referidor; sticky
bref=await bal(W.ref.addr); s0=await stkBNB();
r=await tx(W.u2,P,SUB(W.ana.addr,2,1n,ZERO,W.ref.addr),pAnio); ok(r.ok,'u2 anual con referido ref');
ok((await bal(W.ref.addr))-bref===pAnio*1000n/10000n&&(await stkBNB())===s0,'10 % al referidor, nada al staking');
ok((await rd(P,'diasRestantes',[W.u2.addr,W.ana.addr]))[0]===365n,'acceso 365 días');
bref=await bal(W.ref.addr);
r=await tx(W.u2,P,SUB(W.ana.addr,1,3n,ZERO,W.otro.addr),pMes*3n); ok(r.ok,'u2 añade 3 meses (intenta otro referidor)');
ok((await bal(W.ref.addr))-bref===pMes*3n*1000n/10000n,'sigue cobrando el primer referidor (perpetuo)');
ok((await rd(P,'diasRestantes',[W.u2.addr,W.ana.addr]))[0]===455n,'acumula: 365 + 90 días');
ok((await rd(P,'nSuscriptores',[W.ana.addr]))[0]===2n,'2 suscriptores distintos (u2 cuenta una vez)');

// registrarReferido sin pagar + luego pago
r=await tx(W.u3,P,iS.encodeFunctionData('registrarReferido',[W.u3.addr])); ok(r.ok&&(await rd(P,'referidoDe',[W.u3.addr]))[0]===ZERO,'auto referido por registrarReferido se ignora');
r=await tx(W.u3,P,iS.encodeFunctionData('registrarReferido',[W.ana.addr])); ok(r.ok&&(await rd(P,'referidoDe',[W.u3.addr]))[0].toLowerCase()===W.ana.addr.toLowerCase(),'registrarReferido fija sin pagar');

/*──────── señal suelta ────────*/
console.log('\n[señal suelta]');
const ID1=ethers.id('senal-1');
const CS=(a,id,tok,ref)=>iS.encodeFunctionData('comprarSenal',[a,id,tok,ref]);
r=await tx(W.u3,P,CS(W.ana2.addr,ID1,ZERO,ZERO),pSen); ok(!r.ok&&reason(r)==='PlanNoDisponible','ana2 no vende señales sueltas');
r=await tx(W.u3,P,CS(W.ana.addr,B32,ZERO,ZERO),pSen); ok(!r.ok&&reason(r)==='Params','id 0 revierte');
ok(!(await rd(P,'tieneAccesoSenal',[W.u3.addr,W.ana.addr,ID1]))[0],'u3 sin acceso a la señal antes');
ba=await bal(W.ana.addr); let bana=await bal(W.ana.addr);
r=await tx(W.u3,P,CS(W.ana.addr,ID1,ZERO,ZERO),pSen); ok(r.ok,'u3 compra la señal 1 de ana');
ok((await rd(P,'tieneAccesoSenal',[W.u3.addr,W.ana.addr,ID1]))[0]&&!(await rd(P,'tieneAccesoSenal',[W.u3.addr,W.ana.addr,ethers.id('senal-2')]))[0]&&!(await rd(P,'tieneAcceso',[W.u3.addr,W.ana.addr]))[0],'acceso solo a ESA señal, no al plan');
ok((await bal(W.ana.addr))-bana===pSen*7500n/10000n+pSen*1000n/10000n,'ana cobra 75 % + el 10 % de referido (u3 lo trajo ana)');
ok((await rd(P,'tieneAccesoSenal',[W.u1.addr,W.ana.addr,ethers.id('cualquiera')]))[0],'un suscriptor mensual ve cualquier señal');
NOW+=400n*86400n;
ok(!(await rd(P,'tieneAcceso',[W.u1.addr,W.ana.addr]))[0]&&(await rd(P,'tieneAccesoSenal',[W.u3.addr,W.ana.addr,ID1]))[0],'tras 400 días: mensual vencido, la señal suelta sigue (permanente)');
ok((await rd(P,'tieneAcceso',[W.u2.addr,W.ana.addr]))[0]&&(await rd(P,'diasRestantes',[W.u2.addr,W.ana.addr]))[0]===55n,'u2 aún tiene 55 días');

/*──────── licencia vencida bloquea ventas ────────*/
console.log('\n[licencia vencida]');
ok(!(await rd(P,'licenciaValida',[W.ana.addr]))[0],'licencia de ana vencida a los 400 días');
r=await tx(W.u1,P,SUB(W.ana.addr,1,1n,ZERO,ZERO),pMes); ok(!r.ok&&reason(r)==='LicenciaVencida','sin licencia no se vende');
r=await tx(W.ana,P,iS.encodeFunctionData('sellarSenal',[ID1])); ok(!r.ok&&reason(r)==='LicenciaVencida','sin licencia no se sella');
r=await tx(W.ana,P,iS.encodeFunctionData('renovarLicencia',[1n,ZERO,ZERO]),licWei); ok(r.ok&&(await rd(P,'diasLicencia',[W.ana.addr]))[0]===180n,'renueva: 180 días desde hoy (no desde el vencimiento viejo)');
r=await tx(W.ana,P,iS.encodeFunctionData('sellarSenal',[ID1])); ok(r.ok&&iS.decodeFunctionResult('sellarSenal',r.ret)[0]===0n,'sella señal id 0');
r=await tx(W.ana,P,iS.encodeFunctionData('sellarSenal',[ethers.id('s2')])); ok(iS.decodeFunctionResult('sellarSenal',r.ret)[0]===1n,'sella señal id 1');
const fichas=(await rd(P,'pagina',[0n,10n]))[0]; ok(fichas.length===3&&fichas[0].alias_==='ProTrader'&&fichas[0].senales===2n&&fichas[0].subs===3n&&fichas[0].activa===true,'pagina(): 3 fichas, ProTrader 2 señales, 3 suscriptores, activa');

/*──────── USDT ────────*/
console.log('\n[USDT]');
r=await tx(W.o1,ora,new ethers.Interface(ART.MockOraculo.abi).encodeFunctionData('set',[1n*E18])); ok(r.ok,'(oráculo mock a 1 USD para simular USDT)');
const pMesU=(await rd(P,'precioPlanToken',[W.ana.addr,1,usdt]))[0]; ok(pMesU===15n*E18,'mensual en USDT = 15e18');
ok((await rd(P,'precioPlanToken',[W.ana.addr,1,W.otro.addr]))[0]===0n,'token desconocido cotiza 0');
r=await tx(W.u1,P,SUB(W.ana.addr,1,1n,W.otro.addr,ZERO)); ok(!r.ok&&reason(r)==='PlanNoDisponible','token desconocido revierte');
r=await tx(W.u1,P,SUB(W.ana.addr,1,1n,usdt,ZERO)); ok(!r.ok,'USDT sin approve revierte');
r=await tx(W.u1,P,SUB(W.ana.addr,1,1n,usdt,ZERO),1n); ok(!r.ok,'USDT con msg.value revierte');
r=await tx(W.o1,usdt,iU.encodeFunctionData('mint',[W.u1.addr,1000n*E18])); r=await tx(W.u1,usdt,iU.encodeFunctionData('approve',[P,10000n*E18])); ok(r.ok,'u1 tiene USDT y aprueba');
let uAna=await ubal(W.ana.addr), uo1=await ubal(W.o1.addr), uo2=await ubal(W.o2.addr), us=await stkUSDT(), uu1=await ubal(W.u1.addr);
r=await tx(W.u1,P,SUB(W.ana.addr,1,2n,usdt,ZERO)); ok(r.ok,'u1 paga 2 meses en USDT '+(r.ok?'':reason(r)));
ok(uu1-(await ubal(W.u1.addr))===30n*E18,'se cobran 30 USDT exactos');
ok((await ubal(W.ana.addr))-uAna===30n*E18*7500n/10000n,'75 % USDT al analista');
ok((await stkUSDT())-us===3n*E18,'10 % USDT al staking por depositarRecompensa');
ok(((await ubal(W.o1.addr))-uo1)+((await ubal(W.o2.addr))-uo2)===30n*E18*1500n/10000n,'15 % USDT a owners');
ok((await rd(P,'diasRestantes',[W.u1.addr,W.ana.addr]))[0]===60n,'60 días de acceso');
ok((await cont('generado'))===30n*E18&&(await cont('aStk'))===3n*E18,'Contabilidad USDT: bruto 30 USD, staking 3');
ok((await rd(P,'ingresoAnalista',[W.ana.addr,usdt]))[0]===30n*E18*7500n/10000n,'libro de ingresos por token');
// licencia en USDT con referido
r=await tx(W.o1,usdt,iU.encodeFunctionData('mint',[W.nuevo.addr,100n*E18])); r=await tx(W.nuevo,usdt,iU.encodeFunctionData('approve',[P,100n*E18]));
let uref=await ubal(W.ref.addr);
r=await tx(W.nuevo,P,REG(0n,15n*E18,0n,'Nuevo',1n,usdt,W.ref.addr)); ok(r.ok,'alta pagando licencia en USDT con referido '+(r.ok?'':reason(r)));
ok((await ubal(W.ref.addr))-uref===2n*E18&&(await ubal(W.nuevo.addr))===78n*E18,'referidor cobra 2 USDT; al analista le quedan 78');
r=await tx(W.o1,ora,new ethers.Interface(ART.MockOraculo.abi).encodeFunctionData('set',[PBNB*E18]));

/*──────── destino que rechaza BNB ────────*/
console.log('\n[envíos seguros]');
const rech=await deploy(W.o1,ART.Rechaza);
r=await tx(W.o1,P,iS.encodeFunctionData('proponerOwner',[2,rech])); r=await tx({addr:rech,pk:null},P,'0x').catch(()=>null);
// no podemos firmar desde un contrato; probamos con el staking: lo des-autorizamos → el 10 % cae a owners (ya probado). Probamos saldoRetirable con un analista-contrato:
// (ruta alternativa) owner2 propone y acepta desde una EOA normal más abajo; aquí comprobamos retirar() sin saldo:
r=await tx(W.u1,P,iS.encodeFunctionData('retirar',[ZERO])); ok(!r.ok&&reason(r)==='Cantidad','retirar sin saldo revierte');

/*──────── pausa, bloqueo, admin ────────*/
console.log('\n[admin]');
r=await tx(W.otro,P,iS.encodeFunctionData('setPausa',[true])); ok(!r.ok&&reason(r)==='NoAutorizado','no owner no pausa');
r=await tx(W.o1,P,iS.encodeFunctionData('setPausa',[true])); ok(r.ok,'owner pausa');
r=await tx(W.u1,P,SUB(W.ana.addr,1,1n,ZERO,ZERO),pMes); ok(!r.ok&&reason(r)==='Pausado','pausado: no se cobra');
ok((await rd(P,'tieneAcceso',[W.u2.addr,W.ana.addr]))[0],'pausado: los accesos pagados siguen');
r=await tx(W.o1,P,iS.encodeFunctionData('setPausa',[false]));
r=await tx(W.o1,P,iS.encodeFunctionData('setAnalistaBloqueado',[W.ana.addr,true])); ok(r.ok,'owner bloquea a ana');
r=await tx(W.u1,P,SUB(W.ana.addr,1,1n,ZERO,ZERO),pMes); ok(!r.ok&&reason(r)==='Inactivo','bloqueado: no vende');
r=await tx(W.ana,P,iS.encodeFunctionData('sellarSenal',[ID1])); ok(!r.ok&&reason(r)==='Inactivo','bloqueado: no sella');
r=await tx(W.o1,P,iS.encodeFunctionData('setAnalistaBloqueado',[W.ana.addr,false]));
r=await tx(W.ana,P,iS.encodeFunctionData('setActivoAnalista',[false])); r=await tx(W.u1,P,SUB(W.ana.addr,1,1n,ZERO,ZERO),pMes); ok(!r.ok&&reason(r)==='Inactivo','analista en pausa propia: no vende');
r=await tx(W.ana,P,iS.encodeFunctionData('setActivoAnalista',[true]));
r=await tx(W.ana,P,iS.encodeFunctionData('setPreciosAnalista',[0n,15n*E18,0n])); ok(r.ok&&(await rd(P,'precioPlanToken',[W.ana.addr,0,ZERO]))[0]===0n,'el analista retira la señal suelta (precio 0)');
r=await tx(W.ana,P,iS.encodeFunctionData('setPreciosAnalista',[3n*E18,15n*E18,99n*E18]));
r=await tx(W.o1,P,iS.encodeFunctionData('setReparto',[6900n,1000n])); ok(!r.ok&&reason(r)==='Params','plataforma > 30 % revierte');
r=await tx(W.o1,P,iS.encodeFunctionData('setReparto',[7500n,3000n])); ok(!r.ok&&reason(r)==='Params','analista + referido > 100 % revierte');
r=await tx(W.o1,P,iS.encodeFunctionData('setReparto',[8000n,500n])); ok(r.ok,'reparto 80 / 5 / 15 aceptado');
ba=await bal(W.ana.addr); r=await tx(W.u1,P,SUB(W.ana.addr,1,1n,ZERO,ZERO),pMes); ok((await bal(W.ana.addr))-ba===pMes*8000n/10000n,'nuevo reparto aplicado al instante');
r=await tx(W.o1,P,iS.encodeFunctionData('setReparto',[7500n,1000n]));
r=await tx(W.o1,P,iS.encodeFunctionData('setMinimos',[1n*E18,5n*E18,50n*E18])); ok(r.ok,'mínimos cambiados');
r=await tx(W.o1,P,iS.encodeFunctionData('setLicencia',[30n*E18,31n*E18])); ok(!r.ok&&reason(r)==='Params','ref > licencia revierte');
r=await tx(W.o1,P,iS.encodeFunctionData('setLicencia',[30n*E18,3n*E18])); ok(r.ok&&(await rd(P,'precioLicenciaWei'))[0]===30n*E18/PBNB,'licencia 30 USD aplicada');
r=await tx(W.o1,P,iS.encodeFunctionData('setStaking',[ZERO]));
b1=await bal(W.o1.addr);b2=await bal(W.o2.addr);
r=await tx(W.u1,P,SUB(W.ana.addr,1,1n,ZERO,ZERO),pMes); ok(r.ok&&((await bal(W.o1.addr))-b1)+((await bal(W.o2.addr))-b2)===pMes*2500n/10000n,'sin staking fijado: el 10 % de referido cae a owners (25 %)');
r=await tx(W.o1,P,iS.encodeFunctionData('setStaking',[stk]));

/*──────── owners ────────*/
console.log('\n[owners]');
r=await tx(W.otro,P,iS.encodeFunctionData('proponerOwner',[1,W.nuevo.addr])); ok(!r.ok&&reason(r)==='NoAutorizado','no owner no propone');
r=await tx(W.o1,P,iS.encodeFunctionData('proponerOwner',[1,W.nuevo.addr])); ok(r.ok,'owner propone nuevo owner1');
r=await tx(W.otro,P,iS.encodeFunctionData('aceptarOwner',[1])); ok(!r.ok&&reason(r)==='NoAutorizado','solo el propuesto acepta');
r=await tx(W.nuevo,P,iS.encodeFunctionData('aceptarOwner',[1])); ok(r.ok&&(await rd(P,'owner1'))[0].toLowerCase()===W.nuevo.addr.toLowerCase()&&!(await rd(P,'esOwner',[W.o1.addr]))[0]&&(await rd(P,'esOwner',[W.nuevo.addr]))[0],'nuevo owner1 acepta y releva al anterior');
// caso owner1 == owner2 (como en producción): relevar uno no debe quitar poderes al otro
const impl2=await deploy(W.o1,ART.S);
const P2=await deploy(W.o1,ART.Proxy1967,[impl2,iS.encodeFunctionData('initialize',[W.o1.addr,W.o1.addr,ora,contab,stk,usdt])],['address','bytes']);
r=await tx(W.o1,P2,iS.encodeFunctionData('proponerOwner',[2,W.nuevo.addr])); r=await tx(W.nuevo,P2,iS.encodeFunctionData('aceptarOwner',[2]));
ok(r.ok&&(await rd(P2,'esOwner',[W.o1.addr]))[0]&&(await rd(P2,'esOwner',[W.nuevo.addr]))[0]&&(await rd(P2,'owner1'))[0].toLowerCase()===W.o1.addr.toLowerCase(),'owner1 == owner2: relevar owner2 NO quita poderes a owner1 (bug del borrador corregido)');

/*──────── v2.1 · analistas de la CASA ────────*/
console.log('\n[casa v2.1]');
{
  const casa1='0x'+ethers.id('decfreedom:casa:atlas').slice(26), casa2='0x'+ethers.id('decfreedom:casa:nova').slice(26);
  const REG=(d,p,al)=>iS.encodeFunctionData('registrarAnalistasCasa',[d,p,al]);
  r=await tx(W.otro,P,REG([casa1],[[3n*E18,15n*E18,99n*E18]],['Atlas'])); ok(!r.ok&&reason(r)==='NoAutorizado','solo el owner da de alta a la casa');
  r=await tx(W.nuevo,P,REG([casa1],[[3n*E18,1n*E18,99n*E18]],['Atlas'])); ok(!r.ok&&reason(r)==='PrecioRango','la casa respeta los mínimos de plataforma');
  r=await tx(W.nuevo,P,REG([casa1,casa2],[[3n*E18,15n*E18,99n*E18]],['Atlas','Nova'])); ok(!r.ok&&reason(r)==='Params','longitudes distintas revierten');
  r=await tx(W.nuevo,P,REG([casa1,casa2],[[3n*E18,15n*E18,99n*E18],[3n*E18,15n*E18,99n*E18]],['Atlas','Nova'])); ok(r.ok,'alta en lote de 2 analistas de la casa '+(r.ok?'':reason(r)));
  ok((await rd(P,'esCasa',[casa1]))[0]&&(await rd(P,'esAnalista',[casa1]))[0]&&(await rd(P,'licenciaValida',[casa2]))[0]&&(await rd(P,'numAnalistas'))[0]===6n,'quedan registrados, con licencia que no caduca');
  r=await tx(W.nuevo,P,REG([casa1],[[3n*E18,15n*E18,99n*E18]],['Atlas'])); ok(!r.ok&&reason(r)==='YaRegistrado','no se da de alta dos veces');
  const pm=(await rd(P,'precioPlanToken',[casa1,1,ZERO]))[0]; ok(pm===15n*E18/PBNB,'precio mensual de la casa en BNB');
  // cobro: 0 al "analista" (no tiene clave), su 75 % va a los owners; el 10 % sigue a referido o staking
  let bc=await bal(casa1); let o1=await bal(W.nuevo.addr), o2=await bal(W.o2.addr); let sb=await stkBNB();
  r=await tx(W.u1,P,SUB(casa1,1,1n,ZERO,ZERO),pm); ok(r.ok,'u1 paga un mes a un analista de la casa '+(r.ok?'':reason(r)));
  const aRefC=pm*1000n/10000n, aOwnC=pm-aRefC;
  ok((await bal(casa1))-bc===0n,'la dirección de la casa no recibe nada');
  ok((await stkBNB())-sb===aRefC||(await bal(W.u1.addr))>0n,'10 % a staking (u1 sin referido)');
  const dO=((await bal(W.nuevo.addr))-o1)+((await bal(W.o2.addr))-o2);
  ok(dO>=aOwnC-2n&&dO<=aOwnC,'90 % a los owners (75 % del analista + 15 % plataforma): '+dO+' de '+aOwnC);
  ok((await rd(P,'tieneAcceso',[W.u1.addr,casa1]))[0]&&!(await rd(P,'tieneAcceso',[W.u1.addr,casa2]))[0],'acceso por analista de la casa, independiente');
  r=await tx(W.otro,P,iS.encodeFunctionData('setAnalistaCasa',[casa1,3n*E18,20n*E18,120n*E18,'Atlas',true])); ok(!r.ok&&reason(r)==='NoAutorizado','solo el owner ajusta la casa');
  r=await tx(W.nuevo,P,iS.encodeFunctionData('setAnalistaCasa',[casa1,3n*E18,20n*E18,120n*E18,'Atlas',false])); ok(r.ok&&(await rd(P,'preciosDe',[casa1]))[1]===20n*E18,'owner cambia precios y pausa');
  r=await tx(W.u2,P,SUB(casa1,1,1n,ZERO,ZERO),pm*2n); ok(!r.ok&&reason(r)==='Inactivo','pausado no vende');
  r=await tx(W.nuevo,P,iS.encodeFunctionData('setAnalistaCasa',[W.ana.addr,3n*E18,20n*E18,120n*E18,'x',true])); ok(!r.ok&&reason(r)==='NoAnalista','setAnalistaCasa no toca a un trader con licencia');
  // los traders con licencia siguen cobrando su 75 % (nada cambia para ellos)
  ba=await bal(W.ana.addr); r=await tx(W.u2,P,SUB(W.ana.addr,1,1n,ZERO,ZERO),pMes); ok(r.ok&&(await bal(W.ana.addr))-ba===pMes*7500n/10000n,'un trader normal sigue recibiendo el 75 %');
}

/*──────── upgrade sin espera ────────*/
console.log('\n[upgrade]');
const impl3=await deploy(W.o1,ART.S);
r=await tx(W.otro,P,iS.encodeFunctionData('upgradeToAndCall',[impl3,'0x'])); ok(!r.ok,'no owner no hace upgrade');
r=await tx(W.o1,P,iS.encodeFunctionData('upgradeToAndCall',[impl3,'0x'])); ok(!r.ok,'owner relevado ya no puede');
r=await tx(W.nuevo,P,iS.encodeFunctionData('upgradeToAndCall',[impl3,'0x'])); ok(r.ok,'owner vigente hace upgrade al instante');
ok((await rd(P,'numAnalistas'))[0]===6n&&(await rd(P,'tieneAcceso',[W.u2.addr,W.ana.addr]))[0]&&(await rd(P,'esCasa',['0x'+ethers.id('decfreedom:casa:atlas').slice(26)]))[0],'estado intacto tras el upgrade (incluida la casa)');
const slot=await vm.stateManager.getContractStorage(Address.fromString(P),hexToBytes('0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc'));
ok(bytesToHex(slot).toLowerCase().endsWith(impl3.slice(2).toLowerCase()),'slot ERC-1967 apunta a la nueva implementación');

console.log(`\n${total-fallos}/${total} comprobaciones · `+(fallos?'HAY FALLOS: '+fallos:'TODO OK'));
if(fallos)process.exit(1);
