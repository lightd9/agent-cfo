// No dotenv load: the owner key exists only in a private file and local Wallet.
// A read-only plan is the default. --apply is the sole transaction entry point.
const fs = require('node:fs');
const path = require('node:path');
const { ethers } = require('ethers');
const dotenv = require('dotenv');
const { DEFAULT_OWNER_FILE, DEFAULT_RUNTIME_FILE, DEFAULT_JOURNAL_FILE, USDC, MAINNET_FEED, hash, walletFromKey, writePrivate, readOwner, acquireOwnerLease, renderEnvironment } = require('./lib/treasury-setup.cjs');

const TOKEN_ABI = ['function decimals() view returns(uint8)', 'function balanceOf(address) view returns(uint256)', 'function balanceOfUI(address) view returns(uint256)', 'function uiMultiplier() view returns(uint256)', 'function transfer(address,uint256) returns(bool)', 'function approve(address,uint256) returns(bool)', 'function allowance(address,address) view returns(uint256)'];
const FEED_ABI = ['function latestRoundData() view returns(uint80,int256,uint256,uint256,uint80)'];
const CONTRACTS = ['MirroredNavFeed', 'TestLendingHub', 'TestStockDesk', 'AgentTreasuryVault'];

function parseOptions(args) {
  const result = { apply: false, ownerFile: DEFAULT_OWNER_FILE, runtimeFile: DEFAULT_RUNTIME_FILE, journalFile: DEFAULT_JOURNAL_FILE };
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--apply') result.apply = true;
    else if (flag === '--owner-file' || flag === '--runtime-file' || flag === '--journal-file') {
      if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`Missing value for ${flag}.`);
      result[{ '--owner-file': 'ownerFile', '--runtime-file': 'runtimeFile', '--journal-file': 'journalFile' }[flag]] = args[++i];
    } else throw new Error('Unknown option; use --help.');
  }
  return result;
}

function provisioningAmounts(provision) {
  const units = (name, decimals) => {
    const value = provision?.[name];
    if (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value)) throw new Error(`Set explicit nonnegative provision.${name} in the private owner file.`);
    return ethers.parseUnits(value, decimals);
  };
  const amounts = { vaultUsdc: units('vaultUsdc', 6), budget: units('stockBudgetUsdc', 6), liquidity: units('hubLiquidityUsdc', 6), deskStock: units('deskStock', 8), vaultStock: units('vaultStock', 8), gas: units('operatorGasEth', 18) };
  if (amounts.vaultUsdc < 20_000_000n || amounts.budget > 20_000_000n) throw new Error('Setup requires at least 20 test USDC reserve and an explicit finite stock budget <=20 USDC.');
  if (amounts.gas > ethers.parseEther('0.01')) throw new Error('Operator gas funding is capped at 0.01 Sepolia ETH per setup.');
  return amounts;
}

