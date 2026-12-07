import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { encodeEventTopics, encodeAbiParameters, parseAbi } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { createArtifact } from '../apps/agent/src/research/contract.ts';

const directory = await mkdtemp(join(tmpdir(), 'agent-cfo-test-'));
const storePath = join(directory, 'state.json');
const artifactPath = join(directory, 'fixture-artifact.json');
const buyer = privateKeyToAccount(`0x${'2'.padStart(64, '0')}`);
const payer = buyer.address;
const operatorKey = `0x${'1'.padStart(64, '0')}`;
const recipient = privateKeyToAccount(operatorKey).address;
const reservation = createServer();
await new Promise(done => reservation.listen(0, '127.0.0.1', done));
const port = reservation.address().port;
await new Promise(done => reservation.close(done));
const api = 'http://127.0.0.1:' + port;
let child;
let ready = false;
async function start(extraEnv = {}) {
  ready = false;
  // Windows terminates a process on child.kill('SIGTERM') without delivering
  // Node's signal handlers. Use IPC to exercise the server's orderly shutdown
  // and release its accounting lease before restarting the fixture.
  const entrypoint = `
    process.on('message', message => {
      if (message === 'shutdown' && !process.emit('SIGTERM')) process.exit(0);
    });
    await import('./apps/agent/src/server.ts');
  `;
  const current = child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', entrypoint], {
    cwd: resolve('.'), stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    env: { ...process.env, MODE: 'simulation', NODE_ENV: 'production', AGENT_PORT: String(port), AGENT_BIND_HOST: '127.0.0.1', AGENT_STORE_PATH: storePath, AGENT_STORE_DRIVER: 'json', ALLOW_LEGACY_TESTNET_EXECUTION: 'true', AGENT_API_TOKEN: 'integration-test-operator-key', RESEARCH_ARTIFACT_PATH: artifactPath, X402_PAY_TO_ADDRESS: recipient, AGENT_AUTONOMY_ENABLED: 'false', ...extraEnv },
  });
  let errors = '';
  let listening = false;
  current.stderr.on('data', data => errors += data);
  current.stdout.on('data', data => {
    errors += data;
    listening ||= errors.includes(`Agent CFO server on ${api}`);
  });
  for (let attempt = 0; attempt < 400; attempt++) {
    if (current.exitCode !== null || current.signalCode !== null) throw new Error('API exited: ' + errors);
    try { if (listening && (await fetch(api + '/api/health')).ok) { ready = true; return; } } catch {}
    await new Promise(done => setTimeout(done, 100));
  }
  throw new Error('API startup timed out: ' + errors);
}
async function stop() {
  const current = child, wasReady = ready;
  child = null;
  ready = false;
  if (!current || current.exitCode !== null || current.signalCode !== null) return;
  const exited = once(current, 'exit');
  const fallback = setTimeout(() => current.kill('SIGKILL'), 5_000);
  try {
    if (current.connected) current.send('shutdown', error => { if (error) current.kill('SIGKILL'); });
    else current.kill('SIGKILL');
    await exited;
    if (wasReady) assert.equal(current.exitCode, 0, 'API fixture must finish orderly shutdown before restarting its accounting store');
  } finally { clearTimeout(fallback); }
}
async function post(path, body = {}, extra = {}) {
  const response = await fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json', ...extra }, body: JSON.stringify(body) });
  return { status: response.status, headers: response.headers, body: await response.json() };
}
try {
  const reference = JSON.parse(await readFile(resolve('docs/research/reference-brief.json'), 'utf8'));
  const payload = structuredClone(reference.payload);
  payload.evidenceCheckedAt = new Date().toISOString();
  payload.generatedAt = payload.evidenceCheckedAt;
  payload.generation = { ...payload.generation, method: 'openai', model: 'isolated-fixture', responseId: 'fixture-only-response', provider: 'fixture' };
  const artifact = createArtifact(payload);
  await writeFile(artifactPath, JSON.stringify(artifact));
  await start();
  assert.equal((await (await fetch(api + '/api/health')).json()).apiVersion, 2);
  assert.equal((await post('/api/earn', { amountUsdc: 10 })).status, 401);
  const challenge = await post('/api/brief', { payer });
  assert.equal(challenge.status, 402);
  assert.ok(challenge.headers.get('payment-required'));
  assert.equal(challenge.body.accepts[0].network, 'eip155:84532');
  assert.equal((await post('/api/brief', {}, { 'x-payment': 'not-a-payment' })).status, 409);
  const paid = await post('/api/brief', { orderId: challenge.body.order.orderId }, { 'x-payment': 'demo-payment-proof-sepolia' });
  assert.equal(paid.status, 200);
  assert.equal(paid.body.payment.mode, 'simulation');
  assert.ok(paid.body.payment.txHash.startsWith('sim-'));
  assert.equal(paid.body.allocation.toOperatingReserveUsdc, 2.5);
  assert.equal(paid.body.allocation.toDebtRepaymentUsdc, 1.5);
  assert.equal(paid.body.allocation.toStockUsdc, 1);
  assert.equal(paid.body.artifact.artifactHash, artifact.artifactHash);
  const key = paid.body.payment.txHash;
  await stop();
  await start();
  assert.equal((await fetch(api + '/api/brief?txHash=' + encodeURIComponent(key))).status, 404, 'public receipt hashes cannot unlock paid content');
  const recovered = await (await fetch(api + '/api/brief?txHash=' + encodeURIComponent(key), { headers: { authorization: 'Bearer ' + paid.body.recoveryToken } })).json();
  assert.equal(recovered.payment.txHash, key);
  const ledger = await (await fetch(api + '/api/ledger')).json();
  assert.equal(ledger.ledger.length, 1);
  assert.equal(ledger.ledger[0].execution, 'simulation');
  const auth = { 'x-agent-token': 'integration-test-operator-key' };
  assert.equal((await post('/api/earn', { amountUsdc: -1 }, auth)).status, 400);
  assert.equal((await post('/api/treasury/allocate', {}, auth)).status, 409);
  const snapshot = await readFile(storePath, 'utf8');
  assert.equal((await post('/api/simulate-drop', { dropPct: 15 })).status, 200);
  assert.equal(await readFile(storePath, 'utf8'), snapshot, 'risk scenario must not change the stored treasury');
  await stop();
  const txHash = '0x' + 'a'.repeat(64);
  const blockHash = '0x' + 'b'.repeat(64);
  let receiptStatus = '0x1';
  let receiptLogs = [];
  const rpc = createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk;
    const request = JSON.parse(body);
    res.setHeader('content-type', 'application/json');
    if (request.method === 'eth_call') { res.end(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: '0x' + '0'.repeat(64) })); return; }
    res.end(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: { transactionHash: txHash, blockHash, blockNumber: '0x1', transactionIndex: '0x0', from: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', cumulativeGasUsed: '0x5208', gasUsed: '0x5208', effectiveGasPrice: '0x1', contractAddress: null, logs: receiptLogs, logsBloom: '0x' + '0'.repeat(512), status: receiptStatus, type: '0x2' } }));
  });
  await new Promise(done => rpc.listen(0, '127.0.0.1', done));
  try {
    const state = JSON.parse(await readFile(storePath, 'utf8'));
    delete state.context;
    state.pendingExecution = { kind: 'borrow', amountUsdc: 7, txHash, createdAt: new Date().toISOString() };
    await writeFile(storePath, JSON.stringify(state));
    await start({ MODE: 'testnet', BASE_SEPOLIA_RPC_URL: 'http://127.0.0.1:' + rpc.address().port });
    const recoveredAction = await post('/api/earn', {}, auth);
    assert.equal(recoveredAction.status, 409);
    assert.match(recoveredAction.body.error, /Manual revenue injection/, JSON.stringify(recoveredAction.body));
    let persisted = JSON.parse(await readFile(storePath, 'utf8'));
    assert.equal(persisted.pendingExecution, null);
    assert.equal(persisted.state.workingCashUsdc, 7);
    assert.equal(persisted.ledger.filter(entry => entry.txHash === txHash).length, 1);
    await post('/api/earn', {}, auth);
    persisted = JSON.parse(await readFile(storePath, 'utf8'));
    assert.equal(persisted.ledger.filter(entry => entry.txHash === txHash).length, 1);
    await stop();
    persisted.pendingExecution = { kind: 'buy', amountUsdc: 1, txHash: null, createdAt: new Date().toISOString() };
    await writeFile(storePath, JSON.stringify(persisted));
    await start({ MODE: 'testnet' });
    const locked = await post('/api/earn', {}, auth);
    assert.equal(locked.status, 409);
    assert.match(locked.body.error, /operator reconciliation/);
    await stop();
    persisted.pendingExecution = { kind: 'buy', amountUsdc: 1, txHash: null, phase: 'preparing', createdAt: new Date().toISOString() };
    await writeFile(storePath, JSON.stringify(persisted));
    await start({ MODE: 'testnet' });
    assert.equal((await (await fetch(api + '/api/health')).json()).pendingExecution, null, 'new interrupted preparation cannot have broadcast and releases its lock');
    await stop();
    const key = '0x' + '0'.repeat(63) + '1';
    const payTo = privateKeyToAccount(key).address;
    const nonce = '0x' + 'c'.repeat(64);
    const authorization = { from: payer, to: payTo, value: '5000000', validAfter: '0', validBefore: '1', nonce };
    const signature = await buyer.signTypedData({ domain: { name: 'USDC', version: '2', chainId: 84532, verifyingContract: '0x036CbD53842c5426634e7929541eC2318f3dCF7e' },
      types: { TransferWithAuthorization: [{ name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' }, { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' }] },
      primaryType: 'TransferWithAuthorization', message: { ...authorization, value: 5_000_000n, validAfter: 0n, validBefore: 1n } });
    const signedRequest = Buffer.from(JSON.stringify({ x402Version: 2, scheme: 'exact', network: 'eip155:84532', payload: { authorization, signature } })).toString('base64');
    const requestKey = createHash('sha256').update(Buffer.from(signedRequest, 'base64')).digest('hex');
    delete persisted.context;
    persisted.pendingExecution = null;
    persisted.paymentRequests[requestKey] = { payer, nonce, txHash: null, mode: 'testnet' };
    await writeFile(storePath, JSON.stringify(persisted));
    const usdc = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
    const eventAbi = parseAbi(['event Transfer(address indexed from, address indexed to, uint256 value)', 'event AuthorizationUsed(address indexed authorizer, bytes32 indexed nonce)']);
    receiptLogs = [
      { address: usdc, topics: encodeEventTopics({ abi: eventAbi, eventName: 'Transfer', args: { from: payer, to: payTo } }), data: encodeAbiParameters([{ type: 'uint256' }], [5_000_000n]) },
      { address: usdc, topics: encodeEventTopics({ abi: eventAbi, eventName: 'AuthorizationUsed', args: { authorizer: payer, nonce } }), data: '0x' },
    ].map((log, index) => ({ ...log, blockHash, blockNumber: '0x1', transactionHash: txHash, transactionIndex: '0x0', logIndex: '0x' + index, removed: false }));
    await start({ MODE: 'testnet', AGENT_PRIVATE_KEY: key, X402_PAY_TO_ADDRESS: payTo, T_NVDAC_ADDRESS: payer, TEST_LENDING_HUB_ADDRESS: payer, MIRRORED_NAV_FEED_ADDRESS: payer, BASE_SEPOLIA_RPC_URL: 'http://127.0.0.1:' + rpc.address().port, X402_FACILITATOR_URL: 'http://127.0.0.1:1' });
    const retry = await post('/api/brief', {}, { 'x-payment': signedRequest });
    assert.equal(retry.status, 409);
    assert.match(retry.body.error, /No second charge/);
    const correctLogs = receiptLogs;
    receiptLogs = receiptLogs.slice(0, 1);
    const wrongAuthorization = await post('/api/brief', {}, { 'x-payment': signedRequest, 'x-settlement-transaction': txHash });
    assert.equal(wrongAuthorization.status, 409);
    receiptLogs = correctLogs;
    const recovery = await post('/api/brief', {}, { 'x-payment': signedRequest, 'x-settlement-transaction': txHash });
    assert.equal(recovery.status, 200, JSON.stringify(recovery.body));
    assert.equal(recovery.body.payment.txHash, txHash);
    assert.equal(recovery.body.allocation.toDebtRepaymentUsdc, 1.5);
    assert.equal(recovery.body.allocation.toStockUsdc, 1, 'A paid legacy recovery keeps revenue delivery independent of debt observation; allocation later rolls unused debt into stock.');
    assert.equal(recovery.body.legacy, true);
    const afterRecovery = JSON.parse(await readFile(storePath, 'utf8'));
    const revenue = afterRecovery.state.revenueTotalUsdc;
    const replay = await post('/api/brief', {}, { 'x-payment': signedRequest });
    assert.equal(replay.status, 200);
    assert.equal(JSON.parse(await readFile(storePath, 'utf8')).state.revenueTotalUsdc, revenue);
    const reconciliation = await post('/api/brief/reconcile', {}, { 'x-payment': signedRequest });
    assert.equal(reconciliation.body.status, 'delivered');
    assert.equal(reconciliation.body.brief.recoveryToken, recovery.body.recoveryToken);
    await stop();
  } finally { await new Promise(done => rpc.close(done)); }
  const corrupted = JSON.stringify({ version: 1, state: null, ledger: [] });
  await writeFile(storePath, corrupted);
  await assert.rejects(start(), /Accounting store is invalid/);
  await stop();
  assert.equal(await readFile(storePath, 'utf8'), corrupted, 'invalid accounting state must not be reset during startup');
  console.log('PASS: protected mutations, x402 challenge/rejection, simulation labeling, persistent brief/ledger recovery, validation non-mutating risk scenarios, receipt recovery without duplicate ledger entries, and ambiguous-submission lockout.');
} finally { await stop(); await rm(directory, { recursive: true, force: true }); }
