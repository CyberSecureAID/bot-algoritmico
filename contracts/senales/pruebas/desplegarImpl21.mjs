// Despliega SOLO la implementación Senales v2.1 (sin proxy, sin inicializar). El owner hará upgradeToAndCall(impl, 0x).
// Uso: DEPLOYER_PRIVATE_KEY=0x... node desplegarImpl21.mjs
import { ethers } from 'ethers'; import fs from 'fs';
const RPC=process.env.BSC_RPC||'https://bsc-rpc.publicnode.com'; const prov=new ethers.JsonRpcProvider(RPC,56,{staticNetwork:true});
const pk=process.env.DEPLOYER_PRIVATE_KEY; if(!pk){console.error('falta DEPLOYER_PRIVATE_KEY');process.exit(1);}
const w=new ethers.Wallet(pk,prov);
const S=JSON.parse(fs.readFileSync('artifactsSe.json','utf8')).S;
const saldo0=await prov.getBalance(w.address); console.log('deployer',w.address,'saldo',ethers.formatEther(saldo0),'BNB');
const fee=await prov.getFeeData(); const gasPrice=fee.gasPrice; console.log('gasPrice',ethers.formatUnits(gasPrice,'gwei'),'gwei');
const gas=await prov.estimateGas({from:w.address,data:S.bytecode}); console.log('gas estimado',gas.toString(),'coste ~',ethers.formatEther(gas*gasPrice),'BNB');
if(gas*gasPrice>saldo0){console.error('saldo insuficiente');process.exit(1);}
const nonce=await prov.getTransactionCount(w.address,'pending');
const tx=await w.sendTransaction({data:S.bytecode,gasPrice,gasLimit:gas*12n/10n,nonce}); console.log('tx',tx.hash);
let rc=null; for(let i=0;i<40&&!rc;i++){ try{ rc=await prov.getTransactionReceipt(tx.hash);}catch{} if(!rc) await new Promise(r=>setTimeout(r,3000)); }
if(!rc){console.error('sin recibo aún; NO reenviar. tx',tx.hash);process.exit(2);}
console.log('estado',rc.status,'impl',rc.contractAddress,'bloque',rc.blockNumber);
const code=await prov.getCode(rc.contractAddress); console.log('bytecode en cadena == compilado:', code.toLowerCase()===S.deployed.toLowerCase());
const d=JSON.parse(fs.readFileSync('desplegado.json','utf8')); d.impl21={impl:rc.contractAddress,tx:tx.hash,bloque:rc.blockNumber,fecha:new Date().toISOString()}; fs.writeFileSync('desplegado.json',JSON.stringify(d,null,2));
console.log('saldo final',ethers.formatEther(await prov.getBalance(w.address)),'BNB');
