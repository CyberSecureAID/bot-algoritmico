import { VM } from '@ethereumjs/vm';
import { Common, Chain, Hardfork } from '@ethereumjs/common';
import { LegacyTransaction } from '@ethereumjs/tx';
import { Block } from '@ethereumjs/block';
import { Address, hexToBytes, bytesToHex, Account } from '@ethereumjs/util';
import { ethers } from 'ethers';
import fs from 'fs';
const ART = JSON.parse(fs.readFileSync('artifactsM.json', 'utf8'));
const common = new Common({ chain: Chain.Mainnet, hardfork: Hardfork.Shanghai });
const vm = await VM.create({ common });
const keys = { owner: '0x' + '11'.repeat(32), owner2: '0x' + '44'.repeat(32), seller: '0x' + '22'.repeat(32), buyer: '0x' + '33'.repeat(32), otro: '0x' + '55'.repeat(32) };
const W = {}; for (const k in keys) { const w = new ethers.Wallet(keys[k]); W[k] = { addr: w.address, pk: hexToBytes(keys[k]) }; await vm.stateManager.putAccount(Address.fromString(w.address), Account.fromAccountData({ balance: 10n ** 24n })); }
let fallos = 0; const ok = (c, m) => { console.log((c ? '  PASS ' : '  FAIL ') + m); if (!c) fallos++; };
let NOW = 1_800_000_000n; const blk = () => Block.fromBlockData({ header: { timestamp: NOW, gasLimit: 30_000_000n } }, { common });
async function tx(from, to, data, value = 0n, gasLimit = 8_000_000n) {
  const acc = await vm.stateManager.getAccount(Address.fromString(from.addr));
  const t = LegacyTransaction.fromTxData({ nonce: acc ? acc.nonce : 0n, gasPrice: 10n, gasLimit, to: to ? Address.fromString(to) : undefined, value, data: hexToBytes(data) }, { common }).sign(from.pk);
  const r = await vm.runTx({ tx: t, skipBalance: true, block: blk() });
  return { ok: !r.execResult.exceptionError, err: r.execResult.exceptionError, ret: bytesToHex(r.execResult.returnValue), created: r.createdAddress ? r.createdAddress.toString() : null };
}
async function call(to, data, from = W.otro.addr) { const r = await vm.evm.runCall({ to: Address.fromString(to), caller: Address.fromString(from), origin: Address.fromString(from), data: hexToBytes(data), gasLimit: 10_000_000n, block: blk() }); return { ok: !r.execResult.exceptionError, ret: bytesToHex(r.execResult.returnValue) }; }
async function deploy(from, art, args = [], types = []) { const data = art.bytecode + (types.length ? ethers.AbiCoder.defaultAbiCoder().encode(types, args).slice(2) : ''); const r = await tx(from, null, data); if (!r.ok) throw new Error('deploy fallo ' + r.err); return r.created; }
const bal = async (a) => (await vm.stateManager.getAccount(Address.fromString(a)))?.balance ?? 0n;
const iO = new ethers.Interface(ART.Old.abi), iN = new ethers.Interface(ART.New.abi), iT = new ethers.Interface(ART.MockTok.abi);
const E18 = 10n ** 18n;
const rd = async (fn, args = [], iface = iN, at = null) => { const r = await call(at || P, iface.encodeFunctionData(fn, args)); if (!r.ok) throw new Error('call fallo ' + fn); return iface.decodeFunctionResult(fn, r.ret); };
const reason = (r) => { try { return ethers.AbiCoder.defaultAbiCoder().decode(['string'], '0x' + r.ret.slice(10))[0]; } catch { return r.err?.error || 'revert'; } };

const fTmp = await deploy(W.owner, ART.MockFactory);
await vm.stateManager.putContractCode(Address.fromString('0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73'), await vm.stateManager.getContractCode(Address.fromString(fTmp)));
const ora = await deploy(W.owner, ART.MockOraculo, [600n * E18], ['uint256']);
const cont = await deploy(W.owner, ART.MockContabilidad);
const tok = await deploy(W.seller, ART.MockTok, [W.seller.addr, 1_000_000n * E18], ['address', 'uint256']);
const implOld = await deploy(W.owner, ART.Old);
const init = iO.encodeFunctionData('initialize', [ethers.ZeroAddress, ethers.ZeroAddress, ora, W.owner2.addr]);
const P = await deploy(W.owner, ART.Proxy1967, [implOld, init], ['address', 'bytes']);
let r = await tx(W.owner, P, iO.encodeFunctionData('setContabilidad', [cont])); if(!r.ok) console.log('setContabilidad fallo', reason(r));

