import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { PENDING_PAYMENT_KEY, PURCHASES_KEY, RECEIPT_BACKUP_MAX_BYTES, clearPendingBriefPayment, parseReceiptBackup, readPendingBriefPayment, readBriefPurchases, recordBriefPurchase, retrieveBrief, reconcileBriefPayment, withBriefPaymentLock } from '../apps/web/lib/brief-recovery.ts';
import { canonicalResearchJson, isResearchArtifactRenderSafe } from '../apps/web/lib/research-artifact-integrity.ts';

const txHash = `0x${'a'.repeat(64)}`;
const brief = { payment: { txHash }, recoveryToken: 'private-receipt-key', brief: 'Paid brief' };
function storage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
}
function reply(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status }); }
function artifact(payload = { revision: 'nvda-test-revision', body: 'Source-checked sample' }) {
  const artifactHash = createHash('sha256').update(canonicalResearchJson(payload)).digest('hex');
  return { schemaVersion: 'nvda-research-v1', artifactId: `nvda-${artifactHash}`, artifactHash, payload };
}

test('paid receipt credentials and content survive a fresh browser session and retain multiple purchases', () => {
  const durable = storage();
  recordBriefPurchase(durable, brief);
  recordBriefPurchase(durable, { ...brief, payment: { txHash: `0x${'b'.repeat(64)}` }, recoveryToken: 'second-key' });
  const reopened = readBriefPurchases(durable);
  assert.equal(reopened.length, 2);
  assert.equal(reopened[1].recoveryToken, brief.recoveryToken);
  assert.equal(reopened[1].brief.brief, 'Paid brief');
  recordBriefPurchase(durable, { ...brief, brief: 'Retrieved original' });
  assert.equal(readBriefPurchases(durable).length, 2);
  assert.equal(readBriefPurchases(durable)[0].brief.brief, 'Retrieved original');
});

test('delivery without retrieval credentials or failed persistence preserves the pending signed request', () => {
  const durable = storage();
  durable.setItem(PENDING_PAYMENT_KEY, 'original-signed-payment');
  assert.throws(() => recordBriefPurchase(durable, { payment: { txHash } }), /missing its recovery receipt/);
  assert.equal(durable.getItem(PENDING_PAYMENT_KEY), 'original-signed-payment');
  assert.throws(() => recordBriefPurchase({ ...durable, setItem: () => { throw new Error('quota exceeded'); } }, brief), /quota/);
  assert.equal(durable.getItem(PENDING_PAYMENT_KEY), 'original-signed-payment');
  assert.equal(durable.getItem(PURCHASES_KEY), null);
});

test('a stale tab cannot erase a different unresolved authorization', () => {
  const durable = storage();
  durable.setItem(PENDING_PAYMENT_KEY, JSON.stringify({ header: 'new-original', createdAt: new Date().toISOString() }));
  assert.equal(clearPendingBriefPayment(durable, 'old-original'), false);
  assert.equal(readPendingBriefPayment(durable)?.header, 'new-original');
  assert.equal(clearPendingBriefPayment(durable, 'new-original'), true);
  assert.equal(readPendingBriefPayment(durable), null);
});

test('unavailable origin payment lock prevents starting a wallet operation', async () => {
  let called = false;
  await assert.rejects(withBriefPaymentLock(async () => { called = true; }, null), /Nothing was submitted/);
  assert.equal(called, false);
});

test('paid retrieval sends its recovery credential only in the Authorization header', async () => {
  const result = await retrieveBrief(txHash, brief.recoveryToken, async (url, options) => {
    assert.equal(String(url), `/api/brief?txHash=${txHash}`);
    assert.ok(!String(url).includes(brief.recoveryToken));
    assert.equal(new Headers(options?.headers).get('Authorization'), `Bearer ${brief.recoveryToken}`);
    assert.equal(options?.cache, 'no-store');
    return reply(brief);
  });
  assert.equal(result.brief, 'Paid brief');
  await assert.rejects(retrieveBrief(txHash, 'wrong', async () => reply({ error: 'Unauthorized' }, 403)), /Unauthorized/);
  await assert.rejects(retrieveBrief(txHash, 'key', async () => reply({ ...brief, payment: { txHash: `0x${'b'.repeat(64)}` } })), /does not match/);
});

test('receipt backup parser accepts browser export metadata and ignores non-identity fields', () => {
  const parsed = parseReceiptBackup(JSON.stringify({
    version: 2, txHash: txHash.toUpperCase(), recoveryToken: 'private-receipt-key', receivedAt: new Date().toISOString(),
    orderId: 'order-123', artifact: { schemaVersion: 'nvda-research-v1', artifactId: `nvda-${'c'.repeat(64)}`, artifactHash: 'c'.repeat(64), revision: 'nvda-q4-2026', payload: { report: 'ignored' }, sourceUrl: 'https://evil.example' },
    report: { recoveryToken: 'attacker-value' },
  }));
  assert.equal(parsed.txHash, txHash);
  assert.equal(parsed.recoveryToken, 'private-receipt-key');
  assert.deepEqual(parsed.artifact, { schemaVersion: 'nvda-research-v1', artifactId: `nvda-${'c'.repeat(64)}`, artifactHash: 'c'.repeat(64), revision: 'nvda-q4-2026' });
  assert.equal('api' in parsed, false);
});

