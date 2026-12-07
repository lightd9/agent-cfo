import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planAutonomousAction, startAutonomy } from '../apps/agent/src/autonomy.ts';
import { createServer } from 'node:http';
const pos = { debtUsdc: 60, collateralUsdc: 100, walletUsdc: 30, reserveUsdc: 20, pendingDebtRepaymentUsdc: 0, pendingStockUsdc: 0, pendingExecution: null, mirroredFeedStale: false, weekendDeriskWindow: false, tNvdacWalletRaw: '100000000' };
const health = { mode: 'testnet', mandateEnforced: true, accountingHealthy: true };
test('autonomy cannot act without enforced custody, healthy persistence or settled prior work', () => {
  assert.equal(planAutonomousAction(pos, { ...health, mandateEnforced: false }, { supplyStock: true }), null);
  assert.equal(planAutonomousAction(pos, { ...health, mode: 'simulation' }, { supplyStock: true }), null);
  assert.equal(planAutonomousAction(pos, { ...health, accountingHealthy: false }, { supplyStock: true }), null);
  assert.equal(planAutonomousAction(pos, { ...health, accountingHealthy: undefined }, { supplyStock: true }), null);
  assert.equal(planAutonomousAction({ ...pos, pendingExecution: {} }, health, { supplyStock: true })?.kind, 'reconcile');
});

test('a pending action is reconciled after mandate revocation, while new actions still require custody', () => {
  const pending = { ...pos, pendingExecution: { txHash: '0x' + 'a'.repeat(64), phase: 'prepared' } };
  assert.deepEqual(planAutonomousAction(pending, { ...health, mandateEnforced: false }, { supplyStock: true }), { kind: 'reconcile', path: '/treasury/reconcile', body: {} });
  assert.equal(planAutonomousAction(pending, { ...health, mandateEnforced: false, accountingHealthy: false }, { supplyStock: true }), null);
  assert.equal(planAutonomousAction(pending, { ...health, mode: 'simulation' }, { supplyStock: true }), null);
});

test('running controller accounts for a signed pending action after revocation and then stops new funds actions', async () => {
  const writes: string[] = [];
  const pending = { ...pos, pendingStockUsdc: 1, pendingExecution: { txHash: '0x' + 'a'.repeat(64), phase: 'prepared' } as unknown };
  const api = createServer(async (req, res) => {
    assert.equal(req.headers['x-agent-token'], 'revoked-operator-recovery');
    for await (const _chunk of req) { /* Drain the request body. */ }
    if (req.method === 'POST') writes.push(req.url!);
    if (req.url === '/api/treasury/reconcile') pending.pendingExecution = null;
    const body = req.url === '/api/health' ? { ...health, mandateEnforced: false }
      : req.url === '/api/position' ? pending : { pendingExecution: null };
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body));
  });
  await new Promise<void>(resolve => api.listen(0, '127.0.0.1', resolve));
  const controller = startAutonomy({ api: 'http://127.0.0.1:' + (api.address() as { port: number }).port, token: 'revoked-operator-recovery', enabled: true, supplyStock: true });
  try {
    await controller.tick();
    assert.deepEqual(writes, ['/api/treasury/reconcile']);
    assert.equal(controller.status.lastAction, 'reconcile');
    assert.equal(controller.status.lastError, null);
    await controller.tick();
    assert.deepEqual(writes, ['/api/treasury/reconcile'], 'new allocation/supply/repayment stays blocked after pending recovery');
    assert.match(controller.status.lastError!, /verified onchain custody/);
  } finally { controller.stop(); await new Promise<void>(resolve => api.close(() => resolve())); }
});

