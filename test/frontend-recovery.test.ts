import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PENDING_PAYMENT_KEY, PURCHASES_KEY, clearPendingBriefPayment, readPendingBriefPayment, readBriefPurchases, recordBriefPurchase, retrieveBrief, reconcileBriefPayment, withBriefPaymentLock } from '../apps/web/lib/brief-recovery.ts';

const txHash = `0x${'a'.repeat(64)}`;
const brief = { payment: { txHash }, recoveryToken: 'private-receipt-key', brief: 'Paid brief' };
function storage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
}
function reply(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status }); }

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