test('receipt backup parser rejects malformed, oversized, machine-private, and mismatched artifact identity', () => {
  assert.throws(() => parseReceiptBackup('{'), /valid JSON/);
  assert.throws(() => parseReceiptBackup(JSON.stringify({ version: 2, txHash, recoveryToken: 'key', delivery: {} })), /Unsupported/);
  assert.throws(() => parseReceiptBackup(JSON.stringify({ version: 2, txHash, recoveryToken: 'key', api: 'http://127.0.0.1:3001', brief: {} })), /Unsupported/);
  assert.throws(() => parseReceiptBackup(JSON.stringify({ version: 2, txHash, recoveryToken: 'key', artifact: { schemaVersion: 'nvda-research-v1', artifactId: `nvda-${'d'.repeat(64)}`, artifactHash: 'e'.repeat(64), revision: 'v1' } })), /artifact identity/);
  assert.throws(() => parseReceiptBackup('x'.repeat(RECEIPT_BACKUP_MAX_BYTES + 1)), /too large/);
});

test('receipt backup artifact expectation is checked before persistence', async () => {
  const wrong = 'f'.repeat(64);
  await assert.rejects(retrieveBrief(txHash, brief.recoveryToken, async () => reply({ ...brief, artifact: artifact({ revision: 'other' }) }), { artifactHash: wrong, revision: 'expected' }), /differs from the revision/);
});

test('receipt order expectation is checked even when no artifact metadata is present', async () => {
  await assert.rejects(retrieveBrief(txHash, brief.recoveryToken, async () => reply({
    ...brief, orderId: 'different-order', artifact: null,
  }), { orderId: 'expected-order' }), /differs from the revision/);
  await assert.rejects(retrieveBrief(txHash, brief.recoveryToken, async () => reply({
    ...brief, artifact: null,
  }), { orderId: 'expected-order' }), /differs from the revision/);
});

test('receipt order remains bound when artifact hash and revision also match', async () => {
  const saved = artifact();
  await assert.rejects(retrieveBrief(txHash, brief.recoveryToken, async () => reply({
    ...brief, artifact: saved, orderId: 'different-order',
  }), { artifactHash: saved.artifactHash, revision: saved.payload.revision, orderId: 'expected-order' }), /differs from the revision/);
});

test('render boundary rejects malformed nested research entries before JSX dereferences them', () => {
  assert.equal(isResearchArtifactRenderSafe({
    schemaVersion: 'nvda-research-v1', artifactId: `nvda-${'a'.repeat(64)}`, artifactHash: 'a'.repeat(64),
    payload: { title: 'NVDA', executiveSummary: [null], facts: [], sources: [], bullCase: [], bearCase: [], risks: [], thesisChanges: [], limitations: [], reportingPeriod: {}, coverage: {}, generation: {}, tokenReference: {},
    },
  }), false);
});

test('same-metadata payload tampering is rejected before it can replace a saved paid report', async () => {
  const durable = storage();
  const originalArtifact = artifact();
  const original = { ...brief, artifact: originalArtifact, orderId: 'original-order' };
  recordBriefPurchase(durable, original);
  const before = durable.getItem(PURCHASES_KEY);
  const changedArtifact = { ...originalArtifact, payload: { ...originalArtifact.payload, body: 'Tampered report bytes' } };
  await assert.rejects(retrieveBrief(txHash, brief.recoveryToken, async () => reply({
    ...brief, artifact: changedArtifact, orderId: 'original-order',
  }), { artifactHash: originalArtifact.artifactHash, revision: originalArtifact.payload.revision, orderId: 'original-order' }), /integrity check/);
  assert.equal(durable.getItem(PURCHASES_KEY), before);
  assert.equal(readBriefPurchases(durable)[0].brief.artifact.artifactHash, originalArtifact.artifactHash);
});

test('recovered purchase retains its receipt creation time when importing a backup', () => {
  const durable = storage();
  const originalReceiptTime = '2026-12-07T12:00:00.000Z';
  const saved = recordBriefPurchase(durable, brief, { receivedAt: originalReceiptTime });
  assert.equal(saved.receivedAt, originalReceiptTime);
  assert.equal(readBriefPurchases(durable)[0].receivedAt, originalReceiptTime);
});

test('expired authorization recovery requires explicit unused proof and rejects ambiguous settlement', async () => {
  for (const result of [{ status: 'unpaid' }, { status: 'unpaid', canStartNewPayment: false }, { status: 'unknown' }]) {
    await assert.rejects(reconcileBriefPayment('original', async () => reply(result)), /has not proved/);
  }
  await assert.rejects(reconcileBriefPayment('original', async () => reply({ error: 'Settlement remains ambiguous' }, 409)), /ambiguous/);
  assert.deepEqual(await reconcileBriefPayment('original', async (url, options) => {
    assert.equal(url, '/api/brief/reconcile');
    assert.equal(new Headers(options?.headers).get('X-Payment'), 'original');
    return reply({ status: 'unpaid', canStartNewPayment: true });
  }), { status: 'unpaid', canStartNewPayment: true });
  assert.deepEqual(await reconcileBriefPayment('original', async () => reply({ status: 'delivered', brief })), { status: 'delivered', brief });
});