test('running controller uses authenticated reviewed actions, serializes ticks and pauses when custody fails', async () => {
  const requests: Array<{path: string; body: unknown; token: string | undefined}> = [];
  const observation = { ...pos, debtUsdc: 10, pendingStockUsdc: 1 };
  let enforced = true;
  const api = createServer(async (req, res) => {
    let content = ''; for await (const chunk of req) content += chunk;
    requests.push({path: req.url!, body: content ? JSON.parse(content) : null, token: req.headers['x-agent-token'] as string | undefined});
    const data = req.url === '/api/health' ? { ...health, mandateEnforced: enforced }
      : req.url === '/api/position' ? observation
      : req.url === '/api/treasury/quote' ? { quoteId: 'reviewed-quote' }
      : { ok: true };
    if (req.url === '/api/treasury/allocate') observation.pendingStockUsdc = 0;
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(data));
  });
  await new Promise<void>(resolve => api.listen(0, '127.0.0.1', resolve));
  const controller = startAutonomy({api: 'http://127.0.0.1:' + (api.address() as {port:number}).port, token: 'operator-only', enabled: true, supplyStock: true});
  try {
    await Promise.all([controller.tick(), controller.tick()]);
    assert.deepEqual(requests.filter(r => r.body !== null).map(r => [r.path, r.body]), [['/api/treasury/allocate', {quoteId:'reviewed-quote'}]]);
    await controller.tick();
    assert.equal(controller.status.lastAction, 'supply');
    assert.ok(requests.every(request => request.token === 'operator-only'));
    enforced = false;
    const previousWrites = requests.filter(r => r.body !== null).length;
    await controller.tick();
    assert.equal(requests.filter(r => r.body !== null).length, previousWrites);
    assert.match(controller.status.lastError!, /verified onchain custody/);
    assert.ok(requests.every(request => !request.path.includes('borrow')));
  } finally { controller.stop(); await new Promise<void>(resolve => api.close(() => resolve())); }
});
test('risk reduction takes priority, preserves reserve and never invents funding or originates borrowing', () => {
  assert.deepEqual(planAutonomousAction(pos, health, { supplyStock: false }), { kind: 'repay', path: '/repay', body: { amountUsdc: 10 } });
  assert.equal(planAutonomousAction({ ...pos, walletUsdc: 20 }, health, { supplyStock: true }), null);
  assert.equal(planAutonomousAction({ ...pos, weekendDeriskWindow: true, walletUsdc: 60 }, health, { supplyStock: true })?.kind, 'derisk');
});
test('repayment targets respect a stricter owner ceiling and remain bounded by application policy', () => {
  assert.deepEqual(planAutonomousAction({ ...pos, maxAgentLtvBps: 2000, walletUsdc: 100 }, health, { supplyStock: false }), { kind: 'repay', path: '/repay', body: { amountUsdc: 40 } });
  assert.deepEqual(planAutonomousAction({ ...pos, maxAgentLtvBps: 9000, walletUsdc: 100 }, health, { supplyStock: false }), { kind: 'repay', path: '/repay', body: { amountUsdc: 20 } });
  const weekend = { ...pos, debtUsdc: 25, maxAgentLtvBps: 1000, weekendDeriskWindow: true };
  assert.deepEqual(planAutonomousAction(weekend, health, { supplyStock: false }), { kind: 'repay', path: '/repay', body: { amountUsdc: 10 } }, 'cash insufficient for the owner target must not be treated as sufficient for the default weekend target');
  assert.deepEqual(planAutonomousAction({ ...weekend, walletUsdc: 35 }, health, { supplyStock: false }), { kind: 'derisk', path: '/friday-derisk', body: { targetLtvBps: 1000, maxRepaymentUsdc: 15.01 } });
});

