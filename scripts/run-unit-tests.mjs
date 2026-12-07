import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

// Discover both TypeScript and ESM regressions so new wallet/review tests cannot
// silently fall out of the release command. Stateful integration suites run apart.
const tests = (await readdir(new URL('../test/', import.meta.url)))
  .filter(name => /\.test\.(?:ts|mjs)$/.test(name))
  .sort()
  .map(name => `test/${name}`);
if (!tests.length) throw new Error('No unit tests found');
const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', ...tests], {
  cwd: new URL('..', import.meta.url),
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'test' },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
