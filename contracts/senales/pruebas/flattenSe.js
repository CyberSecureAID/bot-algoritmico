// Aplana ../Senales.sol pegando las fuentes de OpenZeppelin 5, sin pragmas/imports duplicados. Salida: ../Senales_remix.sol
const fs = require('fs'), path = require('path');
const seen = new Set(), out = [];
function resolver(imp){ const limpio = imp.replace(/@5\.0\.2/, ''); return limpio.startsWith('.') ? null : path.join('node_modules', limpio); }
function add(file, label) {
  const key = path.normalize(file); if (seen.has(key)) return; seen.add(key);
  let src = fs.readFileSync(file, 'utf8');
  const imports = [...src.matchAll(/^import\s+(?:\{[^}]*\}\s+from\s+)?"([^"]+)";\s*$/gm)].map((m) => m[1]);
  for (const imp of imports) { const target = imp.startsWith('.') ? path.join(path.dirname(file), imp) : resolver(imp); add(target, imp); }
  src = src.replace(/^\/\/ SPDX-License-Identifier:.*$/gm, '').replace(/^pragma solidity.*$/gm, '').replace(/^import\s+(?:\{[^}]*\}\s+from\s+)?"[^"]+";\s*$/gm, '');
  out.push(`\n// ===== ${label} =====\n` + src.trim() + '\n');
}
add('../Senales.sol', 'contracts/senales/Senales.sol');
fs.writeFileSync('../Senales_remix.sol', '// SPDX-License-Identifier: MIT\npragma solidity 0.8.24;\n' + out.join('\n'));
console.log('plano listo, bytes fichero:', fs.statSync('../Senales_remix.sol').size);
