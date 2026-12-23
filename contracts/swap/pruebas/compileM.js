const solc = require('solc'), fs = require('fs'), path = require('path');
function build(files) {
  const sources = {}; files.forEach((f) => { sources[path.basename(f)] = { content: fs.readFileSync(f, 'utf8') }; });
  const input = { language: 'Solidity', sources, settings: { optimizer: { enabled: true, runs: 1 }, evmVersion: 'shanghai', metadata: { bytecodeHash: 'none' }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'storageLayout'] } } } };
  const findImports = (p) => { let f = path.join('node_modules', p.replace(/@5\.0\.2/, '')); if (fs.existsSync(f)) return { contents: fs.readFileSync(f, 'utf8') }; return { error: 'not found ' + p }; };
  const out = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));
  const errs = (out.errors || []).filter((e) => e.severity === 'error'); if (errs.length) { errs.forEach((e) => console.error(e.formattedMessage)); process.exit(1); }
  (out.errors || []).filter((e) => e.severity === 'warning').forEach((e) => console.warn('WARN', e.formattedMessage.split('\n')[0]));
  const res = {}; for (const f in out.contracts) for (const n in out.contracts[f]) res[n] = { abi: out.contracts[f][n].abi, bytecode: '0x' + out.contracts[f][n].evm.bytecode.object, layout: out.contracts[f][n].storageLayout };
  return res;
}
const T = build(['MockTok.sol']).MockTok; const F = build(['MockFactory.sol']).MockFactory; const N = build(['MercadoTokens.sol']).MercadoTokens, O = build(['MercadoTokensOld.sol']).MercadoTokens, M = build(['MocksA.sol','AnalisisPagos.sol']);
const lay = (c) => c.layout.storage.map((s) => s.slot + ':' + s.label + ':' + s.type);
const lo = lay(O), ln = lay(N);
let same = true; lo.forEach((x, i) => { if (i < lo.length - 1 && x !== ln[i]) { same = false; console.log('DIFF slot', x, '!=', ln[i]); } });
console.log('layout viejo preservado (todo menos __gap):', same);
console.log('nuevo al final:', ln.slice(lo.length - 1).join(' | '));
console.log('bytes nuevo:', (N.bytecode.length - 2) / 2, 'viejo:', (O.bytecode.length - 2) / 2);
fs.writeFileSync('artifactsM.json', JSON.stringify({ New: N, Old: O, Proxy1967: M.Proxy1967, MockOraculo: M.MockOraculo, MockContabilidad: M.MockContabilidad, MockTok: T, MockFactory: F }));
