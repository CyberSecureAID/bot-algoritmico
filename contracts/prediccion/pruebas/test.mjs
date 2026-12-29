// Simulación en EVM local (sin red) de MercadoPrediccion. Debe terminar en "TODO OK".
import { VM } from '@ethereumjs/vm';
import { Common, Chain, Hardfork } from '@ethereumjs/common';
import { LegacyTransaction } from '@ethereumjs/tx';
import { Block } from '@ethereumjs/block';
import { Address, hexToBytes, bytesToHex, Account } from '@ethereumjs/util';
import { ethers } from 'ethers';
import fs from 'fs';

const ART = JSON.parse(fs.readFileSync('./artifacts.json', 'utf8'));
const common = new Common({ chain: Chain.Mainnet, hardfork: Hardfork.Shanghai });
const vm = await VM.create({ common });

const keys = { o: '0x' + '11'.repeat(32), fee: '0x' + '22'.repeat(32), u1: '0x' + '33'.repeat(32), u2: '0x' + '44'.repeat(32), u3: '0x' + '55'.repeat(32), atk: '0x' + '66'.repeat(32), x: '0x' + '77'.repeat(32) };
const W = {};
for (const k in keys) { const w = new ethers.Wallet(keys[k]); W[k] = { addr: w.address, pk: hexToBytes(keys[k]) }; await vm.stateManager.putAccount(Address.fromString(w.address), Account.fromAccountData({ balance: 10n ** 24n })); }

let fallos = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  PASS ' : '  FAIL ') + m); if (!c) fallos++; };
let NOW = 1_800_000_000n;
const blk = () => Block.fromBlockData({ header: { timestamp: NOW, gasLimit: 30_000_000n, baseFeePerGas: 0n } }, { common });

async function tx(from, to, data, value = 0n, gasLimit = 8_000_000n) {
  const acc = await vm.stateManager.getAccount(Address.fromString(from.addr));
  const t = LegacyTransaction.fromTxData({ nonce: acc ? acc.nonce : 0n, gasPrice: 0n, gasLimit, to: to ? Address.fromString(to) : undefined, value, data: hexToBytes(data) }, { common }).sign(from.pk);
  const r = await vm.runTx({ tx: t, skipBalance: true, block: blk() });
  return { ok: !r.execResult.exceptionError, err: r.execResult.exceptionError, ret: bytesToHex(r.execResult.returnValue), created: r.createdAddress ? r.createdAddress.toString() : null };
}
async function call(to, data, from = W.x.addr) {
  const r = await vm.evm.runCall({ to: Address.fromString(to), caller: Address.fromString(from), origin: Address.fromString(from), data: hexToBytes(data), gasLimit: 10_000_000n, block: blk() });
  return { ok: !r.execResult.exceptionError, ret: bytesToHex(r.execResult.returnValue) };
}
async function deploy(from, art, args = [], types = []) {
  const data = art.bytecode + (types.length ? ethers.AbiCoder.defaultAbiCoder().encode(types, args).slice(2) : '');
  const r = await tx(from, null, data);
  if (!r.ok) throw new Error('deploy revert');
  return r.created;
}
const bal = async a => (await vm.stateManager.getAccount(Address.fromString(a)))?.balance ?? 0n;
const iMP = new ethers.Interface(ART.MP.abi), iAgg = new ethers.Interface(ART.MockAgg.abi), iAtk = new ethers.Interface(ART.Attacker.abi);
const reason = r => { const d = r.ret || '0x'; try { return ethers.AbiCoder.defaultAbiCoder().decode(['string'], '0x' + d.slice(10))[0]; } catch { } return d.slice(0, 10); };
const rd = async (at, fn, args = [], iface = iMP) => { const r = await call(at, iface.encodeFunctionData(fn, args)); if (!r.ok) throw new Error('call ' + fn); return iface.decodeFunctionResult(fn, r.ret); };
const info = async (at, id) => (await rd(at, 'infoMercado', [id]))[0];

const DEC = 8, E8 = 10n ** 8n, STRIKE = 50000n * E8;

/*──────── despliegue ────────*/
const agg = await deploy(W.o, ART.MockAgg, [60000n * E8, DEC], ['int256', 'uint8']);
const mp = await deploy(W.o, ART.MP, [1000, W.fee.addr], ['uint16', 'address']); // fee 10%

console.log('\n[init]');
ok((await rd(mp, 'owner'))[0].toLowerCase() === W.o.addr.toLowerCase(), 'owner = desplegador');
ok((await rd(mp, 'feeBpsDefault'))[0] === 1000n, 'feeBpsDefault = 1000 (10%)');
ok((await rd(mp, 'feeRecipient'))[0].toLowerCase() === W.fee.addr.toLowerCase(), 'feeRecipient fijado');
ok((await rd(mp, 'MAX_FEE_BPS'))[0] === 1000n, 'tope de comision = 10%');
let rr = await tx(W.o, null, ART.MP.bytecode + ethers.AbiCoder.defaultAbiCoder().encode(['uint16', 'address'], [1001, W.fee.addr]).slice(2));
ok(!rr.ok, 'constructor rechaza fee > max');
rr = await tx(W.o, null, ART.MP.bytecode + ethers.AbiCoder.defaultAbiCoder().encode(['uint16', 'address'], [1000, ethers.ZeroAddress]).slice(2));
ok(!rr.ok, 'constructor rechaza feeRecipient 0');

