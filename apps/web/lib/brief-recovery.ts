import { verifyResearchArtifactIntegrity } from './research-artifact-integrity.ts';

export const PENDING_PAYMENT_KEY = 'agent-cfo:brief-payment:v1';
export const PURCHASES_KEY = 'agent-cfo:brief-purchases:v1';
/** Receipt exports contain only the identity needed to retrieve an already-paid brief. */
export const RECEIPT_BACKUP_MAX_BYTES = 64 * 1024;
export type SavedPayment = { header: string; createdAt: string; txHash?: string };
export type BriefPurchase = {
  txHash: string;
  recoveryToken: string;
  receivedAt: string;
  brief: Record<string, unknown>;
};
export type BriefArtifactExpectation = { artifactHash?: string; revision?: string; orderId?: string; receivedAt?: string };
export type ReceiptBackup = {
  version: 1 | 2;
  txHash: string;
  recoveryToken: string;
  receivedAt?: string;
  orderId?: string;
  artifact: { schemaVersion: 'nvda-research-v1'; artifactId: string; artifactHash: string; revision: string } | null;
  legacyTemplate?: boolean;
};
type BrowserStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Fetcher = typeof fetch;

const TRANSACTION_HASH = /^0x[\da-f]{64}$/i;
const ARTIFACT_HASH = /^[\da-f]{64}$/i;
const MAX_RECEIPT_TOKEN_LENGTH = 256;
const MAX_RECEIPT_METADATA_LENGTH = 512;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Parse the small browser receipt export. Uploaded JSON is never treated as a
 * report, API configuration, or network instruction; only validated identity
 * fields are returned to the recovery flow.
 */
export function parseReceiptBackup(source: string): ReceiptBackup {
  if (typeof source !== 'string' || new TextEncoder().encode(source).byteLength > RECEIPT_BACKUP_MAX_BYTES) {
    throw new Error('Receipt backup is too large. Choose the JSON file downloaded from this browser.');
  }
  let value: unknown;
  try { value = JSON.parse(source); } catch { throw new Error('Receipt backup is not valid JSON.'); }
  if (!isRecord(value) || 'delivery' in value || 'api' in value) {
    throw new Error('Unsupported receipt backup format. Use the browser receipt backup for this purchase.');
  }
  if (value.version !== 1 && value.version !== 2) throw new Error('Unsupported receipt backup version.');
  if (typeof value.txHash !== 'string' || !TRANSACTION_HASH.test(value.txHash)) {
    throw new Error('Receipt backup has an invalid settlement transaction hash.');
  }
  if (typeof value.recoveryToken !== 'string' || value.recoveryToken.length === 0
    || value.recoveryToken.length > MAX_RECEIPT_TOKEN_LENGTH || value.recoveryToken.trim() !== value.recoveryToken
    || /[\r\n]/.test(value.recoveryToken)) {
    throw new Error('Receipt backup has an invalid recovery key.');
  }
  let receivedAt: string | undefined;
  if (value.receivedAt !== undefined) {
    if (typeof value.receivedAt !== 'string' || value.receivedAt.length > MAX_RECEIPT_METADATA_LENGTH
      || !Number.isFinite(Date.parse(value.receivedAt))) throw new Error('Receipt backup has an invalid received date.');
    receivedAt = value.receivedAt;
  }
  let orderId: string | undefined;
  if (value.orderId !== undefined && value.orderId !== null) {
    if (typeof value.orderId !== 'string' || value.orderId.length === 0 || value.orderId.length > MAX_RECEIPT_METADATA_LENGTH) {
      throw new Error('Receipt backup has an invalid order identity.');
    }
    orderId = value.orderId;
  }
  let artifact: ReceiptBackup['artifact'] = null;
  if (value.artifact !== undefined && value.artifact !== null) {
    if (!isRecord(value.artifact) || value.artifact.schemaVersion !== 'nvda-research-v1'
      || typeof value.artifact.artifactHash !== 'string' || !ARTIFACT_HASH.test(value.artifact.artifactHash)
      || typeof value.artifact.artifactId !== 'string'
      || value.artifact.artifactId.toLowerCase() !== `nvda-${value.artifact.artifactHash.toLowerCase()}`
      || typeof value.artifact.revision !== 'string' || value.artifact.revision.length === 0
      || value.artifact.revision.length > MAX_RECEIPT_METADATA_LENGTH) {
      throw new Error('Receipt backup has invalid research artifact identity.');
    }
    artifact = {
      schemaVersion: 'nvda-research-v1',
      artifactId: `nvda-${value.artifact.artifactHash.toLowerCase()}`,
      artifactHash: value.artifact.artifactHash.toLowerCase(),
      revision: value.artifact.revision,
    };
  }
  return {
    version: value.version,
    txHash: value.txHash.toLowerCase(),
    recoveryToken: value.recoveryToken,
    ...(receivedAt ? { receivedAt } : {}),
    ...(orderId ? { orderId } : {}),
    artifact,
    ...(typeof value.legacyTemplate === 'boolean' ? { legacyTemplate: value.legacyTemplate } : {}),
  };
}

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
export function recordBriefPurchase(storage: BrowserStorage, brief: Record<string, unknown>, options: { receivedAt?: string } = {}): BriefPurchase {
  const payment = brief.payment as { txHash?: unknown } | undefined;
  const txHash = payment?.txHash;
  const recoveryToken = brief.recoveryToken;
  if (typeof txHash !== 'string' || !/^0x[\da-f]{64}$/i.test(txHash)
    || typeof recoveryToken !== 'string' || !recoveryToken) {
    throw new Error('Delivery is missing its recovery receipt. Keep the original payment and retry recovery.');
  }
  const purchases = readBriefPurchases(storage);
  const previous = purchases.find(p => p.txHash.toLowerCase() === txHash.toLowerCase());
  const purchase = { txHash, recoveryToken, receivedAt: previous?.receivedAt ?? options.receivedAt ?? new Date().toISOString(), brief };
  storage.setItem(PURCHASES_KEY, JSON.stringify([
    purchase, ...purchases.filter(p => p.txHash.toLowerCase() !== txHash.toLowerCase()),
  ]));
  return purchase;
}