test('controller supplies held stock when allocation has no executable spend, with opt-in and fresh NAV still required', async () => {
  const writes: Array<{ path: string; body: unknown }> = [];
  const observation = { ...pos, debtUsdc: 10, pendingStockUsdc: 1 };
  const api = createServer(async (req, res) => {
    assert.equal(req.headers['x-agent-token'], 'held-stock-operator');
    let content = ''; for await (const chunk of req) content += chunk;
    if (req.method === 'POST') writes.push({ path: req.url!, body: JSON.parse(content) });
    const body = req.url === '/api/health' ? health
      : req.url === '/api/position' ? observation
      : req.url === '/api/treasury/quote' ? { quoteId: 'budget-exhausted', repaymentUsdc: 0, stockAmountUsdc: 0, stock: { eligible: false, reason: 'Vault stock budget, daily allowance or protected reserve leaves no available stock spend.' } }
      : { ok: true };
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body));
  });
  await new Promise<void>(resolve => api.listen(0, '127.0.0.1', resolve));
  const apiUrl = 'http://127.0.0.1:' + (api.address() as { port: number }).port;
  const enabled = startAutonomy({ api: apiUrl, token: 'held-stock-operator', enabled: true, supplyStock: true });
  const disabled = startAutonomy({ api: apiUrl, token: 'held-stock-operator', enabled: true, supplyStock: false });
  try {
    await enabled.tick();
    assert.deepEqual(writes, [{ path: '/api/treasury/supply', body: { stockRaw: observation.tNvdacWalletRaw } }]);
    assert.equal(enabled.status.lastAction, 'supply');
    assert.equal(enabled.status.lastError, 'Vault stock budget, daily allowance or protected reserve leaves no available stock spend.');
    await disabled.tick();
    assert.equal(writes.length, 1, 'stock supply remains opt-in after a zero allocation quote');
    observation.mirroredFeedStale = true;
    await enabled.tick();
    assert.equal(writes.length, 1, 'a zero allocation quote never bypasses fresh NAV');
    assert.equal(observation.pendingStockUsdc, 1, 'pending owner authorization is preserved');
  } finally { enabled.stop(); disabled.stop(); await new Promise<void>(resolve => api.close(() => resolve())); }
});

test('a blocked stock quote retains safe guidance, makes no allocation and clears after recovery', async () => {
  const writes: string[] = [];
  const observation = { ...pos, debtUsdc: 10, pendingStockUsdc: 1, tNvdacWalletRaw: '0' };
  const unavailable = 'Stock desk NAV, inventory or treasury allowances are unavailable; stock remains pending.';
  let quote = { quoteId: 'pending-stock', repaymentUsdc: 0, stockAmountUsdc: 0, stock: { eligible: false, reason: unavailable } };
  const api = createServer(async (req, res) => {
    for await (const _chunk of req) { /* Drain the request body. */ }
    if (req.method === 'POST') writes.push(req.url!);
    const body = req.url === '/api/health' ? health
      : req.url === '/api/position' ? observation
      : req.url === '/api/treasury/quote' ? quote : { ok: true };
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body));
  });
  await new Promise<void>(resolve => api.listen(0, '127.0.0.1', resolve));
  const controller = startAutonomy({ api: 'http://127.0.0.1:' + (api.address() as { port: number }).port, token: 'blocked-stock-operator', enabled: true, supplyStock: true });
  try {
    await controller.tick();
    assert.deepEqual(writes, []);
    assert.equal(controller.status.lastAction, null);
    assert.equal(controller.status.lastError, unavailable);
    quote.stock.reason = 'HTTP failed: https://user:secret@provider.example/private?token=secret';
    await controller.tick();
    assert.deepEqual(writes, []);
    assert.equal(controller.status.lastError, 'Stock allocation is unavailable; stock remains pending.');
    quote = { ...quote, stockAmountUsdc: 1, stock: { eligible: true, reason: 'Desk inventory, NAV and treasury allowances verified at quote time.' } };
    await controller.tick();
    assert.deepEqual(writes, ['/api/treasury/allocate']);
    assert.equal(controller.status.lastAction, 'allocate');
    assert.equal(controller.status.lastError, null);
  } finally { controller.stop(); await new Promise<void>(resolve => api.close(() => resolve())); }
});
test('allocation precedes optional collateral supply and supply needs an explicit opt-in and fresh NAV', () => {
  const safe = { ...pos, debtUsdc: 10 };
  assert.equal(planAutonomousAction({ ...safe, pendingStockUsdc: 2.5 }, health, { supplyStock: true })?.kind, 'allocate');
  assert.equal(planAutonomousAction(safe, health, { supplyStock: false }), null);
  assert.equal(planAutonomousAction(safe, health, { supplyStock: true })?.kind, 'supply');
  assert.equal(planAutonomousAction({ ...safe, mirroredFeedStale: true }, health, { supplyStock: true }), null);
});