/*──────── crearMercado ────────*/
console.log('\n[crearMercado]');
const T_CIERRE = NOW + 100n, T_RES = NOW + 200n;
let r = await tx(W.x, mp, iMP.encodeFunctionData('crearMercado', [agg, STRIKE, T_CIERRE, T_RES]));
ok(!r.ok && reason(r) === 'no owner', 'un tercero no puede crear mercado');
r = await tx(W.o, mp, iMP.encodeFunctionData('crearMercado', [ethers.ZeroAddress, STRIKE, T_CIERRE, T_RES]));
ok(!r.ok && reason(r) === 'feed 0', 'feed 0 revierte');
r = await tx(W.o, mp, iMP.encodeFunctionData('crearMercado', [agg, STRIKE, NOW - 1n, T_RES]));
ok(!r.ok && reason(r) === 'cierre pasado', 'tCierre en el pasado revierte');
r = await tx(W.o, mp, iMP.encodeFunctionData('crearMercado', [agg, STRIKE, T_CIERRE, T_CIERRE - 1n]));
ok(!r.ok && reason(r) === 'resol < cierre', 'tResolucion < tCierre revierte');
r = await tx(W.o, mp, iMP.encodeFunctionData('crearMercado', [agg, STRIKE, T_CIERRE, T_RES]));
ok(r.ok, 'owner crea mercado 0');
ok((await rd(mp, 'numMercados'))[0] === 1n, 'numMercados = 1');
let m = await info(mp, 0); ok(m.feeBps === 1000n && m.strike === STRIKE, 'mercado guarda strike y comision congelada 10%');

/*──────── apostar ────────*/
console.log('\n[apostar]');
r = await tx(W.u1, mp, iMP.encodeFunctionData('apostar', [0, true]), 100n); ok(r.ok, 'u1 apuesta 100 ARRIBA');
r = await tx(W.u3, mp, iMP.encodeFunctionData('apostar', [0, true]), 100n); ok(r.ok, 'u3 apuesta 100 ARRIBA');
r = await tx(W.u2, mp, iMP.encodeFunctionData('apostar', [0, false]), 300n); ok(r.ok, 'u2 apuesta 300 ABAJO');
m = await info(mp, 0); ok(m.poolArriba === 200n && m.poolAbajo === 300n, 'botes: ARRIBA 200, ABAJO 300');
ok((await rd(mp, 'apuestaArriba', [0, W.u1.addr]))[0] === 100n, 'apuesta de u1 registrada');
r = await tx(W.u1, mp, iMP.encodeFunctionData('apostar', [0, true]), 0n); ok(!r.ok && reason(r) === 'monto 0', 'apostar 0 revierte');
r = await tx(W.u1, mp, iMP.encodeFunctionData('apostar', [99, true]), 10n); ok(!r.ok && reason(r) === 'no existe', 'mercado inexistente revierte');

/*──────── resolver ────────*/
console.log('\n[resolver]');
r = await tx(W.x, mp, iMP.encodeFunctionData('resolver', [0])); ok(!r.ok && reason(r) === 'aun no', 'resolver antes de tResolucion revierte');
NOW = T_RES + 10n;
await tx(W.o, agg, iAgg.encodeFunctionData('setUpdatedAt', [NOW - 7200n])); // oráculo rancio (2h)
r = await tx(W.x, mp, iMP.encodeFunctionData('resolver', [0])); ok(!r.ok && reason(r) === 'oraculo viejo', 'oráculo rancio revierte');
await tx(W.o, agg, iAgg.encodeFunctionData('setPrice', [60000n * E8])); // precio fresco >= strike
r = await tx(W.x, mp, iMP.encodeFunctionData('resolver', [0])); ok(r.ok, 'cualquiera resuelve (precio >= strike -> ARRIBA gana)');
m = await info(mp, 0); ok(m.resuelto && m.ganoArriba && !m.anulado, 'resuelto, ganó ARRIBA, no anulado');
r = await tx(W.x, mp, iMP.encodeFunctionData('resolver', [0])); ok(!r.ok && reason(r) === 'ya resuelto', 'no se resuelve dos veces');

