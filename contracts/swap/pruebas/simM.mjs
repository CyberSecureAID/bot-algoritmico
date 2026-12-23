/* Simula MercadoTokens v2.1 detras del proxy REAL (state override, sin firmar nada). */
import fs from 'fs'; import path from 'path'; import { ethers } from 'ethers'; import solc from 'solc';
const RPC = 'https://bsc-rpc.publicnode.com', PX = '0x39c48394068299Aa3e3ab114F16bfc3DE11F4112', OWNER = '0x97e01a1C430E0cC826AcA6e9BE643721e45BCA7d', X = '0x00000000000000000000000000000000000000A1';
const p = new ethers.JsonRpcProvider(RPC, 56, { staticNetwork: true });
const input = { language: 'Solidity', sources: { 'MercadoTokens.sol': { content: fs.readFileSync('MercadoTokens.sol', 'utf8') } }, settings: { optimizer: { enabled: true, runs: 1 }, evmVersion: 'shanghai', metadata: { bytecodeHash: 'none' }, outputSelection: { '*': { '*': ['abi', 'evm.deployedBytecode.object'] } } } };
const out = JSON.parse(solc.compile(JSON.stringify(input), { import: (q) => { const f = path.join('node_modules', q); return fs.existsSync(f) ? { contents: fs.readFileSync(f, 'utf8') } : { error: 'nf' }; } }));
const errs = (out.errors || []).filter((e) => e.severity === 'error'); if (errs.length) { errs.forEach((e) => console.log(e.formattedMessage)); process.exit(1); }
const C = out.contracts['MercadoTokens.sol'].MercadoTokens, code = '0x' + C.evm.deployedBytecode.object, i = new ethers.Interface(C.abi);
const ovr = { [PX]: { stateDiff: { '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc': ethers.zeroPadValue(X, 32) } }, [X]: { code } };
let fallos = 0; const ok = (c, m) => { console.log((c ? '  PASS ' : '  FALLA ') + m); if (!c) fallos++; };
const call = async (f, args, from = OWNER, value) => { try { return i.decodeFunctionResult(f, await p.send('eth_call', [{ to: PX, from, data: i.encodeFunctionData(f, args), ...(value ? { value: ethers.toQuantity(value) } : {}) }, 'latest', ovr])); } catch (e) { return 'ERR ' + (e.shortMessage || e.message).slice(0, 120); } };
console.log('bytecode simulado:', (code.length - 2) / 2, 'bytes');
ok((await call('owner', []))[0].toLowerCase() === OWNER.toLowerCase(), 'owner() lee el storage real');
ok((await call('costoListadoUSD', []))[0] === 2500n && (await call('comisionRetiroBps', []))[0] === 500n, 'costo $25 y comision 5% reales');
ok((await call('contabilidad', []))[0].toLowerCase() === '0x7fde85e0bd53208f380980cfe317a9d4982434ab', 'contabilidad real');
const n = (await call('totalListados', []))[0]; ok(n === 1n, 'totalListados real = ' + n);
const L = (await call('ver', [1]))[0]; ok(typeof L !== 'string', 'ver(1) real: ' + L.nombre + ' / ' + L.simbolo + ' token ' + L.token + ' enVenta ' + L.enVenta + ' ganancia ' + L.ganancia + ' activo ' + L.activo);
const bal = await p.getBalance(PX); console.log('  BNB en el proxy:', ethers.formatEther(bal));
ok((await call('deudaBNB', []))[0] === 0n, 'deudaBNB aun 0 (antes de initializeV2)');
const r1 = await call('initializeV2', [], OWNER); ok(typeof r1 !== 'string', 'initializeV2() desde el owner: ' + (typeof r1 === 'string' ? r1 : 'OK'));
const r2 = await call('initializeV2', [], '0x000000000000000000000000000000000000dEaD'); ok(typeof r2 === 'string', 'initializeV2() desde un extraño: revierte');
const cb = (await call('costoListadoBNB', []))[0]; ok(cb > 0n, 'costoListadoBNB con el oraculo real: ' + ethers.formatEther(cb) + ' BNB');
const liq = await call('liquidezUSD', [L.token]); ok(typeof liq !== 'string', 'liquidezUSD(token listado) con PancakeSwap real: ' + (typeof liq === 'string' ? liq : ethers.formatEther(liq[0]) + ' USD'));
ok((await call('sobranteBNB', []))[0] === bal, 'sobranteBNB = balance (deuda aun 0 en esta simulacion)');
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO OK (simulado contra la cadena real, sin firmar nada)');
