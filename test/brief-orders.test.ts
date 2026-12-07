import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { recoverTypedDataAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import {
  briefOrderNonce, canonicalPaymentIdentity, createBriefOrder, MAX_ORDER_TTL_SECONDS,
  parseBriefOrder, parseBriefPayment, validateBriefOrderPayment,
} from '../apps/agent/src/brief-orders.ts';

const now = new Date('2026-12-07T12:00:00.000Z');
const buyer = privateKeyToAccount(`0x${'1'.padStart(64, '0')}`);
const recipient = '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd';
const hash = 'a'.repeat(64);
const fixture = () => createBriefOrder({ artifactId: 'nvda-2026-q3-v1', artifactHash: hash, payer: buyer.address, recipient }, { now });
function wire(order = fixture()) {
  return {
    x402Version: 2, scheme: 'exact', network: 'eip155:84532',
    resource: { url: 'https://example.test/api/brief', artifactId: order.artifactId },
    accepted: { scheme: 'exact', network: 'eip155:84532', asset: order.asset, payTo: recipient, amount: '5000000', maxAmountRequired: '5000000' },
    payload: { signature: `0x${'11'.repeat(65)}`, authorization: {
      from: buyer.address, to: recipient, value: '5000000', validAfter: '0',
      validBefore: String(Date.parse(order.expiresAt) / 1000), nonce: order.nonce,
    } },
  };
}

test('orders use fresh salts, bounded expiry and an interoperable bytes32 commitment', () => {
  const order = fixture();
  const second = fixture();
  assert.notEqual(order.salt, second.salt);
  assert.notEqual(order.orderId, second.orderId);
  assert.notEqual(order.nonce, second.nonce);
  assert.equal(Date.parse(order.expiresAt) - Date.parse(order.createdAt), MAX_ORDER_TTL_SECONDS * 1000);
  assert.match(order.salt, /^0x[\da-f]{64}$/);
  const tuple = ['agent-cfo:brief-order:v1', order.orderId, order.artifactId, order.artifactHash, order.payer, order.network, order.asset, order.recipient, order.amountAtomic, order.salt, order.createdAt, order.expiresAt];
  assert.equal(order.nonce, `0x${createHash('sha256').update(JSON.stringify(tuple), 'utf8').digest('hex')}`);
  assert.equal(briefOrderNonce({ ...order, artifactHash: `0x${hash.toUpperCase()}`, payer: buyer.address }), order.nonce);
  assert.deepEqual(parseBriefOrder(order), order);
  for (const ttlSeconds of [0, -1, 301, 1.5, NaN]) assert.throws(() => createBriefOrder({ artifactId: 'nvda', artifactHash: hash, payer: buyer.address, recipient }, { now, ttlSeconds }), /lifetime/);
  assert.throws(() => createBriefOrder({ artifactId: 'nvda', artifactHash: hash, payer: recipient, recipient }, { now }), /separate buyer/);
});

test('signed nonce binds every order and artifact field, including salt and expiry', () => {
  const order = fixture();
  const header = JSON.stringify(wire(order));
  const validated = validateBriefOrderPayment(order, header, { now });
  assert.equal(validated.authorizationId, canonicalPaymentIdentity(header));
  const mutations = {
    orderId: 'different-order', artifactId: 'different-revision', artifactHash: 'b'.repeat(64),
    payer: '0x3333333333333333333333333333333333333333', recipient: '0x4444444444444444444444444444444444444444',
    salt: `0x${'c'.repeat(64)}`, createdAt: '2026-12-07T11:59:59.000Z', expiresAt: '2026-12-07T12:04:59.000Z',
    network: 'eip155:8453', asset: '0x5555555555555555555555555555555555555555', amountAtomic: '1',
  };
  for (const [field, value] of Object.entries(mutations)) {
    assert.throws(() => validateBriefOrderPayment({ ...order, [field]: value }, header, { now }), undefined, field);
  }
  const swapped = fixture();
  assert.throws(() => validateBriefOrderPayment(swapped, header, { now }), /committed/);
  // Recomputing the unsigned order's nonce cannot change the buyer's signed nonce.
  const malicious = { ...order, artifactHash: 'b'.repeat(64) };
  assert.throws(() => validateBriefOrderPayment({ ...malicious, nonce: briefOrderNonce(malicious) }, header, { now }), /committed/);
});

test('canonical identity survives equivalent encodings, signature representations and unsigned metadata', () => {
  const order = fixture();
  const original = wire(order);
  const encoded = JSON.stringify(original);
  const changed = wire(order);
  changed.payload.authorization.from = buyer.address.toUpperCase();
  changed.payload.authorization.to = recipient.toUpperCase();
  changed.payload.authorization.nonce = order.nonce.toUpperCase();
  changed.payload.authorization.value = '0005000000';
  changed.payload.authorization.validAfter = '0000';
  changed.payload.signature = `0x${'ff'.repeat(64)}`;
  changed.accepted.asset = order.asset.toUpperCase() as typeof order.asset;
  changed.accepted.payTo = recipient.toUpperCase();
  changed.resource.artifactId = 'unsigned-attacker-text';
  const reordered = JSON.stringify({ payload: changed.payload, accepted: changed.accepted, resource: changed.resource, network: changed.network, scheme: changed.scheme, x402Version: 2 }, null, 2);
  const identity = canonicalPaymentIdentity(encoded);
  assert.match(identity, /^[\da-f]{64}$/);
  for (const header of [encoded, `  ${encoded}  `, Buffer.from(encoded).toString('base64'), Buffer.from(reordered).toString('base64url'), reordered]) {
    assert.equal(canonicalPaymentIdentity(header), identity);
    assert.equal(validateBriefOrderPayment(order, header, { now }).authorizationId, identity);
  }
  const different = wire(fixture());
  assert.notEqual(canonicalPaymentIdentity(JSON.stringify(different)), identity);
  // Token contracts consume the nonce for an authorizer once, even if another
  // signature signs changed values/window. Keep that same attempt locked.
  delete (changed as any).accepted;
  changed.payload.authorization.value = '1';
  changed.payload.authorization.validBefore = String(Date.parse(order.expiresAt) / 1000 + 1000);
  assert.equal(canonicalPaymentIdentity(JSON.stringify(changed)), identity);
  assert.throws(() => validateBriefOrderPayment(order, JSON.stringify(changed), { now }), /committed/);
});

test('new sales expire while persisted-original recovery keeps its original mapping', () => {
  const order = fixture();
  const header = JSON.stringify(wire(order));
  assert.throws(() => validateBriefOrderPayment(order, header, { now: new Date(order.expiresAt) }), /expired/);
  assert.throws(() => validateBriefOrderPayment(order, header, { now: new Date('2026-12-07T11:59:59Z') }), /not yet valid/);
  const recovered = validateBriefOrderPayment(order, header, { now: new Date('2026-12-09T00:00:00Z'), skipExpiry: true });
  assert.equal(recovered.authorizationId, canonicalPaymentIdentity(header));
  assert.throws(() => validateBriefOrderPayment(fixture(), header, { skipExpiry: true }), /committed/);
  const extended = wire(order);
  extended.payload.authorization.validBefore = String(Date.parse(order.expiresAt) / 1000 + 1);
  assert.throws(() => validateBriefOrderPayment(order, JSON.stringify(extended), { now }), /expire within/);
  const notActive = wire(order);
  notActive.payload.authorization.validAfter = String(now.getTime() / 1000);
  assert.throws(() => validateBriefOrderPayment(order, JSON.stringify(notActive), { now }), /currently valid/);
});

test('legacy authorizations retain canonical recovery identity but cannot buy a new artifact', () => {
  const order = fixture();
  const legacy = wire(order);
  delete (legacy as any).accepted;
  delete (legacy as any).resource;
  legacy.payload.authorization.nonce = `0x${'f'.repeat(64)}`;
  legacy.payload.authorization.validBefore = '1';
  const header = JSON.stringify(legacy);
  const identity = canonicalPaymentIdentity(header);
  assert.equal(identity, canonicalPaymentIdentity(Buffer.from(JSON.stringify(legacy, null, 2)).toString('base64')));
  assert.equal(parseBriefPayment(header).authorization.nonce, legacy.payload.authorization.nonce);
  assert.throws(() => validateBriefOrderPayment(order, header, { now }), /committed/);
  assert.throws(() => validateBriefOrderPayment(order, header, { skipExpiry: true }), /committed/);
});

test('malformed headers and contradictory token domains fail closed before facilitator work', () => {
  const order = fixture();
  for (const header of ['', 'bad base64', '{}', '[]', 'x'.repeat(16_385)]) assert.throws(() => parseBriefPayment(header));
  const base = wire(order);
  const cases = [
    { ...base, x402Version: 1 }, { ...base, network: 'eip155:8453' }, { ...base, scheme: 'upto' },
    { ...base, accepted: { ...base.accepted, asset: recipient } },
    { ...base, accepted: { ...base.accepted, amount: '1' } },
    { ...base, accepted: { ...base.accepted, maxAmountRequired: '1' } },
    { ...base, accepted: { ...base.accepted, payTo: buyer.address } },
    { ...base, payload: { ...base.payload, signature: '0x01' } },
  ];
  for (const auth of [{ from: '0x' }, { to: `0x${'0'.repeat(40)}` }, { nonce: '0x01' }, { validAfter: '-1' }, { value: '5e6' }, { value: (1n << 256n).toString() }, { validAfter: '5', validBefore: '5' }]) {
    cases.push({ ...base, payload: { ...base.payload, authorization: { ...base.payload.authorization, ...auth } } });
  }
  for (const value of cases) assert.throws(() => parseBriefPayment(JSON.stringify(value)));
});

test('committed nonce remains an ordinary EIP-3009 bytes32 signed by the buyer', async () => {
  const order = fixture();
  const payload = wire(order);
  const auth = payload.payload.authorization;
  const domain = { name: 'USDC', version: '2', chainId: 84532, verifyingContract: order.asset };
  const types = { TransferWithAuthorization: [
    { name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
    { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
  ] } as const;
  const message = { from: auth.from as `0x${string}`, to: auth.to as `0x${string}`, value: BigInt(auth.value), validAfter: BigInt(auth.validAfter), validBefore: BigInt(auth.validBefore), nonce: auth.nonce };
  const signature = await buyer.signTypedData({ domain, types, primaryType: 'TransferWithAuthorization', message });
  payload.payload.signature = signature;
  validateBriefOrderPayment(order, JSON.stringify(payload), { now });
  assert.equal((await recoverTypedDataAddress({ domain, types, primaryType: 'TransferWithAuthorization', message, signature })).toLowerCase(), order.payer);
  const swapped = { ...message, nonce: fixture().nonce };
  assert.notEqual((await recoverTypedDataAddress({ domain, types, primaryType: 'TransferWithAuthorization', message: swapped, signature })).toLowerCase(), order.payer);
});
