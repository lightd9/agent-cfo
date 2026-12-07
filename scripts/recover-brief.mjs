// Recover an interrupted x402 purchase without signing a fresh payment.
// node scripts/recover-brief.mjs <saved-request.json> [settlement-tx-hash]
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ensurePrivateDirectory, writePrivateFile } from './lib/private-files.mjs';

const [requestPath, txHash] = process.argv.slice(2);
if (!requestPath || (txHash && !/^0x[0-9a-fA-F]{64}$/.test(txHash))) {
  console.error('Usage: node scripts/recover-brief.mjs <saved-request.json> [settlement-tx-hash]');
  process.exit(1);
}
const saved = JSON.parse(await readFile(requestPath, 'utf8'));
const api = process.env.AGENT_API_URL ?? saved.api;
if (!/^https?:\/\//.test(api ?? '') || typeof saved.header !== 'string') throw new Error('Saved request must contain an API URL and the original signed request.');
const response = await fetch(`${api}/api/brief`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Payment': saved.header, ...(txHash ? { 'X-Settlement-Transaction': txHash } : {}) },
  body: JSON.stringify(saved.body ?? (saved.order?.orderId ? { orderId: saved.order.orderId } : {})),
});
const result = await response.json();
if (!response.ok) {
  console.error(`Recovery pending (${response.status}):`, result.error ?? result.reason);
  process.exit(1);
}
if (!result.recoveryToken || !result.payment?.txHash) throw new Error('Recovered delivery is missing its retrieval credential; preserve the original request.');
const outbox = resolve('apps/agent/data/payment-outbox');
ensurePrivateDirectory(outbox);
const receiptFile = resolve(outbox, `${result.payment.txHash}.receipt.json`);
writePrivateFile(receiptFile, JSON.stringify({ api, brief: result, savedAt: new Date().toISOString() }, null, 2));
console.log(`Brief recovered. Settlement tx: ${result.payment.txHash}`);
console.log(`Private brief and recovery credential saved locally: ${receiptFile}`);
