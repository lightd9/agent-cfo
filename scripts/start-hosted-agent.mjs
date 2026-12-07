#!/usr/bin/env node
// Hosted custody startup is restore-only by default. This script never loads .env.
import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { constants, existsSync, lstatSync, realpathSync, readFileSync, mkdirSync, chmodSync, openSync, fsyncSync, closeSync, copyFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const script = fileURLToPath(import.meta.url);
const address = /^0x[\da-fA-F]{40}$/;
const digest = value => createHash('sha256').update(value).digest('hex');

export function assertHostedPaths(env = process.env) {
  const root = env.AGENT_HOSTED_DATA_DIR;
  const store = env.AGENT_STORE_PATH;
  const research = env.RESEARCH_PUBLICATION_DIR;
  if (![root, store, research].every(value => typeof value === 'string' && isAbsolute(value))) throw new Error('Set absolute AGENT_HOSTED_DATA_DIR, AGENT_STORE_PATH and RESEARCH_PUBLICATION_DIR on the persistent disk.');
  const dataRoot = realpathSync(root);
  for (const target of [store, research]) {
    const rel = relative(dataRoot, resolve(target));
    if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error('Accounting and research must be inside the persistent data directory.');
    // Reject symlink escapes through any existing ancestor, including the file itself.
    let ancestor = resolve(target);
    while (!existsSync(ancestor)) ancestor = dirname(ancestor);
    const canonical = realpathSync(ancestor);
    const inside = relative(dataRoot, canonical);
    if (inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) throw new Error('Persistent paths must not escape through a symlink.');
  }
  return { dataRoot, store: resolve(store), research: resolve(research) };
}

export function assertRuntimeEnvironment(env = process.env, live = false) {
  if (env.MODE !== 'testnet' || env.AGENT_STORE_DRIVER !== 'sqlite') throw new Error('Hosted custody requires MODE=testnet and AGENT_STORE_DRIVER=sqlite.');
  for (const key of Object.keys(env)) {
    if (!env[key]) continue;
    if (/(?:^|_)(OWNER|DEPLOYER|KEEPER|PAYER|BUYER)(?:_|$).*KEY/i.test(key) || /^NEXT_PUBLIC_.*(KEY|TOKEN|SECRET)/i.test(key)) throw new Error('Remove owner, deployment, keeper, buyer and public secret credentials from the API environment.');
  }
  for (const key of ['T_NVDAC_ADDRESS', 'TEST_LENDING_HUB_ADDRESS', 'AGENT_TREASURY_VAULT_ADDRESS', 'X402_PAY_TO_ADDRESS']) {
    if (!address.test(env[key] ?? '') || /^0x0{40}$/i.test(env[key])) throw new Error(`Set the original deployment's ${key}.`);
  }
  if (env.AGENT_TREASURY_VAULT_ADDRESS.toLowerCase() !== env.X402_PAY_TO_ADDRESS.toLowerCase()) throw new Error('X402_PAY_TO_ADDRESS must be the original custody vault.');
  if (env.X402_NETWORK !== 'eip155:84532') throw new Error('Hosted payments require Base Sepolia eip155:84532.');
  if (live) {
    if (!/^0x[\da-fA-F]{64}$/.test(env.AGENT_PRIVATE_KEY ?? '')) throw new Error('Set only the existing operator AGENT_PRIVATE_KEY in the API service secrets.');
    if (!env.AGENT_API_TOKEN || env.AGENT_API_TOKEN.length < 32) throw new Error('Set a private AGENT_API_TOKEN of at least 32 characters.');
    let url;
    try { url = new URL(env.AGENT_PUBLIC_URL); } catch { throw new Error('Set the exact public HTTPS /api/brief AGENT_PUBLIC_URL.'); }
    if (url.protocol !== 'https:' || url.pathname !== '/api/brief' || url.search || url.hash || url.username || url.password || /^(localhost|127\.|0\.0\.0\.0)/i.test(url.hostname)) throw new Error('AGENT_PUBLIC_URL must be the exact public HTTPS /api/brief endpoint.');
    if (env.ALLOW_LEGACY_TESTNET_EXECUTION === 'true' || env.RESEARCH_ARTIFACT_PATH) throw new Error('Hosted custody disallows legacy execution and direct research-artifact overrides.');
  }
}

/** Read-only inspection comes before the store module, which can initialize a missing DB. */
export function inspectExistingStore(path, env = process.env) {
  if (!existsSync(path) || !lstatSync(path).isFile() || lstatSync(path).size < 512) throw new Error('A nonempty verified accounting backup is required; refusing to initialize a fresh store for the funded vault.');
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const integrity = db.prepare('PRAGMA quick_check').get();
    const app = db.prepare('PRAGMA application_id').get();
    const schema = db.prepare('PRAGMA user_version').get();
    const row = db.prepare('SELECT * FROM accounting_state WHERE id=1').get();
    if (integrity.quick_check !== 'ok' || app.application_id !== 0x43464f31 || schema.user_version !== 1 || !row || row.schema_version !== 1 || row.mode !== 'testnet' || !Number.isSafeInteger(row.revision) || row.revision < 1 || digest(row.payload) !== row.sha256) throw new Error('Accounting backup failed schema, integrity or checksum verification.');
    const snapshot = JSON.parse(row.payload);
    const context = ['testnet', env.T_NVDAC_ADDRESS, env.TEST_LENDING_HUB_ADDRESS, env.X402_PAY_TO_ADDRESS].join(':').toLowerCase();
    if (row.context !== context || snapshot.context !== context || snapshot.revision !== row.revision || snapshot.version !== 1) throw new Error('Accounting context differs from the original deployment; do not replace or reset it.');
    if (!Array.isArray(snapshot.ledger) || (!snapshot.ledger.length && !Object.keys(snapshot.paidBriefs ?? {}).length && !Object.keys(snapshot.paymentRequests ?? {}).length && !snapshot.pendingExecution)) throw new Error('Accounting history is empty; restore the funded treasury\'s original records.');
    return { revision: row.revision, paidBriefs: Object.keys(snapshot.paidBriefs ?? {}).length, revenueUsdc: snapshot.state?.revenueTotalUsdc, pendingExecution: Boolean(snapshot.pendingExecution) };
  } finally { db.close(); }
}

