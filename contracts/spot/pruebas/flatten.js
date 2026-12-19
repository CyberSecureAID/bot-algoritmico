// Aplana SpotDF.sol pegando las fuentes de OpenZeppelin 4.9.6 (como el SpotDF-plano.sol del usuario), sin pragmas/imports duplicados.
const fs = require('fs'), path = require('path');
const seen = new Set(), out = [];
function add(file, label) {
  const key = path.normalize(file); if (seen.has(key)) return; seen.add(key);
  let src = fs.readFileSync(file, 'utf8');
  const imports = [...src.matchAll(/^import\s+(?:\{[^}]*\}\s+from\s+)?"([^"]+)";\s*$/gm)].map((m) => m[1]);
  for (const imp of imports) { const target = imp.startsWith('.') ? path.join(path.dirname(file), imp) : path.join('node_modules', imp); add(target, imp); }
  src = src.replace(/^\/\/ SPDX-License-Identifier:.*$/gm, '').replace(/^pragma solidity.*$/gm, '').replace(/^import\s+(?:\{[^}]*\}\s+from\s+)?"[^"]+";\s*$/gm, '');
  out.push(`\n// ===== ${label} =====\n` + src.trim() + '\n');
}
add('SpotDF.sol', 'contracts/spot/SpotDF.sol (2.0)');
fs.writeFileSync('SpotDF_v2-plano.sol', '// SPDX-License-Identifier: MIT\npragma solidity 0.8.24;\n' + out.join('\n'));
console.log('plano listo, bytes:', fs.statSync('SpotDF_v2-plano.sol').size);
