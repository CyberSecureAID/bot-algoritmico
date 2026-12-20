/* Simula la NUEVA implementacion de SpotDF detras del proxy REAL de BSC, sin desplegar nada y sin firmar nada.
   Usa eth_call con "state override": al proxy se le cambia (solo dentro de la simulacion) el slot ERC-1967 de
   implementacion por una direccion ficticia cuyo codigo es el bytecode recien compilado de SpotDF.sol. Asi se
   comprueba con el ESTADO REAL del proxy (owners, posiciones, router, usdt) y los pools reales de PancakeSwap
   que: el storage se lee bien (usdt/router/owner1/posiciones), y que abrirLong2/abrirShort2 (USDT y BNB),
   cotizarMejor e impacto funcionan desde la cuenta del usuario.

   Uso (desde una carpeta con node_modules de solc 0.8.24 + @openzeppelin/*@5 + ethers 6, ver LEEME.md):
     USER=0xTuWallet node simular-en-cadena.mjs            # SpotDF.sol debe estar en la carpeta
   Requiere un RPC que acepte state override en eth_call (bsc-rpc.publicnode.com lo acepta). */
import fs from 'fs'; import path from 'path';
import { ethers } from 'ethers';
import solc from 'solc';
const RPC = process.env.RPC || 'https://bsc-rpc.publicnode.com';
const PX = '0xfC3c9516665Ab36D8E56e0797F4392FbFc073c11', USER = process.env.USER_ADDR || process.env.USER || '0x97e01a1C430E0cC826AcA6e9BE643721e45BCA7d';
const X = '0x00000000000000000000000000000000000000A1';
const USDT = '0x55d398326f99059fF775485246999027B3197955', WBNB = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', AVAX = '0x1CE0c2827e2eF14D5C4f29a091d735A204794041';
const p = new ethers.JsonRpcProvider(RPC, 56, { staticNetwork: true });
const input = { language: 'Solidity', sources: { 'SpotDF.sol': { content: fs.readFileSync('SpotDF.sol', 'utf8') } }, settings: { optimizer: { enabled: true, runs: 1 }, evmVersion: 'shanghai', metadata: { bytecodeHash: 'none' }, outputSelection: { '*': { '*': ['abi', 'evm.deployedBytecode.object'] } } } };
const out = JSON.parse(solc.compile(JSON.stringify(input), { import: (q) => { const f = path.join('node_modules', q); return fs.existsSync(f) ? { contents: fs.readFileSync(f, 'utf8') } : { error: 'nf' }; } }));
const errs = (out.errors || []).filter((e) => e.severity === 'error'); if (errs.length) { errs.forEach((e) => console.log(e.formattedMessage)); process.exit(1); }
const C = out.contracts['SpotDF.sol'].SpotDF, code = '0x' + C.evm.deployedBytecode.object, i = new ethers.Interface(C.abi);
const ovr = { [PX]: { stateDiff: { '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc': ethers.zeroPadValue(X, 32) } }, [X]: { code } };
let fallos = 0;
const call = async (f, args, extra = {}) => { try { return i.decodeFunctionResult(f, await p.send('eth_call', [{ to: PX, from: USER, data: i.encodeFunctionData(f, args), ...extra }, 'latest', ovr])); } catch (e) { const d = (e.error && e.error.data) || e.data; let dec = null; try { dec = i.parseError(d); } catch (_) {} return 'ERR ' + ((e.error && e.error.message) || e.shortMessage || e.message).slice(0, 100) + ' ' + (dec ? dec.name : (d || '')); } };
const ok = (cond, msg) => { console.log((cond ? '  PASS ' : '  FALLA ') + msg); if (!cond) fallos++; };
console.log('bytecode simulado:', (code.length - 2) / 2, 'bytes');
const usdt = (await call('usdt', []))[0], router = (await call('router', []))[0], owner1 = (await call('owner1', []))[0];
ok(usdt.toLowerCase() === USDT.toLowerCase(), 'usdt() lee el storage real: ' + usdt);
ok(router.toLowerCase() === '0x10ED43C718714eb63d5aA57B78B54704E256024E'.toLowerCase(), 'router() = PancakeSwap V2: ' + router);
ok(owner1 !== ethers.ZeroAddress, 'owner1() no es cero: ' + owner1);
ok((await call('esOwner', [USER]))[0] === true, 'esOwner(USER) = true');
const ids = (await call('posicionesDe', [USER]))[0]; ok(Array.isArray(ids), 'posicionesDe(USER): ' + ids.map(String).join(','));
const p1 = ethers.solidityPacked(['address', 'uint24', 'address'], [USDT, 2500, AVAX]), p2 = ethers.solidityPacked(['address', 'uint24', 'address', 'uint24', 'address'], [USDT, 500, WBNB, 2500, AVAX]);
const amt = ethers.parseEther('1'), dl = Math.floor(Date.now() / 1000) + 600;
for (const [name, r] of [['V2 via WBNB', { v2: [USDT, WBNB, AVAX], v3: [] }], ['V3 directa', { v2: [], v3: [p1] }], ['todas', { v2: [USDT, WBNB, AVAX], v3: [p1, p2] }]]) {
  const q = await call('cotizarMejor', [amt, USDT, AVAX, r]); ok(typeof q !== 'string' && q[0] > 0n, name + ' cotizarMejor: ' + (typeof q === 'string' ? q : q.map(String)));
  const a = await call('abrirLong2', [{ coin: AVAX, input: USDT, pagar: amt, aUsdt: { v2: [], v3: [] }, minUsdt: amt, aCoin: r, minCoin: 0n, floorOut: 0n, deadline: dl }]); ok(typeof a !== 'string', name + ' abrirLong2 1 USDT: ' + (typeof a === 'string' ? a : 'OK id=' + a[0]));
  const s = await call('abrirShort2', [{ coin: AVAX, input: USDT, pagar: amt, aUsdt: { v2: [], v3: [] }, minUsdt: amt, aCoin: r, minCoin: 0n, floorOut: 0n, deadline: dl }]); ok(typeof s !== 'string', name + ' abrirShort2 1 USDT: ' + (typeof s === 'string' ? s : 'OK id=' + s[0]));
}
const rb = { v2: [WBNB, USDT], v3: [ethers.solidityPacked(['address', 'uint24', 'address'], [WBNB, 500, USDT])] };
const b = await call('abrirLong2', [{ coin: AVAX, input: ethers.ZeroAddress, pagar: 0n, aUsdt: rb, minUsdt: 0n, aCoin: { v2: [USDT, WBNB, AVAX], v3: [p1, p2] }, minCoin: 0n, floorOut: 0n, deadline: dl }], { value: ethers.toBeHex(ethers.parseEther('0.005')) });
ok(typeof b !== 'string', 'abrirLong2 pagando 0.005 BNB: ' + (typeof b === 'string' ? b : 'OK id=' + b[0]));
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO OK (simulado contra la cadena real, sin firmar nada)');
