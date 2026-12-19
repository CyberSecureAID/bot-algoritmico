/* Prueba de SpotDF 2.0 en una EVM local (ethereumjs): despliega v1 tras proxy UUPS, opera, hace el
   UPGRADE a 2.0 y comprueba: estado intacto, eleccion V2/V3 por mayor salida, minOut, piso del keeper,
   impacto(), 1.x sigue funcionando, apagado de V3. */
import { VM } from '@ethereumjs/vm';
import { Common, Chain, Hardfork } from '@ethereumjs/common';
import { LegacyTransaction } from '@ethereumjs/tx';
import { Address, hexToBytes, bytesToHex, Account } from '@ethereumjs/util';
import { ethers } from 'ethers';
import fs from 'fs';

const ART = JSON.parse(fs.readFileSync('artifacts.json', 'utf8'));
const common = new Common({ chain: Chain.Mainnet, hardfork: Hardfork.Shanghai });
const vm = await VM.create({ common });
const keys = { owner: '0x' + '11'.repeat(32), user: '0x' + '22'.repeat(32), keeper: '0x' + '33'.repeat(32), owner2: '0x' + '44'.repeat(32) };
const W = {}; for (const k in keys) { const w = new ethers.Wallet(keys[k]); W[k] = { addr: w.address, pk: hexToBytes(keys[k]), nonce: 0n }; await vm.stateManager.putAccount(Address.fromString(w.address), Account.fromAccountData({ balance: 10n ** 24n })); }
let fallos = 0; const ok = (c, m) => { console.log((c ? '  PASS ' : '  FAIL ') + m); if (!c) fallos++; };

async function tx(from, to, data, value = 0n, gasLimit = 8_000_000n) {
  const acc = await vm.stateManager.getAccount(Address.fromString(from.addr)); from.nonce = acc ? acc.nonce : 0n;
  const t = LegacyTransaction.fromTxData({ nonce: from.nonce, gasPrice: 10n, gasLimit, to: to ? Address.fromString(to) : undefined, value, data: hexToBytes(data) }, { common }).sign(from.pk);
  const r = await vm.runTx({ tx: t, skipBalance: true });
  const logs = r.execResult.logs || [];
  return { ok: !r.execResult.exceptionError, err: r.execResult.exceptionError, ret: bytesToHex(r.execResult.returnValue), created: r.createdAddress ? r.createdAddress.toString() : null, logs, gas: r.totalGasSpent };
}
async function call(to, data, from = W.user.addr) {
  const r = await vm.evm.runCall({ to: Address.fromString(to), caller: Address.fromString(from), origin: Address.fromString(from), data: hexToBytes(data), gasLimit: 30_000_000n });
  return { ok: !r.execResult.exceptionError, ret: bytesToHex(r.execResult.returnValue) };
}
async function deploy(from, art, args = [], types = []) {
  const data = art.bytecode + (types.length ? ethers.AbiCoder.defaultAbiCoder().encode(types, args).slice(2) : '');
  const r = await tx(from, null, data); if (!r.ok) throw new Error('deploy fallo ' + r.err); return r.created;
}
const I = (abi) => new ethers.Interface(abi);
const iSpot1 = I(ART.SpotDFv1.abi), iSpot2 = I(ART.SpotDFv2.abi), iErc = I(ART.MockERC20.abi), iV2 = I(ART.MockRouterV2.abi), iV3 = I(ART.MockV3.abi);
const E18 = 10n ** 18n, E17 = 10n ** 17n;
const dec = (iface, fn, ret) => iface.decodeFunctionResult(fn, ret);

