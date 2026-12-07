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

// Uses a real child API, SQLite journal, locally signed transactions and EVM
// receipts. The local RPC proxy can lose requests/responses at exact boundaries.
// It never contacts or writes to a public network.
async function main() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'cfo-crash-evm-'));
  const servers = [];
  const heldResponses = [];
  let child;
  let fault = null;
  let observedFault = null;
  const broadcasts = [];
  const storePath = path.join(directory, 'accounting.sqlite');
  function persisted() {
    const db = new DatabaseSync(storePath);
    try { return JSON.parse(db.prepare('SELECT payload FROM accounting_state WHERE id=1').get().payload); }
    finally { db.close(); }
  }
  async function until(predicate, detail) {
    for (let attempt = 0; attempt < 600; attempt++) {
      if (await predicate()) return;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Timed out waiting for ' + detail);
  }
  async function serve(handler) {
    const server = createServer(handler); servers.push(server);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${server.address().port}`;
  }
  try {
    await network.provider.send('anvil_reset');
    const [owner, recoveryOperator] = await ethers.getSigners();
    const operator = ethers.Wallet.createRandom().connect(ethers.provider);
    await network.provider.send('anvil_setBalance', [operator.address, '0x56BC75E2D63100000']);
    const monday = new Date((await ethers.provider.getBlock('latest')).timestamp * 1000);
    monday.setUTCDate(monday.getUTCDate() + ((8 - monday.getUTCDay()) % 7 || 7));
    monday.setUTCHours(12, 0, 0, 0);
    await network.provider.send('evm_setNextBlockTimestamp', [Math.floor(monday.getTime() / 1000)]);
    const stock = await (await ethers.getContractFactory('MockAsset')).deploy(8);
    const template = await (await ethers.getContractFactory('LocalPaymentAsset')).deploy();
    await network.provider.send('anvil_setCode', [USDC_ADDRESS, await ethers.provider.getCode(template.target)]);
    const usdc = (await ethers.getContractFactory('LocalPaymentAsset')).attach(USDC_ADDRESS);
    const feed = await (await ethers.getContractFactory('MirroredNavFeed')).deploy(owner.address);
    await feed.update(100n * 10n ** 8n, (await ethers.provider.getBlock('latest')).timestamp);
    const hub = await (await ethers.getContractFactory('TestLendingHub')).deploy(stock.target, USDC_ADDRESS, feed.target);
    const desk = await (await ethers.getContractFactory('TestStockDesk')).deploy(stock.target, USDC_ADDRESS, feed.target);
    const vault = await (await ethers.getContractFactory('AgentTreasuryVault')).deploy(operator.address, hub.target, desk.target);
    await stock.mint(vault.target, 2n * SHARE);
    await usdc.mint(owner.address, 1000n * USDC);
    await usdc.approve(hub.target, 1000n * USDC);
    await hub.fundLiquidity(1000n * USDC);
    await usdc.mint(vault.target, 20n * USDC);
    await vault.connect(operator).supply(2n * SHARE);
    await vault.connect(operator).borrow(10n * USDC);
    const repaySelector = vault.interface.getFunction('repay').selector;
    const rpc = await serve(async (req, res) => {
      let content = ''; for await (const chunk of req) content += chunk;
      const query = JSON.parse(content);
      res.setHeader('content-type', 'application/json');
      try {
        const call = query.params?.[0];
        const isRepaySimulation = query.method === 'eth_call' && call?.to?.toLowerCase() === vault.target.toLowerCase() && call?.data?.startsWith(repaySelector);
        if (isRepaySimulation && ['hold-simulation', 'revert-simulation'].includes(fault)) {
          const pending = persisted().pendingExecution;
          assert.equal(pending?.phase, 'preparing'); assert.equal(pending.txHash, null);
          assert.equal(pending.serializedTransaction, undefined);
          const currentFault = fault; fault = null;
          if (currentFault === 'hold-simulation') {
            heldResponses.push(res); observedFault = currentFault; return;
          }
          // A real owner balance change after the API snapshot makes eth_call
          // revert before signing, rather than faking a transport error.
          await vault.withdrawToken(USDC_ADDRESS, await usdc.balanceOf(vault.target), owner.address);
          observedFault = currentFault;
        }
        if (query.method === 'eth_sendRawTransaction') {
          const serialized = query.params[0];
          const hash = ethers.keccak256(serialized);
          const pending = persisted().pendingExecution;
          assert.equal(pending?.phase, 'prepared'); assert.equal(pending.txHash, hash);
          assert.ok(pending.serializedTransaction === serialized, 'exact signed bytes must be durable before RPC submission');
          const record = { hash, serialized, forwarded: false }; broadcasts.push(record);
          if (fault === 'drop-unmined') {
            fault = null; heldResponses.push(res); observedFault = 'drop-unmined'; return;
          }
          if (fault === 'mine-hold-response') {
            fault = null;
            const result = await network.provider.request({ method: query.method, params: query.params });
            assert.equal(result, hash); record.forwarded = true;
            assert.equal((await ethers.provider.getTransactionReceipt(hash)).status, 1);
            heldResponses.push(res); observedFault = 'mine-hold-response'; return;
          }
          record.forwarded = true;
        }
        const result = await network.provider.request({ method: query.method, params: query.params || [] });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: query.id, result }));
      } catch (error) { res.end(JSON.stringify({ jsonrpc: '2.0', id: query.id, error: { code: -32000, message: error.message } })); }
    });
    const portProbe = createServer();
    await new Promise(resolve => portProbe.listen(0, '127.0.0.1', resolve));
    const apiPort = portProbe.address().port;
    await new Promise(resolve => portProbe.close(resolve));
    const api = `http://127.0.0.1:${apiPort}`;
    const clockPath = path.join(directory, 'fixture-clock.cjs');
    const token = 'crash-local-operator';
    const environment = {
      ...process.env, MODE: 'testnet', NODE_ENV: 'production', AGENT_PORT: String(apiPort), AGENT_BIND_HOST: '127.0.0.1',
      AGENT_STORE_PATH: storePath, AGENT_STORE_DRIVER: 'sqlite', ALLOW_LEGACY_TESTNET_EXECUTION: 'false',
      AGENT_AUTONOMY_ENABLED: 'false', AGENT_AUTONOMY_SUPPLY_STOCK: 'false', AGENT_API_TOKEN: token,
      AGENT_PRIVATE_KEY: operator.privateKey, AGENT_TREASURY_VAULT_ADDRESS: vault.target, T_NVDAC_ADDRESS: stock.target,
      TEST_LENDING_HUB_ADDRESS: hub.target, TEST_STOCK_DESK_ADDRESS: desk.target, MIRRORED_NAV_FEED_ADDRESS: feed.target,
      X402_PAY_TO_ADDRESS: vault.target, BASE_SEPOLIA_RPC_URL: rpc, X402_FACILITATOR_URL: rpc,
    };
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
      await until(async () => {
        if (child.exitCode !== null || child.signalCode !== null) throw new Error('Crash fixture API startup failed: ' + diagnostic);
        try { return (await fetch(api + '/api/health', { signal: AbortSignal.timeout(1000) })).ok; } catch { return false; }
      }, 'crash fixture API startup').catch(error => { throw new Error(error.message + '\n' + diagnostic); });
    }
    async function stop(crash = false) {
      const running = child; child = undefined;
      if (running && running.exitCode === null && running.signalCode === null) {
        const ended = once(running, 'exit'); running.kill(crash ? 'SIGKILL' : 'SIGTERM'); await ended;
      }
      for (const response of heldResponses.splice(0)) response.destroy();
    }
    async function get(route) {
      const response = await fetch(api + route, { signal: AbortSignal.timeout(15000) });
      const body = await response.json(); assert.equal(response.status, 200, JSON.stringify(body)); return body;
    }
    async function post(route, body = {}, authenticated = true) {
      const response = await fetch(api + route, { method: 'POST', headers: { 'content-type': 'application/json', ...(authenticated ? { 'x-agent-token': token } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000) });
      return { status: response.status, body: await response.json() };
    }
    function interruptRepayment(nextFault) {
      observedFault = null; fault = nextFault;
      // Observe rejection immediately when SIGKILL severs the active HTTP call.
      return post('/api/repay', { amountUsdc: 1 }).then(result => result, () => null);
    }
    async function assertPrivateJournal(hash, serialized) {
      for (const route of ['/api/health', '/api/position', '/api/ledger']) {
        const body = await get(route);
        const json = JSON.stringify(body);
        assert.ok(!json.includes(serialized), route + ' must never expose signed raw transaction bytes');
        assert.ok(!json.includes('serializedTransaction'), route + ' must return only the public journal summary');
        if (route !== '/api/ledger') assert.equal(body.pendingExecution?.txHash, hash);
      }
    }
    async function assertSingleCredit(hash, expectedTotal) {
      const snapshot = persisted();
      assert.equal(snapshot.pendingExecution, null);
      const matching = snapshot.ledger.filter(row => row.txHash === hash);
      assert.equal(matching.length, 1, 'original hash is credited exactly once');
      assert.equal(matching[0].type, 'repay'); assert.equal(matching[0].amountUsdc, 1);
      assert.equal(snapshot.state.repaidTotalUsdc, expectedTotal);
      const logs = (await ethers.provider.getTransactionReceipt(hash)).logs;
      const repaid = logs.filter(log => log.address.toLowerCase() === hub.target.toLowerCase())
        .map(log => { try { return hub.interface.parseLog(log); } catch { return null; } })
        .filter(log => log?.name === 'Repaid' && log.args.user.toLowerCase() === vault.target.toLowerCase());
      assert.equal(repaid.length, 1); assert.equal(repaid[0].args.amount, USDC);
    }

    await start();
    assert.equal((await get('/api/health')).mandateEnforced, true);
    const initialNonce = await ethers.provider.getTransactionCount(operator.address);
    const initialDebt = await hub.debtWithInterest(vault.target);

    // A known simulation revert clears its preparing lock in the same process.
    fault = 'revert-simulation'; observedFault = null;
    const reverted = await post('/api/repay', { amountUsdc: 1 });
    assert.equal(observedFault, 'revert-simulation'); assert.notEqual(reverted.status, 200);
    assert.equal(persisted().pendingExecution, null); assert.equal(broadcasts.length, 0);
    assert.equal(await ethers.provider.getTransactionCount(operator.address), initialNonce);
    assert.equal(await hub.debtWithInterest(vault.target), initialDebt);
    await usdc.mint(vault.target, 30n * USDC);

    // An actual crash before signing leaves an unambiguous preparing record,
    // which startup can release without an operator editing the store.
    const unsignedRequest = interruptRepayment('hold-simulation');
    await until(() => observedFault === 'hold-simulation', 'durable preparing execution');
    assert.equal(persisted().pendingExecution.phase, 'preparing');
    await stop(true); await unsignedRequest; await start();
    assert.equal(persisted().pendingExecution, null); assert.equal(broadcasts.length, 0);
    assert.equal(await ethers.provider.getTransactionCount(operator.address), initialNonce);

    // No node accepted this request. Startup must rebroadcast the SAME signed
    // bytes/hash/nonce, rather than constructing a second funds movement.
    const unsentRequest = interruptRepayment('drop-unmined');
    await until(() => observedFault === 'drop-unmined', 'lost transaction submission');
    const unsent = { ...persisted().pendingExecution };
    assert.equal(unsent.phase, 'prepared'); assert.ok(unsent.serializedTransaction);
    assert.equal(await ethers.provider.getTransactionReceipt(unsent.txHash), null);
    await assertPrivateJournal(unsent.txHash, unsent.serializedTransaction);
    await stop(true); await unsentRequest; await start();
    await assertSingleCredit(unsent.txHash, 1);
    assert.equal(broadcasts.length, 2); assert.equal(broadcasts[0].forwarded, false); assert.equal(broadcasts[1].forwarded, true);
    assert.ok(broadcasts[0].serialized === broadcasts[1].serialized, 'recovery rebroadcast must preserve original signed bytes');
    assert.equal(broadcasts[0].hash, broadcasts[1].hash);
    assert.equal(await ethers.provider.getTransactionCount(operator.address), initialNonce + 1);

    // The EVM mines, but the RPC response never arrives. Kill the API while its
    // durable journal still awaits confirmation/accounting, then revoke it.
    const minedRequest = interruptRepayment('mine-hold-response');
    await until(() => observedFault === 'mine-hold-response', 'mined transaction with lost RPC response');
    const mined = { ...persisted().pendingExecution };
    assert.equal(mined.phase, 'prepared'); assert.ok(mined.serializedTransaction);
    assert.equal((await ethers.provider.getTransactionReceipt(mined.txHash)).status, 1);
    assert.equal(persisted().state.repaidTotalUsdc, 1);
    assert.equal(persisted().ledger.filter(row => row.txHash === mined.txHash).length, 0);
    await assertPrivateJournal(mined.txHash, mined.serializedTransaction);
    await stop(true); await minedRequest;
    await vault.setOperator(recoveryOperator.address);
    const broadcastCount = broadcasts.length;
    const minedNonce = await ethers.provider.getTransactionCount(operator.address);
    await start();
    const revoked = await get('/api/health');
    assert.equal(revoked.mandateEnforced, false); assert.equal(revoked.executionReady, false);
    assert.equal(revoked.accountingHealthy, true);
    await assertSingleCredit(mined.txHash, 2);
    assert.equal(broadcasts.length, broadcastCount, 'a mined receipt is recovered without any rebroadcast');
    for (const route of ['/api/borrow', '/api/repay', '/api/treasury/supply', '/api/treasury/allocate', '/api/friday-derisk']) {
      const blocked = await post(route, { amountUsdc: 1, stockRaw: '1' });
      assert.equal(blocked.status, 503, route + ' must block new funds actions after operator rotation');
    }
    assert.equal((await post('/api/treasury/reconcile', {}, false)).status, 401);
    for (let repeat = 0; repeat < 2; repeat++) assert.equal((await post('/api/treasury/reconcile')).status, 200);
    await assertSingleCredit(mined.txHash, 2);
    await stop(); await start();
    await assertSingleCredit(unsent.txHash, 2); await assertSingleCredit(mined.txHash, 2);
    assert.equal(broadcasts.length, broadcastCount);
    assert.equal(await ethers.provider.getTransactionCount(operator.address), minedNonce);
    await stop();
    console.log('PASS LOCAL ONLY: real EVM pre-sign revert and crash recovery, durable signed journal before broadcast, identical-byte rebroadcast after request loss, mined-response-loss recovery after operator revocation, private raw bytes, exactly-once receipt accounting across restarts, and blocked fresh funds actions.');
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) { const ended = once(child, 'exit'); child.kill('SIGKILL'); await ended; }
    for (const response of heldResponses) response.destroy();
    for (const server of servers) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    await fs.rm(directory, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
