import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { INITIAL_STORE } from '../apps/agent/src/store.ts';

const moduleUrl = new URL('../apps/agent/src/store.ts', import.meta.url).href;
const tx = '0x' + 'a'.repeat(64);
const address = '0x' + '1'.repeat(40);
function initial() { return structuredClone(INITIAL_STORE); }
function event(id: number, type = 'earn', amount = 1) {
  return { id: `evt-${id}`, ts: '2026-12-07T12:00:00.000Z', type, amountUsdc: amount, detail: 'Durable accounting fixture', txHash: null, mode: 'simulation', execution: 'accounting' };
}
async function temporary(t: any) {
  const directory = await mkdtemp(join(tmpdir(), 'cfo-sqlite-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}
function launch(path: string | undefined, code: string, options: { driver?: string; mode?: string; url?: string; ipc?: boolean } = {}) {
  const source = `const m = await import(${JSON.stringify(options.url ?? moduleUrl)});\n${code}`;
  return spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', source], {
    cwd: resolve('.'), stdio: options.ipc ? ['ignore', 'pipe', 'pipe', 'ipc'] : ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, MODE: options.mode ?? 'simulation', AGENT_STORE_PATH: path, AGENT_STORE_DRIVER: options.driver },
  });
}
async function run(path: string | undefined, code: string, options: { driver?: string; mode?: string; url?: string } = {}) {
  const child = launch(path, code, options);
  let stdout = '', stderr = '';
  child.stdout!.on('data', chunk => stdout += chunk);
  child.stderr!.on('data', chunk => stderr += chunk);
  const [exitCode] = await once(child, 'exit');
  return { exitCode, stdout, stderr, value: exitCode === 0 && stdout.trim() ? JSON.parse(stdout.trim()) : undefined };
}
async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill('SIGKILL');
  await exited;
}
function message(child: ChildProcess): Promise<any> {
  return new Promise((resolveMessage, reject) => {
    const onMessage = (value: any) => { cleanup(); resolveMessage(value); };
    const onExit = () => { cleanup(); reject(new Error('Fixture process exited before sending its ready message.')); };
    const cleanup = () => { child.off('message', onMessage); child.off('exit', onExit); };
    child.once('message', onMessage); child.once('exit', onExit);
  });
}
function row(path: string) {
  const db = new DatabaseSync(path);
  try { return db.prepare('SELECT * FROM accounting_state WHERE id=1').get() as any; }
  finally { db.close(); }
}

test('SQLite is default even for a custom .json suffix; revisions and queued snapshots are durable', async t => {
  const directory = await temporary(t), path = join(directory, 'accounting.json');
  const result = await run(path, `
    const s = await m.loadStore(); s.context = 'simulation:fixture';
    const writes = [];
    for (let i=1; i<=25; i++) { s.state.reserveUsdc=i; writes.push(m.saveStore(s)); }
    s.state.reserveUsdc=999;
    await Promise.all(writes);
    console.log(JSON.stringify({state:await m.loadStore(), metadata:m.storeMetadata()}));
    await m.closeStore();
  `);
  assert.equal(result.exitCode, 0, result.stderr);
  assert.equal(result.value.state.state.reserveUsdc, 25);
  assert.equal(result.value.metadata.revision, 25);
  assert.equal(result.value.metadata.driver, 'sqlite');
  assert.equal(result.value.metadata.transactional, true);
  assert.equal(result.value.metadata.persistenceHealthy, true);
  assert.equal(JSON.stringify(result.value.metadata).includes(directory), false);
  assert.equal((await readFile(path)).subarray(0, 16).toString(), 'SQLite format 3\0');
  const restarted = await run(path, `console.log(JSON.stringify(await m.loadStore())); await m.closeStore();`);
  assert.equal(restarted.exitCode, 0, restarted.stderr);
  assert.equal(restarted.value.state.reserveUsdc, 25);
  assert.equal(row(path).revision, 25);
});

