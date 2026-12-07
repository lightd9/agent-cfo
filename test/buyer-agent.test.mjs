import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createArtifact, hashPayload, REFERENCE_DEMO_ARTIFACT_HASH, REFERENCE_DEMO_DISCLOSURE, researchOfferProvenance } from '../apps/agent/src/research/contract.ts';
import { createBriefOrder, parseBriefPayment, validateBriefOrderPayment } from '../apps/agent/src/brief-orders.ts';
import { createMonitoringMemo, parseArguments, runBuyerTask, safeApiUrl, validateBuyerOffer, validatePurchasedDelivery } from '../scripts/buyer-agent.mjs';

const require = createRequire(new URL('../apps/agent/package.json', import.meta.url));
const { privateKeyToAccount } = require('viem/accounts');
const BUYER = privateKeyToAccount(`0x${'22'.repeat(32)}`);
const RECIPIENT = '0x1111111111111111111111111111111111111111';
const OWNER = '0x3333333333333333333333333333333333333333';
const OPERATOR = '0x4444444444444444444444444444444444444444';
const USDC = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
const API = 'http://127.0.0.1:3001';
const NOW = new Date('2026-12-07T10:00:00.000Z');
const REFERENCE_NOW = new Date('2026-12-10T10:00:00.000Z');
const reference = JSON.parse(readFileSync(new URL('../docs/research/reference-brief.json', import.meta.url), 'utf8'));
const TX = `0x${'a'.repeat(64)}`;
const health = { apiVersion: 2, mode: 'testnet', chainId: 84532, testnetConfigured: true, payToMatchesAgent: true,
  mandateEnforced: true, executionReady: true, accountingHealthy: true, pendingExecution: null,
  ownerWallet: OWNER, operatorWallet: OPERATOR, agentWallet: RECIPIENT, treasuryAddress: RECIPIENT,
  x402: { payTo: RECIPIENT } };
const citation = text => ({ text, sourceIds: ['facts', 'filing'], factIds: ['revenue'] });
function fixtureArtifact() {
  return createArtifact({
    product: 'NVDA Research Brief', title: 'NVDA fixture research — not live evidence', question: 'What do reported results show?', revision: 'unit-test-fixture',
    reportingPeriod: { label: 'Fixture quarter', start: '2026-07-27', end: '2026-10-25', kind: 'quarter' },
    evidenceCheckedAt: '2026-12-07T09:30:00.000Z', generatedAt: '2026-12-07T09:31:00.000Z',
    coverage: { latestFinancialDisclosure: '2026-11-20', latestFilingDate: '2026-11-20', latestFinancialAccession: 'fixture', incorporatedAccessions: ['fixture'], unincorporatedDisclosures: [], status: 'current-checked' },
    facts: ['revenue', 'profit', 'cash'].map((id, index) => ({ id, label: `Fixture ${id}`, value: 1000000 + index,
      unit: 'USD', periodKind: 'quarter', periodStart: '2026-07-27', periodEnd: '2026-10-25',
      comparison: { value: 900000, periodStart: '2025-07-28', periodEnd: '2025-10-26', periodKind: 'quarter' },
      sourceIds: ['facts'], locator: `fixture.us-gaap.${id}`, basis: 'reported', calculation: null })),
    sources: ['facts', 'filing'].map(id => ({ id, title: `${id} fixture source`, url: `https://data.sec.gov/${id}.json`, sha256: 'b'.repeat(64),
      fetchedAt: '2026-12-07T09:20:00.000Z', publishedAt: '2026-11-20', reportPeriod: '2026-10-25', accession: 'fixture', kind: 'sec-companyfacts', retainedPath: `fixture/${id}.json` })),
    executiveSummary: [citation('Reported growth is strong while demand durability remains uncertain.')],
    bullCase: [citation('Revenue growth supports the demand thesis.'), citation('Cash generation can support product investment.')],
    bearCase: [citation('Customer spending may be uneven.'), citation('Competition may pressure profitability.')],
    risks: [citation('Export controls may limit demand.'), citation('Customer concentration may amplify volatility.'), citation('Supply commitments may become costly.')],
    thesisChanges: [
      { ...citation('Sustained comparable growth would support the thesis.'), direction: 'strengthen', observable: 'Comparable revenue growth in the next filing.' },
      { ...citation('Margin pressure would weaken the thesis.'), direction: 'weaken', observable: 'Reported margin deterioration in the next filing.' },
      { ...citation('Cash conversion adds an independent check.'), direction: 'either', observable: 'Operating cash flow relative to reported earnings.' },
    ],
    limitations: ['Unit-test fixture only; not an actual issuer result.', 'Quarterly evidence is not a real-time trading signal.'],
    tokenReference: { status: 'unavailable', navUsd: null, multiplier: null, sourceTimestamp: null, fetchedAt: '2026-12-07T09:20:00.000Z', sourceUrl: 'https://api.coinbase.com/', freezeStatus: 'unknown', note: 'Fixture telemetry unavailable.' },
    generation: { method: 'openai', model: 'unit-test-fixture', responseId: 'fixture-only', latencyMs: 1, inputTokens: 1, outputTokens: 1, estimatedCostUsd: 0, costBasis: 'Fixture; no API request.' },
    disclaimer: 'Educational test fixture. No trading authority. Test assets are not securities.',
  });
}
function fixtureOffer(artifact = fixtureArtifact(), payer = BUYER.address, now = NOW) {
  const order = createBriefOrder({ artifactId: artifact.artifactId, artifactHash: artifact.artifactHash, payer, recipient: RECIPIENT }, { now });
  return { x402Version: 2, accepts: [{ scheme: 'exact', network: 'eip155:84532', amount: '5000000', maxAmountRequired: '5000000', asset: USDC,
    payTo: RECIPIENT, resource: `${API}/api/brief`, maxTimeoutSeconds: 60, extra: { name: 'USDC', version: '2' } }], order,
    artifact: { artifactId: artifact.artifactId, artifactHash: artifact.artifactHash, provenance: researchOfferProvenance(artifact) } };
}
function context(payer = BUYER.address) { return { recipient: RECIPIENT, payer, health, api: API, now: NOW }; }
function temp() { return mkdtempSync(join(tmpdir(), 'agent-cfo-buyer-test-')); }
function delivery(artifact, order) { return { artifact, orderId: order.orderId, recoveryToken: 'private-fixture-capability-'.repeat(3),
  payment: { mode: 'testnet', payer: BUYER.address, txHash: TX } }; }

