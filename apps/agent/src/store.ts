import { chmod, link, mkdir, open, readFile, realpath, rename, stat, unlink } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { keccak256 } from 'viem';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBriefOrder, type BriefOrder } from './brief-orders.ts';
import { validateArtifact } from './research/contract.ts';

export type PersistedLedgerEntry = {
  id: string;
  ts: string;
  type: string;
  amountUsdc: number;
  detail: string;
  txHash: string | null;
  mode: string;
  execution?: 'onchain' | 'accounting' | 'simulation';
};

export type AgentStore = {
  version: 1;
  revision?: number;
  context?: string;
  seq: number;
  ledger: PersistedLedgerEntry[];
  paidBriefs: Record<string, Record<string, unknown>>;
  paymentRequests: Record<string, { txHash: string | null; payer: string; nonce?: string; mode: 'testnet' | 'simulation'; orderId?: string; authorizationId?: string; authorizationHash?: string }>;
  // Optional on disk for backwards compatibility. Never rewrite historical receipts.
  briefOrders?: Record<string, BriefOrder>;
  briefArtifacts?: Record<string, Record<string, unknown>>;
  pendingExecution?: { kind: 'borrow' | 'repay' | 'buy' | 'risk' | 'supply'; amountUsdc: number; txHash: string | null; createdAt: string; phase?: 'preparing' | 'prepared' | 'submitted'; serializedTransaction?: string } | null;
  state: {
    simCollateralUsdc: number;
    simDebtUsdc: number;
    simCashUsdc: number;
    workingCashUsdc: number;
    reserveUsdc: number;
    pendingDebtRepaymentUsdc: number;
    pendingStockUsdc: number;
    spentTodayUsdc: number;
    revenueTotalUsdc: number;
    repaidTotalUsdc: number;
    weekendBorrowPaused: boolean;
    lastSpendDate: string;
  };
};

const MODE = process.env.MODE ?? 'simulation';
if (MODE !== 'testnet' && MODE !== 'simulation') throw new Error('Accounting MODE must be simulation or testnet.');
const DRIVER = process.env.AGENT_STORE_DRIVER ?? 'sqlite';
if (DRIVER !== 'sqlite' && DRIVER !== 'json') throw new Error('AGENT_STORE_DRIVER must be sqlite or explicit legacy json.');
const DATA_DIRECTORY = resolve(dirname(fileURLToPath(import.meta.url)), '../data');
const DEFAULT_LEGACY_PATH = resolve(DATA_DIRECTORY, `agent-state-${MODE}.json`);
let STORE_PATH = resolve(process.env.AGENT_STORE_PATH ?? resolve(DATA_DIRECTORY, `agent-state-${MODE}.${DRIVER === 'sqlite' ? 'sqlite' : 'json'}`));
let LEASE_PATH = `${STORE_PATH}.lease.sqlite`;
const RETAINED_LEDGER_LIMIT = 5000;
const APPLICATION_ID = 0x43464f31;
const PROCESS_STARTED_AT = new Date(Date.now() - process.uptime() * 1000).toISOString();
const LEASE_TOKEN = randomUUID();
let database: DatabaseSync | undefined;
let lease: DatabaseSync | undefined;
let initialized = false;
let closed = false;
let poisoned = false;
let revision = 0;
let persistedContext: string | undefined;
let migratedFromLegacy = false;
let lastBackupAt: string | null = null;
let queue: Promise<unknown> = Promise.resolve();

export const INITIAL_STORE: AgentStore = {
  version: 1,
  seq: 0,
  ledger: [],
  paidBriefs: {},
  paymentRequests: {},
  briefOrders: {},
  briefArtifacts: {},
  pendingExecution: null,
  state: {
    simCollateralUsdc: 200,
    simDebtUsdc: 0,
    simCashUsdc: 0,
    workingCashUsdc: 0,
    reserveUsdc: 0,
    pendingDebtRepaymentUsdc: 0,
    pendingStockUsdc: 0,
    spentTodayUsdc: 0,
    revenueTotalUsdc: 0,
    repaidTotalUsdc: 0,
    weekendBorrowPaused: false,
    lastSpendDate: new Date().toISOString().slice(0, 10),
  },
};

