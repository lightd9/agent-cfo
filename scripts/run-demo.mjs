// scripts/run-demo.mjs — Agent CFO end-to-end demo (simulation by default)
// Usage:
//   1. cd apps/agent && node src/server.ts   (or npm run dev)
//   2. node scripts/run-demo.mjs
// In simulation mode every txHash starts `sim-` — for LOCAL TESTING ONLY.
// In testnet mode (MODE=testnet + deployed addresses) the same script
// exercises REAL Sepolia transactions — use those txs in the Loom.
const API = process.env.AGENT_API_URL ?? 'http://localhost:3001';
async function call(path, body, headers = {}) {
  const r = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json();
  console.log(`\n${r.status} ${path}`, JSON.stringify(j, null, 2).slice(0, 1200));
  return { status: r.status, j };
}
console.log('Agent CFO demo —', API);
await call('/api/health');
await call('/api/position');
// 1. Earn: x402 brief — first 402, then paid
await call('/api/brief', {});
await call('/api/brief', {}, { 'X-Payment': 'demo-payment-proof-sepolia' });
// 2. Borrow — $80 weekday / $60 weekend (30% cap, feed frozen Sat/Sun)
const pos0 = await call('/api/position');
const borrowAmt = pos0.j.weekendFreeze ? 60 : 80;
await call('/api/borrow', { amountUsdc: borrowAmt });
// 3. Pay $12 compute
await call('/api/spend', { amountUsdc: 12, category: 'compute' });
// 4. Earn $10 revenue — split 50/30/20
await call('/api/earn', { amountUsdc: 10 });
// 5. Simulate -15% drop
await call('/api/simulate-drop', { dropPct: 15 });
// 6. Friday de-risk
await call('/api/friday-derisk', {});
await call('/api/ledger');
console.log('\nDone. Check /api/position + ledger above. In simulation mode, txs are sim- only.');
