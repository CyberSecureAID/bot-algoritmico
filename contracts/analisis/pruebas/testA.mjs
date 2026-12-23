/* Pruebas de AnalisisPagos en EVM local (ethereumjs), tras proxy UUPS (OZ 5). */
import { VM } from '@ethereumjs/vm';
import { Common, Chain, Hardfork } from '@ethereumjs/common';
import { LegacyTransaction } from '@ethereumjs/tx';
import { Block } from '@ethereumjs/block';
import { Address, hexToBytes, bytesToHex, Account } from '@ethereumjs/util';
import { ethers } from 'ethers';
import fs from 'fs';

const ART = JSON.parse(fs.readFileSync('artifactsA.json', 'utf8'));
const common = new Common({ chain: Chain.Mainnet, hardfork: Hardfork.Shanghai });
const vm = await VM.create({ common });
const keys = { owner: '0x' + '11'.repeat(32), owner2: '0x' + '44'.repeat(32), user: '0x' + '22'.repeat(32), ref: '0x' + '33'.repeat(32), otro: '0x' + '55'.repeat(32), nuevoOwner: '0x' + '66'.repeat(32), colab: '0x' + '77'.repeat(32) };
const W = {}; for (const k in keys) { const w = new ethers.Wallet(keys[k]); W[k] = { addr: w.address, pk: hexToBytes(keys[k]) }; await vm.stateManager.putAccount(Address.fromString(w.address), Account.fromAccountData({ balance: 10n ** 24n })); }
let fallos = 0; const ok = (c, m) => { console.log((c ? '  PASS ' : '  FAIL ') + m); if (!c) fallos++; };
let NOW = 1_800_000_000n; const blk = () => Block.fromBlockData({ header: { timestamp: NOW, gasLimit: 30_000_000n } }, { common });

async function tx(from, to, data, value = 0n, gasLimit = 8_000_000n) {
  const acc = await vm.stateManager.getAccount(Address.fromString(from.addr));
  const t = LegacyTransaction.fromTxData({ nonce: acc ? acc.nonce : 0n, gasPrice: 10n, gasLimit, to: to ? Address.fromString(to) : undefined, value, data: hexToBytes(data) }, { common }).sign(from.pk);
  const r = await vm.runTx({ tx: t, skipBalance: true, block: blk() });
  return { ok: !r.execResult.exceptionError, err: r.execResult.exceptionError, ret: bytesToHex(r.execResult.returnValue), created: r.createdAddress ? r.createdAddress.toString() : null };
}
async function call(to, data, from = W.user.addr) {
  const r = await vm.evm.runCall({ to: Address.fromString(to), caller: Address.fromString(from), origin: Address.fromString(from), data: hexToBytes(data), gasLimit: 30_000_000n, block: blk() });
  return { ok: !r.execResult.exceptionError, ret: bytesToHex(r.execResult.returnValue) };
}
async function deploy(from, art, args = [], types = []) {
  const data = art.bytecode + (types.length ? ethers.AbiCoder.defaultAbiCoder().encode(types, args).slice(2) : '');
  const r = await tx(from, null, data); if (!r.ok) throw new Error('deploy fallo ' + r.err); return r.created;
}
const bal = async (a) => (await vm.stateManager.getAccount(Address.fromString(a)))?.balance ?? 0n;
const I = (abi) => new ethers.Interface(abi);
const iA = I(ART.AnalisisPagos.abi), iA2 = I(ART.AnalisisPagosV2.abi), iO = I(ART.MockOraculo.abi), iC = I(ART.MockContabilidad.abi);
const E18 = 10n ** 18n;
const rd = async (fn, args = [], iface = iA, at = null) => { const r = await call(at || P, iface.encodeFunctionData(fn, args)); if (!r.ok) throw new Error('call fallo ' + fn); return iface.decodeFunctionResult(fn, r.ret); };
const errName = (r) => { try { const e = iA.parseError(r.ret); return e ? e.name : (r.err?.error || 'revert'); } catch { return r.err?.error || 'revert'; } };

// ── mocks y despliegue tras proxy ──
const ora = await deploy(W.owner, ART.MockOraculo, [600n * E18], ['uint256']);   // 1 BNB = 600 USD
const cont = await deploy(W.owner, ART.MockContabilidad);
const impl = await deploy(W.owner, ART.AnalisisPagos);
const init = iA.encodeFunctionData('initialize', [W.owner.addr, W.owner2.addr, ora, cont]);
const P = await deploy(W.owner, ART.Proxy1967, [impl, init], ['address', 'bytes']);
console.log('AnalisisPagos tras proxy', P);

