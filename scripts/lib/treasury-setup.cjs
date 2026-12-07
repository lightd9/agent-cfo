const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { Wallet, getAddress } = require('ethers');
const dotenv = require('dotenv');

const PRIVATE_DIRECTORY = '.private';
const DEFAULT_OWNER_FILE = '.private/treasury-owner.json';
const DEFAULT_RUNTIME_FILE = '.private/prepared-runtime.env';
const DEFAULT_STATE_FILE = '.private/treasury-setup.json';
const DEFAULT_JOURNAL_FILE = '.private/deployment-journal.json';
const USDC = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
const MAINNET_FEED = '0x04689a41629776563E6822F76f2e57D148d28513';
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
let currentSid;
function walletFromKey(privateKey, provider) {
  try { return new Wallet(privateKey, provider); }
  catch { throw new Error('Invalid local signer key. Inspect its private configuration locally; signer material is never printed.'); }
}

function privatePermissions(target) {
  fs.chmodSync(target, fs.statSync(target).isDirectory() ? 0o700 : 0o600);
  if (process.platform === 'win32') {
    const sid = currentSid ??= execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value'], { encoding: 'utf8', windowsHide: true }).trim();
    if (!/^S-1-\d+(?:-\d+)+$/.test(sid)) throw new Error('Cannot determine the local account security identifier.');
    // New files/directories have only inherited access; remove inheritance and
    // grant this account exclusively before writing any signer material.
    execFileSync('icacls.exe', [target, '/inheritance:r', '/grant:r', `*${sid}:(F)`], { stdio: 'pipe', windowsHide: true });
  }
}

function ensurePrivateDirectory(directory) {
  if (!fs.existsSync(directory)) fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (!fs.lstatSync(directory).isDirectory() || fs.lstatSync(directory).isSymbolicLink()) throw new Error('Private directory must be a real local directory.');
  privatePermissions(directory);
}

function writePrivate(file, value, exclusive = false) {
  if (!fs.existsSync(path.dirname(file))) ensurePrivateDirectory(path.dirname(file));
  if (!fs.lstatSync(path.dirname(file)).isDirectory() || fs.lstatSync(path.dirname(file)).isSymbolicLink()) throw new Error('Private file parent must be a real directory.');
  if (exclusive && fs.existsSync(file)) throw new Error('Refusing to overwrite an existing private setup file.');
  if (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink()) throw new Error('Private files must not be symbolic links.');
  const temporary = `${file}.${crypto.randomUUID()}.tmp`;
  const descriptor = fs.openSync(temporary, 'wx', 0o600);
  try {
    privatePermissions(temporary);
    fs.writeFileSync(descriptor, value);
    fs.fsyncSync(descriptor);
  } finally { fs.closeSync(descriptor); }
  try {
    if (exclusive) { fs.linkSync(temporary, file); fs.unlinkSync(temporary); }
    else fs.renameSync(temporary, file);
  } finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
  privatePermissions(file);
  if (process.platform !== 'win32') {
    const directoryHandle = fs.openSync(path.dirname(file), 'r');
    try { fs.fsyncSync(directoryHandle); } finally { fs.closeSync(directoryHandle); }
  }
}

function paths(root, options = {}) {
  return Object.fromEntries(Object.entries({
    root, source: path.resolve(root, options.envFile ?? '.env'),
    owner: path.resolve(root, options.ownerFile ?? DEFAULT_OWNER_FILE),
    runtime: path.resolve(root, options.runtimeFile ?? DEFAULT_RUNTIME_FILE),
    state: path.resolve(root, options.stateFile ?? DEFAULT_STATE_FILE),
  }).map(([key, value]) => [key, value]));
}

function renderEnvironment(settings) {
  return '# Prepared runtime: operator key only. Keep this file private.\n' + Object.entries(settings)
    .map(([key, value]) => `${key}=${JSON.stringify(String(value))}`).join('\n') + '\n';
}

