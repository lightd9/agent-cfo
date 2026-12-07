import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';

const require = createRequire(import.meta.url);
const binary = process.env.CFO_ANVIL_PATH || fileURLToPath(new URL('../.tools/anvil-1.10.1/anvil' + (process.platform === 'win32' ? '.exe' : ''), import.meta.url));
if (!existsSync(binary)) throw new Error('Pinned Anvil missing. Run npm run setup:evm, or set CFO_ANVIL_PATH to its executable.');
const reservation = createServer();
await new Promise((resolve, reject) => { reservation.once('error', reject); reservation.listen(0, '127.0.0.1', resolve); });
const port = reservation.address().port;
await new Promise(resolve => reservation.close(resolve));
const url = 'http://127.0.0.1:' + port;
let diagnostics = '', startupError, stopping = false, interrupted = false;
const anvil = spawn(binary, ['--host', '127.0.0.1', '--port', String(port), '--chain-id', '84532', '--network', 'ethereum', '--hardfork', 'paris', '--silent'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
anvil.on('error', error => { startupError = error; });
anvil.stdout.on('data', data => { diagnostics = (diagnostics + data).slice(-8192); });
anvil.stderr.on('data', data => { diagnostics = (diagnostics + data).slice(-8192); });
let testProcess;
function killFixture() {
  if (!testProcess || testProcess.exitCode !== null || testProcess.signalCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(testProcess.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore', timeout: 5000 });
  } else {
    try { process.kill(-testProcess.pid, 'SIGTERM'); } catch { testProcess.kill('SIGTERM'); }
  }
}
function interrupt() { interrupted = true; killFixture(); if (anvil.exitCode === null) anvil.kill(); }
process.on('SIGINT', interrupt);
process.on('SIGTERM', interrupt);
anvil.on('exit', () => { if (!stopping) killFixture(); });
try {
  const limit = Date.now() + 15_000;
  while (true) {
    if (interrupted) throw new Error('Local EVM run interrupted');
    if (startupError) throw new Error('Could not start pinned Anvil. Run npm run setup:evm: ' + startupError.message);
    if (anvil.exitCode !== null || anvil.signalCode !== null) throw new Error('Anvil exited before readiness: ' + diagnostics);
    try {
      const result = await (await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_chainId',params:[]}), signal: AbortSignal.timeout(1000) })).json();
      assert.equal(result.result, '0x14a34');
      break;
    } catch (error) { if (Date.now() > limit) throw new Error('Anvil readiness failed: ' + error.message + diagnostics); }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  const [entry, ...files] = process.argv.slice(2);
  if (!entry) throw new Error('Pass --mocha test files or one fixture script.');
  const arguments_ = entry === '--mocha' ? [require.resolve('mocha/bin/mocha.js'), '--timeout', '40000', ...files] : [entry, ...files];
  testProcess = spawn(process.execPath, arguments_, { windowsHide: true, detached: process.platform !== 'win32', stdio: 'inherit', env: { ...process.env, CFO_LOCAL_EVM_RPC_URL: url } });
  const [code] = await once(testProcess, 'exit');
  process.exitCode = interrupted || anvil.exitCode !== null || anvil.signalCode !== null ? 1 : (code ?? 1);
} finally {
  stopping = true;
  killFixture();
  if (anvil.pid && anvil.exitCode === null && anvil.signalCode === null) { const exited = once(anvil, 'exit'); anvil.kill(); await exited; }
  process.removeListener('SIGINT', interrupt);
  process.removeListener('SIGTERM', interrupt);
}
