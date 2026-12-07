import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertLivePaymentHealth, assertLivePaymentTerms } from '../scripts/lib/payment-safety.mjs';
const health = { apiVersion: 2, mode: 'testnet', chainId: 84532, testnetConfigured: true, payToMatchesAgent: true, mandateEnforced: true, executionReady: true, accountingHealthy: true, pendingExecution: null };
const recipient = '0x1111111111111111111111111111111111111111';
const payer = '0x2222222222222222222222222222222222222222';
const terms = { x402Version: 2, accepts: [{ scheme: 'exact', network: 'eip155:84532', amount: '5000000', asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', payTo: recipient }] };
test('CLI refuses legacy, simulation, mainnet and mismatched-recipient APIs before signing', () => {
  assert.doesNotThrow(() => assertLivePaymentHealth(health));
  for (const invalid of [{apiVersion:1}, {mode:'simulation'}, {chainId:8453}, {testnetConfigured:false}, {payToMatchesAgent:false}, {mandateEnforced:false}, {executionReady:false}, {accountingHealthy:false}, {pendingExecution:{}}]) {
    assert.throws(() => assertLivePaymentHealth({...health,...invalid}), /Nothing was signed/);
  }
});
test('CLI rejects changed terms and self-payment before signing', () => {
  assert.equal(assertLivePaymentTerms(terms, recipient, payer).amount, '5000000');
  for (const invalid of [{scheme:'upto'}, {amount:'5000001'}, {network:'eip155:8453'}, {asset:payer}, {payTo:payer}]) {
    assert.throws(() => assertLivePaymentTerms({...terms, accepts:[{...terms.accepts[0],...invalid}]}, recipient, payer), /Nothing was signed/);
  }
  assert.throws(() => assertLivePaymentTerms(terms, recipient, recipient), /Self-payments/);
  assert.throws(() => assertLivePaymentTerms(terms, recipient, payer, [payer.toUpperCase()]), /Self-payments/);
});