test('retention preserves authoritative lifetime totals and payment/recovery records across restart', async t => {
  const directory = await temporary(t), path = join(directory, 'state.sqlite');
  const result = await run(path, `
    const s=await m.loadStore(); s.seq=5005;
    s.ledger=Array.from({length:5005},(_,i)=>({id:'evt-'+(5005-i),ts:'2026-12-07T12:00:00.000Z',type:'earn',amountUsdc:1,detail:'retained fixture',txHash:null,mode:'simulation'}));
    s.state.revenueTotalUsdc=5005; s.state.repaidTotalUsdc=12345;
    s.paidBriefs['${tx}']={brief:'Delivered brief',generatedAt:'2026-12-07T12:00:00.000Z',recoveryToken:'r'.repeat(43),payment:{txHash:'${tx}',payer:'${address}',mode:'testnet'},allocation:{revenueUsdc:5,toStockUsdc:2.5}};
    s.paymentRequests['b'.repeat(64)]={txHash:'${tx}',payer:'${address}',nonce:'0x'+'c'.repeat(64),mode:'testnet'};
    await m.saveStore(s); await m.closeStore(); console.log('{}');
  `);
  assert.equal(result.exitCode, 0, result.stderr);
  const restarted = await run(path, `console.log(JSON.stringify(await m.loadStore())); await m.closeStore();`);
  assert.equal(restarted.exitCode, 0, restarted.stderr);
  assert.equal(restarted.value.ledger.length, 5000);
  assert.equal(restarted.value.seq, 5005);
  assert.equal(restarted.value.state.revenueTotalUsdc, 5005);
  assert.equal(restarted.value.state.repaidTotalUsdc, 12345);
  assert.equal(restarted.value.paidBriefs[tx].recoveryToken, 'r'.repeat(43));
  assert.equal(restarted.value.paymentRequests['b'.repeat(64)].txHash, tx);
});

test('prepared signed transactions survive restart without permitting a mismatched local hash', async t => {
  const directory = await temporary(t), path = join(directory, 'state.sqlite');
  const result = await run(path, `
    const { privateKeyToAccount }=await import('viem/accounts'); const {keccak256}=await import('viem');
    const account=privateKeyToAccount('0x'+'11'.repeat(32));
    const serializedTransaction=await account.signTransaction({chainId:84532,nonce:0,to:'${address}',value:0n,gas:21000n,gasPrice:1n});
    const s=await m.loadStore(); s.pendingExecution={kind:'borrow',amountUsdc:7,createdAt:new Date().toISOString(),phase:'prepared',serializedTransaction,txHash:keccak256(serializedTransaction)};
    await m.saveStore(s); console.log(JSON.stringify(s.pendingExecution)); await m.closeStore();
  `);
  assert.equal(result.exitCode, 0, result.stderr);
  const restarted = await run(path, `console.log(JSON.stringify((await m.loadStore()).pendingExecution)); await m.closeStore();`);
  assert.deepEqual(restarted.value, result.value);
  const rejected = await run(path, `const s=await m.loadStore(); s.pendingExecution.txHash='${tx}'; await m.saveStore(s);`);
  assert.notEqual(rejected.exitCode, 0);
  assert.match(rejected.stderr, /signed transaction\/hash/);
  assert.equal(row(path).revision, 1);
});

test('a live process owns the store exclusively and orderly close releases it while its PID remains live', async t => {
  const directory = await temporary(t), path = join(directory, 'state.sqlite');
  const owner = launch(path, `
    await m.loadStore(); process.send({ready:true});
    process.on('message',async()=>{await m.closeStore();process.send({closed:true});});
    setInterval(()=>{},1000);
  `, { ipc: true });
  t.after(() => stop(owner));
  assert.deepEqual(await message(owner), { ready: true });
  const rejected = await run(path, `await m.loadStore();`);
  assert.notEqual(rejected.exitCode, 0);
  assert.match(rejected.stderr, /live process owner/);
  const released = message(owner); owner.send('close'); assert.deepEqual(await released, { closed: true });
  const accepted = await run(path, `await m.loadStore(); console.log(JSON.stringify(m.storeMetadata())); await m.closeStore();`);
  assert.equal(accepted.exitCode, 0, accepted.stderr);
  assert.equal(accepted.value.leaseHeld, true);
});

