import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { VerificationProvider } from '../scripts/lib/verification-provider.mjs';

async function fixture(t, handler, options = {}) {
  const requests = [];
  const server = createServer(async (request, response) => {
    let body = ''; for await (const part of request) body += part;
    const payload = JSON.parse(body); requests.push({ payload, at: Date.now() });
    assert.ok(!Array.isArray(payload), 'Rate accounting must cover individual RPC calls.');
    if (payload.method === 'eth_chainId') response.end(JSON.stringify({ jsonrpc: '2.0', id: payload.id, result: '0x14a34' }));
    else handler(payload, response);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const provider = new VerificationProvider(`http://127.0.0.1:${server.address().port}`, { spacingMs: 15, retryDelayMs: 1, ...options });
  t.after(async () => { provider.destroy(); await new Promise(resolve => server.close(resolve)); });
  assert.equal((await provider.getNetwork()).chainId, 84532n);
  return { provider, requests };
}
const reply = (payload, response, result) => response.end(JSON.stringify({ jsonrpc: '2.0', id: payload.id, ...result }));

test('verification RPC serializes and spaces concurrent reads without batching', async t => {
  const { provider, requests } = await fixture(t, (payload, response) => reply(payload, response, { result: '0x1' }), { spacingMs: 30 });
  assert.deepEqual(await Promise.all(Array.from({ length: 4 }, () => provider.send('eth_blockNumber', []))), ['0x1', '0x1', '0x1', '0x1']);
  for (let i = 1; i < requests.length; i++) assert.ok(requests[i].at - requests[i - 1].at >= 20, 'Concurrent reads must not burst the endpoint.');
});

test('verification RPC retries structured throttle responses and HTTP429 within a fixed bound', async t => {
  let attempts = 0;
  const { provider } = await fixture(t, (payload, response) => {
    attempts++;
    if (attempts === 1) { response.writeHead(429); response.end('rate limited'); }
    else if (attempts === 2) reply(payload, response, { error: { code: -32007, message: 'request limit reached' } });
    else reply(payload, response, { result: '0x2' });
  });
  assert.equal(await provider.send('eth_blockNumber', []), '0x2'); assert.equal(attempts, 3);
});

test('verification RPC stops after three throttle retries and never retries a real revert', async t => {
  const counts = { eth_blockNumber: 0, eth_call: 0 };
  const { provider } = await fixture(t, (payload, response) => {
    counts[payload.method]++;
    reply(payload, response, { error: payload.method === 'eth_call' ? { code: 3, message: 'execution reverted', data: '0x' } : { code: -32007, message: 'request limit reached' } });
  });
  await assert.rejects(provider.send('eth_blockNumber', [])); assert.equal(counts.eth_blockNumber, 4);
  await assert.rejects(provider.send('eth_call', [{ to: '0x1111111111111111111111111111111111111111', data: '0x' }, 'latest']));
  assert.equal(counts.eth_call, 1);
});
