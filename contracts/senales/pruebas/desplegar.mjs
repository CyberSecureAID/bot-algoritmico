// Despliega Senales (impl) + ERC1967Proxy en BSC mainnet. Owner1 = owner2 = OWNER desde el bloque cero.
// Uso: DEPLOYER_PRIVATE_KEY=0x... node desplegar.mjs   (la clave solo vive en el entorno, nunca en el repo)
import { ethers } from 'ethers'; import fs from 'fs';
const RPC=process.env.BSC_RPC||'https://bsc-rpc.publicnode.com'; const prov=new ethers.JsonRpcProvider(RPC,56,{staticNetwork:true});
const pk=process.env.DEPLOYER_PRIVATE_KEY; if(!pk){console.error('falta DEPLOYER_PRIVATE_KEY');process.exit(1);}
const w=new ethers.Wallet(pk,prov);
const OWNER='0x97e01a1C430E0cC826AcA6e9BE643721e45BCA7d', ORA='0xf51bf11D8C8905bc044B7Fb3B002Bf3F84c977f3', CONT='0x7FdE85E0bD53208F380980cfE317A9D4982434Ab', STK='0xdC4802d8871cEf57A34e4e0E3b1a87226a4A84C4', USDT='0x55d398326f99059fF775485246999027B3197955';
const S=JSON.parse(fs.readFileSync('artifactsSe.json','utf8')).S, P=JSON.parse(fs.readFileSync('proxy1967.json','utf8'));
const iS=new ethers.Interface(S.abi); const init=iS.encodeFunctionData('initialize',[OWNER,OWNER,ORA,CONT,STK,USDT]);
console.log('deployer',w.address,'saldo',ethers.formatEther(await prov.getBalance(w.address)),'BNB');
const fee=await prov.getFeeData(); const gasPrice=fee.gasPrice; console.log('gasPrice',ethers.formatUnits(gasPrice,'gwei'),'gwei');
const F=new ethers.ContractFactory(S.abi,S.bytecode,w);
const impl=await F.deploy({gasPrice}); console.log('impl tx',impl.deploymentTransaction().hash); await impl.waitForDeployment(); const IMPL=await impl.getAddress(); console.log('impl',IMPL);
const FP=new ethers.ContractFactory(P.abi,P.bytecode,w);
const px=await FP.deploy(IMPL,init,{gasPrice}); console.log('proxy tx',px.deploymentTransaction().hash); await px.waitForDeployment(); const PROXY=await px.getAddress(); console.log('proxy',PROXY);
const s=new ethers.Contract(PROXY,S.abi,prov);
const chk={owner1:await s.owner1(),owner2:await s.owner2(),esOwnerUser:await s.esOwner(OWNER),esOwnerDeployer:await s.esOwner(w.address),analistaBps:(await s.analistaBps()).toString(),refBps:(await s.refBps()).toString(),licenciaUSD:ethers.formatEther(await s.licenciaUSD()),staking:await s.staking(),usdt:await s.usdt(),contabilidad:await s.contabilidad(),licenciaBNB:ethers.formatEther(await s.precioLicenciaWei()),licenciaUSDT:ethers.formatEther(await s.precioLicenciaToken(USDT))};
console.log(chk);
fs.writeFileSync('desplegado.json',JSON.stringify({red:'bsc',chainId:56,impl:IMPL,proxy:PROXY,owner:OWNER,initArgs:[OWNER,OWNER,ORA,CONT,STK,USDT],initData:init,fecha:new Date().toISOString(),deployer:w.address},null,2));
console.log('saldo final',ethers.formatEther(await prov.getBalance(w.address)),'BNB');
