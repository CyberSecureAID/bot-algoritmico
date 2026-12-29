// Compila el contrato y los mocks con solc 0.8.24 -> artifacts.json
const fs = require('fs');
const solc = require('/home/claude/bot-algoritmico/contracts/senales/pruebas/node_modules/solc');
const R = '/home/claude/bot-algoritmico/contracts/prediccion';
const sources = {
  'MercadoPrediccion.sol': { content: fs.readFileSync(R + '/MercadoPrediccion.sol', 'utf8') },
  'MockAgg.sol': { content: fs.readFileSync(R + '/pruebas/MockAgg.sol', 'utf8') },
  'Attacker.sol': { content: fs.readFileSync(R + '/pruebas/Attacker.sol', 'utf8') },
};
const input = { language: 'Solidity', sources, settings: { optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } };
const out = JSON.parse(solc.compile(JSON.stringify(input)));
const errs = (out.errors || []).filter(e => e.severity === 'error');
if (errs.length) { errs.forEach(e => console.log(e.formattedMessage.split('\n')[0])); process.exit(1); }
const pick = (file, name) => ({ abi: out.contracts[file][name].abi, bytecode: '0x' + out.contracts[file][name].evm.bytecode.object });
const art = {
  MP: pick('MercadoPrediccion.sol', 'MercadoPrediccion'),
  MockAgg: pick('MockAgg.sol', 'MockAgg'),
  Attacker: pick('Attacker.sol', 'Attacker'),
};
fs.writeFileSync(R + '/pruebas/artifacts.json', JSON.stringify(art));
console.log('solc', solc.version(), '· compilado OK · MP bytecode', (art.MP.bytecode.length - 2) / 2, 'bytes');