// 1. Estado inicial
ok((await rd('owner1'))[0] === W.owner.addr && (await rd('owner2'))[0] === W.owner2.addr, 'owners fijados en initialize');
ok((await rd('precioUSD', [1]))[0] === 12n * E18 && (await rd('precioUSD', [2]))[0] === 100n * E18, 'precios 12 USD mes / 100 USD año');
ok((await rd('refBps'))[0] === 2000n, 'referido 20% por defecto');
const pMes = (await rd('priceWei', [1]))[0], pAnio = (await rd('priceWei', [2]))[0];
ok(pMes === 12n * E18 / 600n && pAnio === 100n * E18 / 600n, 'priceWei = USD / precio BNB (0.02 BNB mes, 0.1667 BNB año)');
const r0 = await tx(W.owner, impl, init); ok(!r0.ok, 'la implementación suelta no se puede inicializar (constructor _disableInitializers)');

// 2. Lista blanca: 11 quemadas + extra
const QUEMADAS = ['0xd5612c29d030dc4E03D0C958a4Fff08102dA9445','0x5eE98F3Efc048A653b2B5b0562A9126C0f340F8a','0x223Df56FaACE1334F0CbC26c49005931542BDFb9','0xa232B017b19D0248cdaE37C2Ca6EDE4fd9EAdC6f','0x7cad80c983031FDFA7baEE8688579F010fC10fb2','0xb189EE0c178c3C2B8A8efadABD894AE92B088404','0xeEBfeE99Fc69407C0AF5C47494353eF13B66E8DD','0x97e01a1C430E0cC826AcA6e9BE643721e45BCA7d','0x6F3928326f082029236321f033425Dda881CfA4f','0xffd086E57954c2c9fB24e8dc85D9A33eF0eEa826','0xbcA282673DDB7bf98A7355226C75FCb2e7D62127'];
let todas = true; for (const q of QUEMADAS) { if (!(await rd('esColaborador', [q]))[0] || !(await rd('tieneAcceso', [q]))[0]) todas = false; }
ok(todas, 'las 11 wallets quemadas tienen acceso desde el bloque 0');
ok((await rd('tieneAcceso', [QUEMADAS[8].toLowerCase()]))[0], 'misma wallet en minúsculas = misma wallet (acceso)');
ok((await rd('diasRestantes', [QUEMADAS[0]]))[0] === ethers.MaxUint256, 'colaborador: días restantes = infinito');
ok(!(await rd('tieneAcceso', [W.user.addr]))[0], 'usuario normal sin pagar: SIN acceso');
let r = await tx(W.user, P, iA.encodeFunctionData('setColaborador', [W.colab.addr, true])); ok(!r.ok && errName(r) === 'NoAutorizado', 'un no-owner NO puede agregar colaboradores');
r = await tx(W.owner, P, iA.encodeFunctionData('setColaborador', [W.colab.addr, true])); ok(r.ok && (await rd('tieneAcceso', [W.colab.addr]))[0], 'owner agrega colaborador: acceso gratis');
r = await tx(W.owner, P, iA.encodeFunctionData('setColaborador', [W.colab.addr, false])); ok(r.ok && !(await rd('tieneAcceso', [W.colab.addr]))[0], 'owner quita colaborador extra: pierde acceso');
r = await tx(W.owner, P, iA.encodeFunctionData('setColaborador', [QUEMADAS[0], false])); ok(!r.ok && errName(r) === 'Fija', 'una quemada NO se puede quitar');
r = await tx(W.owner, P, iA.encodeFunctionData('setColaboradores', [[W.colab.addr, W.otro.addr], true])); ok(r.ok && (await rd('tieneAcceso', [W.otro.addr]))[0], 'setColaboradores en lote');
await tx(W.owner, P, iA.encodeFunctionData('setColaboradores', [[W.colab.addr, W.otro.addr], false]));
r = await tx(W.owner, P, iA.encodeFunctionData('subscribe(uint8)', [1]), pMes); ok(!r.ok && errName(r) === 'YaTieneAcceso', 'un owner no puede pagar (ya tiene acceso)');

