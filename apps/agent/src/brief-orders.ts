import { createHash, randomBytes, randomUUID } from 'node:crypto';

/** One product and one EIP-3009 token domain. No caller-supplied token domain. */
export const BRIEF_ORDER_VERSION = 1 as const;
export const MAX_ORDER_TTL_SECONDS = 300;
const NETWORK = 'eip155:84532' as const;
const ASSET = '0x036cbd53842c5426634e7929541ec2318f3dcf7e' as const;
const AMOUNT = '5000000' as const;
const MAX_UINT256 = (1n << 256n) - 1n;
type Hex = `0x${string}`;

export type BriefOrder = {
  version: 1;
  orderId: string;
  artifactId: string;
  artifactHash: string;
  payer: Hex;
  network: typeof NETWORK;
  asset: typeof ASSET;
  recipient: Hex;
  amountAtomic: typeof AMOUNT;
  salt: Hex;
  nonce: Hex;
  createdAt: string;
  expiresAt: string;
};

export type ParsedBriefPayment = {
  x402Version: 2;
  scheme: 'exact';
  network: typeof NETWORK;
  asset: typeof ASSET;
  signature: Hex;
  authorization: {
    from: Hex;
    to: Hex;
    value: string;
    validAfter: string;
    validBefore: string;
    nonce: Hex;
  };
};

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function address(value: unknown, field: string): Hex {
  if (typeof value !== 'string' || !/^0x[\da-f]{40}$/i.test(value) || /^0x0{40}$/i.test(value)) throw new Error(`Invalid ${field} address.`);
  return value.toLowerCase() as Hex;
}

function bytes32(value: unknown, field: string): Hex {
  if (typeof value !== 'string' || !/^0x[\da-f]{64}$/i.test(value)) throw new Error(`Invalid ${field} bytes32.`);
  return value.toLowerCase() as Hex;
}

function artifactHash(value: unknown): string {
  if (typeof value !== 'string' || !/^(?:0x)?[\da-f]{64}$/i.test(value)) throw new Error('Invalid artifact SHA-256 hash.');
  return value.replace(/^0x/i, '').toLowerCase();
}

function identifier(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/.test(value)) throw new Error(`Invalid ${field}.`);
  return value;
}

function uint256(value: unknown, field: string): string {
  // Limit length before BigInt conversion, while permitting equivalent leading-zero encodings.
  if (typeof value !== 'string' || !/^\d{1,100}$/.test(value)) throw new Error(`Invalid ${field} uint256.`);
  const number = BigInt(value);
  if (number > MAX_UINT256) throw new Error(`Invalid ${field} uint256.`);
  return number.toString();
}

function timestamp(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
      || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) throw new Error(`Invalid ${field} timestamp.`);
  return value;
}

function orderFields(value: unknown): Omit<BriefOrder, 'nonce'> {
  if (!record(value) || value.version !== BRIEF_ORDER_VERSION) throw new Error('Unsupported brief order version.');
  if (value.network !== NETWORK || address(value.asset, 'asset') !== ASSET || value.amountAtomic !== AMOUNT) throw new Error('Brief order must be 5 Circle test USDC on Base Sepolia.');
  const createdAt = timestamp(value.createdAt, 'createdAt');
  const expiresAt = timestamp(value.expiresAt, 'expiresAt');
  const duration = Date.parse(expiresAt) - Date.parse(createdAt);
  if (duration <= 0 || duration > MAX_ORDER_TTL_SECONDS * 1000) throw new Error('Brief order lifetime exceeds five minutes or is invalid.');
  return {
    version: BRIEF_ORDER_VERSION,
    orderId: identifier(value.orderId, 'orderId'),
    artifactId: identifier(value.artifactId, 'artifactId'),
    artifactHash: artifactHash(value.artifactHash),
    payer: address(value.payer, 'payer'),
    network: NETWORK,
    asset: ASSET,
    recipient: address(value.recipient, 'recipient'),
    amountAtomic: AMOUNT,
    salt: bytes32(value.salt, 'order salt'),
    createdAt,
    expiresAt,
  };
}