test('SIGKILL releases a stale lease and SQLite discards a partially written transaction', async t => {
  const directory = await temporary(t), path = join(directory, 'state.sqlite');
  const owner = launch(path, `
    const {DatabaseSync}=await import('node:sqlite'); const {createHash}=await import('node:crypto');
    const s=await m.loadStore(); s.state.reserveUsdc=17; await m.saveStore(s);
    const db=new DatabaseSync(${JSON.stringify(path)}); db.exec('PRAGMA cache_size=1; BEGIN IMMEDIATE');
    s.state.reserveUsdc=999; s.revision=2; s.uncommittedPadding='x'.repeat(4*1024*1024);
    const payload=JSON.stringify(s);
    db.prepare('UPDATE accounting_state SET revision=2,payload=?,sha256=? WHERE id=1').run(payload,createHash('sha256').update(payload).digest('hex'));
    process.send({uncommitted:true}); setInterval(()=>{},1000);
  `, { ipc: true });
  t.after(() => stop(owner));
  assert.deepEqual(await message(owner), { uncommitted: true });
  await stop(owner);
  const recovered = await run(path, `console.log(JSON.stringify({state:await m.loadStore(),metadata:m.storeMetadata()})); await m.closeStore();`);
  assert.equal(recovered.exitCode, 0, recovered.stderr);
  assert.equal(recovered.value.state.state.reserveUsdc, 17);
  assert.equal(recovered.value.state.uncommittedPadding, undefined);
  assert.equal(recovered.value.metadata.revision, 1);
  assert.equal(recovered.value.metadata.persistenceHealthy, true);
});

test('lease recovery never steals a live PID based on an old start timestamp', async t => {
  const directory = await temporary(t), path = join(directory, 'state.sqlite');
  const initialized = await run(path, `await m.loadStore(); await m.closeStore(); console.log('{}');`);
  assert.equal(initialized.exitCode, 0, initialized.stderr);
  const lease = new DatabaseSync(path + '.lease.sqlite');
  lease.prepare('INSERT INTO process_lease VALUES (1,?,?,?)').run(process.pid, '2007-01-01T00:00:00.000Z', 'previous-process-token');
  lease.close();
  const blocked = await run(path, `await m.loadStore();`);
  assert.notEqual(blocked.exitCode, 0); assert.match(blocked.stderr, /live process owner/);
  const cleanup = new DatabaseSync(path + '.lease.sqlite'); cleanup.exec('DELETE FROM process_lease'); cleanup.close();
});