// ── despliegue de mocks ──
const wbnb = await deploy(W.owner, ART.MockWBNB), usdt = await deploy(W.owner, ART.MockERC20, ['USDT', 'USDT'], ['string', 'string']), coin = await deploy(W.owner, ART.MockERC20, ['Moneda', 'XYZ'], ['string', 'string']);
const rv2 = await deploy(W.owner, ART.MockRouterV2, [wbnb], ['address']), v3 = await deploy(W.owner, ART.MockV3);
await vm.stateManager.putAccount(Address.fromString(rv2), Account.fromAccountData({ balance: 10n ** 24n, nonce: 1n, codeHash: (await vm.stateManager.getAccount(Address.fromString(rv2))).codeHash }));
// precios: USDT->coin  V2: 1 USDT = 0.95 coin ; V3 (fee 2500): 1 USDT = 1.00 coin (V3 tiene mas liquidez)
await tx(W.owner, rv2, iV2.encodeFunctionData('setPrecio', [usdt, coin, 95n * E18 / 100n]));
await tx(W.owner, rv2, iV2.encodeFunctionData('setPrecio', [coin, usdt, 1n * E18]));          // coin->USDT V2: 1:1
await tx(W.owner, rv2, iV2.encodeFunctionData('setPrecio', [usdt, wbnb, E18 / 600n]));       // comision: USDT->BNB
await tx(W.owner, rv2, iV2.encodeFunctionData('setPrecio', [wbnb, usdt, 600n * E18]));       // BNB->USDT V2: 600
await tx(W.owner, v3, iV3.encodeFunctionData('setPrecio', [usdt, coin, 2500, 1n * E18]));
await tx(W.owner, v3, iV3.encodeFunctionData('setPrecio', [coin, usdt, 2500, 90n * E18 / 100n]));   // coin->USDT V3 peor (0.90)
await tx(W.owner, v3, iV3.encodeFunctionData('setPrecio', [wbnb, usdt, 500, 610n * E18]));         // BNB->USDT V3 mejor (610)
const pathV3 = (a, fee, b) => ethers.solidityPacked(['address', 'uint24', 'address'], [a, fee, b]);

// ── v1 tras proxy ──
const impl1 = await deploy(W.owner, ART.SpotDFv1);
const init = iSpot1.encodeFunctionData('initialize', [W.owner.addr, W.owner2.addr, ethers.ZeroAddress, ethers.ZeroAddress, ethers.ZeroAddress, rv2, usdt]);
const proxy = await deploy(W.owner, ART.Proxy1967, [impl1, init], ['address', 'bytes']);
console.log('v1 desplegado tras proxy', proxy);
await tx(W.owner, proxy, iSpot1.encodeFunctionData('setKeeper', [W.keeper.addr, true]));
await tx(W.owner, proxy, iSpot1.encodeFunctionData('setWalletKeeper', [W.keeper.addr]));
await tx(W.owner, proxy, iSpot1.encodeFunctionData('setFeeApertura', [10n ** 15n]));
// usuario con USDT y approve
await tx(W.owner, usdt, iErc.encodeFunctionData('mint', [W.user.addr, 10_000n * E18]));
await tx(W.user, usdt, iErc.encodeFunctionData('approve', [proxy, ethers.MaxUint256]));
await tx(W.user, coin, iErc.encodeFunctionData('approve', [proxy, ethers.MaxUint256]));
const dl = 4_000_000_000n;
// abrir long 1.x con 100 USDT por V2 (0.95) -> 95 coin (en v1 habia fee de apertura 0.001 BNB)
let r = await tx(W.user, proxy, iSpot1.encodeFunctionData('abrirLong', [{ coin, input: usdt, pagar: 100n * E18, rutaAUsdt: [], minUsdt: 0, rutaCoin: [usdt, coin], minCoin: 90n * E18, floorOut: 0, deadline: dl }]), 10n ** 15n);
ok(r.ok, 'v1 abrirLong funciona (' + (r.err || '') + ')');
let bal = dec(iErc, 'balanceOf', (await call(coin, iErc.encodeFunctionData('balanceOf', [W.user.addr]))).ret)[0];
ok(bal === 95n * E18, 'v1: usuario recibio 95 coin por V2 (' + ethers.formatEther(bal) + ')');
const posAntes = dec(iSpot1, 'posicionInfo', (await call(proxy, iSpot1.encodeFunctionData('posicionInfo', [0]))).ret)[0];

// ── UPGRADE a 2.0 con calldata vacia (como en Remix) ──
const impl2 = await deploy(W.owner, ART.SpotDFv2);
r = await tx(W.owner, proxy, iSpot1.encodeFunctionData('upgradeToAndCall', [impl2, '0x']));
ok(r.ok, 'upgradeToAndCall(impl2, 0x) por owner OK ' + (r.err || '') + ' ret=' + r.ret.slice(0, 200));
r = await tx(W.user, proxy, iSpot1.encodeFunctionData('upgradeToAndCall', [impl1, '0x']));
ok(!r.ok, 'un no-owner NO puede hacer upgrade');
// estado intacto
const posDesp = dec(iSpot2, 'posicionInfo', (await call(proxy, iSpot2.encodeFunctionData('posicionInfo', [0]))).ret)[0];
ok(posDesp.user === posAntes.user && posDesp.qty === posAntes.qty && posDesp.costo === posAntes.costo && posDesp.abierta === true, 'posicion #0 intacta tras el upgrade');
const own = dec(iSpot2, 'owners', (await call(proxy, iSpot2.encodeFunctionData('owners'))).ret)[0];
ok(own.length === 2 && own.includes(W.owner.addr) && own.includes(W.owner2.addr), 'owners intactos');
const fk = dec(iSpot2, 'feeAperturaWei', (await call(proxy, iSpot2.encodeFunctionData('feeAperturaWei'))).ret)[0];
ok(fk === 10n ** 15n && dec(iSpot2, 'walletKeeper', (await call(proxy, iSpot2.encodeFunctionData('walletKeeper'))).ret)[0] === W.keeper.addr, 'Fase B (walletKeeper, feeApertura) intacta');
ok(dec(iSpot2, 'esKeeper', (await call(proxy, iSpot2.encodeFunctionData('esKeeper', [W.keeper.addr]))).ret)[0] === true, 'keeper intacto');
// V3 por defecto apunta a las oficiales; para el test se fijan los mocks
await tx(W.owner, proxy, iSpot2.encodeFunctionData('setV3', [v3, v3, false]));

