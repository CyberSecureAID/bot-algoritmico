const solc = require('solc'), fs = require('fs'), path = require('path');
function build(files) {
  const sources = {}; files.forEach((f) => { sources[path.basename(f)] = { content: fs.readFileSync(f, 'utf8') }; });
  const input = { language: 'Solidity', sources, settings: { optimizer: { enabled: true, runs: 1 }, evmVersion: 'shanghai', metadata: { bytecodeHash: 'none' }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'storageLayout'] } } } };
  const findImports = (p) => {
    const q = p.replace(/@5\.0\.2/, '');                       // @openzeppelin/x@5.0.2/... -> node_modules/@openzeppelin/x/...
    let f = path.join('node_modules', q); if (fs.existsSync(f)) return { contents: fs.readFileSync(f, 'utf8') };
    f = path.join('.', p); if (fs.existsSync(f)) return { contents: fs.readFileSync(f, 'utf8') };
    return { error: 'not found ' + p };
  };
  const out = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));
  const errs = (out.errors || []).filter((e) => e.severity === 'error'); if (errs.length) { errs.forEach((e) => console.error(e.formattedMessage)); process.exit(1); }
  (out.errors || []).filter((e) => e.severity === 'warning').forEach((e) => console.warn('WARN', e.formattedMessage.split('\n')[0]));
  const res = {}; for (const f in out.contracts) for (const n in out.contracts[f]) res[n] = { abi: out.contracts[f][n].abi, bytecode: '0x' + out.contracts[f][n].evm.bytecode.object, layout: out.contracts[f][n].storageLayout };
  return res;
}
const A = build(['AnalisisPagos.sol']), M = build(['MocksA.sol']);
fs.writeFileSync('artifactsA.json', JSON.stringify({ AnalisisPagos: A.AnalisisPagos, AnalisisPagosV2: M.AnalisisPagosV2, Proxy1967: M.Proxy1967, MockOraculo: M.MockOraculo, MockContabilidad: M.MockContabilidad, Rechaza: M.Rechaza }));
const kb = (A.AnalisisPagos.bytecode.length - 2) / 2 / 1024;
console.log('compilado OK · AnalisisPagos', kb.toFixed(1), 'KB');
console.log('storage slots:', A.AnalisisPagos.layout.storage.map((s) => s.slot + ':' + s.label).join(' '));
