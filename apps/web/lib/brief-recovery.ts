export const PENDING_PAYMENT_KEY = 'agent-cfo:brief-payment:v1';
export const PURCHASES_KEY = 'agent-cfo:brief-purchases:v1';
export type SavedPayment = { header: string; createdAt: string; txHash?: string };
export type BriefPurchase = {
  txHash: string;
  recoveryToken: string;
  receivedAt: string;
  brief: Record<string, unknown>;
};
type BrowserStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Fetcher = typeof fetch;

export function readPendingBriefPayment(storage: BrowserStorage): SavedPayment | null {
  const stored = storage.getItem(PENDING_PAYMENT_KEY);
  if (!stored) return null;
  const saved = JSON.parse(stored);
  if (!saved || typeof saved.header !== 'string' || !saved.header || typeof saved.createdAt !== 'string') {
    throw new Error('Saved payment recovery data could not be read. Preserve the original buyer receipt.');
  }
  return saved;
}

/** Only the operation that owns this authorization can clear its recovery state. */
export function clearPendingBriefPayment(storage: BrowserStorage, expectedHeader: string): boolean {
  const current = readPendingBriefPayment(storage);
  if (current && current.header !== expectedHeader) return false;
  storage.removeItem(PENDING_PAYMENT_KEY);
  return true;
}

/** Coordinate wallet prompts and recovery across tabs on this origin. */
export async function withBriefPaymentLock<T>(operation: () => Promise<T>, locks: LockManager | null | undefined = typeof navigator === 'undefined' ? undefined : navigator.locks): Promise<T> {
  if (!locks) throw new Error('This browser cannot coordinate payment recovery across tabs. Use an up-to-date browser with secure Web Locks support. Nothing was submitted.');
  return locks.request('agent-cfo:brief-payment', { ifAvailable: true }, async lock => {
    if (!lock) throw new Error('Another checkout tab is processing a payment. Let it finish before retrying this original request.');
    return operation();
  });
}

export function readBriefPurchases(storage: BrowserStorage): BriefPurchase[] {
  const saved: unknown = JSON.parse(storage.getItem(PURCHASES_KEY) ?? '[]');
  if (!Array.isArray(saved) || saved.some(p => !p || !/^0x[\da-f]{64}$/i.test(p.txHash)
    || typeof p.recoveryToken !== 'string' || !p.recoveryToken || typeof p.receivedAt !== 'string'
    || !p.brief || typeof p.brief !== 'object')) {
    throw new Error('Saved receipt history could not be read. Keep your original payment and recovery backup.');
  }
  return saved;
}

/** Persist retrieval credentials and content together before clearing any signed request. */
export function recordBriefPurchase(storage: BrowserStorage, brief: Record<string, unknown>): BriefPurchase {
  const payment = brief.payment as { txHash?: unknown } | undefined;
  const txHash = payment?.txHash;
  const recoveryToken = brief.recoveryToken;
  if (typeof txHash !== 'string' || !/^0x[\da-f]{64}$/i.test(txHash)
    || typeof recoveryToken !== 'string' || !recoveryToken) {
    throw new Error('Delivery is missing its recovery receipt. Keep the original payment and retry recovery.');
  }
  const purchases = readBriefPurchases(storage);
  const previous = purchases.find(p => p.txHash.toLowerCase() === txHash.toLowerCase());
  const purchase = { txHash, recoveryToken, receivedAt: previous?.receivedAt ?? new Date().toISOString(), brief };
  storage.setItem(PURCHASES_KEY, JSON.stringify([
    purchase, ...purchases.filter(p => p.txHash.toLowerCase() !== txHash.toLowerCase()),
  ]));
  return purchase;
}

export async function retrieveBrief(txHash: string, recoveryToken: string, request: Fetcher = fetch): Promise<Record<string, unknown>> {
  if (!/^0x[\da-f]{64}$/i.test(txHash) || !recoveryToken.trim()) {
    throw new Error('Enter a complete settlement transaction hash and the recovery key from your receipt backup.');
  }
  const response = await request(`/api/brief?txHash=${encodeURIComponent(txHash)}`, {
    headers: { Authorization: `Bearer ${recoveryToken.trim()}` }, cache: 'no-store',
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Could not retrieve this paid brief.');
  if (result.payment?.txHash?.toLowerCase() !== txHash.toLowerCase()) {
    throw new Error('The returned receipt does not match this purchase.');
  }
  return { ...result, recoveryToken: result.recoveryToken ?? recoveryToken.trim() };
}

export async function reconcileBriefPayment(header: string, request: Fetcher = fetch): Promise<
  { status: 'delivered'; brief: Record<string, unknown> } | { status: 'unpaid'; canStartNewPayment: true }
> {
  const response = await request('/api/brief/reconcile', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Payment': header }, body: '{}',
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'The original payment is unresolved. Keep it for recovery before starting another payment.');
  if (result.status === 'delivered' && result.brief && typeof result.brief === 'object') return result;
  if (result.status === 'unpaid' && result.canStartNewPayment === true) return result;
  throw new Error('The service has not proved this authorization unpaid. Keep the original request for recovery.');
}