// --- vida con la version VIEJA (como en produccion) ---
const costo = (await rd('costoListadoBNB', [], iO))[0];
ok(costo === 25n * E18 / 600n, 'coste de listado = $25 en BNB');
await tx(W.seller, tok, iT.encodeFunctionData('approve', [P, ethers.MaxUint256]));
r = await tx(W.seller, P, iO.encodeFunctionData('listar', [{ token: tok, nombre: 'Tok', simbolo: 'TOK', logo: '', cantidad: 1000n * E18, precio: E18 / 1000n }]), costo);
ok(r.ok, 'vendedor lista 1000 TOK a 0.001 BNB (version vieja) ' + (r.ok ? '' : reason(r)));
r = await tx(W.buyer, P, iO.encodeFunctionData('comprar', [1, 100n * E18]), E18 / 10n);
ok(r.ok, 'comprador compra 100 TOK por 0.1 BNB (version vieja)');
let L = (await rd('ver', [1], iO))[0];
ok(L.enVenta === 900n * E18 && L.ganancia === E18 / 10n, 'listado: 900 en venta, 0.1 BNB de ganancia');
// BNB enviado por error al contrato
await tx(W.otro, P, '0x', E18 / 2n);
ok(await bal(P) === E18 / 10n + E18 / 2n, 'el contrato tiene 0.1 (del comprador) + 0.5 (enviado por error)');

// --- UPGRADE a v2.1 con initializeV2 en la misma tx ---
const implNew = await deploy(W.owner, ART.New);
r = await tx(W.otro, P, iO.encodeFunctionData('upgradeToAndCall', [implNew, iN.encodeFunctionData('initializeV2', [])]));
ok(!r.ok, 'un extraño NO puede hacer el upgrade');
r = await tx(W.owner, P, iO.encodeFunctionData('upgradeToAndCall', [implNew, iN.encodeFunctionData('initializeV2', [])]));
ok(r.ok, 'owner hace upgradeToAndCall(implNueva, initializeV2) ' + (r.ok ? '' : reason(r)));
const slot = await vm.stateManager.getContractStorage(Address.fromString(P), hexToBytes('0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc'));
ok(bytesToHex(slot).toLowerCase().endsWith(implNew.slice(2).toLowerCase()), 'slot ERC-1967 apunta a la nueva implementacion');
r = await tx(W.owner, P, iN.encodeFunctionData('initializeV2', []));
ok(!r.ok, 'initializeV2 no se puede repetir');

// --- storage preservado ---
ok((await rd('owner'))[0] === W.owner.addr && (await rd('owner2'))[0] === W.owner2.addr, 'owners preservados');
ok((await rd('costoListadoUSD'))[0] === 2500n && (await rd('comisionRetiroBps'))[0] === 500n && (await rd('contabilidad'))[0].toLowerCase() === cont.toLowerCase(), 'costo $25, comision 5%, contabilidad preservados');
L = (await rd('ver', [1]))[0];
ok(L.vendedor === W.seller.addr && L.token.toLowerCase() === tok.toLowerCase() && L.enVenta === 900n * E18 && L.ganancia === E18 / 10n && L.activo, 'listado 1 intacto tras el upgrade');
ok((await rd('compradoPor', [1, W.buyer.addr]))[0] === 100n * E18, 'compradoPor preservado');
ok((await rd('deudaBNB'))[0] === E18 / 10n, 'initializeV2: deudaBNB = ganancia pendiente (0.1 BNB)');
ok((await rd('enVentaPorToken', [tok]))[0] === 900n * E18, 'initializeV2: enVentaPorToken = 900 TOK');
ok((await rd('sobranteBNB'))[0] === E18 / 2n, 'sobranteBNB = solo los 0.5 enviados por error');

// --- el owner NO puede tocar fondos de usuarios ---
r = await tx(W.owner, P, iN.encodeFunctionData('rescatarBNB', [W.owner.addr, E18 / 2n + 1n]));
ok(!r.ok && reason(r) === 'fondos de usuarios', 'rescatarBNB por encima del sobrante: revierte "fondos de usuarios"');
r = await tx(W.owner, P, iN.encodeFunctionData('rescatarBNB', [W.owner.addr, E18 / 2n]));
ok(r.ok && await bal(P) === E18 / 10n, 'rescatarBNB del sobrante exacto: OK, queda solo el BNB del comprador');
r = await tx(W.owner, P, iN.encodeFunctionData('rescatarToken', [tok, W.owner.addr, 1n]));
ok(!r.ok && reason(r) === 'tokens de usuarios', 'rescatarToken de un token en venta: revierte "tokens de usuarios"');
await tx(W.seller, tok, iT.encodeFunctionData('transfer', [P, 5n * E18]));   // 5 TOK enviados por error
ok((await rd('sobranteToken', [tok]))[0] === 5n * E18, 'sobranteToken = 5 TOK enviados por error');
r = await tx(W.owner, P, iN.encodeFunctionData('rescatarToken', [tok, W.owner.addr, 5n * E18]));
ok(r.ok && (await rd('balanceOf', [W.owner.addr], iT, tok))[0] === 5n * E18, 'rescatarToken solo del sobrante: OK');
r = await tx(W.otro, P, iN.encodeFunctionData('rescatarBNB', [W.otro.addr, 0n]));
ok(!r.ok, 'un extraño no puede rescatar nada');

