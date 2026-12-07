import assert from 'node:assert/strict';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import { GET, POST } from '../apps/web/app/api/[...path]/route.ts';

const safeError = { error: 'Agent service unavailable. Check the backend connection and retry.' };
const context = (path: string[]) => ({ params: Promise.resolve({ path }) });

async function withUpstream(upstream: string, run: () => Promise<void>) {
  const previous = process.env.AGENT_API_URL;
  process.env.AGENT_API_URL = upstream;
  try { await run(); }
  finally {
    if (previous === undefined) delete process.env.AGENT_API_URL;
    else process.env.AGENT_API_URL = previous;
  }
}

test('proxy conceals credentials from a real fetch URL rejection', async () => {
  // Native fetch rejects this URL before sending any network request. Its
  // error.message includes the entire credential-bearing URL.
  await withUpstream('http://fixture-user:fixture-password@127.0.0.1:1/private-api?key=fixture-key', async () => {
    const response = await GET(new NextRequest('http://localhost/api/health'), context(['health']));
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), safeError);
  });
});

test('proxy handles malformed private upstream configuration without exposing it', async () => {
  await withUpstream('http://fixture-user:fixture-password@[private-host', async () => {
    const response = await GET(new NextRequest('http://localhost/api/health'), context(['health']));
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), safeError);
  });
});

test('proxy conceals errors while consuming a signed request body', async () => {
  await withUpstream('http://127.0.0.1:1', async () => {
    const body = new ReadableStream({
      start(controller) { controller.error(new Error('Authorization: Bearer fixture-secret; signed bytes 0xdeadbeef')); },
    });
    const request = new NextRequest('http://localhost/api/brief', { method: 'POST', body, duplex: 'half' } as RequestInit);
    const response = await POST(request, context(['brief']));
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), safeError);
  });
});

test('proxy still forwards payment and operator requests to the actual upstream', async () => {
  const payload = JSON.stringify({ amountUsdc: 5 });
  let observed: { url?: string; method?: string; headers: IncomingHttpHeaders; body: string } | undefined;
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    observed = { url: request.url, method: request.method, headers: request.headers, body };
    response.writeHead(402, { 'content-type': 'application/json', 'payment-required': 'fixture-payment-terms' });
    response.end(JSON.stringify({ error: 'Payment Required' }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    await withUpstream(`http://127.0.0.1:${address.port}`, async () => {
      const request = new NextRequest('http://localhost/api/brief?receipt=fixture-receipt', {
        method: 'POST', body: payload,
        headers: { 'content-type': 'application/json', authorization: 'Bearer fixture-recovery-token',
          'x-agent-token': 'fixture-operator-token', 'x-payment': 'fixture-signed-payment' },
      });
      const response = await POST(request, context(['brief']));
      assert.equal(response.status, 402);
      assert.equal(response.headers.get('payment-required'), 'fixture-payment-terms');
      assert.deepEqual(await response.json(), { error: 'Payment Required' });
      assert.ok(observed);
      assert.equal(observed.url, '/api/brief?receipt=fixture-receipt');
      assert.equal(observed.method, 'POST');
      assert.equal(observed.headers.authorization, 'Bearer fixture-recovery-token');
      assert.equal(observed.headers['x-agent-token'], 'fixture-operator-token');
      assert.equal(observed.headers['x-payment'], 'fixture-signed-payment');
      assert.equal(observed.body, payload);
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