function invalid(field: string): never {
  throw new Error(`Accounting store is invalid (${field}). Restore a verified backup; balances were not reset.`);
}
function record(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function money(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}
function date(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
}
function transaction(value: unknown, mode?: string): value is string {
  return typeof value === 'string' && ((mode !== 'simulation' && /^0x[\da-f]{64}$/i.test(value)) || (mode !== 'testnet' && /^sim-[\w-]{1,150}$/.test(value)));
}
function payer(value: unknown, mode: string): boolean {
  return typeof value === 'string' && (mode === 'simulation' ? value === 'simulation-payer' || /^0x[\da-f]{40}$/i.test(value) : /^0x[\da-f]{40}$/i.test(value));
}
function jsonSnapshot(value: unknown): any {
  const serialized = JSON.stringify(value, (key, item) => {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) invalid('unsafe object key');
    if (typeof item === 'number' && !Number.isFinite(item)) invalid('non-finite number');
    if (['bigint', 'function', 'symbol'].includes(typeof item)) invalid('non-JSON value');
    return item;
  });
  if (serialized === undefined) invalid('missing snapshot');
  return JSON.parse(serialized);
}
function validateJson(value: unknown, depth = 0): void {
  if (depth > 32) invalid('nested record depth');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number') { if (!Number.isFinite(value)) invalid('non-finite nested value'); return; }
  if (Array.isArray(value)) { for (const item of value) validateJson(item, depth + 1); return; }
  if (!record(value)) invalid('nested record');
  for (const [key, item] of Object.entries(value)) {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) invalid('unsafe object key');
    validateJson(item, depth + 1);
  }
}
function normalize(value: unknown, legacy = false): AgentStore {
  validateJson(value);
  if (!record(value) || value.version !== 1 || !record(value.state) || !Array.isArray(value.ledger)) invalid('schema');
  if (!Number.isSafeInteger(value.seq) || value.seq < 0) invalid('sequence');
  if (value.revision !== undefined && (!Number.isSafeInteger(value.revision) || value.revision < 0)) invalid('revision');
  if (value.context !== undefined && (typeof value.context !== 'string' || value.context.length > 2048 || !value.context.startsWith(`${MODE}:`) || /[\x00-\x1f]/.test(value.context))) invalid('mode/context');
  const ids = new Set<string>();
  for (const entry of value.ledger) {
    if (!record(entry) || typeof entry.id !== 'string' || !/^evt-[1-9]\d*$/.test(entry.id) || ids.has(entry.id)) invalid('ledger identity');
    const sequence = Number(entry.id.slice(4));
    if (!Number.isSafeInteger(sequence) || sequence > value.seq) invalid('ledger sequence');
    ids.add(entry.id);
    if (!date(entry.ts) || typeof entry.type !== 'string' || !/^[a-z][a-z_-]{0,63}$/.test(entry.type) || !money(entry.amountUsdc) || typeof entry.detail !== 'string') invalid('ledger record');
    if (!['simulation', 'testnet'].includes(entry.mode) || (entry.txHash !== null && !transaction(entry.txHash, entry.mode))) invalid('ledger transaction');
    if (entry.execution !== undefined && !['onchain', 'accounting', 'simulation'].includes(entry.execution)) invalid('ledger execution');
    if (entry.execution === 'onchain' && (!transaction(entry.txHash, 'testnet') || entry.mode !== 'testnet')) invalid('onchain ledger proof');
  }
  for (const name of ['repaidTotalUsdc', 'revenueTotalUsdc'] as const) {
    if (value.state[name] === undefined && legacy) {
      // A truncated historical ledger cannot prove a lifetime total. Refuse
      // to invent one; the operator must restore a complete verified record.
      if (value.seq !== value.ledger.length) invalid(`missing authoritative ${name} after retention`);
      value.state[name] = value.ledger.filter((entry: any) => name === 'repaidTotalUsdc' ? entry.type === 'repay' || entry.type === 'risk' : entry.type === 'earn').reduce((sum: number, entry: any) => sum + entry.amountUsdc, 0);
    }
  }
  for (const [name, initial] of Object.entries(INITIAL_STORE.state)) {
    const item = value.state[name];
    if (typeof initial === 'number' && !money(item)) invalid(`state.${name}`);
    if (typeof initial === 'boolean' && typeof item !== 'boolean') invalid(`state.${name}`);
  }
  const spendDate = value.state.lastSpendDate;
  if (typeof spendDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(spendDate) || !Number.isFinite(Date.parse(spendDate)) || new Date(spendDate).toISOString().slice(0, 10) !== spendDate) invalid('lastSpendDate');
  if (legacy && value.paidBriefs === undefined) value.paidBriefs = {};
  if (legacy && value.paymentRequests === undefined) value.paymentRequests = {};
  if (!record(value.paidBriefs) || !record(value.paymentRequests)) invalid('payment records');
  if (value.briefOrders === undefined) value.briefOrders = {};
  if (value.briefArtifacts === undefined) value.briefArtifacts = {};
  if (!record(value.briefOrders) || !record(value.briefArtifacts)) invalid('research records');
  for (const [key, artifact] of Object.entries(value.briefArtifacts)) {
    try { if (validateArtifact(artifact).artifactId !== key) invalid('artifact identity'); }
    catch { invalid('research artifact'); }
  }
  for (const [key, order] of Object.entries(value.briefOrders)) {
    try { if (parseBriefOrder(order).orderId !== key) invalid('brief order identity'); }
    catch { invalid('brief order'); }
    if (!record(value.briefArtifacts[(order as BriefOrder).artifactId])) invalid('order artifact missing');
    if (value.briefArtifacts[(order as BriefOrder).artifactId].artifactHash !== (order as BriefOrder).artifactHash) invalid('order artifact hash');
  }
  for (const [key, brief] of Object.entries(value.paidBriefs)) {
    if (!transaction(key) || !record(brief) || typeof brief.brief !== 'string' || !date(brief.generatedAt) || !record(brief.payment) || !record(brief.allocation)) invalid('paid brief');
    const payment = brief.payment;
    if (!['testnet', 'simulation'].includes(payment.mode) || !transaction(payment.txHash, payment.mode) || payment.txHash.toLowerCase() !== key.toLowerCase() || !payer(payment.payer, payment.mode)) invalid('paid brief payment');
    if (brief.recoveryToken !== undefined && (typeof brief.recoveryToken !== 'string' || !/^[\w-]{24,256}$/.test(brief.recoveryToken))) invalid('brief recovery token');
    for (const name of ['methodology', 'dataAvailability', 'thesis', 'factsVsOpinions', 'disclaimer']) if (brief[name] !== undefined && typeof brief[name] !== 'string') invalid(`brief ${name}`);
    for (const name of ['sources', 'risks']) if (brief[name] !== undefined && (!Array.isArray(brief[name]) || brief[name].some((item: unknown) => typeof item !== 'string'))) invalid(`brief ${name}`);
    if (brief.referenceSnapshot !== undefined && brief.referenceSnapshot !== null && !record(brief.referenceSnapshot)) invalid('brief reference snapshot');
    for (const [name, amount] of Object.entries(brief.allocation)) if (name.endsWith('Usdc') && !money(amount)) invalid('brief allocation');
    if (!money(brief.allocation.revenueUsdc)) invalid('brief revenue');
  }
  for (const [key, request] of Object.entries(value.paymentRequests)) {
    if (!/^[\da-f]{64}$/i.test(key) || !record(request) || !['testnet', 'simulation'].includes(request.mode) || !payer(request.payer, request.mode)) invalid('payment request');
    if (request.txHash !== null && !transaction(request.txHash, request.mode)) invalid('payment request transaction');
    if (request.nonce !== undefined && (typeof request.nonce !== 'string' || !/^0x[\da-f]{64}$/i.test(request.nonce))) invalid('payment request nonce');
    if (request.orderId !== undefined && (typeof request.orderId !== 'string' || !value.briefOrders[request.orderId])) invalid('payment request order');
    if (request.authorizationId !== undefined && !/^[\da-f]{64}$/.test(request.authorizationId)) invalid('payment authorization identity');
    if (request.authorizationHash !== undefined && !/^[\da-f]{64}$/.test(request.authorizationHash)) invalid('payment authorization terms');
  }
  const pending = value.pendingExecution;
  if (pending !== undefined && pending !== null) {
    if (!record(pending) || !['borrow', 'repay', 'buy', 'risk', 'supply'].includes(pending.kind) || !money(pending.amountUsdc) || pending.amountUsdc <= 0 || !date(pending.createdAt)) invalid('pending execution');
    if (pending.txHash !== null && !transaction(pending.txHash, 'testnet')) invalid('pending transaction');
    if (pending.phase !== undefined && !['preparing', 'prepared', 'submitted'].includes(pending.phase)) invalid('pending phase');
    if (pending.phase === 'preparing' && (pending.txHash !== null || pending.serializedTransaction !== undefined)) invalid('preparing execution');
    if (['prepared', 'submitted'].includes(pending.phase) && !pending.txHash) invalid('prepared execution');
    if (pending.phase === 'prepared' && pending.serializedTransaction === undefined) invalid('prepared transaction bytes');
    if (pending.serializedTransaction !== undefined) {
      if (typeof pending.serializedTransaction !== 'string' || !/^0x(?:[\da-f]{2})+$/i.test(pending.serializedTransaction) || !pending.txHash || keccak256(pending.serializedTransaction as `0x${string}`).toLowerCase() !== pending.txHash.toLowerCase()) invalid('signed transaction/hash');
    }
  }
  return { ...value, revision: value.revision ?? 0, pendingExecution: pending ?? null, ledger: value.ledger.slice(0, RETAINED_LEDGER_LIMIT) } as AgentStore;
}

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation);
  queue = result.then(() => undefined, () => undefined);
  return result;
}
function assertHealthy(): void {
  if (closed) throw new Error('Accounting store is closed.');
  if (poisoned) throw new Error('Accounting persistence is unhealthy; mutations are disabled until restart and verified recovery.');
}
function rollback(db: DatabaseSync): void { try { db.exec('ROLLBACK'); } catch { /* An unsuccessful BEGIN has nothing to roll back. */ } }
function processAlive(pid: number): boolean {
  try { process.kill(pid, 0); return true; }
  catch (error) { return (error as NodeJS.ErrnoException).code !== 'ESRCH'; }
}
function configure(db: DatabaseSync): void {
  db.exec('PRAGMA busy_timeout=2000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
}
function acquireLease(): void {
  lease = new DatabaseSync(LEASE_PATH);
  configure(lease);
  lease.exec('CREATE TABLE IF NOT EXISTS process_lease (id INTEGER PRIMARY KEY CHECK(id=1), pid INTEGER NOT NULL, started_at TEXT NOT NULL, token TEXT NOT NULL) STRICT;');
  try {
    lease.exec('BEGIN IMMEDIATE');
    const prior = lease.prepare('SELECT pid, started_at, token FROM process_lease WHERE id=1').get() as { pid: number; started_at: string; token: string } | undefined;
    if (prior && (!Number.isSafeInteger(prior.pid) || prior.pid <= 0 || !date(prior.started_at) || typeof prior.token !== 'string' || !prior.token)) invalid('process lease');
    // Never steal a live PID, including PID reuse. The token protects cleanup
    // from removing a later owner's lease; BEGIN serializes dead-owner recovery.
    if (prior && processAlive(prior.pid)) throw new Error('Accounting store already has a live process owner. Stop that instance before starting another.');
    lease.prepare('INSERT INTO process_lease VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET pid=excluded.pid, started_at=excluded.started_at, token=excluded.token').run(process.pid, PROCESS_STARTED_AT, LEASE_TOKEN);
    lease.exec('COMMIT');
  } catch (error) { rollback(lease); lease.close(); lease = undefined; throw error; }
}
function releaseSync(): void {
  try { database?.close(); } finally {
    database = undefined;
    if (lease) {
      try { lease.prepare('DELETE FROM process_lease WHERE id=1 AND token=?').run(LEASE_TOKEN); }
      finally { lease.close(); lease = undefined; }
    }
  }
}
process.once('exit', () => { try { releaseSync(); } catch { /* Dead PID recovery is atomic on next startup. */ } });
function assertLease(): void {
  const owner = lease?.prepare('SELECT token FROM process_lease WHERE id=1').get() as { token: string } | undefined;
  if (!owner || owner.token !== LEASE_TOKEN) throw new Error('Accounting process lease was lost; mutations are disabled.');
}
async function exists(path: string): Promise<boolean> {
  try { await stat(path); return true; } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw error; }
}
function digest(payload: string): string { return createHash('sha256').update(payload).digest('hex'); }
function readSqlite(): AgentStore {
  const row = database!.prepare('SELECT * FROM accounting_state WHERE id=1').get() as any;
  if (!row || row.schema_version !== 1 || row.mode !== MODE || !Number.isSafeInteger(row.revision) || row.revision < 0 || digest(row.payload) !== row.sha256) invalid('database metadata/checksum');
  const snapshot = normalize(JSON.parse(row.payload));
  if (snapshot.revision !== row.revision || (snapshot.context ?? null) !== row.context) invalid('database context/revision');
  revision = row.revision;
  persistedContext = snapshot.context;
  migratedFromLegacy = row.migrated_from_legacy === 1;
  return snapshot;
}
async function readJson(): Promise<AgentStore> {
  if (!(await exists(STORE_PATH))) return structuredClone(INITIAL_STORE);
  return normalize(JSON.parse(await readFile(STORE_PATH, 'utf8')), true);
}
async function ensureOpen(): Promise<void> {
  assertHealthy();
  if (initialized) return;
  try {
    await mkdir(dirname(STORE_PATH), { recursive: true });
    STORE_PATH = await exists(STORE_PATH) ? await realpath(STORE_PATH) : join(await realpath(dirname(STORE_PATH)), basename(STORE_PATH));
    LEASE_PATH = `${STORE_PATH}.lease.sqlite`;
    acquireLease();
    await chmod(LEASE_PATH, 0o600);
    if (DRIVER === 'sqlite') {
      const existing = await exists(STORE_PATH);
      if (existing) {
        database = new DatabaseSync(STORE_PATH);
        database.exec('PRAGMA busy_timeout=2000;');
        const app = database.prepare('PRAGMA application_id').get() as any;
        const schema = database.prepare('PRAGMA user_version').get() as any;
        const integrity = database.prepare('PRAGMA quick_check').get() as any;
        if (app.application_id !== APPLICATION_ID || schema.user_version !== 1 || integrity.quick_check !== 'ok') invalid('SQLite schema/integrity');
        readSqlite();
        configure(database);
      } else {
        const migrate = !process.env.AGENT_STORE_PATH && await exists(DEFAULT_LEGACY_PATH);
        const initial = migrate ? normalize(JSON.parse(await readFile(DEFAULT_LEGACY_PATH, 'utf8')), true) : { ...structuredClone(INITIAL_STORE), revision: 0 };
        const payload = JSON.stringify(initial);
        // Publish a complete initial database atomically. A crash while
        // creating/migrating cannot strand a half-initialized authoritative DB.
        const temporary = `${STORE_PATH}.${randomUUID()}.initializing`;
        let creating: DatabaseSync | undefined;
        try {
          creating = new DatabaseSync(temporary);
          configure(creating);
          creating.exec('BEGIN IMMEDIATE');
          creating.exec(`PRAGMA application_id=${APPLICATION_ID}; PRAGMA user_version=1; CREATE TABLE accounting_state (id INTEGER PRIMARY KEY CHECK(id=1), schema_version INTEGER NOT NULL CHECK(schema_version=1), mode TEXT NOT NULL, context TEXT, revision INTEGER NOT NULL CHECK(revision>=0), payload TEXT NOT NULL, sha256 TEXT NOT NULL, updated_at TEXT NOT NULL, migrated_from_legacy INTEGER NOT NULL CHECK(migrated_from_legacy IN (0,1))) STRICT;`);
          creating.prepare('INSERT INTO accounting_state VALUES (1, 1, ?, ?, ?, ?, ?, ?, ?)').run(MODE, initial.context ?? null, initial.revision ?? 0, payload, digest(payload), new Date().toISOString(), migrate ? 1 : 0);
          creating.exec('COMMIT; PRAGMA wal_checkpoint(TRUNCATE);');
          creating.close(); creating = undefined;
          await chmod(temporary, 0o600);
          await link(temporary, STORE_PATH);
          await unlink(temporary);
          await syncDirectory(STORE_PATH);
        } finally {
          if (creating) { rollback(creating); creating.close(); }
          for (const suffix of ['', '-wal', '-shm']) await unlink(temporary + suffix).catch(() => undefined);
        }
        database = new DatabaseSync(STORE_PATH);
        configure(database);
        readSqlite();
      }
      await chmod(STORE_PATH, 0o600);
    } else {
      const snapshot = await readJson();
      revision = snapshot.revision ?? 0;
      persistedContext = snapshot.context;
    }
    initialized = true;
  } catch (error) {
    poisoned = true;
    try { releaseSync(); } catch { /* Preserve original persistence failure. */ }
    throw error;
  }
}
async function syncDirectory(path: string): Promise<void> {
  // Windows does not expose fsync for directory handles. SQLite still supplies
  // its native FULL durability; JSON is explicitly the legacy fixture driver.
  if (process.platform === 'win32') return;
  const directory = await open(dirname(path), 'r');
  try { await directory.sync(); } finally { await directory.close(); }
}
async function atomicJson(path: string, snapshot: AgentStore, exclusive = false): Promise<void> {
  const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`;
  await mkdir(dirname(path), { recursive: true });
  try {
    const handle = await open(temporary, 'wx', 0o600);
    try { await handle.writeFile(JSON.stringify(snapshot, null, 2), 'utf8'); await handle.sync(); }
    finally { await handle.close(); }
    if (exclusive) { await link(temporary, path); await unlink(temporary); }
    else await rename(temporary, path);
    await syncDirectory(path);
  } finally { await unlink(temporary).catch(() => undefined); }
}

export function loadStore(): Promise<AgentStore> {
  return enqueue(async () => {
    await ensureOpen();
    try { assertLease(); return DRIVER === 'sqlite' ? readSqlite() : await readJson(); }
    catch (error) { poisoned = true; throw error; }
  });
}

export function saveStore(store: AgentStore): Promise<void> {
  // Snapshot before entering the asynchronous queue: callers may immediately
  // mutate their shared state again. A failed write poisons all queued writes.
  let snapshot: AgentStore;
  try { snapshot = normalize(jsonSnapshot(store)); }
  catch (error) { poisoned = true; return Promise.reject(error); }
  return enqueue(async () => {
    await ensureOpen();
    try {
      assertHealthy();
      assertLease();
      if (persistedContext && snapshot.context !== persistedContext) invalid('changed accounting context');
      const next = revision + 1;
      if (!Number.isSafeInteger(next)) invalid('revision overflow');
      snapshot.revision = next;
      if (DRIVER === 'sqlite') {
        const payload = JSON.stringify(snapshot);
        database!.exec('BEGIN IMMEDIATE');
        try {
          const update = database!.prepare('UPDATE accounting_state SET context=?, revision=?, payload=?, sha256=?, updated_at=? WHERE id=1 AND revision=?').run(snapshot.context ?? null, next, payload, digest(payload), new Date().toISOString(), revision);
          if (Number(update.changes) !== 1) invalid('concurrent database revision');
          database!.exec('COMMIT');
        } catch (error) { rollback(database!); throw error; }
      } else await atomicJson(STORE_PATH, snapshot);
      revision = next;
      persistedContext = snapshot.context;
    } catch (error) { poisoned = true; throw error; }
  });
}

/** Operator-local backup only. Never mount this function on a public route. */
export function backupStore(destination: string): Promise<void> {
  return enqueue(async () => {
    await ensureOpen();
    assertHealthy();
    assertLease();
    const target = resolve(destination);
    if (target === STORE_PATH || target === LEASE_PATH) throw new Error('Backup destination must differ from the active accounting files.');
    if (await exists(target)) throw new Error('Backup destination already exists; backups are never overwritten.');
    let current: AgentStore;
    try { current = DRIVER === 'sqlite' ? readSqlite() : await readJson(); }
    catch (error) { poisoned = true; throw error; }
    if (DRIVER === 'json') await atomicJson(target, current, true);
    else {
      await mkdir(dirname(target), { recursive: true });
      const temporary = `${target}.${randomUUID()}.tmp`;
      try {
        database!.prepare('VACUUM INTO ?').run(temporary);
        const verification = new DatabaseSync(temporary);
        try {
          const check = verification.prepare('PRAGMA quick_check').get() as any;
          const copied = verification.prepare('SELECT revision, payload, sha256 FROM accounting_state WHERE id=1').get() as any;
          if (check.quick_check !== 'ok' || !copied || copied.revision !== current.revision || digest(copied.payload) !== copied.sha256) throw new Error('Backup verification failed; no backup was published.');
          normalize(JSON.parse(copied.payload));
        } finally { verification.close(); }
        await chmod(temporary, 0o600);
        // Windows FlushFileBuffers requires a handle opened for writing.
        const handle = await open(temporary, 'r+');
        try { await handle.sync(); } finally { await handle.close(); }
        await link(temporary, target);
        await unlink(temporary);
        await syncDirectory(target);
      } finally { await unlink(temporary).catch(() => undefined); }
    }
    lastBackupAt = new Date().toISOString();
  });
}

export function storeMetadata() {
  return {
    driver: DRIVER, transactional: DRIVER === 'sqlite',
    durability: DRIVER === 'sqlite' ? 'WAL/FULL' : 'legacy atomic JSON/fsync',
    initialized, persistenceHealthy: initialized && !closed && !poisoned && !!lease,
    poisoned, leaseHeld: !!lease, revision, migratedFromLegacy,
    retainedLedgerLimit: RETAINED_LEDGER_LIMIT,
    authoritativeTotals: true, paymentRecoveryRetention: 'all authoritative records', lastBackupAt,
  };
}

export function closeStore(): Promise<void> {
  return enqueue(async () => { if (!closed) { closed = true; releaseSync(); } });
}