function artifactMetadata(value: unknown): { artifactHash?: string; revision?: string; orderId?: string } {
  if (!isRecord(value)) return {};
  const artifact = value.artifact;
  const payload = isRecord(artifact) && isRecord(artifact.payload) ? artifact.payload : undefined;
  return {
    ...(isRecord(artifact) && typeof artifact.artifactHash === 'string' ? { artifactHash: artifact.artifactHash } : {}),
    ...(typeof payload?.revision === 'string' ? { revision: payload.revision } : {}),
    ...(typeof value.orderId === 'string' ? { orderId: value.orderId } : {}),
  };
}

export async function retrieveBrief(
  txHash: string,
  recoveryToken: string,
  request: Fetcher = fetch,
  expected?: BriefArtifactExpectation,
): Promise<Record<string, unknown>> {
  if (!/^0x[\da-f]{64}$/i.test(txHash) || !recoveryToken.trim()) {
    throw new Error('Enter a complete settlement transaction hash and the recovery key from your receipt backup.');
  }
  const response = await request(`/api/brief?txHash=${encodeURIComponent(txHash)}`, {
    headers: { Authorization: `Bearer ${recoveryToken.trim()}` }, cache: 'no-store',
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Could not retrieve this paid brief.');
  if (!isRecord(result) || !isRecord(result.payment) || typeof result.payment.txHash !== 'string'
    || result.payment.txHash.toLowerCase() !== txHash.toLowerCase()) {
    throw new Error('The returned receipt does not match this purchase.');
  }
  if (result.artifact != null && !(await verifyResearchArtifactIntegrity(result.artifact))) {
    throw new Error('The retrieved research artifact failed its identity or SHA-256 integrity check. Nothing was saved.');
  }
  const expectedHash = expected?.artifactHash?.toLowerCase();
  const expectedRevision = expected?.revision;
  if (expectedHash || expectedRevision || expected?.orderId) {
    const returned = artifactMetadata(result);
    if (!returned.artifactHash || (expectedHash && returned.artifactHash.toLowerCase() !== expectedHash)
      || (expectedRevision && returned.revision !== expectedRevision)
      || (expected?.orderId && returned.orderId !== expected.orderId)) {
      throw new Error('The retrieved artifact differs from the revision recorded in your receipt backup. Nothing was saved.');
    }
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
