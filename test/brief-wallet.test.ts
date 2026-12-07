import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBriefAuthorization, signBriefPayment, validateBriefTerms, type BriefTerms } from '../apps/web/lib/brief-payment.ts';

const payer = '0x2222222222222222222222222222222222222222';
const terms: BriefTerms = {
  scheme: 'exact', network: 'eip155:84532', amount: '5000000',
  asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
  payTo: '0x1111111111111111111111111111111111111111',
  resource: 'http://localhost:3001/api/brief',
};

test('wallet signs only the fixed Sepolia payment and never self-pays', () => {
  for (const invalid of [{ ...terms, amount: '6000000' }, { ...terms, network: 'eip155:8453' }, { ...terms, asset: payer }]) {
    assert.throws(() => validateBriefTerms(invalid), /Nothing was signed/);
  }
  assert.throws(() => buildBriefAuthorization(terms, terms.payTo, '0x' + 'a'.repeat(64), 1000), /separate buyer/);
  const typed = buildBriefAuthorization(terms, payer, '0x' + 'a'.repeat(64), 1000);
  assert.equal(typed.domain.chainId, 84532);
  assert.equal(typed.message.value, '5000000');
  assert.equal(typed.message.validBefore, '1300');
});

test('wallet checkout switches to Sepolia and emits a compatible x402 payload', async () => {
  const methods: string[] = [];
  let chain = '0x1';
  const header = await signBriefPayment(terms, { request: async ({ method, params }) => {
    methods.push(method);
    if (method === 'eth_chainId') return chain;
    if (method === 'wallet_switchEthereumChain') { chain = '0x14a34'; return null; }
    if (method === 'eth_requestAccounts') return [payer];
    if (method === 'eth_signTypedData_v4') {
      const signed = JSON.parse(params![1] as string);
      assert.equal(signed.message.to, terms.payTo);
      assert.equal(signed.domain.chainId, 84532);
      return '0x' + 'a'.repeat(130);
    }
    throw new Error('Unexpected wallet request');
  } });
  const payload = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
  assert.equal(payload.x402Version, 2);
  assert.equal(payload.payload.authorization.from, payer);
  assert.equal(payload.resource.url, terms.resource);
  assert.ok(methods.includes('wallet_switchEthereumChain'));
  assert.equal(methods.filter(method => method === 'eth_signTypedData_v4').length, 1);
});

test('wrong-chain wallet cannot reach the signature request', async () => {
  await assert.rejects(signBriefPayment(terms, { request: async ({ method }) => {
    if (method === 'eth_chainId') return '0x1';
    if (method === 'wallet_switchEthereumChain') return null;
    throw new Error('Signature should not be requested');
  } }), /Select Base Sepolia/);
});

test('changed buyer account cannot sign after reviewing another wallet', async () => {
  let signed = false;
  await assert.rejects(signBriefPayment(terms, { request: async ({method}) => {
    if (method === 'eth_chainId') return '0x14a34';
    if (method === 'eth_requestAccounts') return ['0x3333333333333333333333333333333333333333'];
    signed = true;
    throw new Error('Unexpected signature request');
  } }, payer), /Buyer wallet changed/);
  assert.equal(signed, false);
});

test('a buyer controlled by the treasury owner or operator is refused before signing', async () => {
  for (const prohibited of [payer, payer.toUpperCase()]) {
    let signed = false;
    await assert.rejects(signBriefPayment(terms, { request: async ({method}) => {
      if (method === 'eth_chainId') return '0x14a34';
      if (method === 'eth_requestAccounts') return [payer];
      signed = true; throw new Error('Must not request a signature');
    } }, payer, [prohibited]), /separate buyer/);
    assert.equal(signed, false);
  }
});
