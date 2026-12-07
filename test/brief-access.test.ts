import { test } from 'node:test';
import assert from 'node:assert/strict';
import { privateKeyToAccount } from 'viem/accounts';
import { expiredAuthorization, hasRecoveryToken, newRecoveryToken, paymentRequestKey } from '../apps/agent/src/brief-access.ts';
test('paid content capabilities are independent of public transaction hashes', () => {
  const token = newRecoveryToken();
  assert.equal(hasRecoveryToken(token, token), true);
  assert.equal(hasRecoveryToken('0x' + 'a'.repeat(64), token), false);
  assert.equal(hasRecoveryToken(undefined, token), false);
  assert.notEqual(newRecoveryToken(), token);
  assert.equal(paymentRequestKey('{"example":true}'), paymentRequestKey(Buffer.from('{"example":true}').toString('base64')));
});
test('expired reconciliation verifies original buyer signature and exact service terms', async () => {
  const buyer = privateKeyToAccount(('0x' + '1'.padStart(64, '0')) as `0x${string}`);
  const recipient = '0x2222222222222222222222222222222222222222';
  const authorization = { from: buyer.address, to: recipient, value: '5000000', validAfter: '0', validBefore: '1', nonce: ('0x' + 'a'.repeat(64)) as `0x${string}` };
  const signature = await buyer.signTypedData({ domain: { name: 'USDC', version: '2', chainId: 84532, verifyingContract: '0x036CbD53842c5426634e7929541eC2318f3dCF7e' }, types: { TransferWithAuthorization: [{ name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' }, { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' }] }, primaryType: 'TransferWithAuthorization', message: { ...authorization, value: 5000000n, validAfter: 0n, validBefore: 1n } });
  const header = JSON.stringify({ x402Version: 2, scheme: 'exact', network: 'eip155:84532', payload: { signature, authorization } });
  assert.equal((await expiredAuthorization(header, recipient)).from, buyer.address);
  const equivalent = JSON.stringify({ x402Version: 2, scheme: 'exact', network: 'eip155:84532', payload: { signature, authorization: { ...authorization, value: '005000000', validAfter: '000', validBefore: '01' } } });
  assert.equal((await expiredAuthorization(equivalent, recipient)).from, buyer.address, 'Equivalent uint encodings preserve the original signature and entitlement.');
  await assert.rejects(expiredAuthorization(header, buyer.address), /terms/);
  await assert.rejects(expiredAuthorization(header.replace('5000000', '5000001'), recipient), /terms/);
  await assert.rejects(expiredAuthorization(header.replace(buyer.address, recipient), recipient), /terms/);
});