class TransactionJournal {
  constructor(file, provider, signer, context) {
    this.file = file; this.provider = provider; this.signer = signer;
    this.data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { version: 1, context, createdAt: new Date().toISOString(), steps: {}, manifest: `deployments/sepolia-vault-${new Date().toISOString().replace(/[:.]/g, '-')}.json` };
    if (JSON.stringify(this.data.context) !== JSON.stringify(context)) throw new Error('Deployment journal context changed. Preserve this journal and reconcile it before using a new configuration.');
  }
  save() { writePrivate(this.file, JSON.stringify(this.data, null, 2) + '\n'); }
  async send(name, request, detail) {
    let step = this.data.steps[name];
    if (step) {
      try {
        const signed = ethers.Transaction.from(step.signedTransaction);
        if (signed.hash !== step.transactionHash || signed.chainId !== 84532n ||
          signed.from.toLowerCase() !== step.from.toLowerCase() ||
          (signed.to ?? '').toLowerCase() !== (step.to ?? '').toLowerCase() ||
          String(signed.value) !== step.value || hash(signed.data) !== step.dataHash) throw new Error();
      } catch { throw new Error(`Journal signed-transaction integrity failed for ${name}. Preserve the private journal for reconciliation.`); }
    }
    if (step && (step.from.toLowerCase() !== this.signer.address.toLowerCase() ||
      (step.to ?? '').toLowerCase() !== (request.to ?? '').toLowerCase() ||
      step.value !== String(request.value ?? 0) || step.dataHash !== hash(request.data ?? '0x'))) {
      throw new Error(`Journal intent changed for ${name}; preserve the original transaction and reconcile the changed request.`);
    }
    if (!step) {
      const transaction = await this.signer.populateTransaction(request);
      if (Number(transaction.chainId) !== 84532) throw new Error('Transaction chain must be Base Sepolia.');
      const raw = await this.signer.signTransaction(transaction);
      step = { status: 'prepared', detail, from: this.signer.address, nonce: transaction.nonce, to: transaction.to ?? null, value: String(transaction.value ?? 0), dataHash: hash(transaction.data ?? '0x'), transactionHash: ethers.keccak256(raw), signedTransaction: raw, preparedAt: new Date().toISOString() };
      this.data.steps[name] = step;
      this.save(); // Intent and exact signed transaction are durable BEFORE broadcast.
    }
    if (step.status === 'reverted') throw new Error(`Step ${name} reverted; inspect its public receipt before changing the journal.`);
    let receipt = await this.provider.getTransactionReceipt(step.transactionHash);
    if (!receipt) {
      // Never choose another nonce or create a second transfer on restart.
      try { await this.provider.broadcastTransaction(step.signedTransaction); }
      catch { /* The same transaction may already be pending. Retain its hash. */ }
      step.status = 'submitted'; this.save();
      receipt = await this.provider.waitForTransaction(step.transactionHash, 1, 120_000);
    }
    if (!receipt) throw new Error(`Step ${name} outcome is unresolved. Rerun with this exact journal; no replacement transaction was created.`);
    step.status = receipt.status === 1 ? 'confirmed' : 'reverted';
    step.blockNumber = receipt.blockNumber; step.confirmedAt = new Date().toISOString(); this.save();
    if (receipt.status !== 1) throw new Error(`Step ${name} reverted.`);
    console.log(`Confirmed ${name}: ${step.transactionHash}`);
    return receipt;
  }
  publicSteps() { return Object.fromEntries(Object.entries(this.data.steps).map(([name, { signedTransaction, ...step }]) => [name, step])); }
}

