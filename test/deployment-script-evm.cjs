// Isolated test of the actual deployment/provisioning CLI implementation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createServer } = require('node:http');
const { ethers, network } = require('./lib/local-evm.cjs');
const dotenv = require('dotenv');
const { main } = require('../scripts/deploy-treasury.cjs');
const { prepareTreasury, readOwner, writePrivate, applyPreparedRuntime, USDC } = require('../scripts/lib/treasury-setup.cjs');

async function run() {
  const root = process.cwd();
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cfo-provision-evm-'));
  const servers = [];
  try {
    await network.provider.send('anvil_reset');
    const owner = ethers.Wallet.fromPhrase('test test test test test test test test test test test junk');
    const stock = await (await ethers.getContractFactory('MockAsset')).deploy(8);
    const template = await (await ethers.getContractFactory('LocalPaymentAsset')).deploy();
    await network.provider.send('anvil_setCode', [USDC, await ethers.provider.getCode(template.target)]);
    const usdc = (await ethers.getContractFactory('LocalPaymentAsset')).attach(USDC);
    await stock.mint(owner.address, 650_000_000n);
    await usdc.mint(owner.address, 98_500_000n);
    const sourceTimestamp = (await ethers.provider.getBlock('latest')).timestamp;
    async function serve(dispatch) {
      const server = createServer(async (req, res) => {
        let body = ''; for await (const chunk of req) body += chunk;
        async function response(query) {
          try { return { jsonrpc: '2.0', id: query.id, result: await dispatch(query) }; }
          catch (error) { return { jsonrpc: '2.0', id: query.id, error: { code: -32000, message: error.message } }; }
        }
        const query = JSON.parse(body);
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(Array.isArray(query) ? await Promise.all(query.map(response)) : await response(query)));
      });
      servers.push(server); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
      return `http://127.0.0.1:${server.address().port}`;
    }
    const rpc = await serve(query => network.provider.request({ method: query.method, params: query.params ?? [] }));
    const source = await serve(async query => {
      if (query.method === 'eth_chainId') return '0x2105';
      if (query.method === 'eth_call') return ethers.AbiCoder.defaultAbiCoder().encode(['uint80', 'int256', 'uint256', 'uint256', 'uint80'], [1, 100n * 10n ** 8n, sourceTimestamp, sourceTimestamp, 1]);
      throw new Error(`Unexpected read-only source request: ${query.method}`);
    });
    fs.symlinkSync(path.join(root, 'artifacts'), path.join(directory, 'artifacts'), process.platform === 'win32' ? 'junction' : 'dir');
    fs.writeFileSync(path.join(directory, '.env'), `AGENT_PRIVATE_KEY=${owner.privateKey}\nUSER_WALLET_ADDRESS=${owner.address}\nT_NVDAC_ADDRESS=${stock.target}\nBASE_SEPOLIA_RPC_URL=${rpc}\nBASE_MAINNET_RPC_URL=${source}\n`);
    const original = fs.readFileSync(path.join(directory, '.env'), 'utf8');
    const prepared = prepareTreasury(directory);
    const ownerConfiguration = readOwner(prepared.files.owner);
    assert.equal(ownerConfiguration.provision.stockBudgetUsdc, '20');
    process.chdir(directory);
    const options = { ownerFile: prepared.files.owner, runtimeFile: prepared.files.runtime, journalFile: path.join(directory, '.private', 'deployment-journal.json'), apply: false };
    const nonceBefore = await ethers.provider.getTransactionCount(owner.address);
    await main(options);
    assert.equal(await ethers.provider.getTransactionCount(owner.address), nonceBefore, 'default plan sends no transactions');
    assert.equal(fs.existsSync(options.journalFile), false, 'default plan does not create signed intents');
    await main({ ...options, apply: true });
    const runtime = dotenv.parse(fs.readFileSync(prepared.files.runtime));
    assert.equal(fs.readFileSync(path.join(directory, '.env'), 'utf8'), original, 'deploy preserves original env');
    assert.equal(runtime.X402_PAY_TO_ADDRESS, runtime.AGENT_TREASURY_VAULT_ADDRESS);
    assert.ok(runtime.AGENT_STORE_PATH.includes(runtime.AGENT_TREASURY_VAULT_ADDRESS.toLowerCase()));
    assert.equal(fs.existsSync(runtime.AGENT_STORE_PATH), false, 'no setup funds recorded as revenue');
    const vault = await ethers.getContractAt('AgentTreasuryVault', runtime.AGENT_TREASURY_VAULT_ADDRESS);
    assert.equal(await vault.owner(), owner.address);
    assert.equal(await vault.operator(), prepared.operatorAddress);
    assert.equal(await vault.stockBudgetUsdc(), 20_000_000n);
    assert.equal(await usdc.balanceOf(vault.target), 20_000_000n);
    assert.equal(await usdc.balanceOf(runtime.TEST_LENDING_HUB_ADDRESS), 40_000_000n);
    assert.equal(await stock.balanceOf(vault.target), 100_000_000n);
    assert.equal(await stock.balanceOf(runtime.TEST_STOCK_DESK_ADDRESS), 100_000_000n);
    assert.equal(await stock.balanceOf(owner.address), 450_000_000n);
    assert.equal(await usdc.balanceOf(owner.address), 38_500_000n);
    assert.equal(await ethers.provider.getBalance(prepared.operatorAddress), ethers.parseEther('0.0002'));
    const nonceAfter = await ethers.provider.getTransactionCount(owner.address);
    const operator = new ethers.Wallet(runtime.AGENT_PRIVATE_KEY, ethers.provider);
    await vault.connect(operator).supply(100_000_000n);
    // A legitimate owner mandate update/withdrawal after setup must not cause
    // a rerun to reset the budget or attempt to duplicate the setup deposits.
    await vault.connect(owner.connect(ethers.provider)).setStockBudget(7_000_000n);
    await vault.connect(owner.connect(ethers.provider)).withdrawToken(USDC, 1_000_000n, owner.address);
    const nonceAfterOwnerActions = await ethers.provider.getTransactionCount(owner.address);
    await main({ ...options, apply: true });
    assert.ok(nonceAfterOwnerActions > nonceAfter);
    assert.equal(await ethers.provider.getTransactionCount(owner.address), nonceAfterOwnerActions, 'restart does not double-deploy or double-fund after legitimate use');
    assert.equal(await vault.stockBudgetUsdc(), 7_000_000n);
    assert.equal(await stock.balanceOf(vault.target), 0n);
    assert.equal(await usdc.balanceOf(vault.target), 19_000_000n);
    const journal = JSON.parse(fs.readFileSync(options.journalFile));
    const manifest = JSON.parse(fs.readFileSync(journal.manifest));
    assert.equal(manifest.status, 'provisioned');
    assert.equal(manifest.independentBuyerProof, 'pending');
    assert.equal(manifest.setupCapitalIsRevenue, false);
    assert.ok(!JSON.stringify(manifest).includes('signedTransaction'));
    applyPreparedRuntime(directory);
    const applied = fs.readFileSync(path.join(directory, '.env'), 'utf8');
    assert.equal(applied.includes(owner.privateKey.slice(2)), false);
    console.log('PASS: actual deployment script read-only plan, four custody contracts, exact setup funding, public manifest, idempotent restart, private owner/runtime separation. All transactions were local fixtures.');
  } finally {
    process.chdir(root);
    await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
    // Remove the junction separately so no recursive operation can traverse it.
    if (fs.existsSync(path.join(directory, 'artifacts'))) fs.rmdirSync(path.join(directory, 'artifacts'));
    fs.rmSync(directory, { recursive: true, force: true });
  }
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
