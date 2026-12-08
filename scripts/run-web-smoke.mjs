import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const root = fileURLToPath(new URL('..', import.meta.url));
const webRoot = join(root, 'apps', 'web');
const require = createRequire(import.meta.url);
const temporary = await mkdtemp(join(tmpdir(), 'agent-cfo-web-smoke-'));
const processes = [];
let isolatedDist = null;
async function availablePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  await new Promise((done, reject) => server.close(error => error ? reject(error) : done()));
  return port;
}
function start(args, cwd, env) {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  const processInfo = { child, logs: '', error: null };
  processes.push(processInfo);
  child.on('error', error => { processInfo.error = error; });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { processInfo.logs = (processInfo.logs + data).slice(-16000); });
  return processInfo;
}
async function waitForExit(processInfo) {
  let code = processInfo.child.exitCode;
  let signal = processInfo.child.signalCode;
  if (code === null && signal === null) [code, signal] = await once(processInfo.child, 'exit');
  if (processInfo.error) throw processInfo.error;
  return { code, signal };
}
async function ready(url, processInfo) {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (processInfo.error) throw processInfo.error;
    if (processInfo.child.exitCode !== null) throw new Error(`Server exited:\n${processInfo.logs}`);
    try { if ((await fetch(url, { signal: AbortSignal.timeout(2000) })).ok) return; } catch {}
    await delay(100);
  }
  throw new Error(`Server startup timed out: ${url}\n${processInfo.logs}`);
}
try {
  const agentPort = await availablePort();
  const webPort = await availablePort();
  const env = {
    MODE: 'simulation', NODE_ENV: 'production',
    AGENT_BIND_HOST: '127.0.0.1', AGENT_PORT: String(agentPort),
    AGENT_API_URL: `http://127.0.0.1:${agentPort}`,
    AGENT_STORE_PATH: join(temporary, 'state.json'),
    AGENT_API_TOKEN: 'isolated-smoke-operator-key',
    NEXT_TELEMETRY_DISABLED: '1',
  };
  const browserMode = process.argv.includes('--browser');
  let webEnv = env;
  if (browserMode) {
    // The checkout can have a stale build or another live Next process. Build
    // into a unique distDir and serve that exact output without touching .next.
    isolatedDist = await mkdtemp(join(webRoot, '.next-browser-smoke-'));
    const distDir = relative(webRoot, isolatedDist);
    assert.ok(distDir && !distDir.startsWith(`..${sep}`) && distDir !== '..', 'Browser build directory must stay inside apps/web.');
    webEnv = { ...env, NEXT_DIST_DIR: distDir };
    const build = start([require.resolve('next/dist/bin/next'), 'build', '--webpack'], webRoot, webEnv);
    const built = await waitForExit(build);
    if (built.code !== 0) throw new Error(`Isolated production build failed (${built.signal ?? built.code}):\n${build.logs}`);
    process.stdout.write(build.logs);
  }
  const agent = start(['--import', 'tsx', 'apps/agent/src/server.ts'], root, env);
  await ready(`${env.AGENT_API_URL}/api/health`, agent);
  const web = start([require.resolve('next/dist/bin/next'), 'start', '-p', String(webPort), '-H', '127.0.0.1'], webRoot, webEnv);
  const base = `http://127.0.0.1:${webPort}`;
  await ready(base, web);
  const routeTests = start(['test/web-routes.integration.mjs'], root, { ...env, WORKSPACE_TEST_URL: base });
  const [status] = await once(routeTests.child, 'exit');
  assert.equal(status, 0, routeTests.logs);
  process.stdout.write(routeTests.logs);

  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200, 'production API proxy health');
  assert.equal((await health.json()).mode, 'simulation');
  const denied = await fetch(`${base}/api/earn`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"amountUsdc":1}' });
  assert.equal(denied.status, 401, 'production proxy preserves operator authorization');
  const challenge = await fetch(`${base}/api/brief`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(challenge.status, 503, 'production proxy preserves unavailable research without a published artifact');
  assert.equal(challenge.headers.has('payment-required'), false, 'unavailable research must not invite a charge');
  const sampleResponse = await fetch(`${base}/api/brief/sample`);
  assert.equal(sampleResponse.status, 200, 'checked public sample stays accessible without operator access');
  const sample = await sampleResponse.json();
  assert.equal(sample.saleAvailable, false);
  assert.equal(sample.sample.schemaVersion, 'nvda-research-v1');
  console.log('PASS: production App Router, API proxy, operator authorization, checked sample and no-charge research unavailability.');
  if (browserMode) {
    const browserTests = start([require.resolve('@playwright/test/cli'), 'test'], root, { ...env, PLAYWRIGHT_BASE_URL: base });
    const { code: browserStatus } = await waitForExit(browserTests);
    process.stdout.write(browserTests.logs);
    assert.equal(browserStatus, 0, 'Hydrated browser regressions failed');
  }
} finally {
  for (const { child } of processes.reverse()) {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await Promise.race([exited, delay(5000)]);
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
  }
  await rm(temporary, { recursive: true, force: true });
  if (isolatedDist) {
    const resolvedWebRoot = resolve(webRoot);
    const resolvedDist = resolve(isolatedDist);
    assert.ok(resolvedDist.startsWith(`${resolvedWebRoot}${sep}`), 'Refusing to remove a path outside apps/web.');
    await rm(resolvedDist, { recursive: true, force: true });
  }
}
