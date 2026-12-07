const assert = require('node:assert/strict');
const { ethers, network } = require('./lib/local-evm.cjs');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
// LOCAL ONLY: facilitator verifies a signed message and submits a fixture token transfer.
// This deliberately does not claim Circle EIP-3009 validation.
async function main() {
 const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cfo-evm-'));
 let child; const servers=[];
 try {
 const [owner, payer] = await ethers.getSigners();
 const agent = ethers.Wallet.createRandom().connect(ethers.provider);
 await network.provider.send('anvil_setBalance',[agent.address,'0x56BC75E2D63100000']);
 const Mock=await ethers.getContractFactory('MockAsset');
 const stock=await Mock.deploy(8), template=await (await ethers.getContractFactory('LocalPaymentAsset')).deploy();
 const address='0x036CbD53842c5426634e7929541eC2318f3dCF7e';
 await network.provider.send('anvil_setCode',[address,await ethers.provider.getCode(await template.getAddress())]);
 const usdc=(await ethers.getContractFactory('LocalPaymentAsset')).attach(address);
 const feed=await (await ethers.getContractFactory('MirroredNavFeed')).deploy(owner.address);
 await feed.update(100n*10n**8n,(await ethers.provider.getBlock('latest')).timestamp);
 const hub=await (await ethers.getContractFactory('TestLendingHub')).deploy(await stock.getAddress(),address,await feed.getAddress());
 const desk=await (await ethers.getContractFactory('TestStockDesk')).deploy(await stock.getAddress(),address,await feed.getAddress());
 await stock.mint(agent.address,100000000n); await stock.mint(await desk.getAddress(),100000000n);
 await usdc.mint(owner.address,100000000n); await usdc.approve(await hub.getAddress(),100000000n); await hub.fundLiquidity(100000000n);
 await stock.connect(agent).approve(await hub.getAddress(),100000000n); await hub.connect(agent).supply(100000000n); await hub.connect(agent).borrow(10000000n);
 await usdc.mint(payer.address,5000000n);
 async function serve(handler) { const s=createServer(handler);servers.push(s);await new Promise(r=>s.listen(0,'127.0.0.1',r));return 'http://127.0.0.1:'+s.address().port; }
 const rpc=await serve(async(req,res)=>{let b='';for await(const c of req)b+=c;const q=JSON.parse(b);try{res.end(JSON.stringify({jsonrpc:'2.0',id:q.id,result:await network.provider.request({method:q.method,params:q.params||[]})}));}catch(e){res.end(JSON.stringify({jsonrpc:'2.0',id:q.id,error:{code:-32000,message:e.message}}));}});
 let settlements=0;
 const facilitator=await serve(async(req,res)=>{try{let b='';for await(const c of req)b+=c;const p=JSON.parse(b).paymentPayload;const a=p.payload.authorization;
 assert.equal(ethers.verifyMessage(JSON.stringify(a),p.payload.signature),payer.address);
 let result={isValid:true,payer:payer.address};
 if(req.url==='/settle'){const tx=await usdc.connect(payer).settle(a.to,a.value,a.nonce);await tx.wait();settlements++;result={success:true,transaction:tx.hash};}
 res.setHeader('content-type','application/json');res.end(JSON.stringify(result));}catch(e){res.statusCode=400;res.end(JSON.stringify({error:e.message}));}});
 // Fixture emits real Transfer and AuthorizationUsed logs for independent API verification.
 const apiPort=31387, api='http://127.0.0.1:'+apiPort;
 const env={...process.env,MODE:'testnet',AGENT_PORT:String(apiPort),AGENT_BIND_HOST:'127.0.0.1',AGENT_STORE_DRIVER:'json',ALLOW_LEGACY_TESTNET_EXECUTION:'true',AGENT_STORE_PATH:path.join(dir,'ledger.json'),AGENT_PRIVATE_KEY:agent.privateKey,AGENT_API_TOKEN:'local-rehearsal',T_NVDAC_ADDRESS:await stock.getAddress(),TEST_LENDING_HUB_ADDRESS:await hub.getAddress(),TEST_STOCK_DESK_ADDRESS:await desk.getAddress(),MIRRORED_NAV_FEED_ADDRESS:await feed.getAddress(),X402_PAY_TO_ADDRESS:agent.address,BASE_SEPOLIA_RPC_URL:rpc,X402_FACILITATOR_URL:facilitator};
 async function start() { child=spawn(process.execPath,['--import','tsx','apps/agent/src/server.ts'],{env,stdio:'ignore'});
 for(let i=0;i<400;i++){try{if((await fetch(api+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 }
 async function stop(){const c=child;child=null;const done=new Promise(r=>c.once('exit',r));c.kill();await done;}
 await start();
 const a={from:payer.address,to:agent.address,value:'5000000',validAfter:'0',validBefore:String(Math.floor(Date.now()/1000)+600),nonce:ethers.hexlify(ethers.randomBytes(32))};
 const header=Buffer.from(JSON.stringify({x402Version:2,scheme:'exact',network:'eip155:84532',payload:{authorization:a,signature:await payer.signMessage(JSON.stringify(a))}})).toString('base64');
 const response=await fetch(api+'/api/brief',{method:'POST',headers:{'x-payment':header}});
 assert.equal(response.status,200,await response.text());assert.equal(settlements,1);
 const persisted=JSON.parse(await fs.readFile(env.AGENT_STORE_PATH,'utf8'));
 assert.equal(persisted.state.revenueTotalUsdc,5);
 assert.equal(await usdc.balanceOf(agent.address),15000000n);
 const debtBefore=await hub.debtWithInterest(agent.address);
 const allocate=async()=>{const quote=await(await fetch(api+'/api/treasury/quote')).json();return fetch(api+'/api/treasury/allocate',{method:'POST',headers:{'x-agent-token':'local-rehearsal','content-type':'application/json'},body:JSON.stringify({quoteId:quote.quoteId})});};
 const quoteResponse=await fetch(api+'/api/treasury/quote');assert.equal(quoteResponse.status,200);const quote=await quoteResponse.json();assert.equal(quote.stock.eligible,true);assert.equal(quote.stockAmountUsdc,1);assert.equal(quote.repaymentUsdc,1.5);assert.ok(BigInt(quote.stock.stockRaw)>0n);
 assert.equal(quote.position.walletUsdc,15);assert.equal(quote.position.reserveUsdc,2.5);
 assert.equal(quote.estimate.repayment,quote.repaymentUsdc);assert.equal(quote.estimate.stock,quote.stockAmountUsdc);
 assert.equal(quote.estimate.debtAfter,quote.position.debtUsdc-quote.repaymentUsdc);
 assert.equal(quote.estimate.walletAfter,quote.position.walletUsdc-quote.repaymentUsdc-quote.stockAmountUsdc);
 assert.ok(quote.estimate.walletAfter>=quote.position.reserveUsdc);
 // LOCAL EVM snapshot only: empty the desk, verify an honest partial preview, then restore it.
 const inventorySnapshot=await network.provider.send('evm_snapshot');
 await usdc.mint(owner.address,100000000n);await usdc.approve(await desk.getAddress(),100000000n);await desk.buy(100000000n,owner.address);
 assert.equal(await stock.balanceOf(await desk.getAddress()),0n);
 const unavailableResponse=await fetch(api+'/api/treasury/quote');assert.equal(unavailableResponse.status,200);const unavailable=await unavailableResponse.json();
 assert.equal(unavailable.stock.eligible,false);assert.equal(unavailable.stockAmountUsdc,0);assert.equal(unavailable.estimate.stock,0);
 assert.equal(unavailable.repaymentUsdc,1.5);assert.equal(unavailable.estimate.pendingDebt,0);assert.equal(unavailable.estimate.pendingStock,1);
 assert.equal(unavailable.estimate.walletAfter,unavailable.position.walletUsdc-unavailable.repaymentUsdc);
 assert.ok(unavailable.estimate.walletAfter>=unavailable.position.reserveUsdc);
 await network.provider.send('evm_revert',[inventorySnapshot]);
 const allocation=await allocate();assert.equal(allocation.status,200,await allocation.text());
 assert.ok(await hub.debtWithInterest(agent.address)<debtBefore);
 assert.equal(await stock.balanceOf(agent.address),1000000n);
 assert.equal(await usdc.balanceOf(agent.address),12500000n);
 const state=JSON.parse(await fs.readFile(env.AGENT_STORE_PATH,'utf8'));
 assert.equal(state.state.reserveUsdc,2.5);assert.equal(state.state.pendingStockUsdc,0);assert.equal(state.state.pendingDebtRepaymentUsdc,0);
 await stop();await start();
 const replay=await fetch(api+'/api/brief',{method:'POST',headers:{'x-payment':header}});assert.equal(replay.status,200);assert.equal(settlements,1);
 const again=await allocate();assert.equal(again.status,200);assert.deepEqual((await again.json()).executions,[]);
 assert.equal(await usdc.balanceOf(agent.address),12500000n);
 assert.equal(JSON.parse(await fs.readFile(env.AGENT_STORE_PATH,'utf8')).state.revenueTotalUsdc,5);
 console.log('PASS LOCAL ONLY: signed mock settlement, real EVM receipts, repayment, stock acquisition, reserve accounting, restart persistence and idempotency. Not live Circle/x402 proof.');
 } finally {if(child){child.kill();await new Promise(r=>child.once('exit',r));}for(const s of servers)await new Promise(r=>s.close(r));await fs.rm(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});

