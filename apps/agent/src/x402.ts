// Agent CFO — REAL x402 verify + settle (Base Sepolia testnet)
// This replaces the old fake behaviour where ANY X-Payment header was
// accepted as paid. Now:
//   - MODE=testnet: the payment payload is POSTed to the x402 facilitator
//     /verify, then /settle. The brief is delivered ONLY if the facilitator
//     settles it onchain and returns a transaction hash. If the facilitator
//     is unreachable, returns an error, or rejects the payment, we return
//     ok:false and the server answers 402 — we NEVER deliver on an
//     unverified payment.
//   - MODE=simulation: ONLY the literal header value
//     'demo-payment-proof-sepolia' is accepted, and the txHash starts
//     'sim-'. This is clearly labelled SIMULATION everywhere it appears.
//     Do NOT use sim- txs in the Loom.
//
// *** x402 VERSION — v2, NOT v1 (verified live 2026-12-05) ***
// The x402.org facilitator's /supported advertises ONLY x402Version 2
// kinds for eip155:84532. Probing /verify proved it:
//   - v1 body -> HTTP 500 "No facilitator registered for scheme: exact
//     and network: eip155:84532"  (v1 is DEAD on this facilitator)
//   - v2 body WITHOUT `accepted` -> HTTP 500 "Cannot read properties of
//     undefined (reading 'scheme')" (it reads paymentPayload.accepted)
//   - v2 body WITH `resource` + `accepted` -> HTTP 200
//     { isValid:false, invalidReason:"invalid_exact_evm_signature" }
//     (correctly rejected our fake signature, payer recovered)
//   - v2 /settle, same shape -> HTTP 200
//     { success:false, errorReason:"invalid_exact_evm_signature" }
// So the wire format is v2: paymentPayload =
//   { x402Version: 2, scheme: 'exact', network: 'eip155:84532',
//     resource: { url, description, mimeType },
//     accepted: <the requirements the buyer accepted>,
//     payload: { signature, authorization: {
//       from, to, value, validAfter, validBefore, nonce } } }
// and the facilitator body is { paymentPayload, paymentRequirements }
// (no top-level x402Version). The EIP-3009 signature itself is unchanged:
// TransferWithAuthorization over the USDC token (domain name 'USDC',
// version '2'). The server accepts the payment in the X-Payment header
// (and PAYMENT-SIGNATURE, the v2 header name).

export const X402_FACILITATOR_URL =
  process.env.X402_FACILITATOR_URL ?? 'https://x402.org/facilitator';
export const X402_VERSION = 2 as const;
export const X402_NETWORK = 'eip155:84532' as const;
export const X402_ASSET = '0x036CbD53842c5426634e7929541eC2318f3dCF7e' as const; // Circle test USDC, 6 dec
export const BRIEF_AMOUNT_ATOMIC = '5000000' as const; // $5.00 test USDC
export const SIMULATION_PAYMENT = 'demo-payment-proof-sepolia' as const;
export const BRIEF_RESOURCE = {
  url: process.env.AGENT_PUBLIC_URL ?? `http://localhost:${process.env.AGENT_PORT ?? 3001}/api/brief`,
  description: 'NVDA Research Brief — $5 test USDC (Base Sepolia)',
  mimeType: 'application/json',
} as const;

export function briefRequirements(payTo: string) {
  return {
    scheme: 'exact',
    network: X402_NETWORK,
    maxAmountRequired: BRIEF_AMOUNT_ATOMIC,
    // `amount` is included too: some v2 clients/facilitators read `amount`
    // (Circle's v2 docs) and some read `maxAmountRequired` (official spec).
    // The live facilitator accepted both in our probe.
    amount: BRIEF_AMOUNT_ATOMIC,
    asset: X402_ASSET,
    payTo,
    resource: BRIEF_RESOURCE.url,
    maxTimeoutSeconds: 60,
    extra: { name: 'USDC', version: '2' },
  };
}

export type VerifyResult =
  | { ok: true; txHash: string; payer: string; mode: 'testnet' | 'simulation' }
  | { ok: false; reason: string };

type PaymentPayload = {
  x402Version: number;
  scheme: string;
  network: string;
  resource?: { url: string; description?: string; mimeType?: string };
  accepted?: {
    scheme?: string;
    network?: string;
    asset?: string;
    payTo?: string;
    maxAmountRequired?: string;
    amount?: string;
  };
  payload: {
    signature: string;
    authorization: {
      from: string;
      to: string;
      value: string;
      validAfter: string;
      validBefore: string;
      nonce: string;
    };
  };
};