function readOwner(file) {
  let owner;
  try { owner = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { throw new Error('Private owner configuration is unreadable or invalid JSON. Inspect it locally; its contents are never printed.'); }
  if (owner.version !== 1 || getAddress(walletFromKey(owner.privateKey).address) !== getAddress(owner.address)) throw new Error('Owner configuration identity mismatch.');
  return owner;
}

function acquireOwnerLease(ownerFile, address) {
  const file = path.join(path.dirname(ownerFile), `owner-${address.toLowerCase()}.lease`);
  const token = crypto.randomUUID();
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      writePrivate(file, JSON.stringify({ pid: process.pid, token }), true);
      return () => {
        try { if (JSON.parse(fs.readFileSync(file, 'utf8')).token === token) fs.unlinkSync(file); }
        catch { /* Never remove another process's lease. */ }
      };
    } catch (error) {
      if (!fs.existsSync(file)) throw error;
      let previous;
      try { previous = JSON.parse(fs.readFileSync(file, 'utf8')); }
      catch { throw new Error('Owner transaction lease is invalid; preserve it for local reconciliation.'); }
      if (!Number.isInteger(previous.pid) || previous.pid <= 0 || typeof previous.token !== 'string') throw new Error('Owner transaction lease is invalid.');
      try { process.kill(previous.pid, 0); throw new Error('Another live process owns the owner transaction lease. Retry after it finishes.'); }
      catch (probe) {
        if (probe.code !== 'ESRCH') throw probe;
        if (JSON.parse(fs.readFileSync(file, 'utf8')).token === previous.token) fs.unlinkSync(file);
      }
    }
  }
  throw new Error('Owner transaction lease changed concurrently. Retry after other setup processes finish.');
}

function prepareTreasury(root, options = {}) {
  const files = paths(root, options);
  ensurePrivateDirectory(path.resolve(root, PRIVATE_DIRECTORY));
  const current = fs.readFileSync(files.source, 'utf8');
  if (fs.existsSync(files.state)) {
    const state = JSON.parse(fs.readFileSync(files.state, 'utf8'));
    if (state.ownerFile !== files.owner || state.runtimeFile !== files.runtime || state.sourceFile !== files.source) throw new Error('Prepared setup belongs to different file paths.');
    const owner = readOwner(files.owner);
    const runtime = dotenv.parse(fs.readFileSync(files.runtime));
    if (owner.address !== state.ownerAddress || walletFromKey(runtime.AGENT_PRIVATE_KEY).address !== state.operatorAddress || owner.address === state.operatorAddress) throw new Error('Prepared signer configuration has changed.');
    const expected = state.appliedEnvironmentHash ?? state.sourceHash;
    if (hash(current) !== expected) throw new Error('Source environment changed after preparation; reconcile it before reusing this setup.');
    return { files, ownerAddress: owner.address, operatorAddress: state.operatorAddress, existing: true };
  }
  if (fs.existsSync(files.owner) || fs.existsSync(files.runtime)) throw new Error('Partial private setup exists. Preserve it and reconcile before preparing again.');
  const existing = dotenv.parse(current);
  if (!existing.AGENT_PRIVATE_KEY) throw new Error('The local source environment needs its current owner AGENT_PRIVATE_KEY for one-time separation.');
  const owner = walletFromKey(existing.AGENT_PRIVATE_KEY);
  if (existing.USER_WALLET_ADDRESS && getAddress(existing.USER_WALLET_ADDRESS) !== owner.address) throw new Error('Current signer must match USER_WALLET_ADDRESS before owner preparation.');
  const operator = Wallet.createRandom();
  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const configuration = {
    version: 1, address: owner.address, privateKey: owner.privateKey,
    sepoliaRpcUrl: existing.BASE_SEPOLIA_RPC_URL || 'https://sepolia.base.org',
    mainnetRpcUrl: existing.BASE_MAINNET_RPC_URL || 'https://mainnet.base.org',
    stock: existing.T_NVDAC_ADDRESS || '', usdc: USDC, mainnetFeed: MAINNET_FEED,
    // Explicit setup capital. None of these transfers constitute earned revenue.
    provision: { vaultUsdc: '20', stockBudgetUsdc: '20', hubLiquidityUsdc: '40', deskStock: '1', vaultStock: '1', operatorGasEth: '0.0002' },
  };
  const runtime = {
    MODE: 'testnet', BASE_RPC_URL: configuration.sepoliaRpcUrl,
    BASE_SEPOLIA_RPC_URL: configuration.sepoliaRpcUrl, BASE_MAINNET_RPC_URL: configuration.mainnetRpcUrl,
    AGENT_PRIVATE_KEY: operator.privateKey, USER_WALLET_ADDRESS: owner.address,
    T_NVDAC_ADDRESS: configuration.stock, MIRRORED_NAV_FEED_ADDRESS: '', TEST_LENDING_HUB_ADDRESS: '',
    TEST_STOCK_DESK_ADDRESS: '', AGENT_TREASURY_VAULT_ADDRESS: '',
    X402_FACILITATOR_URL: existing.X402_FACILITATOR_URL || 'https://x402.org/facilitator',
    X402_NETWORK: 'eip155:84532', X402_PAY_TO_ADDRESS: '',
    AGENT_PORT: existing.AGENT_PORT || '3001', AGENT_BIND_HOST: existing.AGENT_BIND_HOST || '127.0.0.1',
    AGENT_PUBLIC_URL: existing.AGENT_PUBLIC_URL || 'http://localhost:3001/api/brief',
    AGENT_API_URL: existing.AGENT_API_URL || 'http://localhost:3001',
    AGENT_API_TOKEN: existing.AGENT_API_TOKEN || crypto.randomBytes(32).toString('hex'),
    AGENT_STORE_DRIVER: 'sqlite', AGENT_STORE_PATH: path.resolve(root, `apps/agent/data/treasury-${runId}.sqlite`),
    AGENT_AUTONOMY_ENABLED: 'false', AGENT_AUTONOMY_SUPPLY_STOCK: 'true', AGENT_AUTONOMY_INTERVAL_MS: '60000',
  };
  writePrivate(files.owner, JSON.stringify(configuration, null, 2) + '\n', true);
  writePrivate(files.runtime, renderEnvironment(runtime), true);
  writePrivate(files.state, JSON.stringify({ version: 1, sourceFile: files.source, sourceHash: hash(current), ownerFile: files.owner, runtimeFile: files.runtime, ownerAddress: owner.address, operatorAddress: operator.address, preparedAt: new Date().toISOString() }, null, 2) + '\n', true);
  return { files, ownerAddress: owner.address, operatorAddress: operator.address, existing: false };
}