// ── 2.0: abrirLong2 con rutas V2 y V3: debe elegir V3 (1.00 > 0.95) ──
const rutas = { v2: [usdt, coin], v3: [pathV3(usdt, 2500, coin)] };
r = await tx(W.user, proxy, iSpot2.encodeFunctionData('abrirLong2', [{ coin, input: usdt, pagar: 100n * E18, aUsdt: { v2: [], v3: [] }, minUsdt: 0, aCoin: rutas, minCoin: 99n * E18, floorOut: 0, deadline: dl }]), 10n ** 15n);
ok(r.ok, 'abrirLong2 con candidatas V2+V3 (' + (r.err || '') + ')');
const sw = r.logs.map((l) => { try { return iSpot2.parseLog({ topics: l[1].map(bytesToHex), data: bytesToHex(l[2]) }); } catch (_) { return null; } }).filter((x) => x && x.name === 'SwapPor');
ok(sw.length === 1 && Number(sw[0].args.venue) === 3, 'eligio V3 (venue=' + (sw[0] && sw[0].args.venue) + ') porque da mas salida');
bal = dec(iErc, 'balanceOf', (await call(coin, iErc.encodeFunctionData('balanceOf', [W.user.addr]))).ret)[0];
ok(bal === 195n * E18, 'usuario recibio 100 coin por V3 (total ' + ethers.formatEther(bal) + ')');
// cotizarMejor por eth_call
let q = await call(proxy, iSpot2.encodeFunctionData('cotizarMejor', [100n * E18, usdt, coin, rutas]));
let qd = dec(iSpot2, 'cotizarMejor', q.ret); ok(qd.salida === 100n * E18 && Number(qd.venue) === 3, 'cotizarMejor: 100 coin por V3');
// solo V2 (sin candidatas V3) -> V2
q = await call(proxy, iSpot2.encodeFunctionData('cotizarMejor', [100n * E18, usdt, coin, { v2: [usdt, coin], v3: [] }])); qd = dec(iSpot2, 'cotizarMejor', q.ret);
ok(qd.salida === 95n * E18 && Number(qd.venue) === 2, 'solo V2: 95 coin por V2');
// ruta con extremos equivocados -> revierte
q = await call(proxy, iSpot2.encodeFunctionData('cotizarMejor', [100n * E18, usdt, coin, { v2: [], v3: [pathV3(coin, 2500, usdt)] }]));
ok(!q.ok, 'path V3 con extremos invertidos: revierte (Ruta)');
// minOut por encima de lo que da la mejor ruta -> revierte
r = await tx(W.user, proxy, iSpot2.encodeFunctionData('abrirLong2', [{ coin, input: usdt, pagar: 100n * E18, aUsdt: { v2: [], v3: [] }, minUsdt: 0, aCoin: rutas, minCoin: 101n * E18, floorOut: 0, deadline: dl }]), 10n ** 15n);
ok(!r.ok, 'minCoin mayor que la mejor salida: revierte (anti-gap)');
// impacto(): mocks lineales => 0 bps
q = await call(proxy, iSpot2.encodeFunctionData('impacto', [1000n * E18, usdt, coin, rutas])); qd = dec(iSpot2, 'impacto', q.ret);
ok(qd.bps === 0n && Number(qd.venue) === 3, 'impacto() = 0 bps con precio lineal (venue V3)');
// pagar con BNB: BNB->USDT mejor por V3 (610 vs 600) y luego USDT->coin por V3
const rBnb = { v2: [wbnb, usdt], v3: [pathV3(wbnb, 500, usdt)] };
r = await tx(W.user, proxy, iSpot2.encodeFunctionData('abrirLong2', [{ coin, input: ethers.ZeroAddress, pagar: 0, aUsdt: rBnb, minUsdt: 609n * E18, aCoin: rutas, minCoin: 0, floorOut: 0, deadline: dl }]), E18 + 10n ** 15n);
ok(r.ok, 'abrirLong2 pagando con 1 BNB (envuelve a WBNB y usa V3) (' + (r.err || '') + ')');
const sws = r.logs.map((l) => { try { return iSpot2.parseLog({ topics: l[1].map(bytesToHex), data: bytesToHex(l[2]) }); } catch (_) { return null; } }).filter((x) => x && x.name === 'SwapPor').map((x) => Number(x.args.venue));
ok(sws.join(',') === '3,3', 'ambos swaps por V3 (' + sws.join(',') + ')');
// cerrar2 long #1 (100 coin): coin->USDT V2 1.0 vs V3 0.9 -> V2 gana; ganancia 0 (costo 100) => sin fee
r = await tx(W.user, proxy, iSpot2.encodeFunctionData('cerrar2', [1, { v2: [coin, usdt], v3: [pathV3(coin, 2500, usdt)] }, 99n * E18, dl]));
ok(r.ok, 'cerrar2 por el dueño (' + (r.err || '') + ')');
const sc = r.logs.map((l) => { try { return iSpot2.parseLog({ topics: l[1].map(bytesToHex), data: bytesToHex(l[2]) }); } catch (_) { return null; } }).filter((x) => x && x.name === 'SwapPor');
ok(sc.length === 1 && Number(sc[0].args.venue) === 2, 'al cerrar eligio V2 (venue=' + (sc[0] && sc[0].args.venue) + ') porque paga mas');
// 2.0: SOLO el dueño cierra (el keeper de la 1.x ya no puede)
r = await tx(W.keeper, proxy, iSpot2.encodeFunctionData('cerrar2', [2, { v2: [coin, usdt], v3: [] }, 1n, dl]));
ok(!r.ok, 'el antiguo keeper NO puede cerrar la posicion de otro');
r = await tx(W.owner, proxy, iSpot2.encodeFunctionData('cerrar2', [2, { v2: [coin, usdt], v3: [] }, 1n, dl]));
ok(!r.ok, 'ni siquiera un owner puede cerrar la posicion de otro');
// funciones retiradas: ya no existen en 2.0 (selector sin funcion -> revierte)
for (const fn of ['setFloor(uint256,uint256)', 'setKeeper(address,bool)', 'setFeeApertura(uint256)', 'crearLimite(address,uint256,bool,uint256,uint256,uint40)', 'ejecutarLimite(uint256,address[],uint256)', 'setComision(uint256,uint256)']) {
  const sel = ethers.id(fn).slice(0, 10); const rr = await tx(W.owner, proxy, sel + '00'.repeat(192)); ok(!rr.ok, 'retirada: ' + fn);
}
// front viejo que aun manda la comision de apertura en BNB con pago en token: se DEVUELVE
const b0 = (await vm.stateManager.getAccount(Address.fromString(W.user.addr))).balance;
r = await tx(W.user, proxy, iSpot2.encodeFunctionData('abrirLong2', [{ coin, input: usdt, pagar: 10n * E18, aUsdt: { v2: [], v3: [] }, minUsdt: 0, aCoin: rutas, minCoin: 0, floorOut: 0, deadline: dl }]), 10n ** 15n, 8_000_000n);
const b1 = (await vm.stateManager.getAccount(Address.fromString(W.user.addr))).balance;
const dev = r.logs.map((l) => { try { return iSpot2.parseLog({ topics: l[1].map(bytesToHex), data: bytesToHex(l[2]) }); } catch (_) { return null; } }).filter((x) => x && x.name === 'Devuelto')[0];
ok(r.ok && dev && dev.args.bnb === 10n ** 15n && (b0 - b1) < 10n ** 15n, 'BNB sobrante devuelto al usuario (evento Devuelto, solo paga gas)');
// 1.x cerrar (V2) sigue funcionando sobre la posicion #0 abierta en v1; proceeds INTEGROS (sin comision)
const u0 = dec(iErc, 'balanceOf', (await call(usdt, iErc.encodeFunctionData('balanceOf', [W.user.addr]))).ret)[0];
r = await tx(W.user, proxy, iSpot1.encodeFunctionData('cerrar', [0, [coin, usdt], 90n * E18, dl]));
ok(r.ok, 'cerrar (1.x) sigue funcionando tras el upgrade (' + (r.err || '') + ')');
const u1 = dec(iErc, 'balanceOf', (await call(usdt, iErc.encodeFunctionData('balanceOf', [W.user.addr]))).ret)[0];
ok(u1 - u0 === 95n * E18, 'el usuario recibe los 95 USDT integros (' + ethers.formatEther(u1 - u0) + ')');
// apagar V3 -> abrirLong2 con candidatas V3 elige V2
await tx(W.owner, proxy, iSpot2.encodeFunctionData('setV3', [v3, v3, true]));
q = await call(proxy, iSpot2.encodeFunctionData('cotizarMejor', [100n * E18, usdt, coin, rutas])); qd = dec(iSpot2, 'cotizarMejor', q.ret);
ok(Number(qd.venue) === 2 && qd.salida === 95n * E18, 'con V3 apagado vuelve a V2');
// no-owner no puede tocar setV3
r = await tx(W.user, proxy, iSpot2.encodeFunctionData('setV3', [v3, v3, false])); ok(!r.ok, 'setV3 solo owner');
// allowances al router en cero tras operar
const alw = dec(iErc, 'allowance', (await call(usdt, iErc.encodeFunctionData('allowance', [proxy, v3]))).ret)[0];
ok(alw === 0n, 'aprobacion hacia router V3 queda en 0');

