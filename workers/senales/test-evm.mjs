import { keccakHex, getAddress, verifyMessage, recuperar, hashMensaje } from './src/evm.js';
import { keccak256 as vk, toHex, getAddress as vga } from 'viem'; import { privateKeyToAccount } from 'viem/accounts';
let f = 0; const ok = (c, m) => { console.log((c ? '  PASS ' : '  FAIL ') + m); if (!c) f++; };
ok(keccakHex('') === '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470', 'keccak("")');
ok(keccakHex('abc') === vk(toHex('abc')), 'keccak("abc") = viem');
const largo = 'x'.repeat(1000) + 'ñáé€'; ok(keccakHex(largo) === vk(toHex(largo)), 'keccak(1 KB con unicode) = viem');
ok(keccakHex(JSON.stringify({ a: 1, b: 'é' })) === vk(toHex(JSON.stringify({ a: 1, b: 'é' }))), 'keccak(JSON) = viem');
ok(getAddress('0x97e01a1c430e0cc826aca6e9be643721e45bca7d') === '0x97e01a1C430E0cC826AcA6e9BE643721e45BCA7d', 'checksum de dirección');
for (let i = 1; i <= 8; i++) {
  const acc = privateKeyToAccount('0x' + i.toString(16).padStart(2, '0').repeat(32));
  const msg = 'DecFreedom Signals · publish v1\n' + vk(toHex('m' + i)) + (i % 2 ? '\nextra ñ' : '');
  const sig = await acc.signMessage({ message: msg });
  ok(verifyMessage({ address: acc.address, message: msg, signature: sig }), `firma real ${i} verificada (${acc.address.slice(0, 8)})`);
  ok(!verifyMessage({ address: acc.address, message: msg + '.', signature: sig }), `  mensaje alterado ${i} rechazado`);
}
ok(!verifyMessage({ address: '0x' + '11'.repeat(20), message: 'x', signature: '0x' + '00'.repeat(65) }), 'firma nula rechazada');
console.log(f ? 'HAY FALLOS' : 'TODO OK');