function applyPreparedRuntime(root, options = {}) {
  const files = paths(root, options);
  const state = JSON.parse(fs.readFileSync(files.state, 'utf8'));
  if (state.sourceFile !== files.source || state.ownerFile !== files.owner || state.runtimeFile !== files.runtime) throw new Error('Prepared paths do not match the setup state.');
  const prepared = fs.readFileSync(files.runtime, 'utf8');
  const runtime = dotenv.parse(prepared);
  const owner = readOwner(files.owner);
  if (owner.address !== state.ownerAddress || walletFromKey(runtime.AGENT_PRIVATE_KEY).address !== state.operatorAddress || owner.address === state.operatorAddress) throw new Error('Prepared signer identity mismatch.');
  if (prepared.includes(owner.privateKey.slice(2)) || Object.keys(runtime).some(key => /^(DEPLOYER|KEEPER|OWNER|PAYER).*KEY$/.test(key))) throw new Error('Owner or other signer keys must not enter the runtime environment.');
  if (!runtime.AGENT_TREASURY_VAULT_ADDRESS || getAddress(runtime.X402_PAY_TO_ADDRESS) !== getAddress(runtime.AGENT_TREASURY_VAULT_ADDRESS)) throw new Error('Deploy and verify a treasury vault before applying runtime configuration.');
  const current = fs.readFileSync(files.source, 'utf8');
  if (hash(current) === hash(prepared) && state.appliedEnvironmentHash === hash(prepared)) return { files, existing: true };
  if (hash(current) !== (state.appliedEnvironmentHash ?? state.sourceHash)) throw new Error('The source environment changed; refusing to overwrite newer user settings.');
  const previous = `${files.owner}.original-env`;
  if (!fs.existsSync(previous)) writePrivate(previous, current, true);
  writePrivate(files.source, prepared);
  state.appliedEnvironmentHash = hash(prepared);
  state.appliedAt = new Date().toISOString();
  writePrivate(files.state, JSON.stringify(state, null, 2) + '\n');
  return { files, existing: false };
}

module.exports = { DEFAULT_OWNER_FILE, DEFAULT_RUNTIME_FILE, DEFAULT_STATE_FILE, DEFAULT_JOURNAL_FILE, USDC, MAINNET_FEED, hash, walletFromKey, privatePermissions, ensurePrivateDirectory, writePrivate, renderEnvironment, readOwner, acquireOwnerLease, prepareTreasury, applyPreparedRuntime };