/*──────── reclamar ────────*/
console.log('\n[reclamar]');
r = await tx(W.u2, mp, iMP.encodeFunctionData('reclamar', [0])); ok(!r.ok && reason(r) === 'sin premio', 'el perdedor no cobra');
// u1: gana 100 de 200 en ARRIBA; bote perdedor 300; fee 30; repartible 270; pago = 100 + 100*270/200 = 235; feeshare = 15
let bu1 = await bal(W.u1.addr), bfee = await bal(W.fee.addr);
r = await tx(W.u1, mp, iMP.encodeFunctionData('reclamar', [0])); ok(r.ok, 'u1 reclama');
ok((await bal(W.u1.addr)) - bu1 === 235n, 'u1 cobra 235 (100 + 135)');
ok((await bal(W.fee.addr)) - bfee === 15n, 'comision de u1 = 15 al feeRecipient');
r = await tx(W.u1, mp, iMP.encodeFunctionData('reclamar', [0])); ok(!r.ok && reason(r) === 'ya reclamado', 'no se cobra dos veces');
let bu3 = await bal(W.u3.addr); bfee = await bal(W.fee.addr);
r = await tx(W.u3, mp, iMP.encodeFunctionData('reclamar', [0])); ok(r.ok, 'u3 reclama');
ok((await bal(W.u3.addr)) - bu3 === 235n && (await bal(W.fee.addr)) - bfee === 15n, 'u3 cobra 235, comision 15');
ok((await bal(mp)) === 0n, 'conservación: contrato queda en 0 (500 = 470 pagos + 30 comision)');

/*──────── owner no puede drenar ────────*/
console.log('\n[owner sin poder sobre el bote]');
const fns = ART.MP.abi.filter(x => x.type === 'function').map(x => x.name);
const peligrosas = fns.filter(n => /withdraw|retir|rescat|drain|sweep|emergenc/i.test(n));
ok(peligrosas.length === 0, 'no existe ninguna función de retiro/rescate/emergencia: ' + (peligrosas.join(',') || 'ninguna'));

/*──────── mercado anulado (un lado vacío) ────────*/
console.log('\n[anulado = reembolso]');
let c2 = NOW + 100n, r2 = NOW + 200n;
await tx(W.o, mp, iMP.encodeFunctionData('crearMercado', [agg, STRIKE, c2, r2])); // id 1
await tx(W.u1, mp, iMP.encodeFunctionData('apostar', [1, true]), 500n); // solo ARRIBA
NOW = r2 + 10n;
await tx(W.o, agg, iAgg.encodeFunctionData('setPrice', [60000n * E8]));
r = await tx(W.x, mp, iMP.encodeFunctionData('resolver', [1])); ok(r.ok, 'resuelve mercado sin contraparte');
m = await info(mp, 1); ok(m.anulado, 'marcado anulado (un lado vacío)');
bu1 = await bal(W.u1.addr); bfee = await bal(W.fee.addr);
r = await tx(W.u1, mp, iMP.encodeFunctionData('reclamar', [1])); ok(r.ok, 'u1 reclama en anulado');
ok((await bal(W.u1.addr)) - bu1 === 500n && (await bal(W.fee.addr)) - bfee === 0n, 'reembolso íntegro 500, sin comisión');

/*──────── antirreentrada ────────*/
console.log('\n[antirreentrada]');
let c3 = NOW + 100n, r3 = NOW + 200n;
await tx(W.o, mp, iMP.encodeFunctionData('crearMercado', [agg, STRIKE, c3, r3])); // id 2
const atk = await deploy(W.atk, ART.Attacker, [mp], ['address']);
await tx(W.atk, atk, iAtk.encodeFunctionData('bet', [2, true]), 100n); // atacante 100 ARRIBA
await tx(W.u2, mp, iMP.encodeFunctionData('apostar', [2, false]), 100n); // u2 100 ABAJO
NOW = r3 + 10n;
await tx(W.o, agg, iAgg.encodeFunctionData('setPrice', [60000n * E8]));
await tx(W.x, mp, iMP.encodeFunctionData('resolver', [2]));
// atacante: gana 100 de 100; perdedor 100; fee 10; repartible 90; pago 190
let batk = await bal(atk);
r = await tx(W.atk, atk, iAtk.encodeFunctionData('claim', [])); ok(r.ok, 'el atacante cobra (una vez)');
ok((await rd(atk, 'reentroIntentado', [], iAtk))[0] === true, 'el atacante SÍ intentó re-entrar');
ok((await rd(atk, 'cobros', [], iAtk))[0] === 1n, 'solo recibió el pago UNA vez (re-entrada bloqueada)');
ok((await bal(atk)) - batk === 190n, 'atacante cobra 190 exactos, ni un wei más');
r = await tx(W.atk, atk, iAtk.encodeFunctionData('claim', [])); ok(!r.ok, 'segundo claim del atacante revierte (ya reclamado)');

/*──────── resultado ────────*/
console.log('\n' + (fallos === 0 ? 'TODO OK (' + total + ' comprobaciones)' : fallos + ' FALLOS de ' + total));
process.exit(fallos === 0 ? 0 : 1);
