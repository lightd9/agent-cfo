const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Wallet, keccak256 } = require('ethers');
const dotenv = require('dotenv');
const { spawnSync } = require('node:child_process');
const { prepareTreasury, applyPreparedRuntime, acquireOwnerLease, writePrivate, renderEnvironment } = require('../scripts/lib/treasury-setup.cjs');
const { TransactionJournal, provisioningAmounts, parseOptions } = require('../scripts/deploy-treasury.cjs');

test('owner separation preserves the original env and idempotently reuses the operator', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cfo-owner-setup-'));
  try {
    const owner = Wallet.createRandom();
    const original = `AGENT_PRIVATE_KEY=${owner.privateKey}\nUSER_WALLET_ADDRESS=${owner.address}\nKEEPER_KEY=${owner.privateKey}\nUNRELATED_SETTING=preserve-me\n`;
    fs.writeFileSync(path.join(root, '.env'), original);
    const result = prepareTreasury(root);
    const repeated = prepareTreasury(root);
    const runtimeText = fs.readFileSync(result.files.runtime, 'utf8');
    const runtime = dotenv.parse(runtimeText);
    assert.equal(fs.readFileSync(result.files.source, 'utf8'), original);
    assert.equal(repeated.operatorAddress, result.operatorAddress);
    assert.notEqual(result.operatorAddress, owner.address);
    assert.equal(new Wallet(runtime.AGENT_PRIVATE_KEY).address, result.operatorAddress);
    assert.equal(runtimeText.includes(owner.privateKey.slice(2)), false);
    assert.equal(runtime.KEEPER_KEY, undefined);
    assert.equal(runtime.AGENT_STORE_DRIVER, 'sqlite');
    assert.throws(() => applyPreparedRuntime(root), /Deploy and verify/);
    const vault = Wallet.createRandom().address;
    runtime.AGENT_TREASURY_VAULT_ADDRESS = vault; runtime.X402_PAY_TO_ADDRESS = vault;
    writePrivate(result.files.runtime, renderEnvironment(runtime));
    fs.appendFileSync(result.files.source, 'NEWER_USER_SETTING=keep\n');
    assert.throws(() => applyPreparedRuntime(root), /newer user settings/);
    fs.writeFileSync(result.files.source, original);
    const applied = applyPreparedRuntime(root);
    assert.equal(applied.existing, false);
    assert.equal(fs.readFileSync(result.files.source, 'utf8'), fs.readFileSync(result.files.runtime, 'utf8'));
    assert.equal(fs.readFileSync(`${result.files.owner}.original-env`, 'utf8'), original);
    assert.equal(applyPreparedRuntime(root).existing, true);
    assert.equal(prepareTreasury(root).existing, true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('partial setup and owner mismatch fail without replacing signer material', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cfo-owner-reject-'));
  try {
    const owner = Wallet.createRandom();
    fs.writeFileSync(path.join(root, '.env'), `AGENT_PRIVATE_KEY=${owner.privateKey}\nUSER_WALLET_ADDRESS=${Wallet.createRandom().address}\n`);
    assert.throws(() => prepareTreasury(root), /USER_WALLET_ADDRESS/);
    fs.writeFileSync(path.join(root, '.env'), `AGENT_PRIVATE_KEY=${owner.privateKey}\nUSER_WALLET_ADDRESS=${owner.address}\n`);
    fs.writeFileSync(path.join(root, '.private', 'treasury-owner.json'), 'preserved partial file');
    assert.throws(() => prepareTreasury(root), /Partial private setup/);
    assert.equal(fs.readFileSync(path.join(root, '.private', 'treasury-owner.json'), 'utf8'), 'preserved partial file');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('journal restart reuses exactly the signed intent and publishes no signed payload', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cfo-deploy-journal-'));
  try {
    const wallet = Wallet.createRandom(); let signatures = 0; const broadcasts = []; let receipt;
    const signer = { address: wallet.address, populateTransaction: async request => ({ ...request, chainId: 84532, nonce: 7, gasLimit: 21000n, gasPrice: 1000000n }), signTransaction: async transaction => { signatures++; return wallet.signTransaction(transaction); } };
    const provider = { getTransactionReceipt: async () => receipt, broadcastTransaction: async raw => { broadcasts.push(raw); throw new Error('ambiguous network response'); }, waitForTransaction: async tx => { if (!receipt) throw new Error('timeout'); return { ...receipt, hash: tx }; } };
    const file = path.join(root, 'journal.json'); const context = { chainId: 84532, owner: wallet.address };
    const request = { to: Wallet.createRandom().address, value: 1n };
    await assert.rejects(new TransactionJournal(file, provider, signer, context).send('fund', request, { setupCapital: true }), /timeout/);
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(saved.steps.fund.status, 'submitted');
    assert.equal(saved.steps.fund.transactionHash, keccak256(broadcasts[0]));
    receipt = { status: 1, blockNumber: 2, hash: saved.steps.fund.transactionHash };
    const resumed = new TransactionJournal(file, provider, signer, context);
    await assert.rejects(resumed.send('fund', { ...request, value: 999n }, {}), /intent changed/);
    await resumed.send('fund', request, {});
    assert.equal(signatures, 1); assert.equal(broadcasts.length, 1);
    assert.equal(resumed.data.steps.fund.status, 'confirmed');
    assert.equal(resumed.publicSteps().fund.signedTransaction, undefined);
    assert.throws(() => new TransactionJournal(file, provider, signer, { ...context, chainId: 8453 }), /context changed/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('provisioning and CLI fail closed for excessive budget, low reserve and unknown flags', () => {
  const base = { vaultUsdc: '20', stockBudgetUsdc: '20', hubLiquidityUsdc: '40', deskStock: '1', vaultStock: '1', operatorGasEth: '0.0002' };
  assert.equal(provisioningAmounts(base).budget, 20_000_000n);
  assert.throws(() => provisioningAmounts({ ...base, stockBudgetUsdc: '21' }), /finite stock budget/);
  assert.throws(() => provisioningAmounts({ ...base, vaultUsdc: '19' }), /reserve/);
  assert.throws(() => provisioningAmounts({ ...base, operatorGasEth: '0.1' }), /gas funding/);
  assert.equal(parseOptions([]).apply, false);
  assert.equal(parseOptions(['--apply']).apply, true);
  assert.throws(() => parseOptions(['--runtime-file']), /Missing value/);
  assert.throws(() => parseOptions(['--force']), /Unknown option/);
});

test('concurrent owner deployment and keeper writes require an exclusive process lease', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cfo-owner-lease-'));
  try {
    const ownerFile = path.join(root, 'owner.json'), address = Wallet.createRandom().address;
    const release = acquireOwnerLease(ownerFile, address);
    assert.throws(() => acquireOwnerLease(ownerFile, address), /Another live process/);
    release();
    const releaseAgain = acquireOwnerLease(ownerFile, address);
    releaseAgain();
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('backup CLI verifies a stopped SQLite store, refuses overwrite, and rejects missing sources', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cfo-backup-cli-'));
  try {
    const store = path.join(root, 'accounting.sqlite');
    const destination = path.join(root, 'backups', 'saved.sqlite');
    const env = { ...process.env, MODE: 'simulation', AGENT_STORE_DRIVER: 'sqlite', AGENT_STORE_PATH: store };
    const source = "const s=await import('./apps/agent/src/store.ts');try{const state=await s.loadStore();state.state.revenueTotalUsdc=17;await s.saveStore(state)}finally{await s.closeStore()}";
    const created = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', source], { env, encoding: 'utf8' });
    assert.equal(created.status, 0, created.stderr);
    const run = () => spawnSync(process.execPath, ['--import', 'tsx', 'scripts/backup-store.mjs', destination], { env, encoding: 'utf8' });
    const copied = run(); assert.equal(copied.status, 0, copied.stderr);
    const { DatabaseSync } = require('node:sqlite');
    const database = new DatabaseSync(destination);
    try { assert.equal(JSON.parse(database.prepare('SELECT payload FROM accounting_state WHERE id=1').get().payload).state.revenueTotalUsdc, 17); }
    finally { database.close(); }
    const repeated = run(); assert.equal(repeated.status, 1); assert.match(repeated.stderr, /already exists/);
    const missing = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/backup-store.mjs'], { env: { ...env, AGENT_STORE_PATH: path.join(root, 'absent.sqlite') }, encoding: 'utf8' });
    assert.equal(missing.status, 1); assert.match(missing.stderr, /does not exist/);
    assert.equal(fs.existsSync(path.join(root, 'absent.sqlite')), false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