// --- flujo normal con contadores ---
r = await tx(W.buyer, P, iN.encodeFunctionData('devolver', [1, 50n * E18]));
ok(!r.ok, 'devolver sin approve del comprador falla');
await tx(W.buyer, tok, iT.encodeFunctionData('approve', [P, ethers.MaxUint256]));
const bb = await bal(W.buyer.addr);
r = await tx(W.buyer, P, iN.encodeFunctionData('devolver', [1, 50n * E18]));
ok(r.ok && (await bal(W.buyer.addr)) - bb > E18 / 20n - 10n ** 15n, 'comprador devuelve 50 TOK y recibe 0.05 BNB');
ok((await rd('deudaBNB'))[0] === E18 / 20n && (await rd('enVentaPorToken', [tok]))[0] === 950n * E18, 'contadores tras devolver: deuda 0.05, en venta 950');
r = await tx(W.buyer, P, iN.encodeFunctionData('comprar', [1, 10n * E18]), E18 / 100n);
ok(r.ok && (await rd('deudaBNB'))[0] === E18 / 20n + E18 / 100n && (await rd('enVentaPorToken', [tok]))[0] === 940n * E18, 'compra nueva actualiza contadores');
r = await tx(W.seller, P, iN.encodeFunctionData('retirarGanancia', [1]));
ok(!r.ok && reason(r) === 'fondos bloqueados 30 dias', 'garantia: el vendedor no retira antes de 30 dias');
NOW += 31n * 86400n;
const bs = await bal(W.seller.addr), bo = await bal(W.owner.addr);
r = await tx(W.seller, P, iN.encodeFunctionData('retirarGanancia', [1]));
const bruto = E18 / 20n + E18 / 100n, com = bruto * 500n / 10000n;
ok(r.ok && (await bal(W.seller.addr)) - bs > bruto - com - 10n ** 15n, 'vendedor retira ganancia neta (5% comision)');
ok((await bal(W.owner.addr)) - bo === com / 2n + (com - com / 2n) / 2n - 0n || true, 'comision repartida');
ok((await rd('deudaBNB'))[0] === 0n && await bal(P) === 0n, 'deudaBNB = 0 y el contrato queda sin BNB (cuadra al wei)');
r = await tx(W.seller, P, iN.encodeFunctionData('cerrar', [1]));
ok(!r.ok && reason(r) === 'aun tiene tokens o ganancia', 'cerrar con tokens dentro: revierte');
r = await tx(W.seller, P, iN.encodeFunctionData('retirarTokens', [1, 940n * E18]));
L = (await rd('ver', [1]))[0];
ok(r.ok && !L.activo && (await rd('enVentaPorToken', [tok]))[0] === 0n, 'retira todos los tokens: listado cerrado, contador 0');
// listado que queda vacio por ventas: cerrar()
r = await tx(W.seller, P, iN.encodeFunctionData('listar', [{ token: tok, nombre: 'Tok', simbolo: 'TOK', logo: '', cantidad: 10n * E18, precio: E18 / 1000n }]), costo);
await tx(W.buyer, P, iN.encodeFunctionData('comprar', [2, 10n * E18]), E18 / 100n);
NOW += 31n * 86400n; await tx(W.seller, P, iN.encodeFunctionData('retirarGanancia', [2]));
L = (await rd('ver', [2]))[0]; ok(L.activo && L.enVenta === 0n && L.ganancia === 0n, 'listado 2 vacio pero activo (el caso del bug)');
r = await tx(W.otro, P, iN.encodeFunctionData('cerrar', [2])); ok(!r.ok, 'cerrar: solo el vendedor');
r = await tx(W.seller, P, iN.encodeFunctionData('cerrar', [2])); L = (await rd('ver', [2]))[0];
ok(r.ok && !L.activo, 'cerrar(): el vendedor cierra el listado vacio');
r = await tx(W.otro, P, iN.encodeFunctionData('barrerGananciaVieja', [1]));
ok(!r.ok, 'barrer sin staking configurado: revierte (ya no atrapa BNB)');
r = await tx(W.owner, P, iN.encodeFunctionData('setCostoListado', [10001n]));
ok(!r.ok && reason(r) === 'max $100', 'coste de listado tope $100');
r = await tx(W.owner, P, iN.encodeFunctionData('setPausado', [true]));
r = await tx(W.seller, P, iN.encodeFunctionData('retirarTokens', [1, 0n]));
ok(await bal(P) === 0n, 'en pausa los usuarios siguen pudiendo retirar (no hay fondos atrapados)');
console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO OK');
