import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publicErrorMessage, publicPaymentReason } from '../apps/agent/src/public-error.ts';

test('public errors preserve application guidance and never copy transport diagnostics', () => {
  const fallback = 'Check the original receipt before retrying.';
  const raw = '0x02' + 'ab'.repeat(200);
  for (const message of [
    'HTTP request failed. URL: https://user:password@rpc.example/private-key?token=secret',
    `Request body: {"method":"eth_sendRawTransaction","params":["${raw}"]}`,
    'Authorization: Bearer confidential-header',
    'opaque-provider-secret-without-a-url',
  ]) {
    const error = Object.assign(new Error(message), { shortMessage: message, cause: new Error(message) });
    assert.equal(publicErrorMessage(error, fallback), fallback);
    assert.equal(publicErrorMessage(message, fallback), fallback);
  }
  assert.equal(publicErrorMessage(new Error('RPC is not Base Sepolia.'), fallback), 'RPC is not Base Sepolia.');
  assert.equal(publicErrorMessage(new Error('Allocation quote expired. Review a new quote.'), fallback), 'Allocation quote expired. Review a new quote.');
  assert.equal(publicErrorMessage('Stock desk NAV, inventory or treasury allowances are unavailable; stock remains pending.', fallback), 'Stock desk NAV, inventory or treasury allowances are unavailable; stock remains pending.');
  assert.equal(publicErrorMessage('Stock allocation is unavailable; stock remains pending.', fallback), 'Stock allocation is unavailable; stock remains pending.');
  assert.equal(publicErrorMessage('Stock desk NAV, inventory or treasury allowances are unavailable; stock remains pending. https://rpc.example/?token=secret', fallback), fallback);
  const hash = '0x' + '12'.repeat(32);
  assert.equal(publicErrorMessage(new Error(`Transaction reverted: ${hash}`), fallback), `Transaction reverted: ${hash}`);
  assert.equal(publicErrorMessage(new Error(`Transaction reverted: ${raw}`), fallback), fallback);
  assert.equal(publicErrorMessage(new Error(`Transaction reverted: ${hash}\nAuthorization: secret`), fallback), fallback);
});

test('public payment reasons discard all upstream and caller-provided diagnostics', () => {
  const secret = 'https://user:secret@provider.example/api-key?token=secret 0x' + 'ab'.repeat(200);
  for (const prefix of [
    'facilitator /verify rejected: ', 'facilitator verify failed: ',
    'facilitator /verify unreachable: ', 'facilitator /settle rejected: ',
    'facilitator settle failed: ', 'unsupported x402Version ',
    'unsupported scheme ', 'wrong network ', 'payment value is ',
    'accepted asset ', 'accepted amount ', 'accepted payTo ',
  ]) {
    const reason = publicPaymentReason(prefix + secret);
    assert.ok(!reason.includes('secret') && !reason.includes('https:') && !reason.includes('0x'));
    assert.ok(reason.length > 10);
  }
  assert.match(publicPaymentReason('facilitator settle failed: ' + secret), /original signed payment.*do not create a second payment/);
  assert.equal(publicPaymentReason('authorization has expired (validBefore passed)'), 'authorization has expired (validBefore passed)');
});