export function decodePayment(header: string): { ok: true; payload: PaymentPayload } | { ok: false; reason: string } {
  let json: string = header.trim();
  // X-Payment / PAYMENT-SIGNATURE is base64(JSON). Accept raw JSON too.
  if (!json.startsWith('{')) {
    try {
      json = Buffer.from(json, 'base64').toString('utf-8');
    } catch {
      return { ok: false, reason: 'payment header is not valid base64 JSON' };
    }
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, reason: 'payment header is not valid JSON' };
  }
  const p = parsed as Partial<PaymentPayload>;
  if (typeof p !== 'object' || p === null) return { ok: false, reason: 'payment payload is not an object' };
  if (p.x402Version !== 2) {
    return { ok: false, reason: `unsupported x402Version ${String(p.x402Version)} — this facilitator serves v2 only on eip155:84532 (v1 returns "No facilitator registered")` };
  }
  if (p.scheme !== 'exact') return { ok: false, reason: `unsupported scheme ${String(p.scheme)} (expected 'exact')` };
  if (p.network !== X402_NETWORK) return { ok: false, reason: `wrong network ${String(p.network)} (expected ${X402_NETWORK})` };
  const a = p.payload?.authorization;
  if (!a || typeof a.from !== 'string' || typeof a.to !== 'string' || typeof a.value !== 'string') {
    return { ok: false, reason: 'payment payload is missing authorization.from/to/value' };
  }
  if (!p.payload?.signature) return { ok: false, reason: 'payment payload is missing signature' };
  if (!/^0x[0-9a-fA-F]{40}$/.test(a.from) || !/^0x[0-9a-fA-F]{40}$/.test(a.to)
    || !/^0x[0-9a-fA-F]{64}$/.test(a.nonce ?? '')
    || !/^\d+$/.test(a.validAfter ?? '') || !/^\d+$/.test(a.validBefore ?? '')
    || !Number.isSafeInteger(Number(a.validAfter)) || !Number.isSafeInteger(Number(a.validBefore))) {
    return { ok: false, reason: 'payment authorization contains invalid addresses, nonce, or timestamps' };
  }
  return { ok: true, payload: p as PaymentPayload };
}

