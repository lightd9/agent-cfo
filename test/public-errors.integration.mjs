import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { encodeAbiParameters, encodeFunctionData, parseAbi } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { createArtifact } from '../apps/agent/src/research/contract.ts';

// All keys, endpoints and signed bytes below are disposable fixture strings.
// No .env is loaded and no RPC/facilitator requests leave this local mock.
const directory = await mkdtemp(join(tmpdir(), 'cfo-public-errors-'));
const key = '0x' + '11'.repeat(32);
const operator = privateKeyToAccount(key).address;
const vault = '0x' + '33'.repeat(20);
const hub = '0x' + '44'.repeat(20);
const desk = '0x' + '55'.repeat(20);
const stock = '0x' + '66'.repeat(20);
const buyer = privateKeyToAccount('0x' + '88'.repeat(32));
const payer = buyer.address;
const asset = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
const raw = '0x02' + 'ab'.repeat(200);
const rpcPathSecret = 'rpc-private-path-key';
const rpcQuerySecret = 'rpc-private-query-key';
const facilitatorSecret = 'facilitator-private-path-key';
const providerUrl = 'https://private-user:private-password@provider.invalid/private-endpoint?api_key=private-query-key';
const sensitiveDiagnostic = `HTTP request failed: ${providerUrl}\nAuthorization: Bearer private-header-key\nRequest body: {"method":"eth_sendRawTransaction","params":["${raw}"]}`;
const forbidden = [rpcPathSecret, rpcQuerySecret, facilitatorSecret, providerUrl, 'private-user', 'private-password', 'private-query-key', 'private-header-key', raw, 'eth_sendRawTransaction', 'Authorization:', 'Request body:'];
let failRpc = true;
let facilitatorMode = 'http-error';
let verifyCalls = 0;
let settleCalls = 0;
const functionValues = {
  owner: ['address', '0x' + '77'.repeat(20)], operator: ['address', operator],
  hub: ['address', hub], desk: ['address', desk], collateral: ['address', stock], loanToken: ['address', asset],
  maxAgentLtvBps: ['uint256', 4000n], maxBorrowUsdc: ['uint256', 500_000_000n],
  operatingReserveFloorUsdc: ['uint256', 20_000_000n], borrowPaused: ['bool', false],
};
const selectors = new Map(Object.entries(functionValues).map(([name, [type, value]]) => {
  const abi = parseAbi([`function ${name}() view returns (${type})`]);
  return [encodeFunctionData({ abi, functionName: name }), encodeAbiParameters([{ type }], [value])];
}));
const fixture = createServer(async (req, res) => {
  let text = '';
  for await (const chunk of req) text += chunk;
  res.setHeader('content-type', 'application/json');
  if (req.url.startsWith('/rpc/')) {
    const body = JSON.parse(text);
    if (failRpc) {
      res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, error: { code: -32000, message: sensitiveDiagnostic } }));
      return;
    }
    const result = body.method === 'eth_chainId' ? '0x14a34'
      : body.method === 'eth_call' ? selectors.get(body.params[0].data) : undefined;
    assert.ok(result !== undefined, `Unexpected fixture RPC method ${body.method}`);
    res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result }));
    return;
  }
  assert.ok(req.url.startsWith('/facilitator/'));
  if (req.url.endsWith('/verify')) {
    verifyCalls++;
    if (facilitatorMode === 'http-error') { res.statusCode = 502; res.end(JSON.stringify({ error: sensitiveDiagnostic })); return; }
    if (facilitatorMode === 'invalid') { res.end(JSON.stringify({ isValid: false, invalidReason: sensitiveDiagnostic })); return; }
    if (facilitatorMode === 'malformed') { res.end(sensitiveDiagnostic); return; }
    res.end(JSON.stringify({ isValid: true, payer }));
    return;
  }
  assert.ok(req.url.endsWith('/settle'));
  settleCalls++;
  res.end(JSON.stringify({ success: false, errorReason: sensitiveDiagnostic }));
});
let child;
function assertPrivate(body) {
  const serialized = JSON.stringify(body);
  for (const secret of forbidden) assert.ok(!serialized.includes(secret), `Public API leaked fixture diagnostic ${secret.slice(0, 40)}`);
}
async function serve(server) {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return server.address().port;
}
async function payment(order, changes = {}) {
  const authorization = { from: payer, to: vault, value: '5000000', validAfter: '0', validBefore: String(Math.floor(Date.parse(order.expiresAt) / 1000)), nonce: order.nonce };
  const signature = await buyer.signTypedData({ domain: { name: 'USDC', version: '2', chainId: 84532, verifyingContract: asset },
    types: { TransferWithAuthorization: [{ name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' }, { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' }] },
    primaryType: 'TransferWithAuthorization', message: { ...authorization, value: 5_000_000n, validAfter: 0n, validBefore: BigInt(authorization.validBefore) } });
  return JSON.stringify({ x402Version: 2, scheme: 'exact', network: 'eip155:84532', ...changes, payload: { signature, authorization } });
}
try {
  const reference = JSON.parse(await readFile(resolve('docs/research/reference-brief.json'), 'utf8'));
  const research = structuredClone(reference.payload);
  research.evidenceCheckedAt = new Date().toISOString();
  research.generatedAt = research.evidenceCheckedAt;
  research.generation = { ...research.generation, method: 'openai', model: 'isolated-fixture', responseId: 'fixture-only-response', provider: 'fixture' };
  const artifactPath = join(directory, 'fixture-artifact.json');
  await writeFile(artifactPath, JSON.stringify(createArtifact(research)));
  const fixturePort = await serve(fixture);
  const probe = createServer();
  const port = await serve(probe);
  await new Promise(resolve => probe.close(resolve));
  const api = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['--import', 'tsx', 'apps/agent/src/server.ts'], {
    env: { ...process.env, MODE: 'testnet', NODE_ENV: 'production', AGENT_PORT: String(port), AGENT_BIND_HOST: '127.0.0.1',
      AGENT_STORE_DRIVER: 'json', AGENT_STORE_PATH: join(directory, 'state.json'), AGENT_API_TOKEN: 'public-error-fixture-operator',
      AGENT_AUTONOMY_ENABLED: 'false', AGENT_AUTONOMY_SUPPLY_STOCK: 'false', ALLOW_LEGACY_TESTNET_EXECUTION: 'false',
      AGENT_PRIVATE_KEY: key, AGENT_TREASURY_VAULT_ADDRESS: vault, T_NVDAC_ADDRESS: stock,
      TEST_LENDING_HUB_ADDRESS: hub, TEST_STOCK_DESK_ADDRESS: desk, MIRRORED_NAV_FEED_ADDRESS: '0x' + 'aa'.repeat(20), X402_PAY_TO_ADDRESS: vault,
      BASE_SEPOLIA_RPC_URL: `http://127.0.0.1:${fixturePort}/rpc/${rpcPathSecret}?api_key=${rpcQuerySecret}`,
      X402_FACILITATOR_URL: `http://127.0.0.1:${fixturePort}/facilitator/${facilitatorSecret}`,
      RESEARCH_ARTIFACT_PATH: artifactPath,
    }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let diagnostic = '';
  child.stdout.on('data', data => diagnostic += data); child.stderr.on('data', data => diagnostic += data);
  let health;
  for (let attempt = 0; attempt < 200; attempt++) {
    try { const response = await fetch(api + '/api/health', { signal: AbortSignal.timeout(1500) }); if (response.ok) { health = await response.json(); break; } } catch {}
    if (child.exitCode !== null) throw new Error(diagnostic);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(health, diagnostic);
  assertPrivate(health);
  assert.equal(health.rpcConfigured, true);
  assert.equal(health.rpc, undefined);
  assert.equal(health.x402.facilitatorConfigured, true);
  assert.equal(health.x402.facilitator, undefined);
  assert.equal(health.executionReady, false);
  assert.match(health.mandateError, /RPC connection and vault deployment/);
  for (const path of ['/api/position', '/api/risk']) {
    const response = await fetch(api + path);
    const body = await response.json();
    assert.equal(response.status, 503);
    assertPrivate(body);
    assert.match(body.error, /RPC connection.*retry/);
  }
  // Request validation remains actionable while the RPC is unavailable.
  const malformed = await fetch(api + '/api/borrow', { method: 'POST', headers: { 'x-agent-token': 'public-error-fixture-operator' }, body: '{' });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).error, 'Request body must contain valid JSON.');
  failRpc = false;
  const readyHealth = await (await fetch(api + '/api/health')).json();
  assert.equal(readyHealth.executionReady, true, JSON.stringify(readyHealth));
  assertPrivate(readyHealth);
  const offered = await fetch(api + '/api/brief', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ payer }) });
  assert.equal(offered.status, 402);
  const order = (await offered.json()).order;
  async function rejectPayment(header, status = 402) {
    const response = await fetch(api + '/api/brief', { method: 'POST', headers: { 'x-payment': header, 'content-type': 'application/json' }, body: JSON.stringify({ orderId: order.orderId }) });
    const body = await response.json();
    assert.equal(response.status, status);
    assertPrivate(body);
    assert.equal(body.recoveryToken, undefined);
    if (status === 402) assert.match(body.error, /Keep the original signed request/);
    assert.equal(response.headers.has('payment-required'), false, 'An uncertain or malformed payment must not invite a replacement purchase.');
    return body;
  }
  for (const mode of ['http-error', 'invalid', 'malformed']) {
    facilitatorMode = mode;
    assert.match((await rejectPayment(await payment(order))).reason, /Payment verifier rejected.*original signed payment/);
  }
  assert.equal(verifyCalls, 3);
  assert.equal(settleCalls, 0, 'Rejected verification never reaches settlement.');
  assert.match((await rejectPayment(await payment(order, { x402Version: providerUrl }), 400)).error, /Invalid original buyer signature/);
  assert.match((await rejectPayment(await payment(order, { network: sensitiveDiagnostic.replaceAll('\n', ' ') }), 400)).error, /Invalid original buyer signature/);
  facilitatorMode = 'settle-error';
  assert.match((await rejectPayment(await payment(order))).reason, /original signed payment.*do not create a second payment/);
  assert.equal(settleCalls, 1, 'Settlement is only the local mock; it never submits a transaction.');
  console.log('PASS: public health, mandate/RPC failures and x402 verify/settle failures hide configured credentials and signed bytes while preserving actionable guidance.');
} finally {
  if (child && child.exitCode === null && child.signalCode === null) { const ended = once(child, 'exit'); child.kill(); await ended; }
  fixture.closeAllConnections();
  await new Promise(resolve => fixture.close(resolve));
  await rm(directory, { recursive: true, force: true });
}
