// scripts/pay-brief.mjs — REAL x402 client for the Agent CFO brief
// Signs an EIP-3009 TransferWithAuthorization for $5 Circle test USDC
// (0x036CbD53842c5426634e7929541eC2318f3dCF7e) on Base Sepolia (84532)
// and POSTs it as the X-Payment header to POST /api/brief.
// x402 v2 (verified live 2026-12-05): the x402.org facilitator serves
// v2 only on eip155:84532 — v1 /verify answers "No facilitator
// registered". The payload therefore carries x402Version 2 plus the
// `resource` and `accepted` fields the v2 facilitator requires.
// The server verifies + settles via the x402 facilitator; the brief is
// delivered only if the facilitator settles onchain.
//
// Usage (from the repo root):
//   PAYER_PRIVATE_KEY=0x... X402_PAY_TO_ADDRESS=0x... node scripts/pay-brief.mjs
//   # or AGENT_PRIVATE_KEY as the payer key (same variable the server uses)
//   # AGENT_API_URL defaults to http://localhost:3001
//
// The server must be running in MODE=testnet. In MODE=simulation the
// server accepts ONLY the literal demo token, so a real signed payment
// will be (correctly) rejected with a 402 — that is the fail-closed
// behaviour, not a bug.
// NEVER print a private key. This script never logs one.

import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';

const require = createRequire(new URL('../apps/agent/package.json', import.meta.url));
let viem, accounts;
try {
  viem = require('viem');
  accounts = require('viem/accounts');
} catch {
  console.error('viem is not installed. Run: cd apps/agent && npm install');
  process.exit(1);
}
const { createPublicClient, http } = viem;
const { privateKeyToAccount } = accounts;

const API = process.env.AGENT_API_URL ?? 'http://localhost:3001';
const TEST_USDC = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
const NETWORK = 'eip155:84532';
const CHAIN_ID = 84532;
const AMOUNT = 5000000n; // $5.00 test USDC, 6 decimals

const key = process.env.PAYER_PRIVATE_KEY ?? process.env.AGENT_PRIVATE_KEY;
const payToEnv = process.env.X402_PAY_TO_ADDRESS;
if (!key || !payToEnv) {
  console.error(
    'Usage: PAYER_PRIVATE_KEY=0x... X402_PAY_TO_ADDRESS=0x... node scripts/pay-brief.mjs\n' +
      '(PAYER_PRIVATE_KEY may be AGENT_PRIVATE_KEY instead. Never paste a key in chat — pass it via env.)',
  );
  process.exit(1);
}

const account = privateKeyToAccount((key.startsWith('0x') ? key : `0x${key}`));
console.log(`Payer: ${account.address}`);
console.log(`Paying $5 test USDC on ${NETWORK} to ${payToEnv}`);
console.log(`Server: ${API}`);

// Pre-flight: is the server in testnet mode? (simulation rejects real payments by design)
try {
  const health = await (await fetch(`${API}/api/health`)).json();
  console.log(`Server mode: ${health.mode} (testnetConfigured: ${health.testnetConfigured})`);
  if (health.mode !== 'testnet') {
    console.log('NOTE: server is in simulation mode — it will reject this real signed payment with a 402. Set MODE=testnet to settle for real.');
  }
} catch (e) {
  console.error(`Cannot reach agent server at ${API}: ${e.message}. Start it first: cd apps/agent && npm run dev`);
  process.exit(1);
}

// Pre-flight: payer test-USDC balance (read-only, helps diagnose a 402)
try {
  const client = createPublicClient({ transport: http('https://sepolia.base.org', { timeout: 10_000 }) });
  const balance = await client.readContract({
    address: TEST_USDC,
    abi: [{ type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'owner', type: 'address' }], outputs: [{ type: 'uint256' }] }],
    functionName: 'balanceOf',
    args: [account.address],
  });
  console.log(`Payer test-USDC balance: $${Number(balance) / 1e6}`);
  if (balance < AMOUNT) console.log('WARNING: payer holds less than $5 test USDC — top up at faucet.circle.com (Base Sepolia, 20 USDC / 2h).');
} catch (e) {
  console.log(`Could not read USDC balance (continuing anyway): ${e.message}`);
}

