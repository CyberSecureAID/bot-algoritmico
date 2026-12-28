const solc=require('solc'),fs=require('fs'),path=require('path');
const src='// SPDX-License-Identifier: MIT\npragma solidity 0.8.24;\nimport {ERC1967Proxy} from "@openzeppelin/contracts@5.0.2/proxy/ERC1967/ERC1967Proxy.sol";\n';
const input={language:'Solidity',sources:{'P.sol':{content:src}},settings:{optimizer:{enabled:true,runs:1},evmVersion:'shanghai',metadata:{bytecodeHash:'none'},outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}};
const out=JSON.parse(solc.compile(JSON.stringify(input),{import:p=>{let f=path.join('node_modules',p.replace(/@5\.0\.2/,''));return fs.existsSync(f)?{contents:fs.readFileSync(f,'utf8')}:{error:'nf '+p}}}));
const errs=(out.errors||[]).filter(e=>e.severity==='error');if(errs.length){errs.forEach(e=>console.error(e.formattedMessage));process.exit(1)}
const f=Object.keys(out.contracts).find(k=>out.contracts[k].ERC1967Proxy); const C=out.contracts[f].ERC1967Proxy;
fs.writeFileSync('proxy1967.json',JSON.stringify({abi:C.abi,bytecode:'0x'+C.evm.bytecode.object})); console.log('ERC1967Proxy OK');
