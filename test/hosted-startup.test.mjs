import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { assertHostedPaths, assertRuntimeEnvironment, inspectExistingStore } from '../scripts/start-hosted-agent.mjs';

const script = resolve('scripts/start-hosted-agent.mjs');
const contexts = { T_NVDAC_ADDRESS: `0x${'1'.repeat(40)}`, TEST_LENDING_HUB_ADDRESS: `0x${'2'.repeat(40)}`, AGENT_TREASURY_VAULT_ADDRESS: `0x${'3'.repeat(40)}`, X402_PAY_TO_ADDRESS: `0x${'3'.repeat(40)}` };
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'cfo-hosting-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { ...process.env, ...contexts, MODE: 'testnet', AGENT_STORE_DRIVER: 'sqlite', X402_NETWORK: 'eip155:84532', AGENT_HOSTED_MODE: 'restore', AGENT_HOSTED_DATA_DIR: root, AGENT_STORE_PATH: join(root, 'accounting', 'restored.sqlite'), RESEARCH_PUBLICATION_DIR: join(root, 'research') };
  return { root, env };
}
function dbFixture(path, env, change = {}) {
  const context = ['testnet', env.T_NVDAC_ADDRESS, env.TEST_LENDING_HUB_ADDRESS, env.X402_PAY_TO_ADDRESS].join(':').toLowerCase();
  const snapshot = { version: 1, revision: 2, context, seq: 1, ledger: [{ id: 'evt-1', ts: '2026-12-07T00:00:00.000Z', type: 'earn', amountUsdc: 5, detail: 'Isolated hosted startup fixture', txHash: null, mode: 'testnet', execution: 'accounting' }], paidBriefs: {}, paymentRequests: {}, briefOrders: {}, briefArtifacts: {}, pendingExecution: null, state: { simCollateralUsdc: 200, simDebtUsdc: 0, simCashUsdc: 0, workingCashUsdc: 0, reserveUsdc: 2.5, pendingDebtRepaymentUsdc: 1.5, pendingStockUsdc: 1, spentTodayUsdc: 0, revenueTotalUsdc: 5, repaidTotalUsdc: 0, weekendBorrowPaused: false, lastSpendDate: '2026-12-07' }, ...change };
  const payload = JSON.stringify(snapshot);
  const db = new DatabaseSync(path);
  db.exec('PRAGMA application_id=1128681265; PRAGMA user_version=1; CREATE TABLE accounting_state(id INTEGER PRIMARY KEY, schema_version INTEGER, mode TEXT, context TEXT, revision INTEGER, payload TEXT, sha256 TEXT, updated_at TEXT, migrated_from_legacy INTEGER);');
  db.prepare('INSERT INTO accounting_state VALUES(1,1,?,?,?,?,?,?,0)').run('testnet', context, snapshot.revision, payload, createHash('sha256').update(payload).digest('hex'), '2026-12-07T00:00:00.000Z');
  db.close();
}
test('hosted guard rejects missing/empty history, changed context and escaping paths without creating a store', t => {
  const { root, env } = fixture(t);
  assert.throws(() => inspectExistingStore(env.AGENT_STORE_PATH, env), /refusing to initialize/);
  assert.equal(existsSync(env.AGENT_STORE_PATH), false);
  const input = join(root, 'backup.sqlite'); dbFixture(input, env);
  assert.equal(inspectExistingStore(input, env).revenueUsdc, 5);
  assert.throws(() => inspectExistingStore(input, { ...env, X402_PAY_TO_ADDRESS: `0x${'4'.repeat(40)}` }), /context differs/);
  const empty = join(root, 'empty.sqlite'); dbFixture(empty, env, { ledger: [] });
  assert.throws(() => inspectExistingStore(empty, env), /history is empty/);
  assert.throws(() => assertHostedPaths({ ...env, RESEARCH_PUBLICATION_DIR: resolve(root, '..', 'escape') }), /inside/);
});
test('live environment rejects owner secrets, public secrets and wrong recipient before startup', t => {
  const { env } = fixture(t);
  assert.throws(() => assertRuntimeEnvironment({ ...env, OWNER_PRIVATE_KEY: 'never-a-real-key' }), /Remove owner/);
  assert.throws(() => assertRuntimeEnvironment({ ...env, NEXT_PUBLIC_AGENT_API_TOKEN: 'private' }), /public secret/);
  assert.throws(() => assertRuntimeEnvironment({ ...env, X402_PAY_TO_ADDRESS: `0x${'5'.repeat(40)}` }), /original custody vault/);
  assert.throws(() => assertRuntimeEnvironment({ ...env, AGENT_PUBLIC_URL: 'http://localhost:3001/api/brief', AGENT_PRIVATE_KEY: `0x${'a'.repeat(64)}`, AGENT_API_TOKEN: 'x'.repeat(32) }, true), /HTTPS/);
});
test('restore verifies upload hash and full store, never overwrites a prior target', t => {
  const { root, env } = fixture(t);
  const input = join(root, 'upload.sqlite'); dbFixture(input, env);
  const hash = createHash('sha256').update(readFileSync(input)).digest('hex');
  const invoke = sha => spawnSync(process.execPath, ['--import', 'tsx', script, '--restore', input, '--sha256', sha], { env, encoding: 'utf8', windowsHide: true });
  assert.equal(invoke('0'.repeat(64)).status, 1);
  assert.equal(existsSync(env.AGENT_STORE_PATH), false);
  const good = invoke(hash);
  assert.equal(good.status, 0, good.stderr);
  assert.equal(JSON.parse(good.stdout.trim()).status, 'restored-and-verified');
  const before = readFileSync(env.AGENT_STORE_PATH);
  assert.equal(invoke(hash).status, 1);
  assert.deepEqual(readFileSync(env.AGENT_STORE_PATH), before);
});
test('restore-only HTTP cannot advertise health or paid routes and does not open SQLite', async t => {
  const { env } = fixture(t);
  const reserved = createServer().listen(0, '127.0.0.1'); await once(reserved, 'listening');
  const port = reserved.address().port; await new Promise(resolve => reserved.close(resolve));
  const child = spawn(process.execPath, [script], { env: { ...env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  t.after(() => child.kill());
  await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(() => { throw new Error('Bootstrap exited early.'); })]);
  for (const method of ['GET', 'POST']) {
    const response = await fetch(`http://127.0.0.1:${port}/${method === 'GET' ? 'api/health' : 'api/brief'}`, { method });
    assert.equal(response.status, 503); assert.equal(response.headers.has('payment-required'), false);
    assert.equal((await response.json()).ready, false);
  }
  assert.equal(existsSync(env.AGENT_STORE_PATH), false);
  child.kill(); await once(child, 'exit');
});
