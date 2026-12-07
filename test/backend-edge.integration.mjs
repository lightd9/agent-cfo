import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'cfo-backend-edges-'));
const probe = createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const api = `http://127.0.0.1:${port}`;
const path = join(directory, 'state.json');
const state = {
  version: 1, seq: 0, ledger: [], paidBriefs: {}, paymentRequests: {}, pendingExecution: null,
  state: { simCollateralUsdc: 100, simDebtUsdc: 30.004, simCashUsdc: 40, workingCashUsdc: 40,
    reserveUsdc: 20, pendingDebtRepaymentUsdc: 0, pendingStockUsdc: 0, spentTodayUsdc: 0,
    revenueTotalUsdc: 0, repaidTotalUsdc: 0, weekendBorrowPaused: false, lastSpendDate: '2026-12-07' },
};
let child;
try {
  await writeFile(path, JSON.stringify(state));
  child = spawn(process.execPath, ['--import', 'tsx', 'apps/agent/src/server.ts'], {
    env: { ...process.env, MODE: 'simulation', NODE_ENV: 'production', AGENT_PORT: String(port), AGENT_BIND_HOST: '127.0.0.1',
      AGENT_STORE_DRIVER: 'json', AGENT_STORE_PATH: path, AGENT_API_TOKEN: 'edge-fixture-operator',
      AGENT_AUTONOMY_ENABLED: 'false', AGENT_AUTONOMY_SUPPLY_STOCK: 'false' },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let diagnostic = '';
  child.stdout.on('data', data => diagnostic += data); child.stderr.on('data', data => diagnostic += data);
  let ready = false;
  for (let attempt = 0; attempt < 200; attempt++) {
    try { if ((await fetch(api + '/api/health', { signal: AbortSignal.timeout(1000) })).ok) { ready = true; break; } } catch {}
    if (child.exitCode !== null) throw new Error(diagnostic);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, diagnostic);
  const before = await readFile(path, 'utf8');
  for (const [review, status] of [[{}, 400], [{ targetLtvBps: 3000, maxRepaymentUsdc: 0.003 }, 409], [{ targetLtvBps: 2000, maxRepaymentUsdc: 20 }, 409]]) {
    const rejected = await fetch(api + '/api/friday-derisk', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-agent-token': 'edge-fixture-operator' }, body: JSON.stringify(review),
    });
    assert.equal(rejected.status, status, 'Unreviewed, over-budget and changed-target requests reject before mutation.');
    assert.equal(await readFile(path, 'utf8'), before);
  }
  const response = await fetch(api + '/api/friday-derisk', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-agent-token': 'edge-fixture-operator' }, body: JSON.stringify({ targetLtvBps: 3000, maxRepaymentUsdc: 0.01 }),
  });
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  assert.ok(body.position.debtUsdc <= 30, `De-risking must clear the actual target excess: $${body.position.debtUsdc} remains above $30.`);
  const saved = JSON.parse(await readFile(path, 'utf8'));
  assert.ok(saved.state.repaidTotalUsdc >= 0.004, 'Authoritative total must record the fractional-cent repayment.');
  assert.equal(saved.state.weekendBorrowPaused, true);
  assert.ok(saved.state.simCashUsdc >= saved.state.reserveUsdc);
  console.log('PASS: de-risking rejects unreviewed or changed spend, reaches the exact target, preserves reserve and records the fractional-cent repayment.');
} finally {
  if (child && child.exitCode === null && child.signalCode === null) { const ended = once(child, 'exit'); child.kill(); await ended; }
  await rm(directory, { recursive: true, force: true });
}
