// Read-only rehearsal: never send treasury transactions from a smoke test.
const api = process.env.AGENT_API_URL ?? 'http://localhost:3001';
for (const path of ['/api/health', '/api/position', '/api/risk', '/api/ledger']) {
  const response = await fetch(api + path);
  const result = await response.json();
  console.log(response.status, path, JSON.stringify(result, null, 2));
  if (!response.ok) process.exitCode = 1;
}
const challenge = await fetch(api + '/api/brief', { method: 'POST' });
console.log(challenge.status, '/api/brief', JSON.stringify(await challenge.json(), null, 2));
if (challenge.status !== 402) process.exitCode = 1;
console.log('Read-only rehearsal finished. Use the separate buyer script and operator controls for actual testnet execution.');