function harness(dir, options = {}) {
  const artifact = options.artifact ?? fixtureArtifact(); const offer = fixtureOffer(artifact, BUYER.address, options.clock?.() ?? NOW);
  const stats = { signs: 0, charges: new Set(), paidHeaders: [], paidBodies: [], healthReads: 0 };
  let shouldLose = options.loseResponse ?? false;
  const deps = {
    now: () => options.clock?.() ?? NOW,
    account: { address: BUYER.address, signTypedData: async value => { stats.signs++; return BUYER.signTypedData(value); } },
    balanceCheck: async () => 20000000n,
    log: () => {},
    fetch: async (url, init) => {
      if (url.endsWith('/api/health')) {
        stats.healthReads++;
        if (options.healthOutage) throw new Error('Fixture treasury unavailable.');
        return Response.json({ ...health, ...options.health });
      }
      assert.equal(url, `${API}/api/brief`);
      if (!init.headers?.['X-Payment']) {
        assert.deepEqual(JSON.parse(init.body), { payer: BUYER.address });
        return Response.json(options.mutateOffer?.(structuredClone(offer)) ?? offer, { status: 402 });
      }
      assert.ok(existsSync(join(dir, 'signed-request.json')), 'outbox must be durable before submission');
      const header = init.headers['X-Payment'];
      const saved = JSON.parse(readFileSync(join(dir, 'signed-request.json'), 'utf8'));
      assert.equal(saved.header, header);
      assert.equal(saved.body, init.body);
      validateBriefOrderPayment(saved.order, header, { skipExpiry: true });
      assert.ok(BigInt(parseBriefPayment(header).authorization.validBefore) <= BigInt(Math.floor(Date.parse(offer.order.createdAt) / 1000) + 60), 'authorization must obey facilitator offer timeout');
      stats.paidHeaders.push(header); stats.paidBodies.push(init.body);
      stats.charges.add(parseBriefPayment(header).authorization.nonce);
      if (shouldLose) { shouldLose = false; throw new Error('Fixture lost HTTP response after settlement.'); }
      return Response.json(options.delivery?.(delivery(artifact, offer.order)) ?? delivery(artifact, offer.order));
    },
  };
  return { artifact, offer, stats, deps, options: { api: API, taskDir: dir, recipient: RECIPIENT } };
}

