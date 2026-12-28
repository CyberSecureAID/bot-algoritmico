const solc=require('solc'),fs=require('fs'),path=require('path');
function build(files){const sources={};files.forEach(f=>{sources[path.basename(f)]={content:fs.readFileSync(f,'utf8')}});
 const input={language:'Solidity',sources,settings:{optimizer:{enabled:true,runs:1},evmVersion:'shanghai',metadata:{bytecodeHash:'none'},outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object','storageLayout']}}}};
 const out=JSON.parse(solc.compile(JSON.stringify(input),{import:p=>{let f=path.join('node_modules',p.replace(/@5\.0\.2/,''));return fs.existsSync(f)?{contents:fs.readFileSync(f,'utf8')}:{error:'nf '+p}}}));
 const errs=(out.errors||[]).filter(e=>e.severity==='error');if(errs.length){errs.forEach(e=>console.error(e.formattedMessage));process.exit(1)}
 (out.errors||[]).filter(e=>e.severity==='warning').forEach(e=>console.warn('WARN',e.formattedMessage.split('\n')[0]));
 const res={};for(const f in out.contracts)for(const n in out.contracts[f])res[n]={abi:out.contracts[f][n].abi,bytecode:'0x'+out.contracts[f][n].evm.bytecode.object,deployed:'0x'+out.contracts[f][n].evm.deployedBytecode.object,layout:out.contracts[f][n].storageLayout};return res;}
const S=build(['../Senales.sol']).Senales;
const M=build(['MocksSe.sol']);
console.log('bytes Senales',(S.deployed.length-2)/2);
const {ethers}=require('ethers'); console.log('keccak(senales)=',ethers.id('senales'));
fs.writeFileSync('artifactsSe.json',JSON.stringify({S,Proxy1967:M.Proxy1967,MockOraculo:M.MockOraculo,MockContabilidad:M.MockContabilidad,MockStaking:M.MockStaking,MockUSDT:M.MockUSDT,Rechaza:M.Rechaza}));