/**
 * SHA-256 of this exact UTF-8 JSON array is used as the EIP-3009 bytes32 nonce.
 * Every field is normalized first; the domain string prevents cross-protocol use.
 * Salt must come from createBriefOrder, then be retained with the immutable order.
 * No resource metadata or request-body artifact ID is trusted as signed evidence.
 */
export function briefOrderNonce(value: Omit<BriefOrder, 'nonce'> | BriefOrder): Hex {
  const order = orderFields(value);
  const tuple = [
    'agent-cfo:brief-order:v1', order.orderId, order.artifactId, order.artifactHash,
    order.payer, order.network, order.asset, order.recipient, order.amountAtomic,
    order.salt, order.createdAt, order.expiresAt,
  ];
  return `0x${createHash('sha256').update(JSON.stringify(tuple), 'utf8').digest('hex')}`;
}

/** Validate a persisted order as well as orders received by a buyer. */
export function parseBriefOrder(value: unknown): BriefOrder {
  const fields = orderFields(value);
  const nonce = bytes32((value as Record<string, unknown>).nonce, 'order nonce');
  if (nonce !== briefOrderNonce(fields)) throw new Error('Brief order nonce does not commit to its terms and artifact.');
  if (fields.payer === fields.recipient) throw new Error('A brief order requires a separate buyer wallet.');
  return { ...fields, nonce };
}

/** Pure construction only: callers MUST persist the order/artifact before a 402 offer. */
export function createBriefOrder(
  input: { artifactId: string; artifactHash: string; payer: string; recipient: string },
  options: { now?: Date; ttlSeconds?: number } = {},
): BriefOrder {
  const now = options.now ?? new Date();
  const ttl = options.ttlSeconds ?? MAX_ORDER_TTL_SECONDS;
  if (!Number.isInteger(ttl) || ttl < 1 || ttl > MAX_ORDER_TTL_SECONDS || !Number.isFinite(now.getTime())) throw new Error('Invalid brief order lifetime or creation time.');
  const fields = orderFields({
    version: BRIEF_ORDER_VERSION, orderId: randomUUID(), artifactId: input.artifactId,
    artifactHash: input.artifactHash, payer: input.payer, network: NETWORK,
    asset: ASSET, recipient: input.recipient, amountAtomic: AMOUNT,
    salt: `0x${randomBytes(32).toString('hex')}`,
    createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + ttl * 1000).toISOString(),
  });
  return parseBriefOrder({ ...fields, nonce: briefOrderNonce(fields) });
}

/** Parse signed fields without verifying a signature or contacting the facilitator. */
export function parseBriefPayment(header: string): ParsedBriefPayment {
  if (typeof header !== 'string' || !header.trim() || Buffer.byteLength(header, 'utf8') > 16_384) throw new Error('Invalid or oversized payment header.');
  const trimmed = header.trim();
  let value: unknown;
  try {
    value = JSON.parse(trimmed.startsWith('{') ? trimmed : Buffer.from(trimmed, 'base64').toString('utf8'));
  } catch { throw new Error('Payment header is not valid JSON.'); }
  if (!record(value) || value.x402Version !== 2 || value.scheme !== 'exact' || value.network !== NETWORK) throw new Error('Payment must use x402 v2 exact on Base Sepolia.');
  if (!record(value.payload) || !record(value.payload.authorization)) throw new Error('Payment authorization is missing.');
  const payload = value.payload;
  const auth = payload.authorization as Record<string, unknown>;
  if (typeof payload.signature !== 'string' || !/^0x(?:[\da-f]{128}|[\da-f]{130})$/i.test(payload.signature)) throw new Error('Invalid EIP-3009 signature encoding.');
  const authorization = {
    from: address(auth.from, 'authorization.from'), to: address(auth.to, 'authorization.to'),
    value: uint256(auth.value, 'authorization.value'), validAfter: uint256(auth.validAfter, 'authorization.validAfter'),
    validBefore: uint256(auth.validBefore, 'authorization.validBefore'), nonce: bytes32(auth.nonce, 'authorization nonce'),
  };
  if (BigInt(authorization.validBefore) <= BigInt(authorization.validAfter)) throw new Error('Payment authorization window is invalid.');
  // Legacy signed requests may omit accepted. When present, contradictory unsigned
  // fields are rejected; none of these fields substitute for the nonce commitment.
  if (value.accepted !== undefined) {
    if (!record(value.accepted)) throw new Error('Invalid accepted payment terms.');
    const terms = value.accepted;
    if ((terms.scheme !== undefined && terms.scheme !== 'exact') || (terms.network !== undefined && terms.network !== NETWORK)
        || (terms.asset !== undefined && address(terms.asset, 'accepted.asset') !== ASSET)
        || (terms.payTo !== undefined && address(terms.payTo, 'accepted.payTo') !== authorization.to)
        || (terms.amount !== undefined && uint256(terms.amount, 'accepted.amount') !== authorization.value)
        || (terms.maxAmountRequired !== undefined && uint256(terms.maxAmountRequired, 'accepted.maxAmountRequired') !== authorization.value)) throw new Error('Accepted payment terms contradict the authorization or token domain.');
  }
  return { x402Version: 2, scheme: 'exact', network: NETWORK, asset: ASSET, signature: payload.signature.toLowerCase() as Hex, authorization };
}