test('buyer accepts one exact offer and rejects financial, artifact, commitment and identity changes before signing', () => {
  const offer = fixtureOffer();
  assert.equal(validateBuyerOffer(offer, context()).order.nonce, offer.order.nonce);
  for (const mutate of [
    value => { value.accepts[0].amount = '5000001'; }, value => { value.accepts[0].network = 'eip155:8453'; },
    value => { value.accepts[0].asset = OWNER; }, value => { value.accepts[0].payTo = OWNER; },
    value => { value.accepts[0].maxAmountRequired = '10000000'; }, value => { value.accepts[0].extra.name = 'USDC Coin'; },
    value => { value.order.artifactHash = 'f'.repeat(64); }, value => { value.artifact.artifactHash = 'f'.repeat(64); },
    value => { value.order.payer = OWNER; }, value => { value.accepts.push(value.accepts[0]); },
    value => { value.accepts[0].resource = 'https://unexpected.example/api/brief'; },
    value => { delete value.artifact.provenance; }, value => { value.artifact.provenance.generationMethod = 'reference-reviewed'; },
  ]) {
    const bad = structuredClone(offer); mutate(bad);
    assert.throws(() => validateBuyerOffer(bad, context()));
  }
  assert.throws(() => validateBuyerOffer(fixtureOffer(fixtureArtifact(), OWNER), context(OWNER)), /Self-payments/);
  assert.throws(() => validateBuyerOffer(fixtureOffer(), { ...context(), now: new Date(NOW.getTime() + 290000) }), /too little time/);
});

test('reviewed reference offer requires explicit consent, exact pin and truthful metadata before a signature', async () => {
  assert.equal(reference.artifactHash, REFERENCE_DEMO_ARTIFACT_HASH);
  const offer = fixtureOffer(reference, BUYER.address, REFERENCE_NOW);
  const demoContext = { ...context(), now: REFERENCE_NOW };
  assert.throws(() => validateBuyerOffer(offer, demoContext), /--allow-reference-demo/);
  const accepted = validateBuyerOffer(offer, { ...demoContext, allowReferenceDemo: true });
  assert.equal(accepted.provenance.label, REFERENCE_DEMO_DISCLOSURE);
  assert.equal(accepted.provenance.freshness, 'dated-fixed-snapshot');
  for (const mutate of [
    value => { delete value.artifact.provenance; },
    value => { value.artifact.provenance.mode = 'model-generated'; },
    value => { value.artifact.provenance.generationMethod = 'openai'; },
    value => { value.artifact.provenance.freshness = 'current-discovery-check'; },
    value => { value.artifact.provenance.label = 'Fresh model synthesis'; },
    value => {
      const hash = 'f'.repeat(64);
      value.order = createBriefOrder({ artifactId: `nvda-${hash}`, artifactHash: hash, payer: BUYER.address, recipient: RECIPIENT }, { now: REFERENCE_NOW });
      value.artifact.artifactId = value.order.artifactId; value.artifact.artifactHash = hash;
    },
  ]) {
    const bad = structuredClone(offer); mutate(bad);
    assert.throws(() => validateBuyerOffer(bad, { ...demoContext, allowReferenceDemo: true }));
  }
  const refusal = harness(temp(), { artifact: reference, clock: () => REFERENCE_NOW });
  await assert.rejects(runBuyerTask(refusal.options, refusal.deps), /--allow-reference-demo/);
  assert.equal(refusal.stats.signs, 0); assert.equal(refusal.stats.charges.size, 0);
  assert.equal(existsSync(join(refusal.options.taskDir, 'signed-request.json')), false);
});

