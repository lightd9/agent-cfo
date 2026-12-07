const assert = require('node:assert/strict');
const { ethers, network } = require('./lib/local-evm.cjs');
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const USDC = 10n ** 6n;
const SHARE = 10n ** 8n;
const USDC_ADDRESS = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';

// Optional public READ-ONLY regression. eth_call executes creation code without
// deploying or broadcasting, so this checks the actual native B20
// against the complete vault constructor rather than pretending an ERC20 mock
// reproduces a custom network precompile.
async function nativeConstructorProbe() {
  const deployment = JSON.parse(await fs.readFile(path.join(__dirname, '../deployments/sepolia-current.json'), 'utf8'));
  const rpc = process.env.CFO_NATIVE_B20_RPC || 'https://sepolia.base.org';
  let sequence = 0;
  async function read(method, params) {
    const response = await fetch(rpc, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++sequence, method, params }), signal: AbortSignal.timeout(15000),
    });
    assert.ok(response.ok, `Read-only native probe HTTP ${response.status}`);
    const body = await response.json();
    if (body.error) throw new Error(`Read-only native probe ${method}: ${body.error.message}`);
    return body.result;
  }
  assert.equal(BigInt(await read('eth_chainId', [])), 84532n);
  const nativeCode = await read('eth_getCode', [deployment.stock, 'latest']);
  // The current Base Sepolia RPC returns the native marker 0xef; some native
  // endpoints expose empty code. Neither is ordinary deployed ERC20 runtime.
  assert.ok(nativeCode === '0x' || nativeCode === '0xef', `unexpected native token code marker ${nativeCode}`);
  const metadata = new ethers.Interface(['function decimals() view returns(uint8)', 'function approve(address,uint256) returns(bool)']);
  const decimals = await read('eth_call', [{ to: deployment.stock, data: metadata.encodeFunctionData('decimals') }, 'latest']);
  assert.equal(metadata.decodeFunctionResult('decimals', decimals)[0], 8n);
  const operator = '0x1111111111111111111111111111111111111111';
  const approved = await read('eth_call', [{ from: deployment.owner, to: deployment.stock, data: metadata.encodeFunctionData('approve', [operator, 0]) }, 'latest']);
  assert.equal(metadata.decodeFunctionResult('approve', approved)[0], true, 'native approve returns the bool required by SafeERC20');
  const factory = await ethers.getContractFactory('AgentTreasuryVault');
  const creation = await factory.getDeployTransaction(operator, deployment.contracts.TestLendingHub.address, deployment.contracts.TestStockDesk.address);
  const result = await read('eth_call', [{ from: deployment.owner, data: creation.data, gas: '0x989680' }, 'latest']);
  assert.ok(result.length > 1000, 'full creation eth_call returns vault runtime for the actual native stock');
  console.log(`PASS READ ONLY: actual native B20 reports code marker ${nativeCode}, callable 8-decimal metadata and bool approval; full vault constructor eth_call succeeds. Nothing was deployed or broadcast.`);
}

