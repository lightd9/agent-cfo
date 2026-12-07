import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { privatePermissions, ensurePrivateDirectory } from './lib/treasury-setup.cjs';
import { dirname } from 'node:path';

if (process.argv.includes('--help')) {
  console.log('Usage: npm run backup:store -- [destination]\nStop the API first: the accounting process lease rejects concurrent backup processes. Destinations are never overwritten.');
} else {
  let close;
  try {
    if (process.argv.length > 3) throw new Error('Expected a single backup destination.');
    const driver = process.env.AGENT_STORE_DRIVER ?? 'sqlite';
    const root = fileURLToPath(new URL('..', import.meta.url));
    const source = resolve(process.env.AGENT_STORE_PATH ?? `${root}/apps/agent/data/agent-state-${process.env.MODE ?? 'simulation'}.${driver === 'sqlite' ? 'sqlite' : 'json'}`);
    if (!existsSync(source)) throw new Error('Accounting source does not exist; refusing to create a new empty store for backup.');
    const destination = resolve(process.argv[2] ?? `${root}/.private/backups/accounting-${new Date().toISOString().replace(/[:.]/g, '-')}.${driver === 'sqlite' ? 'sqlite' : 'json'}`);
    ensurePrivateDirectory(dirname(destination));
    const { loadStore, backupStore, closeStore, storeMetadata } = await import('../apps/agent/src/store.ts');
    close = closeStore;
    await loadStore();
    await backupStore(destination);
    privatePermissions(destination);
    console.log(`Verified ${storeMetadata().driver} accounting backup: ${destination}`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
  finally { if (close) await close(); }
}