test('consented reference demo consumes its original dated source report and recovers without renewed consent or charge', async () => {
  let now = REFERENCE_NOW; const log = [];
  const h = harness(temp(), { artifact: reference, loseResponse: true, clock: () => now });
  await assert.rejects(runBuyerTask({ ...h.options, allowReferenceDemo: true }, { ...h.deps, log: line => log.push(line) }), /SAME task directory/);
  const outboxFile = join(h.options.taskDir, 'signed-request.json');
  const original = readFileSync(outboxFile, 'utf8'); const saved = JSON.parse(original);
  assert.deepEqual(saved.researchAcceptance, { artifactHash: REFERENCE_DEMO_ARTIFACT_HASH, provenance: researchOfferProvenance(reference), allowReferenceDemo: true });
  now = new Date(REFERENCE_NOW.getTime() + 10 * 86_400_000);
  const result = await runBuyerTask({ ...h.options, recoverOnly: true }, { ...h.deps, account: undefined, log: line => log.push(line) });
  assert.equal(result.artifactHash, REFERENCE_DEMO_ARTIFACT_HASH);
  assert.deepEqual(JSON.parse(readFileSync(result.reportFile, 'utf8')), reference);
  assert.equal(readFileSync(outboxFile, 'utf8'), original);
  assert.equal(h.stats.signs, 1); assert.equal(h.stats.charges.size, 1); assert.equal(h.stats.healthReads, 1);
  assert.equal(h.stats.paidHeaders[0], h.stats.paidHeaders[1]); assert.equal(h.stats.paidBodies[0], h.stats.paidBodies[1]);
  assert.match(log.join('\n'), new RegExp(REFERENCE_DEMO_DISCLOSURE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.ok(result.memo.includes(REFERENCE_DEMO_DISCLOSURE));
  assert.ok(result.memo.includes(reference.payload.evidenceCheckedAt));
  for (const fact of reference.payload.facts) assert.ok(result.memo.includes(`[${fact.id}]`));
  const offline = await runBuyerTask({ ...h.options, recoverOnly: true }, { ...h.deps, account: undefined,
    fetch: async () => { throw new Error('Original receipt recovery has no service dependency.'); } });
  assert.equal(offline.artifactHash, result.artifactHash); assert.equal(h.stats.signs, 1);
});

test('reference delivery cannot bypass original consent or change its reviewed provenance', () => {
  const offer = fixtureOffer(reference, BUYER.address, REFERENCE_NOW);
  const saved = { order: offer.order, payer: BUYER.address,
    researchAcceptance: { artifactHash: reference.artifactHash, provenance: researchOfferProvenance(reference), allowReferenceDemo: true } };
  assert.equal(validatePurchasedDelivery(delivery(reference, offer.order), saved, REFERENCE_NOW).artifactHash, reference.artifactHash);
  for (const change of [
    value => { delete value.researchAcceptance; },
    value => { value.researchAcceptance.allowReferenceDemo = false; },
    value => { value.researchAcceptance.artifactHash = 'f'.repeat(64); },
    value => { value.researchAcceptance.provenance.generationMethod = 'openai'; },
    value => { value.researchAcceptance.provenance.freshness = 'current-discovery-check'; },
  ]) {
    const bad = structuredClone(saved); change(bad);
    assert.throws(() => validatePurchasedDelivery(delivery(reference, offer.order), bad, REFERENCE_NOW));
  }
  for (const change of [
    value => { value.payload.generation.method = 'openai'; value.payload.generation.model = 'invented'; value.payload.generation.responseId = 'invented'; },
    value => { value.payload.evidenceCheckedAt = REFERENCE_NOW.toISOString(); value.payload.generatedAt = REFERENCE_NOW.toISOString(); },
    value => { value.payload.facts[0].value++; },
  ]) {
    const bad = structuredClone(reference); change(bad); bad.artifactHash = hashPayload(bad.payload); bad.artifactId = `nvda-${bad.artifactHash}`;
    assert.throws(() => validatePurchasedDelivery(delivery(bad, offer.order), saved, REFERENCE_NOW));
  }
});

test('buyer refuses remote HTTP, URL credentials, and surprise resource endpoints', () => {
  for (const url of ['http://remote.example', 'https://user:secret@example.com', 'https://example.com?key=secret', 'https://example.com#fragment']) {
    assert.throws(() => safeApiUrl(url));
  }
  assert.equal(safeApiUrl('http://localhost:3001/'), 'http://localhost:3001');
  const offer = fixtureOffer(); offer.accepts[0].resource = 'http://localhost:3001/api/brief';
  assert.doesNotThrow(() => validateBuyerOffer(offer, context()));
});

test('one command signs once, persists before submission, consumes exact artifact and writes a cited useful memo', async () => {
  const dir = temp(); const h = harness(dir); const log = [];
  const result = await runBuyerTask(h.options, { ...h.deps, log: line => log.push(line) });
  assert.equal(h.stats.signs, 1); assert.equal(h.stats.charges.size, 1);
  assert.equal(result.artifactHash, h.artifact.artifactHash);
  assert.deepEqual(JSON.parse(readFileSync(result.reportFile, 'utf8')), h.artifact);
  const receipt = JSON.parse(readFileSync(result.receiptFile, 'utf8'));
  assert.equal(receipt.delivery.recoveryToken, delivery(h.artifact, h.offer.order).recoveryToken);
  assert.match(result.memo, /Evidence to carry forward/); assert.match(result.memo, /1,000,000 USD/);
  assert.match(result.memo, /Counterarguments/); assert.match(result.memo, /Monitoring actions/);
  assert.match(result.memo, /facts\.json/); assert.match(result.memo, new RegExp(result.artifactHash));
  assert.match(result.memo, /deterministic extraction/i); assert.match(result.memo, /not evidence of customer demand/);
  const publicLog = log.join('\n');
  assert.doesNotMatch(publicLog, /private-fixture-capability/);
  assert.doesNotMatch(publicLog, new RegExp(JSON.parse(readFileSync(join(dir, 'signed-request.json'), 'utf8')).header));
  assert.equal(existsSync(join(dir, 'buyer.lease.json')), false);
});

test('completed task with a pre-provenance model outbox reuses its private receipt and never buys or signs again', async () => {
  const h = harness(temp());
  const first = await runBuyerTask(h.options, h.deps);
  const outboxFile = join(h.options.taskDir, 'signed-request.json');
  const historical = JSON.parse(readFileSync(outboxFile, 'utf8')); delete historical.researchAcceptance;
  const original = JSON.stringify(historical); writeFileSync(outboxFile, original);
  const second = await runBuyerTask({ ...h.options, recoverOnly: true }, { ...h.deps, account: undefined,
    fetch: async () => { throw new Error('No network dependency allowed.'); } });
  assert.equal(first.artifactHash, second.artifactHash);
  assert.equal(h.stats.signs, 1); assert.equal(h.stats.paidHeaders.length, 1);
  assert.equal(readFileSync(outboxFile, 'utf8'), original);
});

test('lost response recovers same authorization/body after expiry with treasury health unavailable and no signing key', async () => {
  const dir = temp(); let now = NOW;
  const h = harness(dir, { loseResponse: true, clock: () => now });
  await assert.rejects(runBuyerTask(h.options, h.deps), /SAME task directory/);
  const original = readFileSync(join(dir, 'signed-request.json'), 'utf8');
  now = new Date(NOW.getTime() + 600000);
  const result = await runBuyerTask({ ...h.options, recoverOnly: true }, { ...h.deps, account: undefined });
  assert.equal(result.artifactHash, h.artifact.artifactHash);
  assert.equal(h.stats.signs, 1); assert.equal(h.stats.charges.size, 1); assert.equal(h.stats.healthReads, 1);
  assert.equal(h.stats.paidHeaders[0], h.stats.paidHeaders[1]);
  assert.equal(h.stats.paidBodies[0], h.stats.paidBodies[1]);
  assert.equal(readFileSync(join(dir, 'signed-request.json'), 'utf8'), original);
});

test('explicit recovery verification replays the same purchase without a replacement authorization', async () => {
  const h = harness(temp());
  await runBuyerTask(h.options, h.deps);
  const recovered = await runBuyerTask({ ...h.options, verifyRecovery: true, recoverOnly: true, settlementTx: TX }, { ...h.deps, account: undefined });
  assert.equal(recovered.txHash, TX); assert.equal(h.stats.signs, 1); assert.equal(h.stats.charges.size, 1);
  assert.equal(h.stats.paidHeaders.length, 2); assert.equal(h.stats.paidHeaders[0], h.stats.paidHeaders[1]);
});

test('tampered outbox preserves original bytes and refuses a fresh signature', async () => {
  const dir = temp(); const h = harness(dir, { loseResponse: true });
  await assert.rejects(runBuyerTask(h.options, h.deps));
  const file = join(dir, 'signed-request.json'); const bad = JSON.parse(readFileSync(file, 'utf8'));
  bad.order.artifactHash = 'f'.repeat(64); const corrupted = JSON.stringify(bad); writeFileSync(file, corrupted);
  await assert.rejects(runBuyerTask(h.options, h.deps), /nonce/);
  assert.equal(h.stats.signs, 1); assert.equal(readFileSync(file, 'utf8'), corrupted);
});

test('unexpected delivered artifact/order/receipt/dates are rejected and anomalous receipt is retained privately', async () => {
  const artifact = fixtureArtifact(); const order = fixtureOffer(artifact).order;
  const saved = { order, payer: BUYER.address };
  for (const mutate of [
    value => { value.orderId = 'different-order'; }, value => { value.artifact.payload.facts[0].value++; },
    value => { value.payment.payer = OWNER; }, value => { value.payment.mode = 'simulation'; },
    value => { value.recoveryToken = ''; }, value => { value.payment.txHash = 'sim-paid'; },
    value => { const p = value.artifact.payload; p.sources[0].fetchedAt = '2026-12-07T09:32:00.000Z'; const hash = hashPayload(p); value.artifact = { ...value.artifact, artifactId: `nvda-${hash}`, artifactHash: hash }; },
  ]) {
    const value = delivery(structuredClone(artifact), order); mutate(value);
    assert.throws(() => validatePurchasedDelivery(value, saved, NOW));
  }
  const dir = temp(); const h = harness(dir, { delivery: value => ({ ...value, orderId: 'wrong-order' }) });
  await assert.rejects(runBuyerTask(h.options, h.deps), /differs from the authorized/);
  assert.ok(existsSync(join(dir, 'private-receipt.json')));
  assert.equal(existsSync(join(dir, 'purchased-report.json')), false);
  assert.equal(h.stats.charges.size, 1);
});

test('wrong network/owner buyer/insufficient balance/retired offer stop before signature and outbox', async () => {
  const wrongHealth = harness(temp(), { health: { chainId: 8453 } });
  await assert.rejects(runBuyerTask(wrongHealth.options, wrongHealth.deps), /Nothing was signed/);
  const ownerBuyer = harness(temp(), { health: { ownerWallet: BUYER.address } });
  await assert.rejects(runBuyerTask(ownerBuyer.options, ownerBuyer.deps), /separate buyer/);
  const noFunds = harness(temp());
  await assert.rejects(runBuyerTask(noFunds.options, { ...noFunds.deps, balanceCheck: async () => { throw new Error('Insufficient fixture funds. Nothing was signed.'); } }), /Insufficient/);
  const oldOffer = harness(temp(), { mutateOffer: value => { delete value.order; return value; } });
  await assert.rejects(runBuyerTask(oldOffer.options, oldOffer.deps), /order/);
  for (const h of [wrongHealth, ownerBuyer, noFunds, oldOffer]) {
    assert.equal(h.stats.signs, 0); assert.equal(h.stats.charges.size, 0);
    assert.equal(existsSync(join(h.options.taskDir, 'signed-request.json')), false);
  }
});

test('same task concurrent process is locked and recovery-only empty tasks cannot authorize', async () => {
  const h = harness(temp()); let unblock; let entered;
  const holding = new Promise(resolve => { unblock = resolve; });
  const atBalance = new Promise(resolve => { entered = resolve; });
  const first = runBuyerTask(h.options, { ...h.deps, balanceCheck: async () => { entered(); await holding; } });
  await atBalance;
  await assert.rejects(runBuyerTask(h.options, h.deps), /Another live buyer/);
  unblock(); await first;
  const empty = harness(temp());
  await assert.rejects(runBuyerTask({ ...empty.options, recoverOnly: true }, empty.deps), /No saved authorization/);
  await assert.rejects(runBuyerTask({ ...empty.options, settlementTx: TX }, empty.deps), /requires its original/);
  assert.equal(empty.stats.signs, 0);
});

test('memo contains only purchased facts/analysis and clearly separates token telemetry and limits', () => {
  const artifact = fixtureArtifact(); const memo = createMonitoringMemo(artifact, NOW);
  for (const fact of artifact.payload.facts) assert.ok(memo.includes(`[${fact.id}]`));
  for (const condition of artifact.payload.thesisChanges) assert.ok(memo.includes(condition.observable));
  for (const source of artifact.payload.sources) assert.ok(memo.includes(source.sha256));
  assert.match(memo, /NVDAc NAV\/multiplier is separate token-reference telemetry/);
  assert.match(memo, /No trade, portfolio allocation or additional purchase is authorized/);
});

test('CLI arguments expose explicit recovery controls and reject unrecognized/missing values', () => {
  assert.deepEqual(parseArguments(['--task-dir', '.private/example', '--recover-only', '--verify-recovery', '--settlement-tx', TX, '--allow-reference-demo']),
    { taskDir: '.private/example', recoverOnly: true, verifyRecovery: true, settlementTx: TX, allowReferenceDemo: true });
  assert.throws(() => parseArguments(['--task-dir']), /Missing value/);
  assert.throws(() => parseArguments(['--private-key', 'secret']), /Unsupported argument/);
});
