const solc = require('solc'), fs = require('fs'), path = require('path');
function build(files, viaIR) {
  const sources = {}; files.forEach((f) => { sources[path.basename(f)] = { content: fs.readFileSync(f, 'utf8') }; });
  const input = { language: 'Solidity', sources, settings: { optimizer: { enabled: true, runs: 1 }, evmVersion: 'shanghai', viaIR, metadata: { bytecodeHash: 'none' }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } };
  const findImports = (p) => { const f = path.join('node_modules', p); return fs.existsSync(f) ? { contents: fs.readFileSync(f, 'utf8') } : { error: 'not found ' + p }; };
  const out = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));
  const errs = (out.errors || []).filter((e) => e.severity === 'error'); if (errs.length) { errs.forEach((e) => console.error(e.formattedMessage)); process.exit(1); }
  const res = {}; for (const f in out.contracts) for (const n in out.contracts[f]) res[n] = { abi: out.contracts[f][n].abi, bytecode: '0x' + out.contracts[f][n].evm.bytecode.object };
  return res;
}
const A = build([process.env.V1 || 'SpotDF_v1.sol'], false), B = build(['SpotDF.sol'], false), M = build(['Mocks.sol'], false);
fs.writeFileSync('artifacts.json', JSON.stringify({ SpotDFv1: A.SpotDF, SpotDFv2: B.SpotDF, Proxy1967: M.Proxy1967, MockERC20: M.MockERC20, MockWBNB: M.MockWBNB, MockRouterV2: M.MockRouterV2, MockV3: M.MockV3 }));
console.log('artifacts ok', Object.keys(M));