/**
 * EIP-3009 consumes (token domain, authorizer, nonce), independent of signature,
 * valid window, JSON ordering, encoding and unsigned metadata. Use this key for
 * unique attempts; retain the first signed request, order and artifact mapping.
 * This key is NOT an access capability and does NOT verify buyer ownership.
 */
export function canonicalPaymentIdentity(input: string | ParsedBriefPayment): string {
  const payment = typeof input === 'string' ? parseBriefPayment(input) : input;
  if (payment.network !== NETWORK || address(payment.asset, 'asset') !== ASSET) throw new Error('Wrong payment token domain.');
  return createHash('sha256').update(JSON.stringify([
    'agent-cfo:eip3009-authorization:v1', NETWORK, ASSET,
    address(payment.authorization.from, 'authorization.from'), bytes32(payment.authorization.nonce, 'authorization nonce'),
  ]), 'utf8').digest('hex');
}

/**
 * Run before facilitator settlement for NEW sales. skipExpiry is exclusively
 * for recovering an already persisted signed attempt, including late settlement;
 * expiry never deletes its mapping. Signature and onchain receipt verification
 * remain the caller's responsibility on every recovery path.
 */
export function validateBriefOrderPayment(
  value: unknown,
  input: string | ParsedBriefPayment,
  options: { now?: Date; skipExpiry?: boolean } = {},
): { authorizationId: string; payment: ParsedBriefPayment } {
  const order = parseBriefOrder(value);
  const payment = typeof input === 'string' ? parseBriefPayment(input) : input;
  const auth = payment.authorization;
  if (payment.x402Version !== 2 || payment.scheme !== 'exact' || payment.network !== order.network
      || address(payment.asset, 'asset') !== order.asset || address(auth.from, 'payer') !== order.payer
      || address(auth.to, 'recipient') !== order.recipient || uint256(auth.value, 'value') !== order.amountAtomic
      || bytes32(auth.nonce, 'authorization nonce') !== order.nonce) throw new Error('Payment does not match the committed brief order, artifact or buyer.');
  if (!options.skipExpiry) {
    const now = (options.now ?? new Date()).getTime();
    if (!Number.isFinite(now) || now < Date.parse(order.createdAt) || now >= Date.parse(order.expiresAt)) throw new Error('Brief order has expired or is not yet valid.');
    const nowSeconds = BigInt(Math.floor(now / 1000));
    if (BigInt(uint256(auth.validAfter, 'validAfter')) >= nowSeconds
        || BigInt(uint256(auth.validBefore, 'validBefore')) <= nowSeconds
        || BigInt(auth.validBefore) > BigInt(Math.floor(Date.parse(order.expiresAt) / 1000))) throw new Error('Payment authorization must be currently valid and expire within its brief order.');
  }
  return { authorizationId: canonicalPaymentIdentity(payment), payment };
}
