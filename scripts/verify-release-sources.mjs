import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));
const sourceRoots = [
  'apps/agent/src', 'apps/web/app', 'apps/web/components', 'apps/web/lib',
  'apps/web/public', 'packages', 'contracts', 'scripts', 'test', '.github/workflows',
];
const required = [
  'package.json', 'package-lock.json', '.nvmrc', 'render.yaml', 'scripts/compile-solidity.mjs', 'scripts/install-anvil.mjs', 'scripts/run-local-evm.mjs', 'playwright.config.ts',
  'apps/agent/package.json', 'apps/agent/tsconfig.json',
  'apps/web/package.json', 'apps/web/tsconfig.json', 'apps/web/next.config.js', 'apps/web/postcss.config.mjs', 'apps/web/next-env.d.ts',
  'apps/web/lib/transaction-review.ts', 'apps/web/lib/wallet-connection.ts',
  'scripts/lib/payment-safety.mjs',
  'docs/research/reference-brief.json',
];
const files = new Set(required);
function collect(directory) {
  const absolute = resolve(root, directory);
  assert.ok(existsSync(absolute), `Required source directory missing: ${directory}`);
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.next', 'cache', 'artifacts'].includes(entry.name)) continue;
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) collect(path);
    else if (entry.isFile() && !/\.(?:log|tsbuildinfo)$/.test(path)) files.add(path);
  }
}
sourceRoots.forEach(collect);
for (const path of required) assert.ok(existsSync(resolve(root, path)), `Required source missing: ${path}`);

// --no-index catches ignore rules even when a local copy was once force-added.
// A checkout must include the actual imported source, never a temporary mirror.
const ignored = spawnSync('git', ['check-ignore', '--no-index', '--stdin', '-z'], {
  cwd: root, input: [...files].join('\0') + '\0', encoding: 'utf8',
});
if (ignored.error) throw ignored.error;
assert.ok([0, 1].includes(ignored.status), ignored.stderr);
assert.equal(ignored.stdout, '', `Release files match ignore rules:\n${ignored.stdout.split('\0').filter(Boolean).join('\n')}`);

function resolveImport(path, specifier) {
  if (!specifier.startsWith('.')) return;
  // Next 16 writes these exact generated declarations during a build. They
  // are intentionally absent from clean checkouts and rebuilt by Next.
  if (path === 'apps/web/next-env.d.ts' && /^\.\/\.next(?:-[A-Za-z0-9_-]+)?\/(?:dev\/)?types\/(?:routes|root-params)\.d\.ts$/.test(specifier)) return;
  const base = resolve(dirname(resolve(root, path)), specifier);
  assert.ok(base.startsWith(root), `${path}: import escapes repository: ${specifier}`);
  const candidates = [base, ...['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.css', '.sol'].map(ext => base + ext),
    ...['.ts', '.tsx', '.js', '.mjs', '.cjs'].map(ext => resolve(base, 'index' + ext))];
  // NodeNext source commonly imports the emitted .js name from a .ts file.
  if (/\.js$/.test(base)) candidates.push(base.replace(/\.js$/, '.ts'), base.replace(/\.js$/, '.tsx'));
  const found = candidates.find(candidate => existsSync(candidate) && statSync(candidate).isFile());
  assert.ok(found, `${path}: unresolved local import ${specifier}`);
  const normalized = relative(root, found).split(sep).join('/');
  assert.ok(files.has(normalized), `${path}: import depends on a file outside release sources: ${normalized}`);
}
for (const path of files) {
  if (!/\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(path)) continue;
  const source = ts.createSourceFile(path, readFileSync(resolve(root, path), 'utf8'), ts.ScriptTarget.Latest, true,
    /\.(?:tsx|jsx)$/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      resolveImport(path, node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && node.arguments.length === 1 && ts.isStringLiteralLike(node.arguments[0]) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      resolveImport(path, node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
const manifest = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(resolve(root, 'package-lock.json'), 'utf8'));
assert.equal(lock.lockfileVersion, 3, 'Commit the npm workspace lockfile');
assert.deepEqual(lock.packages[''].workspaces, manifest.workspaces, 'Lockfile workspace list must match package.json');
console.log(`PASS: ${files.size} release files are present, unignored, and local imports resolve to their original source.`);