async function facilitatorCall(
  path: '/verify' | '/settle',
  body: Record<string, unknown>,
): Promise<{ ok: true; json: Record<string, unknown> } | { ok: false; reason: string }> {
  let res: Response;
  try {
    res = await fetch(`${X402_FACILITATOR_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(path === '/settle' ? 30000 : 10000),
    });
  } catch (e) {
    return { ok: false, reason: `facilitator ${path} unreachable: ${e instanceof Error ? e.message : String(e)}` };
  }
  let json: Record<string, unknown> = {};
  try {
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    return { ok: false, reason: `facilitator ${path} returned non-JSON (HTTP ${res.status})` };
  }
  if (!res.ok) {
    const reason = (json.error as string) ?? (json.invalidReason as string) ?? (json.errorReason as string) ?? `HTTP ${res.status}`;
    return { ok: false, reason: `facilitator ${path} rejected: ${reason}` };
  }
  return { ok: true, json };
}

/**
 * Verify + settle a $5 x402 brief payment (v2).
 * @param headerValue raw X-Payment / PAYMENT-SIGNATURE header value
 * @param opts.mode 'testnet' | 'simulation'; opts.payTo = X402_PAY_TO_ADDRESS
 * Never throws for bad input — returns { ok:false, reason } instead.
 * In testnet mode, a payment we could not verify/settle is NEVER accepted.
 */
export async function verifyAndSettle(
  headerValue: string,
  opts: { mode: 'testnet' | 'simulation'; payTo: string; prohibitedPayers?: string[]; beforeSettle?: (attempt: { payer: string; nonce: string }) => Promise<void> },
): Promise<VerifyResult> {
  // --- Simulation path: one literal demo token only, sim- tx hash ---
  if (opts.mode === 'simulation') {
    if (headerValue.trim() === SIMULATION_PAYMENT) {
      return {
        ok: true,
        txHash: `sim-x402-${Date.now().toString(36)}`,
        payer: 'simulation-payer',
        mode: 'simulation',
      };
    }
    return { ok: false, reason: 'SIMULATION mode: only the demo payment token is accepted' };
  }

  // --- Testnet path: facilitator verify, then settle (v2) ---
  if (headerValue.trim() === SIMULATION_PAYMENT) {
    return { ok: false, reason: 'demo payment token is simulation-only and is never accepted in testnet mode' };
  }
  const decoded = decodePayment(headerValue);
  if (decoded.ok === false) return { ok: false, reason: decoded.reason };
  const payload = decoded.payload;
  const auth = payload.payload.authorization;

  // Local checks BEFORE calling the facilitator (cheap, fail fast).
  if (auth.to.toLowerCase() !== opts.payTo.toLowerCase()) {
    return { ok: false, reason: `payment is to ${auth.to}, not the brief payTo ${opts.payTo}` };
  }
  if ([opts.payTo, ...(opts.prohibitedPayers ?? [])].some(address => auth.from.toLowerCase() === address.toLowerCase())) {
    return { ok: false, reason: 'Self-payments are not external revenue; use a separate buyer wallet.' };
  }
  if (auth.value !== BRIEF_AMOUNT_ATOMIC) {
    return { ok: false, reason: `payment value is ${auth.value} atomic, expected ${BRIEF_AMOUNT_ATOMIC} ($5 test USDC)` };
  }
  const now = Math.floor(Date.now() / 1000);
  if (Number(auth.validBefore) <= now) return { ok: false, reason: 'authorization has expired (validBefore passed)' };
  if (Number(auth.validAfter) > now) return { ok: false, reason: 'authorization is not yet valid (validAfter in future)' };
  // If the client included the terms it accepted, they must match ours.
  const acc = payload.accepted;
  if (acc) {
    if (acc.scheme && acc.scheme !== 'exact') return { ok: false, reason: `accepted scheme ${acc.scheme} is not exact` };
    if (acc.network && acc.network !== X402_NETWORK) return { ok: false, reason: `accepted network ${acc.network} is not ${X402_NETWORK}` };
    const accAmount = acc.maxAmountRequired ?? acc.amount;
    if (acc.asset && acc.asset.toLowerCase() !== X402_ASSET.toLowerCase()) return { ok: false, reason: `accepted asset ${acc.asset} is not the test USDC ${X402_ASSET}` };
    if (acc.payTo && acc.payTo.toLowerCase() !== opts.payTo.toLowerCase()) return { ok: false, reason: `accepted payTo ${acc.payTo} is not the brief payTo` };
    if (accAmount && accAmount !== BRIEF_AMOUNT_ATOMIC) return { ok: false, reason: `accepted amount ${accAmount} is not $5 test USDC` };
  }
  if (payload.resource?.url && payload.resource.url !== BRIEF_RESOURCE.url) {
    return { ok: false, reason: 'payment resource does not match the configured brief URL' };
  }

  const requirements = briefRequirements(opts.payTo);
  // v2 facilitator body: { paymentPayload, paymentRequirements }.
  // paymentPayload MUST include `accepted` + `resource` (verified by probe).
  const v2Payload: PaymentPayload = {
    ...payload,
    resource: payload.resource ?? { url: BRIEF_RESOURCE.url, description: BRIEF_RESOURCE.description, mimeType: BRIEF_RESOURCE.mimeType },
    accepted: {
      scheme: 'exact',
      network: X402_NETWORK,
      asset: X402_ASSET,
      payTo: opts.payTo,
      maxAmountRequired: BRIEF_AMOUNT_ATOMIC,
      amount: BRIEF_AMOUNT_ATOMIC,
    },
  };
  const body = { paymentPayload: v2Payload, paymentRequirements: requirements };

  const verify = await facilitatorCall('/verify', body);
  if (verify.ok === false) return { ok: false, reason: verify.reason };
  const v = verify.json;
  if (v.isValid !== true) {
    const reason = (v.invalidReason as string) ?? (v.error as string) ?? 'facilitator verify returned isValid != true';
    return { ok: false, reason: `facilitator verify failed: ${reason}` };
  }
  const payer = (v.payer as string) ?? auth.from;
  if (payer.toLowerCase() !== auth.from.toLowerCase()) return { ok: false, reason: 'Verified payer does not match the authorization sender.' };
  // Durable caller journal must be written before an externally visible charge.
  await opts.beforeSettle?.({ payer, nonce: auth.nonce });

  const settle = await facilitatorCall('/settle', body);
  if (settle.ok === false) return { ok: false, reason: settle.reason };
  const s = settle.json;
  const txHash =
    (s.transaction as string) ?? (s.txHash as string) ?? (s.transactionHash as string) ?? '';
  if (s.success !== true) {
    return { ok: false, reason: `facilitator settle failed: ${(s.errorReason as string) ?? (s.error as string) ?? 'unknown'}` };
  }
  if (!txHash || typeof txHash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
    // Fail closed: no onchain tx hash, no brief — even if the facilitator
    // said success. A settle with an unknown outcome is not a payment.
    return { ok: false, reason: 'facilitator settle did not return an onchain transaction hash — payment outcome unknown, refusing to deliver' };
  }
  return { ok: true, txHash, payer, mode: 'testnet' };
}
