import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { recoverTypedDataAddress } from 'viem';
import { decodePayment, X402_ASSET } from './x402.ts';

export function paymentRequestKey(header: string): string {
  return createHash('sha256').update(header.trim().startsWith('{') ? header.trim() : Buffer.from(header, 'base64')).digest('hex');
}
export function newRecoveryToken(): string { return randomBytes(32).toString('base64url'); }
export function hasRecoveryToken(provided: string | undefined, expected: unknown): boolean {
  if (!provided || typeof expected !== 'string') return false;
  const a = Buffer.from(provided); const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
/** Verify the original signature even after expiration; never submits a payment. */
export async function expiredAuthorization(header: string, payTo: string) {
  const decoded = decodePayment(header);
  if (!decoded.ok) throw new Error('Invalid original payment request.');
  const { authorization: auth, signature } = decoded.payload.payload;
  if (auth.to.toLowerCase() !== payTo.toLowerCase() || !/^\d{1,100}$/.test(auth.value) || BigInt(auth.value) !== 5_000_000n || auth.from.toLowerCase() === payTo.toLowerCase()) throw new Error('Original payment terms do not match this service.');
  const signer = await recoverTypedDataAddress({
    domain: { name: 'USDC', version: '2', chainId: 84532, verifyingContract: X402_ASSET },
    types: { TransferWithAuthorization: [
      { name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
      { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
    ] }, primaryType: 'TransferWithAuthorization',
    message: { from: auth.from.toLowerCase() as `0x${string}`, to: auth.to.toLowerCase() as `0x${string}`, value: BigInt(auth.value), validAfter: BigInt(auth.validAfter), validBefore: BigInt(auth.validBefore), nonce: auth.nonce.toLowerCase() as `0x${string}` },
    signature: signature.toLowerCase() as `0x${string}`,
  });
  if (signer.toLowerCase() !== auth.from.toLowerCase()) throw new Error('Original payment signature does not match its buyer.');
  return auth;
}