test('default JSON migration commits into SQLite once and preserves the original byte for byte', async t => {
  // Copy the module beneath the project so normal dependency resolution works,
  // while its module-relative default data directory is isolated from real data.
  const directory = await mkdtemp(join(resolve('test'), '.store-migration-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const modulePath = join(directory, 'apps/agent/src/store.ts');
  await mkdir(dirname(modulePath), { recursive: true });
  await copyFile(new URL('../apps/agent/src/store.ts', import.meta.url), modulePath);
  await copyFile(new URL('../apps/agent/src/brief-orders.ts', import.meta.url), join(dirname(modulePath), 'brief-orders.ts'));
  await mkdir(join(dirname(modulePath), 'research'), { recursive: true });
  await copyFile(new URL('../apps/agent/src/research/contract.ts', import.meta.url), join(dirname(modulePath), 'research/contract.ts'));
  const data = join(directory, 'apps/agent/data'); await mkdir(data, { recursive: true });
  const legacy = initial(); legacy.seq = 2; legacy.ledger = [event(2, 'repay', 2), event(1, 'earn', 5)] as any;
  delete legacy.state.repaidTotalUsdc; delete legacy.state.revenueTotalUsdc;
  const original = JSON.stringify(legacy, null, 2), legacyPath = join(data, 'agent-state-simulation.json');
  await writeFile(legacyPath, original);
  const migrated = await run(undefined, `console.log(JSON.stringify({state:await m.loadStore(),metadata:m.storeMetadata()})); await m.closeStore();`, { url: pathToFileURL(modulePath).href });
  assert.equal(migrated.exitCode, 0, migrated.stderr);
  assert.equal(migrated.value.state.state.repaidTotalUsdc, 2);
  assert.equal(migrated.value.state.state.revenueTotalUsdc, 5);
  assert.equal(migrated.value.metadata.migratedFromLegacy, true);
  assert.equal(await readFile(legacyPath, 'utf8'), original);
  await writeFile(legacyPath, 'old source is deliberately no longer authoritative');
  const restarted = await run(undefined, `console.log(JSON.stringify(await m.loadStore())); await m.closeStore();`, { url: pathToFileURL(modulePath).href });
  assert.equal(restarted.exitCode, 0, restarted.stderr);
  assert.equal(restarted.value.state.repaidTotalUsdc, 2);
});

test('missing historical totals after ledger retention require verified recovery', async t => {
  const directory = await temporary(t), path = join(directory, 'legacy.json');
  const legacy = initial(); legacy.seq = 8; legacy.ledger = [event(8, 'repay', 2)] as any; delete legacy.state.repaidTotalUsdc;
  await writeFile(path, JSON.stringify(legacy));
  const rejected = await run(path, `await m.loadStore();`, { driver: 'json' });
  assert.notEqual(rejected.exitCode, 0); assert.match(rejected.stderr, /missing authoritative repaidTotalUsdc after retention/);
});

test('invalid nested records, pending phases and context fail closed without resetting files', async t => {
  const directory = await temporary(t);
  const variants = [
    (s: any) => { s.state.weekendBorrowPaused = 'false'; },
    (s: any) => { s.state.lastSpendDate = '2026-02-30'; },
    (s: any) => { s.context = 'testnet:wrong-mode'; },
    (s: any) => { s.ledger = [event(1)]; s.seq = 0; },
    (s: any) => { s.paymentRequests['b'.repeat(64)] = { txHash: tx, payer: address, mode: 'testnet', nonce: 'bad' }; },
    (s: any) => { s.paidBriefs[tx] = { brief: 'x', generatedAt: new Date().toISOString(), payment: { txHash: tx, payer: address, mode: 'testnet' }, allocation: { revenueUsdc: -1 } }; },
    (s: any) => { s.pendingExecution = { kind: 'borrow', amountUsdc: 5, txHash: null, createdAt: new Date().toISOString(), phase: 'prepared' }; },
    (s: any) => { s.pendingExecution = { kind: 'buy', amountUsdc: 5, txHash: tx, createdAt: new Date().toISOString(), phase: 'preparing' }; },
    (s: any) => { s.pendingExecution = { kind: 'repay', amountUsdc: 5, txHash: tx, createdAt: new Date().toISOString(), serializedTransaction: '0xdeadbeef' }; },
  ];
  for (const [index, mutate] of variants.entries()) {
    const path = join(directory, index + '.json'), state = initial(); mutate(state);
    const original = JSON.stringify(state); await writeFile(path, original);
    const rejected = await run(path, `await m.loadStore();`, { driver: 'json' });
    assert.notEqual(rejected.exitCode, 0, String(index)); assert.match(rejected.stderr, /Accounting store is invalid/);
    assert.equal(await readFile(path, 'utf8'), original);
  }
});

test('database corruption and a mismatched mode are detected, with no automatic reset', async t => {
  const directory = await temporary(t), path = join(directory, 'state.sqlite');
  const initialized = await run(path, `const s=await m.loadStore();s.state.reserveUsdc=13;await m.saveStore(s);await m.closeStore();console.log('{}');`);
  assert.equal(initialized.exitCode, 0, initialized.stderr);
  const wrongMode = await run(path, `await m.loadStore();`, { mode: 'testnet' });
  assert.notEqual(wrongMode.exitCode, 0); assert.match(wrongMode.stderr, /metadata\/checksum/);
  const db = new DatabaseSync(path); db.exec("UPDATE accounting_state SET payload='{}' WHERE id=1"); db.close();
  const rejected = await run(path, `await m.loadStore();`);
  assert.notEqual(rejected.exitCode, 0); assert.match(rejected.stderr, /metadata\/checksum/);
  assert.equal(row(path).payload, '{}');
  const malformedPath = join(directory, 'malformed.sqlite'); await writeFile(malformedPath, 'deliberately not a SQLite database');
  const malformed = await run(malformedPath, `await m.loadStore();`);
  assert.notEqual(malformed.exitCode, 0);
  assert.equal(await readFile(malformedPath, 'utf8'), 'deliberately not a SQLite database');
});

test('a failed SQLite commit rolls back and poisons all later mutations', async t => {
  const directory = await temporary(t), path = join(directory, 'state.sqlite');
  const result = await run(path, `
    const {DatabaseSync}=await import('node:sqlite');const s=await m.loadStore();
    const db=new DatabaseSync(${JSON.stringify(path)});
    db.exec("CREATE TRIGGER fixture_failure BEFORE UPDATE ON accounting_state BEGIN SELECT RAISE(ABORT,'fixture commit failure'); END;");
    s.state.reserveUsdc=99;let first='',second='';
    try {await m.saveStore(s);}catch(e){first=e.message;}
    db.exec('DROP TRIGGER fixture_failure');db.close();
    try {await m.saveStore(s);}catch(e){second=e.message;}
    console.log(JSON.stringify({first,second,metadata:m.storeMetadata()}));await m.closeStore();
  `);
  assert.equal(result.exitCode, 0, result.stderr);
  assert.match(result.value.first, /fixture commit failure/); assert.match(result.value.second, /persistence is unhealthy/);
  assert.equal(result.value.metadata.poisoned, true); assert.equal(result.value.metadata.persistenceHealthy, false);
  assert.equal(row(path).revision, 0);
  assert.equal(JSON.parse(row(path).payload).state.reserveUsdc, 0);
});

test('operator backup restores committed state and refuses to overwrite an existing backup', async t => {
  const directory = await temporary(t), path = join(directory, 'state.sqlite'), backup = join(directory, 'backup.sqlite');
  const result = await run(path, `
    const s=await m.loadStore();s.state.reserveUsdc=41;await m.saveStore(s);
    await m.backupStore(${JSON.stringify(backup)});let duplicate='';
    try{await m.backupStore(${JSON.stringify(backup)});}catch(e){duplicate=e.message;}
    console.log(JSON.stringify({duplicate,metadata:m.storeMetadata()}));await m.closeStore();
  `);
  assert.equal(result.exitCode, 0, result.stderr);
  assert.match(result.value.duplicate, /already exists/);
  assert.equal(result.value.metadata.persistenceHealthy, true); assert.ok(result.value.metadata.lastBackupAt);
  const restored = await run(backup, `console.log(JSON.stringify(await m.loadStore()));await m.closeStore();`);
  assert.equal(restored.exitCode, 0, restored.stderr); assert.equal(restored.value.state.reserveUsdc, 41); assert.equal(restored.value.revision, 1);
});

test('explicit legacy JSON saves use immutable queue snapshots and unique temporary files', async t => {
  const directory = await temporary(t), path = join(directory, 'fixture.json');
  const result = await run(path, `
    const s=await m.loadStore(),writes=[];
    for(let i=1;i<=30;i++){s.state.reserveUsdc=i;writes.push(m.saveStore(s));}
    s.state.reserveUsdc=999;await Promise.all(writes);
    console.log(JSON.stringify(m.storeMetadata()));await m.closeStore();
  `, { driver: 'json' });
  assert.equal(result.exitCode, 0, result.stderr);
  assert.equal(JSON.parse(await readFile(path, 'utf8')).state.reserveUsdc, 30);
  assert.equal(result.value.revision, 30); assert.equal(result.value.transactional, false);
  assert.equal((await readdir(directory)).some(name => name.endsWith('.tmp')), false);
});

test('JSON write failure disables queued saves and exposes unhealthy persistence', async t => {
  const directory = await temporary(t), path = join(directory, 'fixture.json');
  const result = await run(path, `
    const {mkdir}=await import('node:fs/promises');const s=await m.loadStore();await mkdir(${JSON.stringify(path)});
    let failed=false;try{await m.saveStore(s);}catch{failed=true;}
    let later='';try{await m.saveStore(s);}catch(e){later=e.message;}
    console.log(JSON.stringify({failed,later,metadata:m.storeMetadata()}));await m.closeStore();
  `, { driver: 'json' });
  assert.equal(result.exitCode, 0, result.stderr);
  assert.equal(result.value.failed, true); assert.match(result.value.later, /persistence is unhealthy/);
  assert.equal(result.value.metadata.persistenceHealthy, false);
});
