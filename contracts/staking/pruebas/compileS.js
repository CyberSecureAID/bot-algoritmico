const solc=require('solc'),fs=require('fs'),path=require('path');
function build(files){const sources={};files.forEach(f=>{sources[path.basename(f)]={content:fs.readFileSync(f,'utf8')}});
 const input={language:'Solidity',sources,settings:{optimizer:{enabled:true,runs:1},evmVersion:'shanghai',metadata:{bytecodeHash:'none'},outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object','storageLayout']}}}};
 const out=JSON.parse(solc.compile(JSON.stringify(input),{import:p=>{let f=path.join('node_modules',p.replace(/@5\.0\.2/,''));return fs.existsSync(f)?{contents:fs.readFileSync(f,'utf8')}:{error:'nf '+p}}}));
 const errs=(out.errors||[]).filter(e=>e.severity==='error');if(errs.length){errs.forEach(e=>console.error(e.formattedMessage));process.exit(1)}
 const res={};for(const f in out.contracts)for(const n in out.contracts[f])res[n]={abi:out.contracts[f][n].abi,bytecode:'0x'+out.contracts[f][n].evm.bytecode.object,deployed:'0x'+out.contracts[f][n].evm.deployedBytecode.object,layout:out.contracts[f][n].storageLayout};return res;}
const S1=build(['StakingV1.sol']).Staking,S2=build(['StakingV2.sol']).Staking,C1=build(['ContabilidadV1.sol']).Contabilidad,C2=build(['ContabilidadV2.sol']).Contabilidad;
const lay=c=>c.layout.storage.map(s=>s.slot+':'+s.label+':'+s.type);
function cmp(a,b,name){const la=lay(a),lb=lay(b);let ok=true;la.forEach((x,i)=>{if(i<la.length-1&&x!==lb[i]){ok=false;console.log(name,'DIFF',x,'!=',lb[i])}});console.log(name,'layout preservado:',ok,'| nuevo:',lb.slice(la.length-1).join(' | '));}
cmp(S1,S2,'Staking');cmp(C1,C2,'Contabilidad');
console.log('bytes Staking v2',(S2.deployed.length-2)/2,'Contabilidad v2',(C2.deployed.length-2)/2);
const M=build(['MocksA.sol','AnalisisPagos.sol']);const T=build(['MockTok.sol']).MockTok;
fs.writeFileSync('artifactsS.json',JSON.stringify({S1,S2,C1,C2,Proxy1967:M.Proxy1967,MockTok:T}));
