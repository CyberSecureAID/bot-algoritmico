const fs = require('fs'), path = require('path');
const seen = new Set(), out = [];
function add(file, label) {
  const key = path.normalize(file); if (seen.has(key)) return; seen.add(key);
  let src = fs.readFileSync(file, 'utf8');
  const imports = [...src.matchAll(/^import\s+(?:\{[^}]*\}\s+from\s+)?"([^"]+)";\s*$/gm)].map((m) => m[1]);
  for (const imp of imports) { const clean = imp.replace(/@5\.0\.2/, ''); const target = imp.startsWith('.') ? path.join(path.dirname(file), imp) : path.join('node_modules', clean); add(target, clean); }
  src = src.replace(/^\/\/ SPDX-License-Identifier:.*$/gm, '').replace(/^pragma solidity.*$/gm, '').replace(/^import\s+(?:\{[^}]*\}\s+from\s+)?"[^"]+";\s*$/gm, '');
  out.push(`\n// ===== ${label} =====\n` + src.trim() + '\n');
}
add('AnalisisPagos.sol', 'contracts/analisis/AnalisisPagos.sol');
fs.writeFileSync('AnalisisPagos_remix.sol', '// SPDX-License-Identifier: MIT\npragma solidity 0.8.24;\n' + out.join('\n'));
console.log('plano listo, bytes:', fs.statSync('AnalisisPagos_remix.sol').size);