// ── SHORT 2.0: referencia por la mejor ruta y cierre con ganancia + comision ──
await tx(W.owner, proxy, iSpot2.encodeFunctionData('setV3', [v3, v3, false]));
const balC0 = dec(iErc, 'balanceOf', (await call(coin, iErc.encodeFunctionData('balanceOf', [W.user.addr]))).ret)[0];
r = await tx(W.user, proxy, iSpot2.encodeFunctionData('abrirShort2', [{ coin, input: usdt, pagar: 100n * E18, aUsdt: { v2: [], v3: [] }, minUsdt: 0, aCoin: rutas, minCoin: 0, floorOut: 0, deadline: dl }]), 10n ** 15n);
ok(r.ok, 'abrirShort2 (' + (r.err || '') + ')');
const nPos = dec(iSpot2, 'totalPosiciones', (await call(proxy, iSpot2.encodeFunctionData('totalPosiciones'))).ret)[0];
const ps = dec(iSpot2, 'posicionInfo', (await call(proxy, iSpot2.encodeFunctionData('posicionInfo', [nPos - 1n]))).ret)[0];
ok(ps.esShort && ps.refQty === 100n * E18 && ps.costo === 100n * E18, 'short: refQty=100 (mejor ruta V3) y colateral 100 USDT en la wallet');
// la moneda baja: ahora 1 USDT compra 1.2 coin en V3
await tx(W.owner, v3, iV3.encodeFunctionData('setPrecio', [usdt, coin, 2500, 120n * E18 / 100n]));
const kBal0 = (await vm.stateManager.getAccount(Address.fromString(W.owner.addr))).balance;
r = await tx(W.user, proxy, iSpot2.encodeFunctionData('cerrar2', [nPos - 1n, rutas, 119n * E18, dl]));
ok(r.ok, 'cerrar2 short con ganancia (' + (r.err || '') + ')');
const cer = r.logs.map((l) => { try { return iSpot2.parseLog({ topics: l[1].map(bytesToHex), data: bytesToHex(l[2]) }); } catch (_) { return null; } }).filter((x) => x && x.name === 'Cerrada')[0];
ok(cer && cer.args.salida === 120n * E18 && cer.args.ganancia === 20n * E18 && cer.args.feeCobrado === 0n, 'salida 120, ganancia 20 coin, comision 0');
const balC1 = dec(iErc, 'balanceOf', (await call(coin, iErc.encodeFunctionData('balanceOf', [W.user.addr]))).ret)[0];
ok(balC1 - balC0 === 120n * E18, 'usuario recibe los 120 coin INTEGROS (' + ethers.formatEther(balC1 - balC0) + ')');
const kBal1 = (await vm.stateManager.getAccount(Address.fromString(W.owner.addr))).balance;
ok(kBal1 === kBal0, 'los owners no reciben nada');
const saldoContrato = dec(iErc, 'balanceOf', (await call(coin, iErc.encodeFunctionData('balanceOf', [proxy]))).ret)[0];
ok(saldoContrato === 0n && dec(iErc, 'balanceOf', (await call(usdt, iErc.encodeFunctionData('balanceOf', [proxy]))).ret)[0] === 0n, 'el contrato no retiene ni coin ni USDT (no custodial)');
console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO OK');
process.exit(fallos ? 1 : 0);
