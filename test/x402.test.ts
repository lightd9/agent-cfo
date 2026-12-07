import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyAndSettle } from '../apps/agent/src/x402.ts';
const recipient = '0x1111111111111111111111111111111111111111';
const payer = '0x2222222222222222222222222222222222222222';
function payload(changes: Record<string, unknown> = {}) {
  return JSON.stringify({ x402Version: 2, scheme: 'exact', network: 'eip155:84532', payload: { signature: '0x01', authorization: { from: payer, to: recipient, value: '5000000', validAfter: '0', validBefore: String(Math.floor(Date.now()/1000)+300), nonce: '0x' + 'a'.repeat(64), ...changes } } });
}
test('rejects invalid payment details before contacting the facilitator', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('unexpected network call'); };
  try {
    for (const header of ['nonsense', 'demo-payment-proof-sepolia', payload({ value: '1' }), payload({ from: recipient }), payload({ validBefore: '1' })]) {
      assert.equal((await verifyAndSettle(header, { mode: 'testnet', payTo: recipient })).ok, false);
    }
    assert.equal((await verifyAndSettle(payload(), { mode: 'testnet', payTo: recipient, prohibitedPayers: [payer.toUpperCase()] })).ok, false, 'operator or owner cannot self-fund apparent buyer revenue');
    assert.equal(calls, 0);
  } finally { globalThis.fetch = original; }
});
test('journals before settlement and never charges when the journal fails', async () => {
  const original = globalThis.fetch;
  let settled = 0;
  let journaled = false;
  globalThis.fetch = async (input) => {
    if (String(input).endsWith('/verify')) return Response.json({ isValid: true, payer });
    assert.equal(journaled, true);
    settled++;
    return Response.json({ success: true, transaction: '0x' + 'a'.repeat(64) });
  };
  try {
    await assert.rejects(verifyAndSettle(payload(), { mode: 'testnet', payTo: recipient, beforeSettle: async () => { throw new Error('disk unavailable'); } }), /disk unavailable/);
    assert.equal(settled, 0);
    const result = await verifyAndSettle(payload(), { mode: 'testnet', payTo: recipient, beforeSettle: async attempt => { assert.equal(attempt.payer, payer); journaled = true; } });
    assert.equal(result.ok, true);
    assert.equal(settled, 1);
  } finally { globalThis.fetch = original; }
});
test('requires explicit settlement success and a complete transaction hash', async () => {
  const original = globalThis.fetch;
  try {
    for (const settled of [{ transaction: '0x' + 'a'.repeat(64) }, { success: true, transaction: '0x123' }, { success: false, transaction: '0x' + 'a'.repeat(64) }]) {
      globalThis.fetch = async (input) => Response.json(String(input).endsWith('/verify') ? { isValid: true, payer } : settled);
      assert.equal((await verifyAndSettle(payload(), { mode: 'testnet', payTo: recipient })).ok, false);
    }
    globalThis.fetch = async (input) => Response.json(String(input).endsWith('/verify') ? { isValid: true, payer } : { success: true, transaction: '0x' + 'a'.repeat(64) });
    const result = await verifyAndSettle(payload(), { mode: 'testnet', payTo: recipient });
    assert.equal(result.ok, true);
  } finally { globalThis.fetch = original; }
});