async function main() {
  if (process.env.CFO_NATIVE_B20_PROBE === 'true') {
    await nativeConstructorProbe();
    if (process.env.CFO_NATIVE_B20_PROBE_ONLY === 'true') return;
  }
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'cfo-vault-evm-'));
  const servers = [];
  let child;
  const observations = [];
  function check(condition, detail) { if (!condition) observations.push(detail); }
  try {
    await network.provider.send('anvil_reset');
    const [owner, payer, recoveryOperator] = await ethers.getSigners();
    const operator = ethers.Wallet.createRandom().connect(ethers.provider);
    await network.provider.send('anvil_setBalance', [operator.address, '0x56BC75E2D63100000']);
    // Deterministic Monday; the child clock starts at the same chain instant.
    const nextMonday = new Date((await ethers.provider.getBlock('latest')).timestamp * 1000);
    nextMonday.setUTCDate(nextMonday.getUTCDate() + ((8 - nextMonday.getUTCDay()) % 7 || 7));
    nextMonday.setUTCHours(12, 0, 0, 0);
    await network.provider.send('evm_setNextBlockTimestamp', [Math.floor(nextMonday.getTime() / 1000)]);
    const stock = await (await ethers.getContractFactory('MockAsset')).deploy(8);
    const template = await (await ethers.getContractFactory('LocalPaymentAsset')).deploy();
    await network.provider.send('anvil_setCode', [USDC_ADDRESS, await ethers.provider.getCode(template.target)]);
    const usdc = (await ethers.getContractFactory('LocalPaymentAsset')).attach(USDC_ADDRESS);
    const feed = await (await ethers.getContractFactory('MirroredNavFeed')).deploy(owner.address);
    await feed.update(100n * 10n ** 8n, (await ethers.provider.getBlock('latest')).timestamp);
    const hub = await (await ethers.getContractFactory('TestLendingHub')).deploy(stock.target, USDC_ADDRESS, feed.target);
    const desk = await (await ethers.getContractFactory('TestStockDesk')).deploy(stock.target, USDC_ADDRESS, feed.target);
    const vault = await (await ethers.getContractFactory('AgentTreasuryVault')).deploy(operator.address, hub.target, desk.target);
    assert.notEqual(owner.address.toLowerCase(), operator.address.toLowerCase());
    await stock.mint(vault.target, 2n * SHARE);
    await stock.mint(desk.target, 10n * SHARE);
    await usdc.mint(owner.address, 1000n * USDC);
    await usdc.approve(hub.target, 1000n * USDC);
    await hub.fundLiquidity(1000n * USDC);
    await usdc.mint(vault.target, 20n * USDC);
    await usdc.mint(payer.address, 10n * USDC);
    await vault.setMandate(2000, 30n * USDC, 20n * USDC, 5n * USDC, 10n * USDC);
    await vault.setStockBudget(USDC); // Finite owner permission for one $1 buy.

    async function serve(handler) {
      const server = createServer(handler); servers.push(server);
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
      return `http://127.0.0.1:${server.address().port}`;
    }
    let raceRepayment = false;
    let externalRepaid = 0n;
    const repaySelector = vault.interface.getFunction('repay').selector;
    const rpc = await serve(async (req, res) => {
      let body = ''; for await (const chunk of req) body += chunk;
      const query = JSON.parse(body);
      try {
        if (query.method === 'eth_sendRawTransaction' && raceRepayment) {
          const signed = ethers.Transaction.from(query.params[0]);
          if (signed.to?.toLowerCase() === vault.target.toLowerCase() && signed.data.startsWith(repaySelector)) {
            raceRepayment = false;
            // Authorized external debt reduction after API preparation. A helper
            // avoids consuming the original operator's already-signed nonce.
            await vault.setOperator(recoveryOperator.address);
            const debt = await hub.debtWithInterest(vault.target);
            externalRepaid = debt - USDC;
            await vault.connect(recoveryOperator).repay(externalRepaid);
            await vault.setOperator(operator.address);
          }
        }
        const result = await network.provider.request({ method: query.method, params: query.params || [] });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: query.id, result }));
      } catch (error) { res.end(JSON.stringify({ jsonrpc: '2.0', id: query.id, error: { code: -32000, message: error.message } })); }
    });
    let settlements = 0;
    const settledHashes = [];
    const facilitator = await serve(async (req, res) => {
      try {
        let body = ''; for await (const chunk of req) body += chunk;
        const payment = JSON.parse(body).paymentPayload;
        const authorization = payment.payload.authorization;
        assert.equal(ethers.verifyMessage(JSON.stringify(authorization), payment.payload.signature), payer.address);
        assert.equal(authorization.to.toLowerCase(), vault.target.toLowerCase());
        assert.equal(authorization.value, '5000000');
        let result = { isValid: true, payer: payer.address };
        if (req.url === '/settle') {
          const transaction = await usdc.connect(payer).settle(authorization.to, authorization.value, authorization.nonce);
          await transaction.wait(); settlements++; settledHashes.push(transaction.hash);
          result = { success: true, transaction: transaction.hash };
        }
        res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(result));
      } catch (error) { res.statusCode = 400; res.end(JSON.stringify({ error: error.message })); }
    });
    // Reserve an available API port, avoiding collisions with the other rehearsal.
    const portProbe = createServer();
    await new Promise(resolve => portProbe.listen(0, '127.0.0.1', resolve));
    const apiPort = portProbe.address().port;
    await new Promise(resolve => portProbe.close(resolve));
    const api = `http://127.0.0.1:${apiPort}`;
    const storePath = path.join(directory, 'accounting.sqlite');
    const clockPath = path.join(directory, 'fixture-clock.cjs');
    const environment = {
      ...process.env, MODE: 'testnet', NODE_ENV: 'production', AGENT_PORT: String(apiPort), AGENT_BIND_HOST: '127.0.0.1',
      AGENT_STORE_PATH: storePath, AGENT_STORE_DRIVER: 'sqlite', ALLOW_LEGACY_TESTNET_EXECUTION: 'false',
      AGENT_AUTONOMY_ENABLED: 'false', AGENT_AUTONOMY_SUPPLY_STOCK: 'false',
      AGENT_PRIVATE_KEY: operator.privateKey, AGENT_API_TOKEN: 'vault-local-operator',
      AGENT_TREASURY_VAULT_ADDRESS: vault.target, T_NVDAC_ADDRESS: stock.target,
      TEST_LENDING_HUB_ADDRESS: hub.target, TEST_STOCK_DESK_ADDRESS: desk.target, MIRRORED_NAV_FEED_ADDRESS: feed.target,
      X402_PAY_TO_ADDRESS: vault.target, BASE_SEPOLIA_RPC_URL: rpc, X402_FACILITATOR_URL: facilitator,
    };
    function persisted() {
      const db = new DatabaseSync(storePath);
      try { return JSON.parse(db.prepare('SELECT payload FROM accounting_state WHERE id=1').get().payload); }
      finally { db.close(); }
    }
    async function start() {
      const base = (await ethers.provider.getBlock('latest')).timestamp * 1000;
      await fs.writeFile(clockPath, `
const RealDate=Date, began=RealDate.now(), base=${base};
global.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[base+RealDate.now()-began]));}static now(){return base+RealDate.now()-began;}};
const originalFetch=global.fetch;
global.fetch=(input,options)=>String(input).startsWith('https://api.coinbase.com/v1/tokenized-stocks')?Promise.resolve(new Response(JSON.stringify({tokens:[{symbol:'NVDAc',nav_price:100,nav_price_updated_at:new Date().toISOString(),multiplier:1}]}),{status:200,headers:{'content-type':'application/json'}})):originalFetch(input,options);
`);
      child = spawn(process.execPath, ['--require', clockPath, '--import', 'tsx', 'apps/agent/src/server.ts'], { env: environment, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
      let diagnostic = '';
      child.stdout.on('data', data => diagnostic += data); child.stderr.on('data', data => diagnostic += data);
      for (let attempt = 0; attempt < 300; attempt++) {
        try { if ((await fetch(api + '/api/health', { signal: AbortSignal.timeout(1000) })).ok) return; } catch {}
        if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Vault API startup failed: ${diagnostic}`);
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      throw new Error(`Vault API startup timed out: ${diagnostic}`);
    }
    async function stop() {
      const running = child; child = undefined;
      if (running && running.exitCode === null && running.signalCode === null) { const ended = once(running, 'exit'); running.kill(); await ended; }
    }
    async function get(route) {
      const response = await fetch(api + route, { signal: AbortSignal.timeout(15000) });
      const body = await response.json(); assert.equal(response.status, 200, JSON.stringify(body)); return body;
    }
    async function post(route, body = {}, extraHeaders = {}) {
      const response = await fetch(api + route, { method: 'POST', headers: { 'content-type': 'application/json', 'x-agent-token': 'vault-local-operator', ...extraHeaders }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000) });
      return { status: response.status, body: await response.json() };
    }
    async function signedPayment() {
      const authorization = { from: payer.address, to: vault.target, value: '5000000', validAfter: '0', validBefore: String((await ethers.provider.getBlock('latest')).timestamp + 3600), nonce: ethers.hexlify(ethers.randomBytes(32)) };
      return Buffer.from(JSON.stringify({ x402Version: 2, scheme: 'exact', network: 'eip155:84532', payload: { authorization, signature: await payer.signMessage(JSON.stringify(authorization)) } })).toString('base64');
    }
    async function allocate() { const quote = await get('/api/treasury/quote'); return post('/api/treasury/allocate', { quoteId: quote.quoteId }); }
    async function hubRepayment(hash) {
      const receipt = await ethers.provider.getTransactionReceipt(hash);
      const events = receipt.logs.filter(log => log.address.toLowerCase() === hub.target.toLowerCase()).map(log => { try { return hub.interface.parseLog(log); } catch { return null; } }).filter(event => event?.name === 'Repaid' && event.args.user.toLowerCase() === vault.target.toLowerCase());
      assert.equal(events.length, 1); return events[0].args.amount;
    }

    await start();
    const health = await get('/api/health');
    assert.equal(health.mandateEnforced, true); assert.equal(health.executionReady, true);
    assert.equal(health.accountingStore, 'sqlite'); assert.equal(health.accounting.transactional, true); assert.equal(health.accountingHealthy, true);
    assert.equal(health.operatorWallet.toLowerCase(), operator.address.toLowerCase());
    assert.equal(health.agentWallet.toLowerCase(), vault.target.toLowerCase());
    const supplied = await post('/api/treasury/supply', { stockRaw: (2n * SHARE).toString() });
    assert.equal(supplied.status, 200, JSON.stringify(supplied.body));
    assert.equal((await hub.positions(vault.target))[0], 2n * SHARE);
    assert.equal((await hub.positions(operator.address))[0], 0n);
    assert.equal(await stock.allowance(vault.target, hub.target), 0n);
    const strictPosition = await get('/api/position');
    check(strictPosition.borrowCapacityUsdc === 30, `stricter owner credit cap must show $30 capacity; got ${strictPosition.borrowCapacityUsdc}`);
    const excessive = await post('/api/borrow', { amountUsdc: 31 });
    assert.notEqual(excessive.status, 200); assert.equal(await hub.debtWithInterest(vault.target), 0n);
    await vault.setBorrowPaused(true);
    const pausedPosition = await get('/api/position');
    check(pausedPosition.borrowCapacityUsdc === 0, 'owner pause must show zero borrow capacity');
    const pausedBorrow = await post('/api/borrow', { amountUsdc: 1 });
    assert.notEqual(pausedBorrow.status, 200); assert.equal(await hub.debtWithInterest(vault.target), 0n);
    const forbiddenResume = await post('/api/borrowing/resume');
    check(forbiddenResume.status === 409, `application resume must respect the owner pause; got ${forbiddenResume.status}`);
    assert.equal(await vault.borrowPaused(), true);
    await vault.setBorrowPaused(false);
    const borrowed = await post('/api/borrow', { amountUsdc: 10 });
    assert.equal(borrowed.status, 200, JSON.stringify(borrowed.body));
    assert.equal(await usdc.balanceOf(vault.target), 30n * USDC); assert.equal(await usdc.balanceOf(operator.address), 0n);

    const payment = await signedPayment();
    const paid = await post('/api/brief', {}, { 'x-payment': payment });
    assert.equal(paid.status, 200, JSON.stringify(paid.body)); assert.equal(settlements, 1);
    assert.equal(persisted().state.revenueTotalUsdc, 5);
    assert.equal(await usdc.balanceOf(vault.target), 35n * USDC);
    assert.equal(paid.body.payment.txHash, settledHashes[0]);
    const quote = await get('/api/treasury/quote');
    assert.equal(quote.repaymentUsdc, 1.5); assert.equal(quote.stockAmountUsdc, 1); assert.equal(quote.stock.eligible, true);
    const allocated = await post('/api/treasury/allocate', { quoteId: quote.quoteId });
    assert.equal(allocated.status, 200, JSON.stringify(allocated.body));
    assert.equal(allocated.body.executions.length, 2);
    const firstRepay = allocated.body.executions.find(execution => execution.kind === 'debt repayment');
    assert.equal(await hubRepayment(firstRepay.txHash), 1_500_000n);
    assert.equal(await stock.balanceOf(vault.target), 1_000_000n); assert.equal(await stock.balanceOf(operator.address), 0n);
    assert.equal(await vault.stockBudgetUsdc(), 0n); assert.equal(await usdc.allowance(vault.target, desk.target), 0n);
    const acquiredSupply = await post('/api/treasury/supply', { stockRaw: '1000000' });
    assert.equal(acquiredSupply.status, 200, JSON.stringify(acquiredSupply.body));
    assert.equal((await hub.positions(vault.target))[0], 201_000_000n);
    assert.equal(await stock.balanceOf(vault.target), 0n);
    assert.equal(persisted().pendingExecution, null);
    await stop(); await start();
    const replay = await post('/api/brief', {}, { 'x-payment': payment });
    assert.equal(replay.status, 200, JSON.stringify(replay.body)); assert.equal(settlements, 1);
    assert.equal(replay.body.recoveryToken, paid.body.recoveryToken);
    assert.equal(persisted().state.revenueTotalUsdc, 5);
    const nothingPending = await allocate();
    assert.equal(nothingPending.status, 200, JSON.stringify(nothingPending.body)); assert.deepEqual(nothingPending.body.executions, []);

    const secondPaid = await post('/api/brief', {}, { 'x-payment': await signedPayment() });
    assert.equal(secondPaid.status, 200, JSON.stringify(secondPaid.body)); assert.equal(settlements, 2);
    const budgetEmptyQuote = await get('/api/treasury/quote');
    check(budgetEmptyQuote.stock.eligible === false && budgetEmptyQuote.stockAmountUsdc === 0, 'stock preview must exclude the exhausted finite owner budget');
    const repaymentOnly = await post('/api/treasury/allocate', { quoteId: budgetEmptyQuote.quoteId });
    check(repaymentOnly.status === 200, `exhausted stock budget should leave a successful repayment-only allocation; got ${repaymentOnly.status}`);
    assert.equal(persisted().state.pendingStockUsdc, 1);
    await vault.setStockBudget(USDC);
    const authorizedBuy = await allocate();
    assert.equal(authorizedBuy.status, 200, JSON.stringify(authorizedBuy.body));
    assert.equal(await vault.stockBudgetUsdc(), 0n);
    assert.equal(persisted().state.pendingStockUsdc, 0);
    assert.equal(await usdc.balanceOf(operator.address), 0n);
    await assert.rejects(vault.connect(operator).setStockBudget(USDC), /only owner/);
    await assert.rejects(vault.connect(operator).withdrawToken(USDC_ADDRESS, USDC, operator.address), /only owner/);
    await assert.rejects(vault.connect(operator).withdrawCollateral(SHARE, operator.address), /only owner/);

    // Owner-paused borrowing still permits risk-reducing repayment. Introduce
    // a debt reduction after preparation to force the hub's actual-amount cap.
    await vault.setBorrowPaused(true);
    const repaidBefore = persisted().state.repaidTotalUsdc;
    raceRepayment = true;
    const capped = await post('/api/repay', { amountUsdc: 999 });
    assert.equal(capped.status, 200, JSON.stringify(capped.body)); assert.equal(raceRepayment, false);
    const actualRepaid = await hubRepayment(capped.body.txHash);
    assert.ok(externalRepaid > 0n); assert.equal(actualRepaid, USDC);
    assert.equal(await hub.debtWithInterest(vault.target), 0n);
    const snapshot = persisted();
    const entry = snapshot.ledger.find(row => row.txHash === capped.body.txHash);
    check(Math.round(entry.amountUsdc * 1e6) === Number(actualRepaid), `repayment ledger must equal actual receipt $1, not requested $${entry.amountUsdc}`);
    check(Math.round((snapshot.state.repaidTotalUsdc - repaidBefore) * 1e6) === Number(actualRepaid), 'lifetime repayment total must credit the capped onchain event amount');
    assert.equal(snapshot.state.revenueTotalUsdc, 10); assert.equal(snapshot.pendingExecution, null);
    assert.equal(await usdc.allowance(vault.target, hub.target), 0n);
    assert.ok(await usdc.balanceOf(vault.target) >= 20n * USDC);
    assert.equal(await vault.borrowPaused(), true);
    await stop();
    if (observations.length) throw new Error('Vault API integration findings:\n- ' + observations.join('\n- '));
    console.log('PASS LOCAL ONLY: independent owner/operator, stricter mandate and owner pause, SQLite restart, two signed $5 mock settlements with real Transfer/AuthorizationUsed receipts, replay protection, finite stock budget, repayment/buy/supply loop, zero residual approvals, and actual capped repayment accounting. This is not live Circle/x402 or native-B20 execution proof.');
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) { const ended = once(child, 'exit'); child.kill(); await ended; }
    for (const server of servers) await new Promise(resolve => server.close(resolve));
    await fs.rm(directory, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
