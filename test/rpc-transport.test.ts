import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test, type TestContext } from 'node:test';
import { createPublicClient, createWalletClient } from 'viem';
import { baseSepolia } from 'viem/chains';
import { createTreasuryRpcTransport } from '../apps/agent/src/rpc-transport.ts';

async function fixture(t: TestContext, handler: (payload: any, response: any) => void) {
  const requests: Array<{ method: string; at: number }> = [];
  const starts: number[] = [];
  const server = createServer(async (request, response) => {
    let body = ''; for await (const part of request) body += part;
    const payload = JSON.parse(body);
    assert.ok(!Array.isArray(payload), 'Each actual HTTP request must pass through the shared gate.');
    requests.push({ method: payload.method, at: performance.now() });
    response.setHeader('content-type', 'application/json');
    handler(payload, response);
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const transport = createTreasuryRpcTransport(`http://127.0.0.1:${(server.address() as { port: number }).port}`, (input, init) => {
    starts.push(performance.now());
    return fetch(input, init);
  });
  return {
    publicClient: createPublicClient({ chain: baseSepolia, transport: transport() }),
    walletClient: createWalletClient({ chain: baseSepolia, transport: transport() }),
    requests,
    starts,
  };
}
const reply = (payload: any, response: any, result: Record<string, unknown>) => response.end(JSON.stringify({ jsonrpc: '2.0', id: payload.id, ...result }));

test('treasury RPC spaces concurrent public and wallet preparation requests through one gate', async t => {
  const { publicClient, walletClient, requests, starts } = await fixture(t, (payload, response) => reply(payload, response, { result: '0x1' }));
  const results = await Promise.all([
    publicClient.request({ method: 'eth_blockNumber' }),
    walletClient.request({ method: 'eth_gasPrice' }),
    publicClient.request({ method: 'eth_getBalance', params: ['0x1111111111111111111111111111111111111111', 'latest'] }),
    walletClient.request({ method: 'eth_estimateGas', params: [{ to: '0x1111111111111111111111111111111111111111' }] }),
  ]);
  assert.deepEqual(results, ['0x1', '0x1', '0x1', '0x1']);
  assert.equal(requests.length, 4);
  assert.equal(starts.length, 4);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= 140, 'Separate clients must not burst actual HTTP request starts.');
  assert.ok(starts.at(-1)! - starts[0] >= 430, 'The shared default gate must pace the complete mixed burst.');
});

test('a failed RPC request neither retries a genuine revert nor poisons later queued requests', async t => {
  const { publicClient, walletClient, requests } = await fixture(t, (payload, response) => reply(payload, response, payload.method === 'eth_call'
    ? { error: { code: 3, message: 'execution reverted', data: '0x' } }
    : { result: '0x2' }));
  const results = await Promise.allSettled([
    publicClient.request({ method: 'eth_call', params: [{ to: '0x1111111111111111111111111111111111111111', data: '0x' }, 'latest'] }),
    walletClient.request({ method: 'eth_gasPrice' }),
    publicClient.request({ method: 'eth_blockNumber' }),
  ]);
  assert.deepEqual(results.map(result => result.status), ['rejected', 'fulfilled', 'fulfilled']);
  assert.equal(requests.filter(request => request.method === 'eth_call').length, 1);
  assert.equal(await walletClient.request({ method: 'eth_estimateGas', params: [{ to: '0x1111111111111111111111111111111111111111' }] }), '0x2');
  assert.equal(requests.length, 4);
});

test('treasury RPC retries throttling once with backoff and remains usable after exhaustion', async t => {
  const { publicClient, walletClient, requests } = await fixture(t, (payload, response) => reply(payload, response, payload.method === 'eth_blockNumber'
    ? { error: { code: -32007, message: 'request limit reached' } }
    : { result: '0x3' }));
  await assert.rejects(publicClient.request({ method: 'eth_blockNumber' }));
  const attempts = requests.filter(request => request.method === 'eth_blockNumber');
  assert.equal(attempts.length, 2, 'Retry count must remain bounded to one.');
  assert.ok(attempts[1].at - attempts[0].at >= 1_100, 'Throttle retries must back off rather than repeat the burst.');
  assert.equal(await walletClient.request({ method: 'eth_gasPrice' }), '0x3');
});
