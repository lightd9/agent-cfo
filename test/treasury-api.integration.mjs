import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';

const directory = await mkdtemp(join(tmpdir(), 'cfo-treasury-regressions-'));
const probe = createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const api = `http://127.0.0.1:${port}`;
const storePath = join(directory, 'state.json');
const initial = {
  version: 1, seq: 75, paidBriefs: {}, paymentRequests: {}, pendingExecution: null,
  state: { simCollateralUsdc: 200, simDebtUsdc: 80, simCashUsdc: 68, workingCashUsdc: 68, reserveUsdc: 0, pendingDebtRepaymentUsdc: 0, pendingStockUsdc: 0, spentTodayUsdc: 0, revenueTotalUsdc: 75, repaidTotalUsdc: 0, weekendBorrowPaused: false, lastSpendDate: new Date().toISOString().slice(0, 10) },
  ledger: Array.from({ length: 75 }, (_, index) => ({ id: `evt-${75-index}`, ts: new Date().toISOString(), type: 'earn', amountUsdc: 1, detail: 'Fixture earned revenue', txHash: null, mode: 'simulation', execution: 'simulation' })),
};
let child;
const auth = { 'x-agent-token': 'fixture-operator' };
async function get(path) { const response = await fetch(api + path, { signal: AbortSignal.timeout(5000) }); assert.equal(response.status, 200); return response.json(); }
async function post(path, body = {}, headers = auth) {
  const response = await fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) });
  return { status: response.status, body: await response.json() };
}
try {
  await writeFile(storePath, JSON.stringify(initial));
  child = spawn(process.execPath, ['--import', 'tsx', 'apps/agent/src/server.ts'], { env: { ...process.env, MODE: 'simulation', NODE_ENV: 'production', AGENT_PORT: String(port), AGENT_BIND_HOST: '127.0.0.1', AGENT_STORE_DRIVER: 'json', AGENT_STORE_PATH: storePath, AGENT_API_TOKEN: 'fixture-operator' }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let diagnostic = '';
  child.stdout.on('data', data => diagnostic += data); child.stderr.on('data', data => diagnostic += data);
  let ready = false;
  for (let attempt = 0; attempt < 600; attempt++) {
    try { if ((await fetch(api + '/api/health', { signal: AbortSignal.timeout(1000) })).ok) { ready = true; break; } } catch {}
    if (child.exitCode !== null) throw new Error(diagnostic);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, diagnostic);
  const health = await get('/api/health');
  assert.equal(health.accountingStore, 'json');
  assert.equal(health.accountingHealthy, true);
  assert.equal(health.autonomy.enabled, false);
  for (const [path, body] of [['/api/borrow','{'],['/api/repay','[1]'],['/api/borrow','null'],['/api/repay','{}'],['/api/borrow','{"amountUsdc":"1"}']]) {
    const invalid = await fetch(api + path, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body });
    assert.equal(invalid.status, 400, `${path} rejects malformed, non-object or unspecified amounts`);
  }
  assert.equal((await get('/api/ledger')).total, 75, 'invalid mutation never changes accounting');
  const page = await get('/api/ledger');
  assert.equal(page.ledger.length, 50); assert.equal(page.total, 75);
  assert.equal(page.totals.revenueUsdc, 75);
  const older = await get('/api/ledger?cursor=' + encodeURIComponent(page.nextCursor));
  assert.equal(older.ledger.length, 25); assert.equal(older.nextCursor, null);
  assert.equal(new Set([...page.ledger, ...older.ledger].map(row => row.id)).size, 75);
  const risk = await post('/api/friday-derisk', { targetLtvBps: 3000, maxRepaymentUsdc: 20.01 });
  assert.equal(risk.status, 200); assert.equal(risk.body.position.debtUsdc, 60);
  assert.equal(risk.body.position.cashUsdc, 48); assert.equal(risk.body.position.weekendBorrowPaused, true);
  assert.equal((await post('/api/borrow', { amountUsdc: 1 })).status, 409, 'persisted de-risk pause blocks new debt');
  const resume = await post('/api/borrowing/resume');
  if (risk.body.position.weekendDeriskWindow) assert.equal(resume.status, 409);
  else { assert.equal(resume.status, 200); assert.equal(resume.body.position.weekendBorrowPaused, false); }
  const repay = await post('/api/repay', { amountUsdc: 80 });
  assert.equal(repay.status, 200); assert.equal(repay.body.position.debtUsdc, 12);
  assert.equal(repay.body.position.cashUsdc, 0, 'repayment cannot invent the missing $12');
  assert.equal((await post('/api/repay', { amountUsdc: 1 })).status, 400);
  const earn = await post('/api/earn', { amountUsdc: 10 });
  assert.equal(earn.body.position.cashUsdc, 10); assert.equal(earn.body.position.debtUsdc, 12);
  assert.equal(earn.body.position.pendingDebtRepaymentUsdc, 3, 'earnings earmark repayment instead of silently completing it');
  assert.equal(earn.body.position.reserveUsdc, 5);
  assert.equal((await post('/api/spend', { amountUsdc: 6 })).status, 400, 'costs cannot consume the reserve');
  const spend = await post('/api/spend', { amountUsdc: 4 });
  assert.equal(spend.status, 200); assert.equal(spend.body.position.cashUsdc, 6);
  const totals = await get('/api/ledger');
  assert.equal(totals.totals.revenueUsdc, 85); assert.equal(totals.totals.repaidUsdc, 68);
  assert.equal((await post('/api/spend', { amountUsdc: 1 }, {})).status, 401);
  console.log('PASS: stable activity pagination, authoritative lifetime totals, cash conservation, reserve protection, explicit pause/resume and operator authorization.');
} finally {
  if (child && child.exitCode === null && child.signalCode === null) { const ended = once(child, 'exit'); child.kill(); await ended; }
  await rm(directory, { recursive: true, force: true });
}
