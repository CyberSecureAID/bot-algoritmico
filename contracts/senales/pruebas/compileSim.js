const solc=require('solc'),fs=require('fs'),path=require('path');
const sources={'SimHelper.sol':{content:fs.readFileSync('SimHelper.sol','utf8')},'Senales.sol':{content:fs.readFileSync('../Senales.sol','utf8')}};
const input={language:'Solidity',sources,settings:{optimizer:{enabled:true,runs:1},evmVersion:'shanghai',metadata:{bytecodeHash:'none'},outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object']}}}};
const out=JSON.parse(solc.compile(JSON.stringify(input),{import:p=>{let f=path.join('node_modules',p.replace(/@5\.0\.2/,''));return fs.existsSync(f)?{contents:fs.readFileSync(f,'utf8')}:{error:'nf '+p}}}));
const errs=(out.errors||[]).filter(e=>e.severity==='error');if(errs.length){errs.forEach(e=>console.error(e.formattedMessage));process.exit(1)}
const H=out.contracts['SimHelper.sol'].SimHelper; fs.writeFileSync('simHelper.json',JSON.stringify({abi:H.abi,bytecode:'0x'+H.evm.bytecode.object,deployed:'0x'+H.evm.deployedBytecode.object})); console.log('SimHelper OK');