// 3. Suscripción mensual SIN referido: 50/50 a los owners, acceso, expira = ahora + 30d
const b1 = await bal(W.owner.addr), b2 = await bal(W.owner2.addr);
r = await tx(W.user, P, iA.encodeFunctionData('subscribe(uint8)', [1]), pMes + 12345n);
ok(r.ok, 'subscribe mensual OK (con exceso)');
ok((await rd('tieneAcceso', [W.user.addr]))[0], 'tras pagar: tiene acceso a TODA la sección');
ok((await rd('expira', [W.user.addr]))[0] === NOW + 30n * 86400n, 'expira = ahora + 30 días');
ok((await rd('diasRestantes', [W.user.addr]))[0] === 30n, 'diasRestantes = 30');
ok(await bal(W.owner.addr) - b1 === pMes / 2n && await bal(W.owner2.addr) - b2 === pMes - pMes / 2n, 'sin referido: 50% owner1 + 50% owner2 (todo el cobro)');
ok(await bal(P) === 0n, 'el contrato no retiene BNB (exceso devuelto)');
ok((await rd('n', [], iC, cont))[0] === 1n && (await rd('generado', [], iC, cont))[0] === 12n * E18 && (await rd('servicio', [], iC, cont))[0] === ethers.id('analisis'), 'Contabilidad recibió el reporte (12 USD, clave "analisis")');
r = await tx(W.user, P, iA.encodeFunctionData('subscribe(uint8)', [1]), pMes - 1n); ok(!r.ok && errName(r) === 'PagoInsuf', 'pago insuficiente revierte');
r = await tx(W.user, P, iA.encodeFunctionData('subscribe(uint8)', [3]), pMes); ok(!r.ok && errName(r) === 'Plan', 'plan inexistente revierte');

// 4. ACUMULACIÓN: a los 10 días renueva anual: expira = (viejo vencimiento) + 365d
NOW += 10n * 86400n;
ok((await rd('diasRestantes', [W.user.addr]))[0] === 20n, 'pasados 10 días quedan 20');
const vence0 = (await rd('expira', [W.user.addr]))[0];
r = await tx(W.user, P, iA.encodeFunctionData('subscribe(uint8)', [2]), pAnio); ok(r.ok, 'renueva anual antes de vencer');
ok((await rd('expira', [W.user.addr]))[0] === vence0 + 365n * 86400n, 'ACUMULA: 20 días que quedaban + 365 = vence0 + 365d');
ok((await rd('diasRestantes', [W.user.addr]))[0] === 385n, 'diasRestantes = 385');

// 5. Vencimiento: al pasar el plazo pierde acceso; pagar vencido parte de AHORA
NOW += 386n * 86400n;
ok(!(await rd('tieneAcceso', [W.user.addr]))[0] && (await rd('diasRestantes', [W.user.addr]))[0] === 0n, 'vencida: sin acceso, 0 días');
r = await tx(W.user, P, iA.encodeFunctionData('subscribe(uint8)', [1]), pMes);
ok(r.ok && (await rd('expira', [W.user.addr]))[0] === NOW + 30n * 86400n, 'pagar vencido: parte de ahora (no de la fecha vieja)');

// 5b. MÚLTIPLOS: 2x anual = 730 días; 3x mensual + pico = 90 días y devuelve el pico; 11x mensual = tope 10 (300 días) y devuelve 1
{ const multi = { addr: new ethers.Wallet('0x' + '99'.repeat(32)).address, pk: hexToBytes('0x' + '99'.repeat(32)) };
  await vm.stateManager.putAccount(Address.fromString(multi.addr), Account.fromAccountData({ balance: 10n ** 24n }));
  let r5 = await tx(multi, P, iA.encodeFunctionData('subscribe(uint8)', [2]), 2n * pAnio);
  ok(r5.ok && (await rd('expira', [multi.addr]))[0] === NOW + 730n * 86400n, 'MÚLTIPLO: 2x el anual = 2 años (730 días)');
  const v5 = (await rd('expira', [multi.addr]))[0]; const bm = await bal(multi.addr);
  r5 = await tx(multi, P, iA.encodeFunctionData('subscribe(uint8)', [1]), 3n * pMes + 777n);
  ok(r5.ok && (await rd('expira', [multi.addr]))[0] === v5 + 90n * 86400n, 'MÚLTIPLO: 3x el mensual = 90 días (sumados a lo que tenía)');
  ok(bm - (await bal(multi.addr)) - 3n * pMes < 10n ** 7n, 'solo se cobran los 3 meses; el pico (777 wei) se devuelve (resta = gas)');
  const v6 = (await rd('expira', [multi.addr]))[0];
  r5 = await tx(multi, P, iA.encodeFunctionData('subscribe(uint8)', [1]), 11n * pMes);
  ok(r5.ok && (await rd('expira', [multi.addr]))[0] === v6 + 300n * 86400n, 'TOPE: 11x el mensual cobra 10 (300 días) y devuelve el resto');
  ok((await rd('diasRestantes', [multi.addr]))[0] === 730n + 90n + 300n, 'diasRestantes = 1120'); }

