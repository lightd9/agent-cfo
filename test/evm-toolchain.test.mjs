import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileSolidity } from '../scripts/compile-solidity.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const runner = path.join(root, 'scripts/run-local-evm.mjs');
const adapter = path.join(root, 'test/lib/local-evm.cjs');
const binary = path.join(root, '.tools/anvil-1.10.1', process.platform === 'win32' ? 'anvil.exe' : 'anvil');

function temporaryDirectory(t, prefix) {
  const directory = mkdtempSync(path.join(tmpdir(), prefix));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function runFixture(entry, environment, timeout = 30_000) {
  return spawnSync(process.execPath, [runner, entry], {
    cwd: root,
    env: { ...process.env, ...environment },
    encoding: 'utf8',
    windowsHide: true,
    timeout,
    maxBuffer: 1024 * 1024,
  });
}

test('successful Solidity builds prune removed contracts; failed builds preserve the last artifacts', async t => {
  const directory = temporaryDirectory(t, 'cfo-compiler-regression-');
  const sources = path.join(directory, 'contracts');
  mkdirSync(sources);
  const source = path.join(sources, 'Subject.sol');
  const removed = path.join(sources, 'Removed.sol');
  const header = '// SPDX-License-Identifier: MIT\npragma solidity 0.8.20;\n';
  writeFileSync(source, header + 'contract Previous { function value() external pure returns (uint256) { return 1; } }\n');
  writeFileSync(removed, header + 'contract Removed {}\n');
  await compileSolidity(directory);

  const previousArtifact = path.join(directory, 'artifacts/contracts/Subject.sol/Previous.json');
  const removedArtifact = path.join(directory, 'artifacts/contracts/Removed.sol/Removed.json');
  assert.ok(existsSync(previousArtifact));
  assert.ok(existsSync(removedArtifact));

  writeFileSync(source, header + 'contract Replacement { function value() external pure returns (uint256) { return 42; } }\n');
  rmSync(removed);
  await compileSolidity(directory);

  const replacementArtifact = path.join(directory, 'artifacts/contracts/Subject.sol/Replacement.json');
  assert.equal(existsSync(previousArtifact), false, 'a renamed contract must not remain deployable');
  assert.equal(existsSync(removedArtifact), false, 'a removed source must not leave deployable artifacts');
  const lastSuccessful = readFileSync(replacementArtifact, 'utf8');
  const artifact = JSON.parse(lastSuccessful);
  assert.equal(artifact._format, 'hh-sol-artifact-1');
  assert.equal(artifact.contractName, 'Replacement');
  assert.equal(artifact.sourceName, 'contracts/Subject.sol');
  assert.ok(artifact.abi.some(item => item.type === 'function' && item.name === 'value'));
  assert.match(artifact.bytecode, /^0x[0-9a-f]+$/i);

  writeFileSync(source, header + 'contract Replacement { this is invalid Solidity; }\n');
  await assert.rejects(async () => compileSolidity(directory));
  assert.equal(readFileSync(replacementArtifact, 'utf8'), lastSuccessful,
    'a compiler error must preserve the complete last successful artifact');
});

test('the EVM runner rejects a missing binary promptly with the setup command', t => {
  const directory = temporaryDirectory(t, 'cfo-missing-anvil-');
  const missingBinary = path.join(directory, process.platform === 'win32' ? 'absent-anvil.exe' : 'absent-anvil');
  const result = runFixture('unused-fixture.cjs', { CFO_ANVIL_PATH: missingBinary }, 8_000);
  const output = result.stdout + result.stderr;
  assert.ifError(result.error);
  assert.equal(result.status, 1, output);
  assert.match(output, /npm run setup:evm/, output);
  assert.doesNotMatch(output, /Unhandled 'error' event/);
});

test('the native EVM fixture uses local signers and mutators, propagates failure, and stops Anvil', async t => {
  assert.ok(existsSync(binary), 'Run npm run setup:evm before the toolchain regressions.');
  const directory = temporaryDirectory(t, 'cfo-native-evm-regression-');
  const fixture = path.join(directory, 'fixture.cjs');
  writeFileSync(fixture, `const assert = require('node:assert/strict');
const { ethers, network } = require(${JSON.stringify(adapter)});
(async () => {
  try {
    assert.match(process.env.CFO_LOCAL_EVM_RPC_URL, /^http:\\/\\/127\\.0\\.0\\.1:\\d+$/);
    assert.equal(await ethers.provider.send('eth_chainId', []), '0x14a34');
    await network.provider.send('anvil_reset');
    const [owner, recipient] = await ethers.getSigners();
    assert.ok(owner && recipient, 'the local node must expose unlocked fixture signers');
    assert.notEqual(await owner.getAddress(), await recipient.getAddress());
    await network.provider.request({ method: 'anvil_setBalance', params: [recipient.address, '0x12345'] });
    assert.equal(await ethers.provider.getBalance(recipient.address), 0x12345n);
    const transfer = await owner.sendTransaction({ to: recipient.address, value: 1n });
    assert.equal((await transfer.wait()).status, 1);
    assert.equal(await ethers.provider.getBalance(recipient.address), 0x12346n);
    console.log('CFO_EVM_FIXTURE_READY ' + JSON.stringify({ rpc: process.env.CFO_LOCAL_EVM_RPC_URL }));
  } finally {
    ethers.provider.destroy();
  }
})().then(() => { process.exitCode = 17; }, error => { console.error(error); process.exitCode = 1; });
`);
  const result = runFixture(fixture, { CFO_ANVIL_PATH: binary });
  const output = result.stdout + result.stderr;
  assert.ifError(result.error);
  assert.equal(result.status, 17, output);
  const ready = /^CFO_EVM_FIXTURE_READY (.+)$/m.exec(result.stdout);
  assert.ok(ready, output);
  const { rpc } = JSON.parse(ready[1]);
  assert.match(rpc, /^http:\/\/127\.0\.0\.1:\d+$/);
  await assert.rejects(fetch(rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }),
    signal: AbortSignal.timeout(1000),
  }), 'the runner must stop its Anvil child before returning the fixture exit code');
});
