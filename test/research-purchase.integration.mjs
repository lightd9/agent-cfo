// Isolated integration fixture. No public-chain transaction or model invocation.
// Synthetic writer provenance is confined to this temporary test artifact.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { encodeEventTopics, encodeAbiParameters, parseAbi, recoverTypedDataAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { createArtifact, validateArtifact, researchOfferProvenance } from '../apps/agent/src/research/contract.ts';
import { publishReferenceDemo } from '../scripts/publish-reference-demo.mjs';

const directory = await mkdtemp(join(tmpdir(), 'cfo-research-purchase-'));
const storePath = join(directory, 'state.sqlite');
const artifactPath = join(directory, 'published-fixture.json');
const referenceDirectory = join(directory, 'published-reference');
const operatorKey = `0x${'1'.padStart(64, '0')}`;
const operator = privateKeyToAccount(operatorKey);
const buyer = privateKeyToAccount(`0x${'2'.padStart(64, '0')}`);
const token = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
const blockHash = `0x${'b'.repeat(64)}`;
const events = parseAbi(['event Transfer(address indexed from, address indexed to, uint256 value)', 'event AuthorizationUsed(address indexed authorizer, bytes32 indexed nonce)']);
const types = { TransferWithAuthorization: [
  { name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
  { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
] };
const domain = { name: 'USDC', version: '2', chainId: 84532, verifyingContract: token };
let settlements = 0;
let verifications = 0;
let ethCalls = 0;
let loseNextSettlementResponse = false;
const receipts = new Map();
const signedPayments = new Map();
let child;
let diagnostic = '';

async function listen(server) {
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return `http://127.0.0.1:${server.address().port}`;
}
async function body(req) {
  let result = ''; for await (const chunk of req) result += chunk;
  return JSON.parse(result);
}
function snapshot() {
  const db = new DatabaseSync(storePath, { readOnly: true });
  try { return JSON.parse(db.prepare('SELECT payload FROM accounting_state WHERE id=1').get().payload); }
  finally { db.close(); }
}
const rpc = createServer(async (req, res) => {
  const input = await body(req);
  res.setHeader('content-type', 'application/json');
  let result;
  if (input.method === 'eth_getTransactionReceipt') result = receipts.get(input.params[0].toLowerCase()) ?? null;
  else if (input.method === 'eth_chainId') result = '0x14a34';
  else if (input.method === 'eth_blockNumber') result = '0x1';
  else {
    if (input.method === 'eth_call') ethCalls++;
    res.end(JSON.stringify({ jsonrpc: '2.0', id: input.id, error: { code: -32000, message: 'Fixture intentionally disables treasury observation and execution.' } }));
    return;
  }
  res.end(JSON.stringify({ jsonrpc: '2.0', id: input.id, result }));
});
const facilitator = createServer(async (req, res) => {
  const input = await body(req);
  const auth = input.paymentPayload.payload.authorization;
  const signature = input.paymentPayload.payload.signature;
  const message = { ...auth, value: BigInt(auth.value), validAfter: BigInt(auth.validAfter), validBefore: BigInt(auth.validBefore) };
  const signer = await recoverTypedDataAddress({ domain, types, primaryType: 'TransferWithAuthorization', message, signature });
  assert.equal(signer.toLowerCase(), buyer.address.toLowerCase());
  assert.equal(auth.to.toLowerCase(), operator.address.toLowerCase());
  assert.equal(auth.value, '5000000');
  res.setHeader('content-type', 'application/json');
  if (req.url === '/verify') {
    verifications++;
    res.end(JSON.stringify({ isValid: true, payer: signer }));
    return;
  }
  assert.equal(req.url, '/settle');
  // This asserts the signed authorization/order association was durable BEFORE
  // the external service could consume the authorization.
  const durable = snapshot();
  assert.ok(Object.values(durable.paymentRequests).some(item => item.nonce?.toLowerCase() === auth.nonce.toLowerCase() && item.orderId));
  assert.ok(Object.values(durable.briefOrders).some(order => order.nonce === auth.nonce.toLowerCase()));
  assert.equal(signedPayments.has(auth.nonce.toLowerCase()), false, 'An authorization must never be submitted for settlement twice.');
  const txHash = `0x${(++settlements).toString(16).padStart(64, '0')}`;
  signedPayments.set(auth.nonce.toLowerCase(), txHash);
  const logs = [
    { address: token, topics: encodeEventTopics({ abi: events, eventName: 'Transfer', args: { from: buyer.address, to: operator.address } }), data: encodeAbiParameters([{ type: 'uint256' }], [5_000_000n]) },
    { address: token, topics: encodeEventTopics({ abi: events, eventName: 'AuthorizationUsed', args: { authorizer: buyer.address, nonce: auth.nonce } }), data: '0x' },
  ].map((log, index) => ({ ...log, blockHash, blockNumber: '0x1', transactionHash: txHash, transactionIndex: '0x0', logIndex: `0x${index}`, removed: false }));
  receipts.set(txHash, { transactionHash: txHash, blockHash, blockNumber: '0x1', transactionIndex: '0x0', from: operator.address, to: token, cumulativeGasUsed: '0x5208', gasUsed: '0x5208', effectiveGasPrice: '0x1', contractAddress: null, logs, logsBloom: `0x${'0'.repeat(512)}`, status: '0x1', type: '0x2' });
  if (loseNextSettlementResponse) {
    loseNextSettlementResponse = false;
    res.writeHead(503);
    res.end(JSON.stringify({ errorReason: 'Fixture response lost after settlement.' }));
    return;
  }
  res.end(JSON.stringify({ success: true, transaction: txHash }));
});
const rpcUrl = await listen(rpc);
const facilitatorUrl = await listen(facilitator);
const reservation = createServer();
const api = await listen(reservation);
const port = reservation.address().port;
await new Promise(done => reservation.close(done));

async function start({ allowReferenceDemo = false } = {}) {
  diagnostic = '';
  const entrypoint = `
    console.error('FIXTURE_IMPORT_START');
    const nativeFetch = globalThis.fetch;
    globalThis.fetch = (input, options) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
      if (url.hostname !== '127.0.0.1') { console.error('UNEXPECTED_EXTERNAL_DEPENDENCY'); throw new Error('External research/model HTTP is disabled by this fixture.'); }
      return nativeFetch(input, options);
    };
    process.on('message', message => { if (message === 'shutdown' && !process.emit('SIGTERM')) process.exit(0); });
    await import('./apps/agent/src/server.ts');
    console.error('FIXTURE_IMPORT_DONE');
  `;
  const environment = { ...process.env, NODE_ENV: 'test', MODE: 'testnet', AGENT_PORT: String(port), AGENT_BIND_HOST: '127.0.0.1',
    AGENT_STORE_DRIVER: 'sqlite', AGENT_STORE_PATH: storePath, AGENT_API_TOKEN: 'research-fixture-operator',
    AGENT_PRIVATE_KEY: operatorKey, X402_PAY_TO_ADDRESS: operator.address,
    T_NVDAC_ADDRESS: '0x3333333333333333333333333333333333333333', TEST_LENDING_HUB_ADDRESS: '0x4444444444444444444444444444444444444444', MIRRORED_NAV_FEED_ADDRESS: '0x5555555555555555555555555555555555555555',
    ALLOW_LEGACY_TESTNET_EXECUTION: 'true', BASE_SEPOLIA_RPC_URL: rpcUrl, X402_FACILITATOR_URL: facilitatorUrl,
    AGENT_PUBLIC_URL: `${api}/api/brief`, RESEARCH_ARTIFACT_PATH: artifactPath, OPENAI_API_KEY: '',
    AGENT_AUTONOMY_ENABLED: 'false', AGENT_AUTONOMY_SUPPLY_STOCK: 'false', RESEARCH_ALLOW_REFERENCE_DEMO: String(allowReferenceDemo) };
  if (allowReferenceDemo) { delete environment.RESEARCH_ARTIFACT_PATH; environment.RESEARCH_PUBLICATION_DIR = referenceDirectory; }
  delete environment.AGENT_TREASURY_VAULT_ADDRESS;
  child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', entrypoint], {
    cwd: resolve('.'), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    env: environment,
  });
  child.stdout.on('data', value => diagnostic += value);
  child.stderr.on('data', value => diagnostic += value);
  for (let attempt = 0; attempt < 250; attempt++) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`API startup failed: ${diagnostic}`);
    try { if ((await fetch(`${api}/api/health`, { signal: AbortSignal.timeout(500) })).ok) return; } catch {}
    await new Promise(done => setTimeout(done, 100));
  }
  throw new Error(`API startup timed out: ${diagnostic}`);
}
async function stop() {
  const current = child; child = undefined;
  if (!current || current.exitCode !== null || current.signalCode !== null) return;
  const ended = once(current, 'exit');
  const fallback = setTimeout(() => current.kill('SIGKILL'), 15_000);
  try { current.send('shutdown'); const [exitCode,signal] = await ended; assert.equal(exitCode, 0, `signal=${signal}; ${diagnostic}`); }
  finally { clearTimeout(fallback); }
}
async function post(body = {}, headers = {}) {
  const result = await fetch(`${api}/api/brief`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { status: result.status, headers: result.headers, body: await result.json() };
}
async function signOffer(offer) {
  const order = offer.order;
  const authorization = { from: buyer.address, to: operator.address, value: '5000000', validAfter: '0', validBefore: String(Math.floor(Date.parse(order.expiresAt) / 1000)), nonce: order.nonce };
  const signature = await buyer.signTypedData({ domain, types, primaryType: 'TransferWithAuthorization', message: { ...authorization, value: 5_000_000n, validAfter: 0n, validBefore: BigInt(authorization.validBefore) } });
  return { x402Version: 2, scheme: 'exact', network: 'eip155:84532', resource: { url: `${api}/api/brief` }, accepted: offer.accepts[0], payload: { signature, authorization } };
}
function fixtureArtifact(reference, revision) {
  const payload = structuredClone(reference.payload);
  payload.revision = revision;
  payload.evidenceCheckedAt = new Date().toISOString();
  payload.generatedAt = payload.evidenceCheckedAt;
  payload.generation = { ...payload.generation, method: 'openai', model: 'fixture-only-no-model-call', responseId: 'fixture-response', provider: 'fixture', costBasis: 'Synthetic provenance used only in an isolated temporary integration fixture.' };
  return createArtifact(payload);
}

try {
  const reference = JSON.parse(await readFile(resolve('docs/research/reference-brief.json'), 'utf8'));
  const firstArtifact = fixtureArtifact(reference, 'isolated-fixture-first');
  validateArtifact(firstArtifact, { requireSaleable: true });
  await start();
  const unavailable = await post({ payer: buyer.address });
  assert.equal(unavailable.status, 503, JSON.stringify(unavailable.body));
  assert.equal(unavailable.headers.has('payment-required'), false, 'Unavailable research must not invite payment.');
  assert.equal(settlements, 0);
  await writeFile(artifactPath, JSON.stringify(firstArtifact));
  const challenge = await post({ payer: buyer.address });
  assert.equal(challenge.status, 402, JSON.stringify(challenge.body));
  assert.equal(challenge.body.artifact.artifactHash, firstArtifact.artifactHash);
  const order = challenge.body.order;
  assert.ok(snapshot().briefOrders[order.orderId], 'An offered order must be durable.');
  const signed = await signOffer(challenge.body);
  const header = Buffer.from(JSON.stringify(signed)).toString('base64');
  const repeatedOffer = await post({ payer: buyer.address });
  assert.equal(repeatedOffer.body.order.orderId, order.orderId, 'Repeated discovery reuses its unexpired order.');
  const another = await post({ payer: '0x7777777777777777777777777777777777777777' });
  const swapped = await post({ orderId: another.body.order.orderId }, { 'payment-signature': header });
  assert.ok([400, 402, 409].includes(swapped.status), 'A signed original authorization cannot be reassigned to a different buyer order.');
  assert.equal(settlements, 0, 'Order swaps must fail before settlement.');
  const paid = await post({ orderId: order.orderId }, { 'payment-signature': header });
  assert.equal(paid.status, 200, JSON.stringify(paid.body));
  assert.equal(paid.body.artifact.artifactHash, firstArtifact.artifactHash);
  assert.deepEqual(paid.body.artifact, firstArtifact);
  assert.equal(paid.body.payment.payer.toLowerCase(), buyer.address.toLowerCase());
  assert.equal(settlements, 1);
  assert.equal(ethCalls, 0, 'Delivery must not read treasury debt.');
  assert.equal(diagnostic.includes('UNEXPECTED_EXTERNAL_DEPENDENCY'), false, 'No model or source fetch belongs on delivery.');
  assert.equal(snapshot().state.revenueTotalUsdc, 5);
  assert.equal(snapshot().state.reserveUsdc, 2.5);
  assert.equal(snapshot().state.pendingDebtRepaymentUsdc, 1.5);
  assert.equal(snapshot().state.pendingStockUsdc, 1);
  const alternate = structuredClone(signed);
  for (const field of ['value', 'validAfter', 'validBefore']) alternate.payload.authorization[field] = `00${alternate.payload.authorization[field]}`;
  for (const field of ['from', 'to', 'nonce']) alternate.payload.authorization[field] = `0x${alternate.payload.authorization[field].slice(2).toUpperCase()}`;
  alternate.payload.signature = `0x${alternate.payload.signature.slice(2).toUpperCase()}`;
  const alternateHeader = JSON.stringify({ payload: alternate.payload, accepted: alternate.accepted, network: alternate.network, scheme: alternate.scheme, x402Version: 2, resource: alternate.resource });
  for (const replay of await Promise.all(Array.from({ length: 3 }, () => post({ orderId: order.orderId }, { 'x-payment': alternateHeader })))) {
    assert.equal(replay.status, 200, JSON.stringify(replay.body));
    assert.equal(replay.body.recoveryToken, paid.body.recoveryToken);
    assert.equal(replay.body.artifact.artifactHash, firstArtifact.artifactHash);
  }
  assert.equal(settlements, 1);
  assert.equal(verifications, 1, 'Canonical replays do not return to the facilitator.');
  assert.equal(snapshot().state.revenueTotalUsdc, 5);
  const forged = structuredClone(signed);
  forged.payload.signature = `0x${'11'.repeat(65)}`;
  const denied = await post({ orderId: order.orderId }, { 'x-payment': JSON.stringify(forged) });
  assert.notEqual(denied.status, 200, 'Public authorizer/nonce alone cannot unlock a private report.');
  assert.equal(denied.body.recoveryToken, undefined);
  const secondArtifact = fixtureArtifact(reference, 'isolated-fixture-second');
  await writeFile(artifactPath, JSON.stringify(secondArtifact));
  const receiptUrl = `${api}/api/brief?txHash=${paid.body.payment.txHash}`;
  assert.equal((await fetch(receiptUrl)).status, 404);
  assert.equal((await fetch(receiptUrl, { headers: { authorization: 'Bearer incorrect-token' } })).status, 404);
  const recovered = await (await fetch(receiptUrl, { headers: { authorization: `Bearer ${paid.body.recoveryToken}` } })).json();
  assert.deepEqual(recovered.artifact, firstArtifact, 'Publishing a newer revision never changes a purchase.');
  await stop();
  await rm(artifactPath);
  await start();
  const restarted = await post({ orderId: order.orderId }, { 'x-payment': alternateHeader });
  assert.equal(restarted.status, 200, JSON.stringify(restarted.body));
  assert.deepEqual(restarted.body.artifact, firstArtifact, 'Restart replay works with publication/source/model unavailable.');
  assert.equal(restarted.body.recoveryToken, paid.body.recoveryToken);
  assert.equal(snapshot().state.revenueTotalUsdc, 5);
  await writeFile(artifactPath, JSON.stringify(secondArtifact));
  const uncertainOffer = await post({ payer: buyer.address });
  assert.equal(uncertainOffer.status, 402);
  const uncertain = await signOffer(uncertainOffer.body);
  const uncertainHeader = Buffer.from(JSON.stringify(uncertain)).toString('base64');
  loseNextSettlementResponse = true;
  const lost = await post({ orderId: uncertainOffer.body.order.orderId }, { 'x-payment': uncertainHeader });
  assert.notEqual(lost.status, 200);
  assert.equal(settlements, 2);
  assert.equal(snapshot().state.revenueTotalUsdc, 5, 'Unknown outcomes are not recognized as revenue.');
  const shortenedAuth = { ...uncertain.payload.authorization, validBefore: '1' };
  const shortenedSignature = await buyer.signTypedData({ domain, types, primaryType: 'TransferWithAuthorization', message: { ...shortenedAuth, value: 5_000_000n, validAfter: 0n, validBefore: 1n } });
  const alteredOriginal = JSON.stringify({ ...uncertain, payload: { authorization: shortenedAuth, signature: shortenedSignature } });
  const pendingBeforeAlteration = snapshot().paymentRequests;
  const falseExpiry = await fetch(`${api}/api/brief/reconcile`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-payment': alteredOriginal }, body: '{}' });
  assert.equal(falseExpiry.status, 400, 'A new signature over a shorter window cannot release an earlier still-live original attempt.');
  assert.deepEqual(snapshot().paymentRequests, pendingBeforeAlteration);
  const alteredReplay = await post({ orderId: uncertainOffer.body.order.orderId }, { 'x-payment': alteredOriginal });
  assert.equal(alteredReplay.status, 400, 'The same authorizer/nonce cannot substitute changed original signed fields.');
  assert.equal(settlements, 2);
  await stop();
  await rm(artifactPath);
  await start();
  const pending = await post({ orderId: uncertainOffer.body.order.orderId }, { 'x-payment': uncertainHeader });
  assert.equal(pending.status, 409);
  assert.equal(settlements, 2, 'An unresolved original attempt cannot be resubmitted for settlement.');
  const recoveryHash = signedPayments.get(uncertain.payload.authorization.nonce.toLowerCase());
  const completed = await post({ orderId: uncertainOffer.body.order.orderId }, { 'x-payment': uncertainHeader, 'x-settlement-transaction': recoveryHash });
  assert.equal(completed.status, 200, JSON.stringify(completed.body));
  assert.deepEqual(completed.body.artifact, secondArtifact);
  assert.equal(snapshot().state.revenueTotalUsdc, 10);
  assert.equal(Object.keys(snapshot().paidBriefs).length, 2);
  assert.equal(settlements, 2);
  assert.equal(ethCalls, 0);
  assert.equal(diagnostic.includes('UNEXPECTED_EXTERNAL_DEPENDENCY'), false);
  await stop();
  // Rehearse a pre-order paid-template record, under the same verified store
  // context. Its original request is genuinely signed, unlike retired mocks.
  const legacyAuthorization = { from: buyer.address, to: operator.address, value: '5000000', validAfter: '0', validBefore: '1', nonce: `0x${'d'.repeat(64)}` };
  const legacySignature = await buyer.signTypedData({ domain, types, primaryType: 'TransferWithAuthorization', message: { ...legacyAuthorization, value: 5_000_000n, validAfter: 0n, validBefore: 1n } });
  const legacyPayment = { x402Version: 2, scheme: 'exact', network: 'eip155:84532', payload: { authorization: legacyAuthorization, signature: legacySignature } };
  const legacyJson = JSON.stringify(legacyPayment);
  const legacyTx = `0x${'e'.repeat(64)}`;
  const historical = {
    brief: 'Historical paid template fixture', generatedAt: '2026-12-01T00:00:00.000Z',
    recoveryToken: 'legacy-private-recovery-fixture-capability',
    methodology: 'Original legacy template content must remain unchanged.', thesis: 'Historical template statement.',
    sources: [], risks: ['Historical template risk'], payment: { txHash: legacyTx, payer: buyer.address, mode: 'testnet' },
    allocation: { revenueUsdc: 5, toOperatingReserveUsdc: 2.5, toDebtRepaymentUsdc: 1.5, toStockUsdc: 1 },
  };
  const legacyReceipt = structuredClone(receipts.values().next().value);
  legacyReceipt.transactionHash = legacyTx;
  legacyReceipt.logs = legacyReceipt.logs.map(log => ({ ...log, transactionHash: legacyTx }));
  legacyReceipt.logs[1].topics = encodeEventTopics({ abi: events, eventName: 'AuthorizationUsed', args: { authorizer: buyer.address, nonce: legacyAuthorization.nonce } });
  receipts.set(legacyTx, legacyReceipt);
  const saved = snapshot();
  saved.paymentRequests[createHash('sha256').update(legacyJson).digest('hex')] = { txHash: legacyTx, payer: buyer.address, nonce: legacyAuthorization.nonce, mode: 'testnet' };
  saved.paidBriefs[legacyTx] = historical;
  saved.state.revenueTotalUsdc += 5; saved.state.reserveUsdc += 2.5; saved.state.pendingDebtRepaymentUsdc += 1.5; saved.state.pendingStockUsdc += 1;
  saved.ledger.unshift({ id: `evt-${++saved.seq}`, ts: historical.generatedAt, type: 'earn', amountUsdc: 5, detail: 'Historical fixture sale.', txHash: legacyTx, mode: 'testnet', execution: 'onchain' });
  saved.revision++;
  const serialized = JSON.stringify(saved);
  const db = new DatabaseSync(storePath);
  try { db.prepare('UPDATE accounting_state SET payload=?, sha256=?, revision=? WHERE id=1').run(serialized, createHash('sha256').update(serialized).digest('hex'), saved.revision); }
  finally { db.close(); }
  await start();
  const legacyReplay = await post({}, { 'x-payment': Buffer.from(JSON.stringify(legacyPayment, null, 2)).toString('base64') });
  assert.equal(legacyReplay.status, 200, JSON.stringify(legacyReplay.body));
  assert.deepEqual(legacyReplay.body, historical, 'Migration/replay retains the exact original template and private capability.');
  const legacyGet = await (await fetch(`${api}/api/brief?txHash=${legacyTx}`, { headers: { authorization: `Bearer ${historical.recoveryToken}` } })).json();
  assert.deepEqual(legacyGet, historical);
  const legacyReconcile = await fetch(`${api}/api/brief/reconcile`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-payment': legacyJson }, body: '{}' });
  assert.equal(legacyReconcile.status, 200);
  assert.deepEqual((await legacyReconcile.json()).brief, historical);
  const freshLegacyAuth = { ...legacyAuthorization, validBefore: String(Math.floor(Date.now() / 1000) + 300), nonce: `0x${'f'.repeat(64)}` };
  const freshLegacySignature = await buyer.signTypedData({ domain, types, primaryType: 'TransferWithAuthorization', message: { ...freshLegacyAuth, value: 5_000_000n, validAfter: 0n, validBefore: BigInt(freshLegacyAuth.validBefore) } });
  const freshLegacy = await post({}, { 'x-payment': JSON.stringify({ ...legacyPayment, payload: { authorization: freshLegacyAuth, signature: freshLegacySignature } }) });
  assert.equal(freshLegacy.status, 409, 'Only historical legacy attempts remain recoverable; fresh legacy-format purchases are retired.');
  assert.equal(snapshot().state.revenueTotalUsdc, 15);
  assert.equal(settlements, 2);
  await writeFile(artifactPath, JSON.stringify(reference));
  const referenceDefault = await post({ payer: buyer.address });
  assert.equal(referenceDefault.status,503,'A reference cannot silently replace model-generated offers.');
  assert.equal(referenceDefault.headers.has('payment-required'),false);
  await stop();
  await publishReferenceDemo({directory:referenceDirectory});
  await start({allowReferenceDemo:true});
  const referenceOffer=await post({payer:buyer.address});
  assert.equal(referenceOffer.status,402,JSON.stringify(referenceOffer.body));
  assert.deepEqual(referenceOffer.body.artifact.provenance,researchOfferProvenance(reference));
  assert.equal(referenceOffer.body.artifact.evidenceCheckedAt,reference.payload.evidenceCheckedAt);
  const publicSample=await(await fetch(`${api}/api/brief/sample`)).json();
  assert.equal(publicSample.saleAvailable,true);
  assert.deepEqual(publicSample.offer.provenance,researchOfferProvenance(reference));
  const referencePayment=await signOffer(referenceOffer.body);
  const referenceHeader=Buffer.from(JSON.stringify(referencePayment)).toString('base64');
  const referencePaid=await post({orderId:referenceOffer.body.order.orderId},{'x-payment':referenceHeader});
  assert.equal(referencePaid.status,200,JSON.stringify(referencePaid.body));
  assert.deepEqual(referencePaid.body.artifact,reference,'The reviewed reference is delivered byte-for-byte with its true dates and provenance.');
  assert.equal(settlements,3);assert.equal(snapshot().state.revenueTotalUsdc,20);
  await stop();
  await rm(artifactPath);
  await start();
  const referenceRecovered=await post({orderId:referenceOffer.body.order.orderId},{'x-payment':referenceHeader});
  assert.equal(referenceRecovered.status,200,JSON.stringify(referenceRecovered.body));
  assert.deepEqual(referenceRecovered.body,referencePaid.body,'Turning demo sales off preserves the same purchased revision and private capability.');
  assert.equal(settlements,3);assert.equal(snapshot().state.revenueTotalUsdc,20);
  console.log('PASS: durable artifact/order binding, buyer signatures, SQLite exactly-once replay/concurrency/restart, private original-version retrieval, uncertain-settlement recovery and legacy paid-template compatibility with source/model/debt unavailable. Local fixtures only; no live facilitator or public-chain proof.');
} finally {
  await stop();
  await Promise.all([new Promise(done => rpc.close(done)), new Promise(done => facilitator.close(done))]);
  await rm(directory, { recursive: true, force: true });
}
