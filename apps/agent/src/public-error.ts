// Public API errors are an allowlist of application messages. Transport/SDK
// messages (including viem shortMessage) can contain credentials, request bodies,
// signed transactions, or upstream response headers and must stay private.
const applicationMessages = new Set([
  'testnet wallet or contracts are not configured',
  'RPC is not Base Sepolia.',
  'Vault owner, operator, assets or mandate do not match the configured treasury.',
  'Treasury vault is not configured; application checks alone cannot constrain its signer.',
  'A verified treasury mandate is required.',
  'Confirmed execution amount is missing or exceeds the signed request.',
  'Confirmed repayment requires exactly one matching hub repayment event.',
  'RPC returned an unexpected transaction hash; reconcile the signed transaction.',
  'An interrupted legacy treasury submission needs operator reconciliation before further actions. Check the wallet transaction history before clearing the pendingExecution record.',
  'Live authorization reconciliation requires Base Sepolia.',
  'Authorization is still valid. Keep the original payment for recovery.',
  'This authorization may have settled. Recover it using the original transaction hash.',
  'Invalid original payment request.',
  'Original payment terms do not match this service.',
  'Original payment signature does not match its buyer.',
  'A fresh reviewed allocation quote is required.',
  'Allocation quote expired. Review a new quote.',
  'Treasury changed after review. Review a new allocation quote.',
  'Stock output fell below the reviewed quantity. Review a new quote.',
  'A positive reviewed stock quantity and unexpired deadline are required.',
  'Stock desk is not configured.',
  'Vault stock budget, daily allowance or protected reserve leaves no available stock spend.',
  'Amount is too small.',
  'Stock desk inventory is insufficient.',
  'Stock desk NAV, inventory or treasury allowances are unavailable; stock remains pending.',
  'Stock allocation is unavailable; stock remains pending.',
  'Accounting store is closed.',
  'Accounting persistence is unhealthy; mutations are disabled until restart and verified recovery.',
  'Accounting process lease was lost; mutations are disabled.',
  'Service queue is full. Retry later.',
  'Request body exceeds 1 MB.',
  'Request body must contain valid JSON.',
  'Request body must be a JSON object.',
]);

export function publicErrorMessage(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  if (applicationMessages.has(message)) return message;
  // Receipt hashes are public identifiers. Never allow arbitrary hex/calldata.
  if (/^Transaction reverted: 0x[0-9a-fA-F]{64}$/.test(message)
    || /^Treasury transaction 0x[0-9a-fA-F]{64} is still awaiting a receipt\. No new transaction was created\.$/.test(message)) return message;
  return fallback;
}

const paymentMessages = new Set([
  'payment header is not valid base64 JSON',
  'payment header is not valid JSON',
  'payment payload is not an object',
  'payment payload is missing authorization.from/to/value',
  'payment payload is missing signature',
  'payment authorization contains invalid addresses, nonce, or timestamps',
  'SIMULATION mode: only the demo payment token is accepted',
  'demo payment token is simulation-only and is never accepted in testnet mode',
  'Self-payments are not external revenue; use a separate buyer wallet.',
  'authorization has expired (validBefore passed)',
  'authorization is not yet valid (validAfter in future)',
  'payment resource does not match the configured brief URL',
  'Verified payer does not match the authorization sender.',
]);

export function publicPaymentReason(reason: unknown): string {
  if (typeof reason !== 'string') return 'Payment could not be verified. Check the payment terms and retry the original signed payment.';
  if (paymentMessages.has(reason)) return reason;
  // Only select fixed messages from these prefixes: suffixes can be an entire
  // untrusted facilitator response or caller-supplied payment field.
  if (/^facilitator (?:\/settle|settle)/.test(reason)) return 'Payment settlement is unconfirmed. Keep the original signed payment for recovery; do not create a second payment.';
  if (reason.startsWith('facilitator /verify unreachable:')) return 'Payment verifier is unavailable. Retry the original signed payment.';
  if (/^facilitator (?:\/verify|verify)/.test(reason)) return 'Payment verifier rejected the authorization. Check the payment terms and retry the original signed payment.';
  if (reason.startsWith('unsupported x402Version ')) return 'Payment requires x402 version 2 on Base Sepolia (eip155:84532).';
  if (/^(?:unsupported scheme |accepted scheme )/.test(reason)) return 'Payment scheme must be exact.';
  if (/^(?:wrong network |accepted network )/.test(reason)) return 'Payment network must be Base Sepolia (eip155:84532).';
  if (/^(?:payment is to |accepted payTo )/.test(reason)) return 'Payment recipient must match the brief payment terms.';
  if (/^(?:payment value is |accepted amount )/.test(reason)) return 'Payment amount must be $5 test USDC (5000000 atomic units).';
  if (reason.startsWith('accepted asset ')) return 'Payment asset must match the test USDC in the brief payment terms.';
  return 'Payment could not be verified. Check the payment terms and retry the original signed payment.';
}