// 6. REFERIDOS: otro usuario llega con ref -> 20% al ref, 40/40 owners; se fija una vez; sin auto-referido
const bR = await bal(W.ref.addr); const c1 = await bal(W.owner.addr), c2 = await bal(W.owner2.addr);
r = await tx(W.otro, P, iA.encodeFunctionData('subscribe(uint8,address)', [2, W.ref.addr]), pAnio); ok(r.ok, 'subscribe anual con referidor');
const aRef = pAnio * 2000n / 10000n, pool = pAnio - aRef;
ok(await bal(W.ref.addr) - bR === aRef, 'referidor cobra 20% (del anual de 100 USD = 20 USD)');
ok(await bal(W.owner.addr) - c1 === pool / 2n && await bal(W.owner2.addr) - c2 === pool - pool / 2n, 'owners 40% + 40%');
ok((await rd('referidoDe', [W.otro.addr]))[0] === W.ref.addr && (await rd('refContar', [W.ref.addr]))[0] === 1n && (await rd('ganadoRef', [W.ref.addr]))[0] === aRef, 'referido registrado + estadísticas');
{ const v = (await rd('aOwn', [], iC, cont))[0]; const d = v > 80n * E18 ? v - 80n * E18 : 80n * E18 - v; ok(d < 10n ** 6n, 'Contabilidad: a owners 80 USD (100 menos 20 del referidor), redondeo < 1e-12 USD'); }
const bR2 = await bal(W.ref.addr);
r = await tx(W.otro, P, iA.encodeFunctionData('subscribe(uint8,address)', [1, W.user.addr]), pMes); ok(r.ok, 'renueva mensual pasando OTRO referidor');
ok((await rd('referidoDe', [W.otro.addr]))[0] === W.ref.addr && await bal(W.ref.addr) - bR2 === pMes * 2000n / 10000n, 'el referidor NO se sobreescribe y cobra también en la renovación (2.40 USD del mes)');
const bU = await bal(W.user.addr);
r = await tx(W.user, P, iA.encodeFunctionData('subscribe(uint8,address)', [1, W.user.addr]), pMes); ok(r.ok && (await rd('referidoDe', [W.user.addr]))[0] === ethers.ZeroAddress, 'auto-referirse se ignora (no se fija)');

// 7. refBps ajustable con tope; precios editables
r = await tx(W.owner, P, iA.encodeFunctionData('setRefBps', [3001])); ok(!r.ok && errName(r) === 'Params', 'refBps > 30% revierte');
r = await tx(W.owner, P, iA.encodeFunctionData('setRefBps', [1000])); ok(r.ok && (await rd('refBps'))[0] === 1000n, 'owner ajusta refBps a 10%');
await tx(W.owner, P, iA.encodeFunctionData('setRefBps', [2000]));
r = await tx(W.owner, P, iA.encodeFunctionData('setPrecio', [2, 120n * E18])); ok(r.ok && (await rd('priceWei', [2]))[0] === 120n * E18 / 600n, 'owner cambia precio anual a 120 USD');
await tx(W.owner, P, iA.encodeFunctionData('setPrecio', [2, 100n * E18]));
r = await tx(W.user, P, iA.encodeFunctionData('setPrecio', [2, 1n])); ok(!r.ok, 'no-owner no cambia precios');

// 8. Oráculo caído => Oraculo(); pausa
await tx(W.owner, ora, iO.encodeFunctionData('set', [0]));
r = await tx(W.otro, P, iA.encodeFunctionData('subscribe(uint8)', [1]), pMes); ok(!r.ok && errName(r) === 'Oraculo', 'oráculo a 0: no cobra (revierte, no cobra mal)');
await tx(W.owner, ora, iO.encodeFunctionData('set', [600n * E18]));
await tx(W.owner, P, iA.encodeFunctionData('setPausa', [true]));
r = await tx(W.otro, P, iA.encodeFunctionData('subscribe(uint8)', [1]), pMes); ok(!r.ok && errName(r) === 'Pausado', 'pausado: no cobra');
await tx(W.owner, P, iA.encodeFunctionData('setPausa', [false]));
ok((await rd('tieneAcceso', [W.otro.addr]))[0], 'la pausa no quita el acceso ya pagado');