async function verifyStore() {
  assertRuntimeEnvironment();
  const paths = assertHostedPaths();
  const summary = inspectExistingStore(paths.store);
  const { loadStore, closeStore, storeMetadata } = await import('../apps/agent/src/store.ts');
  try {
    await loadStore(); // Full schema, payment, artifact and signed-transaction validation; no chain writes.
    if (!storeMetadata().persistenceHealthy) throw new Error('Accounting verification did not obtain a healthy exclusive lease.');
    return summary;
  } finally { await closeStore(); }
}

function runFullVerification() {
  const result = spawnSync(process.execPath, ['--import', 'tsx', script, '--verify-store'], { env: process.env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  if (result.status !== 0) throw new Error('Accounting validation or exclusive lease failed. Keep restore mode active; inspect the backup and original context locally. Never delete a lease to bypass this check.');
}

async function restore(args) {
  if (args.length !== 4 || args[2] !== '--sha256' || !/^[a-f\d]{64}$/i.test(args[3])) throw new Error('Usage: --restore /private/upload.sqlite --sha256 EXPECTED_SHA256');
  if (process.env.AGENT_HOSTED_MODE !== 'restore') throw new Error('Restore requires AGENT_HOSTED_MODE=restore and the API stopped.');
  assertRuntimeEnvironment();
  const paths = assertHostedPaths();
  const source = resolve(args[1]);
  if (!lstatSync(source).isFile() || lstatSync(source).isSymbolicLink()) throw new Error('Restore input must be a regular private backup file.');
  // Only a stopped-service backup is accepted, never active WAL files or a lease.
  if (existsSync(`${source}-wal`) || existsSync(`${source}-shm`) || existsSync(`${source}.lease.sqlite`)) throw new Error('Upload the verified standalone backup without WAL, SHM or lease sidecars.');
  const actual = digest(readFileSync(source));
  if (!timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(args[3], 'hex'))) throw new Error('Uploaded backup SHA-256 does not match; no restore was made.');
  inspectExistingStore(source);
  for (const suffix of ['', '-wal', '-shm', '.lease.sqlite']) if (existsSync(paths.store + suffix)) throw new Error('Restore target or sidecar already exists. Preserve it and select a new AGENT_STORE_PATH; nothing is overwritten or deleted.');
  mkdirSync(dirname(paths.store), { recursive: true, mode: 0o700 });
  chmodSync(dirname(paths.store), 0o700);
  copyFileSync(source, paths.store, constants.COPYFILE_EXCL);
  chmodSync(paths.store, 0o600);
  const handle = openSync(paths.store, 'r+');
  try { fsyncSync(handle); } finally { closeSync(handle); }
  if (process.platform !== 'win32') { const directory = openSync(dirname(paths.store), 'r'); try { fsyncSync(directory); } finally { closeSync(directory); } }
  runFullVerification();
  console.log(JSON.stringify({ status: 'restored-and-verified', ...inspectExistingStore(paths.store), apiStarted: false }));
}

function bootstrap() {
  const port = Number(process.env.PORT ?? process.env.AGENT_PORT ?? 10000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid hosted PORT.');
  // No store, model, chain adapter, payment route, credentials or HTTP upload handler is loaded.
  const server = createServer((request, response) => {
    request.resume();
    response.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Retry-After': '60' });
    response.end(JSON.stringify({ ok: false, ready: false, mode: 'restore-only', error: 'Private accounting restore and explicit live activation are required. Payments are unavailable.' }));
  });
  server.requestTimeout = 10_000;
  server.headersTimeout = 8_000;
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { server.close(() => process.exit(0)); server.closeIdleConnections(); });
  server.listen(port, '0.0.0.0', () => console.log('Restore-only listener started. Every HTTP route returns 503; this is not a ready production API. Use authenticated Render Shell/SSH for private restore.'));
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--restore') return restore(args);
  if (args.length === 1 && args[0] === '--verify-store') { console.log(JSON.stringify({ status: 'verified', ...await verifyStore(), chainWrites: false })); return; }
  if (args.length) throw new Error('Supported options: --verify-store or --restore FILE --sha256 HASH.');
  const mode = process.env.AGENT_HOSTED_MODE ?? 'restore';
  if (mode === 'restore') return bootstrap();
  if (mode !== 'live') throw new Error('AGENT_HOSTED_MODE must be restore or live.');
  assertRuntimeEnvironment(process.env, true);
  const paths = assertHostedPaths();
  inspectExistingStore(paths.store);
  runFullVerification();
  const { readMandateStatus } = await import('../apps/agent/src/chain.ts');
  const mandate = await readMandateStatus();
  if (!mandate.mandateEnforced || !mandate.executionReady) throw new Error('Live activation requires an onchain verified vault, distinct owner/operator and original configured assets.');
  mkdirSync(paths.research, { recursive: true, mode: 0o700 });
  chmodSync(paths.research, 0o700);
  const port = Number(process.env.PORT ?? process.env.AGENT_PORT ?? 10000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid hosted PORT.');
  process.env.AGENT_BIND_HOST = '0.0.0.0';
  process.env.AGENT_PORT = String(port);
  await import('../apps/agent/src/server.ts');
}

if (process.argv[1] && resolve(process.argv[1]) === script) {
  try { await main(); }
  catch { console.error('Hosted startup/restore refused. Check HOSTING.md: private backup hash, original context, healthy exclusive store, server-only operator credentials and live mandate. No database was reset; do not delete leases or re-sign uncertain transactions.'); process.exitCode = 1; }
}