// Step 1: ask for the brief unpaid -> expect 402 with the payment terms
const first = await fetch(`${API}/api/brief`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
const terms = await first.json();
if (first.status !== 402) {
  console.error(`Expected 402 from /api/brief, got ${first.status}:`, JSON.stringify(terms).slice(0, 500));
  process.exit(1);
}
const accept = terms.accepts?.[0];
const acceptAmount = accept?.amount ?? accept?.maxAmountRequired;
console.log(`402 received (x402Version ${terms.x402Version}): pay ${acceptAmount} atomic ${accept?.asset} on ${accept?.network} to ${accept?.payTo}`);
if (!accept || accept.network !== NETWORK || accept.asset.toLowerCase() !== TEST_USDC.toLowerCase() || acceptAmount !== AMOUNT.toString()) {
  console.error('Payment terms from the server do not match the expected $5 test USDC on eip155:84532 — refusing to sign.');
  process.exit(1);
}
if (terms.x402Version !== 2) {
  console.error(`Server offered x402Version ${terms.x402Version} — this script only pays v2 (the facilitator serves v2 only on eip155:84532).`);
  process.exit(1);
}
if (accept.payTo.toLowerCase() !== payToEnv.toLowerCase()) {
  console.error(`Server payTo ${accept.payTo} does not match X402_PAY_TO_ADDRESS ${payToEnv} — refusing to sign.`);
  process.exit(1);
}
const payTo = accept.payTo;

// Step 2: sign the EIP-3009 TransferWithAuthorization (EIP-712)
// Circle USDC EIP-712 domain: name 'USDC', version '2'.
const now = Math.floor(Date.now() / 1000);
const validAfter = BigInt(now);
const validBefore = BigInt(now + 300); // 5-minute window
const nonce = `0x${randomBytes(32).toString('hex')}`;
const signature = await account.signTypedData({
  domain: { name: 'USDC', version: '2', chainId: CHAIN_ID, verifyingContract: TEST_USDC },
  types: {
    TransferWithAuthorization: [
      { name: 'from', type: 'address' },
      { name: 'to', type: 'address' },
      { name: 'value', type: 'uint256' },
      { name: 'validAfter', type: 'uint256' },
      { name: 'validBefore', type: 'uint256' },
      { name: 'nonce', type: 'bytes32' },
    ],
  },
  primaryType: 'TransferWithAuthorization',
  message: { from: account.address, to: payTo, value: AMOUNT, validAfter, validBefore, nonce },
});
console.log(`Signed authorization (nonce ${nonce.slice(0, 18)}…, valid ${validAfter}–${validBefore})`);

// Step 3: build the x402 v2 payment payload and retry with X-Payment.
// The v2 facilitator requires `resource` + `accepted` in the payload
// (verified by probe: without them /verify returns a structural error).
const accepted = {
  scheme: 'exact',
  network: NETWORK,
  maxAmountRequired: AMOUNT.toString(),
  amount: AMOUNT.toString(),
  asset: TEST_USDC,
  payTo,
  maxTimeoutSeconds: 60,
  extra: { name: 'USDC', version: '2' },
};
const paymentPayload = {
  x402Version: 2,
  scheme: 'exact',
  network: NETWORK,
  resource: {
    url: typeof accept.resource === 'string' ? accept.resource : `${API}/api/brief`,
    description: 'NVDA Research Brief — $5 test USDC (Base Sepolia)',
    mimeType: 'application/json',
  },
  accepted,
  payload: {
    signature,
    authorization: {
      from: account.address,
      to: payTo,
      value: AMOUNT.toString(),
      validAfter: validAfter.toString(),
      validBefore: validBefore.toString(),
      nonce,
    },
  },
};
const header = Buffer.from(JSON.stringify(paymentPayload)).toString('base64');
const paid = await fetch(`${API}/api/brief`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Payment': header },
  body: '{}',
});
const result = await paid.json();
console.log(`\n${paid.status} /api/brief (paid)`);
if (paid.status === 200) {
  console.log(`Brief delivered. Settlement tx: ${result.payment?.txHash}`);
  console.log(`Payer: ${result.payment?.payer} | mode: ${result.payment?.mode}`);
  console.log(`Split: $${result.split?.toOperatingReserveUsdc} reserve / $${result.split?.toDebtRepaymentUsdc} repay / $${result.split?.toBuyStockUsdc} buy`);
  console.log(`Thesis: ${result.thesis}`);
  process.exit(0);
}
console.error('Payment NOT accepted:', JSON.stringify(result).slice(0, 800));
process.exit(1);
