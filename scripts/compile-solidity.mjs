import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import solc from 'solc';

const require = createRequire(import.meta.url);
const compilerVersion = '0.8.20+commit.a1b79de6.Emscripten.clang';

export function compileSolidity(directory = process.cwd()) {
  const root = path.resolve(directory);
  if (solc.version() !== compilerVersion) throw new Error('Expected locked solc ' + compilerVersion);
  const sources = {};
  function collect(directory) {
    for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, item.name);
      if (item.isDirectory()) collect(file);
      else if (item.name.endsWith('.sol')) sources[path.relative(root, file).replaceAll('\\', '/')] = { content: fs.readFileSync(file, 'utf8') };
    }
  }
  collect(path.join(root, 'contracts'));
  // Preserve the published release's standard-JSON settings, canonical source
  // names and artifact field order, including metadata and journal fingerprints.
  const input = { language: 'Solidity', sources, settings: {
    evmVersion: 'paris', optimizer: { enabled: false, runs: 200 },
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode', 'evm.deployedBytecode', 'evm.methodIdentifiers', 'metadata'], '': ['ast'] } },
  } };
  const output = JSON.parse(solc.compile(JSON.stringify(input), { import: specifier => {
    try { return { contents: fs.readFileSync(require.resolve(specifier), 'utf8') }; }
    catch { return { error: 'Missing Solidity import: ' + specifier }; }
  } }));
  const errors = output.errors?.filter(message => message.severity === 'error') ?? [];
  if (errors.length) throw new Error(errors.map(error => error.formattedMessage).join('\n'));
  for (const warning of output.errors ?? []) console.warn(warning.formattedMessage);
  const artifactRoot = path.join(root, 'artifacts');
  const artifacts = new Map();
  for (const [sourceName, contracts] of Object.entries(output.contracts ?? {})) {
    for (const [contractName, contract] of Object.entries(contracts)) {
      const file = path.resolve(artifactRoot, sourceName, contractName + '.json');
      if (!file.startsWith(artifactRoot + path.sep)) throw new Error('Artifact path escapes output directory');
      const artifact = { _format: 'hh-sol-artifact-1', contractName, sourceName, abi: contract.abi,
        bytecode: '0x' + contract.evm.bytecode.object, deployedBytecode: '0x' + contract.evm.deployedBytecode.object,
        linkReferences: contract.evm.bytecode.linkReferences, deployedLinkReferences: contract.evm.deployedBytecode.linkReferences };
      artifacts.set(file, JSON.stringify(artifact, null, 2) + '\n');
    }
  }
  // Only a successful compilation can retire old deployable output. Failed
  // source edits leave the last successful artifacts available for recovery.
  function prune(directory) {
    if (!fs.existsSync(directory)) return;
    for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, item.name);
      if (item.isDirectory() && item.name !== 'build-info') prune(file);
      else if (item.isFile() && item.name.endsWith('.json') && !artifacts.has(file)) fs.unlinkSync(file);
    }
  }
  prune(artifactRoot);
  for (const [file, contents] of artifacts) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, contents); }
  return { compilerVersion, artifacts: [...artifacts.keys()] };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { const result = compileSolidity(); console.log('Compiled with pinned offline solc ' + result.compilerVersion); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
