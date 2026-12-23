const solc=require('solc'),fs=require('fs');
function b(src){const i={language:'Solidity',sources:{'x.sol':{content:src}},settings:{optimizer:{enabled:true,runs:1},evmVersion:'shanghai',metadata:{bytecodeHash:'none'},outputSelection:{'*':{'*':['evm.bytecode.object']}}}};
const o=JSON.parse(solc.compile(JSON.stringify(i)));const e=(o.errors||[]).filter(x=>x.severity==='error');if(e.length){console.error(e.map(x=>x.formattedMessage).join('\n'));process.exit(1);}return o.contracts['x.sol'].AnalisisPagos.evm.bytecode.object;}
const plano=b(fs.readFileSync('AnalisisPagos_remix.sol','utf8'));
const art=JSON.parse(fs.readFileSync('artifactsA.json','utf8')).AnalisisPagos.bytecode.slice(2);
console.log('bytecode plano == npm:', plano===art, '| KB:', (plano.length/2/1024).toFixed(1));