// 9. Destino que rechaza BNB: va a saldoRetirable y lo retira
const rej = await deploy(W.owner, ART.Rechaza);
await tx(W.owner, P, iA.encodeFunctionData('setColaborador', [rej, false]));   // (nada) solo asegurar que no es colaborador
// referidor que rechaza: ponemos a un usuario nuevo con ref = contrato Rechaza
const nuevo = { addr: new ethers.Wallet('0x' + '88'.repeat(32)).address, pk: hexToBytes('0x' + '88'.repeat(32)) };
await vm.stateManager.putAccount(Address.fromString(nuevo.addr), Account.fromAccountData({ balance: 10n ** 24n }));
r = await tx(nuevo, P, iA.encodeFunctionData('subscribe(uint8,address)', [1, rej]), pMes);
ok(r.ok && (await rd('saldoRetirable', [rej]))[0] === pMes * 2000n / 10000n, 'si el referidor no acepta BNB, el cobro NO se bloquea: queda en saldoRetirable');
ok(await bal(P) === (await rd('saldoRetirable', [rej]))[0], 'el contrato solo retiene lo no entregable');
r = await tx(W.user, P, iA.encodeFunctionData('retirar', [])); ok(!r.ok && errName(r) === 'Cantidad', 'retirar sin saldo revierte');

// 10. BNB suelto rechazado
r = await tx(W.user, P, '0x', 1000n); ok(!r.ok, 'enviar BNB suelto al contrato revierte');

// 11. Cambio de owner en dos pasos
r = await tx(W.user, P, iA.encodeFunctionData('proponerOwner1', [W.nuevoOwner.addr])); ok(!r.ok, 'no-owner no propone owner');
r = await tx(W.owner, P, iA.encodeFunctionData('proponerOwner1', [W.nuevoOwner.addr])); ok(r.ok && (await rd('owner1'))[0] === W.owner.addr, 'proponer no cambia nada todavía');
r = await tx(W.otro, P, iA.encodeFunctionData('aceptarOwner1', [])); ok(!r.ok, 'solo el propuesto acepta');
r = await tx(W.nuevoOwner, P, iA.encodeFunctionData('aceptarOwner1', []));
ok(r.ok && (await rd('owner1'))[0] === W.nuevoOwner.addr && (await rd('esOwner', [W.nuevoOwner.addr]))[0] && !(await rd('esOwner', [W.owner.addr]))[0], 'owner1 cambiado; el viejo deja de ser owner');
r = await tx(W.owner, P, iA.encodeFunctionData('setPausa', [true])); ok(!r.ok, 'el owner viejo ya no manda');
const d1 = await bal(W.nuevoOwner.addr);
r = await tx(W.otro, P, iA.encodeFunctionData('subscribe(uint8)', [1]), pMes); ok(r.ok && await bal(W.nuevoOwner.addr) - d1 > 0n, 'el nuevo owner1 cobra su parte');

// 12. UPGRADE sin espera: owner sube a V2, estado intacto
const impl2 = await deploy(W.owner2, ART.AnalisisPagosV2);
r = await tx(W.user, P, iA.encodeFunctionData('upgradeToAndCall', [impl2, '0x'])); ok(!r.ok, 'no-owner no puede hacer upgrade');
r = await tx(W.owner2, P, iA.encodeFunctionData('upgradeToAndCall', [impl2, '0x'])); ok(r.ok, 'owner hace upgrade SIN espera');
ok((await rd('version', [], iA2))[0] === 2n, 'V2 responde version()=2');
ok((await rd('referidoDe', [W.otro.addr]))[0] === W.ref.addr && (await rd('tieneAcceso', [W.otro.addr]))[0] && (await rd('tieneAcceso', [QUEMADAS[3]]))[0] && (await rd('owner1'))[0] === W.nuevoOwner.addr, 'tras el upgrade: referidos, accesos, lista blanca y owners intactos');

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO OK');
process.exit(fallos ? 1 : 0);
