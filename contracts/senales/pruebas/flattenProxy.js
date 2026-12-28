// Aplana ERC1967Proxy de OpenZeppelin 5.0.2 para verificarlo en BscScan. Salida: ../ERC1967Proxy_remix.sol
const fs = require('fs'), path = require('path');
const seen = new Set(), out = [];
function add(file, label) { const key = path.normalize(file); if (seen.has(key)) return; seen.add(key);
  let src = fs.readFileSync(file, 'utf8');
  const imports = [...src.matchAll(/^import\s+(?:\{[^}]*\}\s+from\s+)?"([^"]+)";\s*$/gm)].map(m => m[1]);
  for (const imp of imports) add(imp.startsWith('.') ? path.join(path.dirname(file), imp) : path.join('node_modules', imp.replace(/@5\.0\.2/, '')), imp);
  src = src.replace(/^\/\/ SPDX-License-Identifier:.*$/gm, '').replace(/^pragma solidity.*$/gm, '').replace(/^import\s+(?:\{[^}]*\}\s+from\s+)?"[^"]+";\s*$/gm, '');
  out.push(`\n// ===== ${label} =====\n` + src.trim() + '\n'); }
add('node_modules/@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol', '@openzeppelin/contracts@5.0.2/proxy/ERC1967/ERC1967Proxy.sol');
fs.writeFileSync('../ERC1967Proxy_remix.sol', '// SPDX-License-Identifier: MIT\npragma solidity 0.8.24;\n' + out.join('\n'));
// comprobar bytecode idéntico al usado en el despliegue
const solc = require('solc'); const i = { language: 'Solidity', sources: { 'x.sol': { content: fs.readFileSync('../ERC1967Proxy_remix.sol', 'utf8') } }, settings: { optimizer: { enabled: true, runs: 1 }, evmVersion: 'shanghai', metadata: { bytecodeHash: 'none' }, outputSelection: { '*': { '*': ['evm.bytecode.object'] } } } };
const o = JSON.parse(solc.compile(JSON.stringify(i))); const e = (o.errors || []).filter(x => x.severity === 'error'); if (e.length) { console.error(e.map(x => x.formattedMessage).join('\n')); process.exit(1); }
const bc = o.contracts['x.sol'].ERC1967Proxy.evm.bytecode.object; const dep = JSON.parse(fs.readFileSync('proxy1967.json', 'utf8')).bytecode.slice(2);
console.log('plano proxy == desplegado:', bc === dep);
