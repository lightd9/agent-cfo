import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';

const require = createRequire(import.meta.url);

test('patched Mocha serializer preserves the values passed to its workers', () => {
  const mochaRequire = createRequire(require.resolve('mocha'));
  const serialize = mochaRequire('serialize-javascript');
  const serialized = serialize({ timeout: 2000, grep: /mandate/i, reporter: 'spec',
    callback: function callback(value) { return value + 1; }, html: '</script><script>unsafe</script>' });
  assert.ok(!serialized.includes('</script>'));
  const restored = runInNewContext(`(${serialized})`);
  assert.equal(restored.timeout, 2000);
  assert.equal(restored.grep.test('Mandate'), true);
  assert.equal(restored.callback(2), 3);
  assert.equal(restored.html, '</script><script>unsafe</script>');
});

test('patched solc temporary files support synchronous SMT input and cleanup', () => {
  const solcRequire = createRequire(require.resolve('solc'));
  const temporary = solcRequire('tmp').fileSync({ postfix: '.smt2' });
  try {
    writeFileSync(temporary.name, '(check-sat)');
    assert.equal(readFileSync(temporary.name, 'utf8'), '(check-sat)');
  } finally {
    temporary.removeCallback();
  }
  assert.equal(existsSync(temporary.name), false);
});

test('patched Mocha file discovery and reporter dependencies retain their public APIs', () => {
  const mochaRequire = createRequire(require.resolve('mocha'));
  const glob = mochaRequire('glob');
  const { minimatch, escape } = mochaRequire('minimatch');
  const diff = mochaRequire('diff');
  const lookupFiles = mochaRequire('mocha/lib/cli/lookup-files.js');
  const temporary = mkdtempSync(join(tmpdir(), 'agent-cfo-discovery-'));
  try {
    writeFileSync(join(temporary, 'mandate.cjs'), '');
    writeFileSync(join(temporary, 'ignore.cjs'), '');
    const found = lookupFiles(join(temporary, '*.cjs'), ['cjs']);
    const slash = path => path.replaceAll('\\', '/');
    assert.deepEqual(found.map(slash).sort(), [join(temporary, 'ignore.cjs'), join(temporary, 'mandate.cjs')].map(slash).sort());
    const patterns = new glob.Glob('**/*.cjs', { magicalBraces: true, windowsPathsNoEscape: true }).patterns;
    assert.ok(patterns.length > 0);
    assert.equal(typeof patterns[0].globString(), 'string');
    assert.equal(minimatch('nested/mandate.cjs', '**/*.cjs', { dot: true, windowsPathsNoEscape: true }), true);
    assert.equal(minimatch('literal[a].cjs', escape('literal[a].cjs')), true);
    assert.ok(diff.createPatch('string', 'before\n', 'after\n').includes('+after'));
    assert.ok(diff.diffWordsWithSpace('before value', 'after value').some(part => part.added));

    // Absolute ignore rules must still work when the checkout path has braces.
    const braces = join(temporary, 'checkout-{one,two}');
    mkdirSync(braces);
    writeFileSync(join(braces, 'include.cjs'), '');
    writeFileSync(join(braces, 'skip.cjs'), '');
    const retained = glob.sync('*.cjs', { cwd: braces, root: braces, absolute: true, ignore: '/skip.cjs' });
    assert.equal(retained.length, 1);
    assert.ok(retained[0].endsWith('/include.cjs') || retained[0].endsWith('\\include.cjs'));
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});