async function main(options = parseOptions(process.argv.slice(2))) {
  const root = process.cwd();
  const ownerFile = path.resolve(root, options.ownerFile);
  const runtimeFile = path.resolve(root, options.runtimeFile);
  const config = readOwner(ownerFile);
  const runtime = dotenv.parse(fs.readFileSync(runtimeFile));
  const operator = walletFromKey(runtime.AGENT_PRIVATE_KEY);
  if (operator.address === config.address || ethers.getAddress(runtime.USER_WALLET_ADDRESS) !== config.address) throw new Error('Distinct owner and matching operator runtime configuration required.');
  if (config.usdc !== USDC || config.mainnetFeed !== MAINNET_FEED) throw new Error('Canonical Circle test USDC and read-only mainnet reference feed required.');
  if (!ethers.isAddress(config.stock) || ethers.getAddress(config.stock) === ethers.getAddress(USDC)) throw new Error('Explicit Base Sepolia B20 stock required.');
  const amounts = provisioningAmounts(config.provision);
  const provider = new ethers.JsonRpcProvider(config.sepoliaRpcUrl, undefined, { cacheTimeout: -1 });
  provider.pollingInterval = 1000;
  const mainnet = new ethers.JsonRpcProvider(config.mainnetRpcUrl, undefined, { cacheTimeout: -1 });
  let releaseOwnerLease;
  try {
    if (options.apply) releaseOwnerLease = acquireOwnerLease(ownerFile, config.address);
    if ((await provider.getNetwork()).chainId !== 84532n || (await mainnet.getNetwork()).chainId !== 8453n) throw new Error('RPC networks must be Base Sepolia for writes and Base mainnet for read-only telemetry.');
    const [block, reference] = await Promise.all([provider.getBlock('latest'), new ethers.Contract(MAINNET_FEED, FEED_ABI, mainnet).latestRoundData()]);
    if (reference[1] <= 0n || reference[3] === 0n || reference[3] > BigInt(block.timestamp) || BigInt(block.timestamp) - reference[3] > 80n * 3600n) throw new Error('Source NAV must be positive, not future-dated, and no older than 80 hours. No fabricated timestamp is accepted.');
    const stock = new ethers.Contract(config.stock, TOKEN_ABI, provider);
    const usdc = new ethers.Contract(USDC, TOKEN_ABI, provider);
    const [stockDecimals, usdcDecimals, multiplier, stockBalance, usdcBalance, nativeBalance] = await Promise.all([stock.decimals(), usdc.decimals(), stock.uiMultiplier(), stock.balanceOf(config.address), usdc.balanceOf(config.address), provider.getBalance(config.address)]);
    await stock.balanceOfUI(config.address); // B20 native precompiles may have no EVM bytecode.
    if (stockDecimals !== 8n || usdcDecimals !== 6n || multiplier <= 0n || await provider.getCode(USDC) === '0x') throw new Error('Assets must expose valid B20 metadata and canonical six-decimal Circle test USDC.');
    const artifacts = Object.fromEntries(CONTRACTS.map(name => {
      const artifact = JSON.parse(fs.readFileSync(path.resolve(root, `artifacts/contracts/${name}.sol/${name}.json`), 'utf8'));
      if (!artifact.bytecode || artifact.bytecode === '0x') throw new Error(`Compile ${name} before deployment.`);
      return [name, artifact];
    }));
    const context = { chainId: 84532, owner: config.address, operator: operator.address, stock: ethers.getAddress(config.stock), usdc: USDC, provision: config.provision, artifacts: Object.fromEntries(CONTRACTS.map(name => [name, hash(JSON.stringify(artifacts[name]))])) };
    const journal = new TransactionJournal(path.resolve(root, options.journalFile), provider, walletFromKey(config.privateKey, provider), context);
    const manifestFile = path.resolve(root, journal.data.manifest);
    const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : { version: 2, status: 'in-progress', chainId: 84532, owner: config.address, operator: operator.address, stock: config.stock, usdc: USDC, contracts: {}, createdAt: new Date().toISOString(), setupCapitalIsRevenue: false, historicalAssetsMigrated: false };
    console.log(`Owner: ${config.address}\nOperator: ${operator.address}\nB20 stock: ${config.stock}`);
    console.log(`Setup capital: ${config.provision.vaultUsdc} test USDC to vault, ${config.provision.hubLiquidityUsdc} to new hub, ${config.provision.deskStock} raw-denominated stock to new desk, ${config.provision.vaultStock} to vault, ${config.provision.operatorGasEth} Sepolia ETH operator top-up.`);
    console.log(`Finite stock budget: ${config.provision.stockBudgetUsdc} test USDC; protected stock-purchase reserve: 20 test USDC. Setup funds are NOT earned revenue.`);
    console.log(`Historical wallet positions and deployment manifests are retained. Public manifest: ${path.resolve(root, journal.data.manifest)}`);
    if (!options.apply) { console.log('READ-ONLY PLAN. No transaction signed, submitted, or environment changed. Review the private owner file, then use --apply to deploy/provision.'); return; }
    for (const step of Object.values(journal.data.steps)) {
      const receipt = await provider.getTransactionReceipt(step.transactionHash);
      if (receipt) { step.status = receipt.status === 1 ? 'confirmed' : 'reverted'; step.blockNumber = receipt.blockNumber; }
      if (step.status === 'reverted') throw new Error('The deployment journal contains a reverted transaction; inspect it before proceeding.');
    }
    // Check all remaining deposits before the first transaction. Never migrate
    // collateral or debt from an older hub, or drain an old stock desk.
    const unfinished = name => journal.data.steps[name]?.status !== 'confirmed';
    const neededUsdc = (unfinished('vault-usdc') ? amounts.vaultUsdc : 0n) + (unfinished('hub-liquidity') ? amounts.liquidity : 0n);
    const neededStock = (unfinished('desk-inventory') ? amounts.deskStock : 0n) + (unfinished('vault-stock') ? amounts.vaultStock : 0n);
    if (manifest.status !== 'provisioned' && (usdcBalance < neededUsdc || stockBalance < neededStock || nativeBalance === 0n)) throw new Error('Owner lacks the explicit remaining test setup assets or Sepolia gas. Historical positions will not be withdrawn automatically.');
    journal.save();
    const saveManifest = () => {
      manifest.steps = journal.publicSteps();
      fs.mkdirSync(path.dirname(manifestFile), { recursive: true });
      const temporary = `${manifestFile}.tmp`;
      fs.writeFileSync(temporary, JSON.stringify(manifest, null, 2) + '\n'); fs.renameSync(temporary, manifestFile);
    };
    async function deploy(name, args) {
      const factory = new ethers.ContractFactory(artifacts[name].abi, artifacts[name].bytecode, journal.signer);
      const request = await factory.getDeployTransaction(...args);
      const receipt = await journal.send(`deploy-${name}`, request, { contract: name, constructorArguments: args });
      const address = receipt.contractAddress;
      if (!address || await provider.getCode(address) === '0x') throw new Error(`Missing deployed bytecode for ${name}.`);
      const transaction = await provider.getTransaction(receipt.hash);
      if (transaction.data.toLowerCase() !== request.data.toLowerCase()) throw new Error(`Creation input differs from the current artifact for ${name}.`);
      manifest.contracts[name] = { address, transaction: receipt.hash, artifactSha256: context.artifacts[name], runtimeCodeHash: ethers.keccak256(await provider.getCode(address)) };
      saveManifest();
      return new ethers.Contract(address, artifacts[name].abi, journal.signer);
    }
    const feed = await deploy('MirroredNavFeed', [config.address]);
    const feedAddress = await feed.getAddress();
    const hub = await deploy('TestLendingHub', [config.stock, USDC, feedAddress]);
    const desk = await deploy('TestStockDesk', [config.stock, USDC, feedAddress]);
    const vault = await deploy('AgentTreasuryVault', [operator.address, await hub.getAddress(), await desk.getAddress()]);
    const vaultAddress = await vault.getAddress();
    const same = (a, b) => ethers.getAddress(a) === ethers.getAddress(b);
    const checks = await Promise.all([feed.owner(), feed.keeper(), hub.owner(), hub.collateral(), hub.loanToken(), hub.priceFeed(), desk.owner(), desk.stock(), desk.usdc(), desk.priceFeed(), vault.owner(), vault.operator(), vault.hub(), vault.desk(), vault.collateral(), vault.loanToken()]);
    const expected = [config.address, config.address, config.address, config.stock, USDC, feedAddress, config.address, config.stock, USDC, feedAddress, config.address, operator.address, await hub.getAddress(), await desk.getAddress(), config.stock, USDC];
    if (!checks.every((value, index) => same(value, expected[index]))) throw new Error('Deployed owner, operator, feed, adapters, or assets do not match the prepared context.');
    const prepareRuntime = () => {
      Object.assign(runtime, { MODE: 'testnet', T_NVDAC_ADDRESS: config.stock, MIRRORED_NAV_FEED_ADDRESS: feedAddress, TEST_LENDING_HUB_ADDRESS: hub.target, TEST_STOCK_DESK_ADDRESS: desk.target, AGENT_TREASURY_VAULT_ADDRESS: vaultAddress, X402_PAY_TO_ADDRESS: vaultAddress, AGENT_STORE_PATH: path.resolve(root, `apps/agent/data/treasury-${vaultAddress.toLowerCase()}.sqlite`) });
      writePrivate(runtimeFile, renderEnvironment(runtime));
    };
    if (manifest.status === 'provisioned') {
      if (Object.values(journal.data.steps).some(step => step.status !== 'confirmed')) throw new Error('Provisioned deployment has an unresolved original transaction.');
      const limits = await Promise.all([vault.operatingReserveFloorUsdc(), vault.maxAgentLtvBps(), vault.maxBorrowUsdc(), vault.maxStockBuyUsdc(), vault.dailyStockBuyCapUsdc()]);
      if (limits[0] < 20_000_000n || limits[1] > 4000n || limits[2] > 500_000_000n || limits[3] > limits[4] || limits[4] > 20_000_000n) throw new Error('Current treasury exceeds the enforced mandate ceilings.');
      prepareRuntime();
      console.log(`Previously provisioned deployment verified: ${manifestFile}. No setup balance or consumed stock budget was reset.`);
      return;
    }
    async function send(name, contract, method, args, detail) {
      await journal.send(name, await contract[method].populateTransaction(...args), detail); saveManifest();
    }
    await send(`mirror-source-nav-${reference[3]}`, feed, 'update', [reference[1], reference[3]], { source: MAINNET_FEED, sourceTimestamp: String(reference[3]), sourceAnswer: String(reference[1]) });
    await send('finite-stock-budget', vault, 'setStockBudget', [amounts.budget], { usdc: config.provision.stockBudgetUsdc });
    const signedUsdc = usdc.connect(journal.signer), signedStock = stock.connect(journal.signer);
    if (amounts.liquidity > 0n) {
      await send('hub-allowance', signedUsdc, 'approve', [await hub.getAddress(), amounts.liquidity], { amountAtomic: String(amounts.liquidity) });
      await send('hub-liquidity', hub, 'fundLiquidity', [amounts.liquidity], { setupCapital: true });
      if (await usdc.allowance(config.address, await hub.getAddress()) !== 0n) await send('hub-allowance-clear', signedUsdc, 'approve', [await hub.getAddress(), 0], { amountAtomic: '0' });
    }
    if (amounts.deskStock > 0n) await send('desk-inventory', signedStock, 'transfer', [await desk.getAddress(), amounts.deskStock], { setupCapital: true, amountRaw: String(amounts.deskStock) });
    if (amounts.vaultStock > 0n) await send('vault-stock', signedStock, 'transfer', [vaultAddress, amounts.vaultStock], { setupCapital: true, amountRaw: String(amounts.vaultStock) });
    await send('vault-usdc', signedUsdc, 'transfer', [vaultAddress, amounts.vaultUsdc], { setupCapital: true, amountAtomic: String(amounts.vaultUsdc) });
    if (amounts.gas > 0n) {
      if (journal.data.steps['operator-gas'] || await provider.getBalance(operator.address) < amounts.gas) await journal.send('operator-gas', { to: operator.address, value: amounts.gas }, { setupCapital: true });
    }
    const [reserve, maxLtv, maxBorrow, budget, vaultBalance, maxBuy, dailyBuy] = await Promise.all([vault.operatingReserveFloorUsdc(), vault.maxAgentLtvBps(), vault.maxBorrowUsdc(), vault.stockBudgetUsdc(), usdc.balanceOf(vaultAddress), vault.maxStockBuyUsdc(), vault.dailyStockBuyCapUsdc()]);
    if (reserve < 20_000_000n || maxLtv > 4000n || maxBorrow > 500_000_000n || budget !== amounts.budget || vaultBalance < amounts.vaultUsdc || maxBuy > dailyBuy || dailyBuy > 20_000_000n) throw new Error('Provisioned treasury limits or reserve backing failed verification.');
    if (await stock.balanceOf(await desk.getAddress()) < amounts.deskStock || await stock.balanceOf(vaultAddress) < amounts.vaultStock || await usdc.balanceOf(await hub.getAddress()) < amounts.liquidity) throw new Error('Actual desk inventory, vault stock, or hub liquidity is below the explicit setup amounts.');
    // Chain proof and an independently funded buyer payment remain separate.
    manifest.status = 'provisioned'; manifest.verifiedAt = new Date().toISOString(); manifest.independentBuyerProof = 'pending';
    manifest.mandate = { maxLtvBps: Number(maxLtv), maxBorrowUsdcAtomic: String(maxBorrow), reserveFloorUsdcAtomic: String(reserve), stockBudgetUsdcAtomic: String(budget), maxStockBuyUsdcAtomic: String(maxBuy), dailyStockBuyCapUsdcAtomic: String(dailyBuy) };
    saveManifest();
    prepareRuntime();
    console.log(`Verified new custody deployment: ${manifestFile}\nPrepared operator runtime updated: ${runtimeFile}\nOriginal .env preserved. Stop the old API, back up its accounting, then explicitly apply the prepared runtime.`);
  } finally { if (releaseOwnerLease) releaseOwnerLease(); provider.destroy(); mainnet.destroy(); }
}

if (require.main === module) {
  if (process.argv.includes('--help')) console.log('Usage: node scripts/deploy-treasury.cjs [--apply] [--owner-file path] [--runtime-file path] [--journal-file path]\nDefault: read-only public-chain plan. --apply deploys and provisions fresh Base Sepolia custody contracts. Run npm run compile first. Owner secrets never enter process.env.');
  else main().catch(error => { console.error(error.shortMessage || error.message); process.exitCode = 1; });
}
module.exports = { TransactionJournal, provisioningAmounts, parseOptions, main };
