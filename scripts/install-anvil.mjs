import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, copyFileSync, chmodSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

// Native releases are published by Foundry; their discontinued npm wrapper
// does not install on stock Windows. These official release digests are fixed.
const version = '1.10.1';
const releases = {
  'win32-x64': { target: 'win32_amd64', extension: 'zip', sha256: '997c006ff3ba51f685886c1cb4d4a81eae3643b531ede0a1b84b312507f46d8e', binary: 'anvil.exe' },
  'linux-x64': { target: 'linux_amd64', extension: 'tar.gz', sha256: '577ba5548f74748c7e75bd324a98084b8812b1a34001b5c9527c832975ad06bc', binary: 'anvil' },
};
const release = releases[process.platform + '-' + process.arch];
if (!release) throw new Error('The pinned Anvil installer supports Windows x64 and Linux x64.');
const directory = fileURLToPath(new URL('../.tools/anvil-' + version + '/', import.meta.url));
const binary = path.join(directory, release.binary);
if (existsSync(binary)) {
  const result = spawnSync(binary, ['--version'], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
  if (result.status === 0 && result.stdout.split(/\r?\n/)[0] === 'anvil Version: ' + version) { console.log('Pinned Anvil ' + version + ' ready.'); process.exit(0); }
  throw new Error('Existing Anvil binary has the wrong version.');
}
const temporary = mkdtempSync(path.join(tmpdir(), 'cfo-anvil-install-'));
try {
  const archive = 'foundry_v' + version + '_' + release.target + '.' + release.extension;
  const response = await fetch('https://github.com/foundry-rs/foundry/releases/download/v' + version + '/' + archive, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw new Error('Could not download official Anvil release: ' + response.status);
  const { createWriteStream } = await import('node:fs');
  const { Readable } = await import('node:stream');
  const { pipeline } = await import('node:stream/promises');
  const archivePath = path.join(temporary, archive);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(archivePath));
  assert.equal(createHash('sha256').update(readFileSync(archivePath)).digest('hex'), release.sha256, 'Official release SHA256 mismatch');
  const extracted = spawnSync('tar', ['-xf', archivePath, '-C', temporary, release.binary], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
  if (extracted.status !== 0) throw new Error('Could not extract pinned Anvil: ' + (extracted.error?.message || extracted.stderr));
  const extractedBinary = path.join(temporary, release.binary);
  if (process.platform !== 'win32') chmodSync(extractedBinary, 0o755);
  const result = spawnSync(extractedBinary, ['--version'], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
  assert.equal(result.status, 0, result.error?.message || result.stderr);
  assert.ok(result.stdout.split(/\r?\n/)[0] === 'anvil Version: ' + version, result.stdout);
  mkdirSync(directory, { recursive: true });
  copyFileSync(extractedBinary, binary);
  if (process.platform !== 'win32') chmodSync(binary, 0o755);
  console.log('Verified and installed Anvil ' + version + '.');
} finally { await rm(temporary, { recursive: true, force: true }); }
