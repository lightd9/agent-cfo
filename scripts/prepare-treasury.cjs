const { prepareTreasury, applyPreparedRuntime } = require('./lib/treasury-setup.cjs');

if (process.argv.includes('--help')) {
  console.log('Usage: node scripts/prepare-treasury.cjs [--apply-runtime]\nPrepare preserves .env. Apply installs the verified prepared operator environment after deployment. No chain transactions are submitted.');
} else {
  try {
    if (process.argv.slice(2).some(value => value !== '--apply-runtime')) throw new Error('Unknown option; use --help.');
    const result = process.argv.includes('--apply-runtime') ? applyPreparedRuntime(process.cwd()) : prepareTreasury(process.cwd());
    console.log(`${result.existing ? 'Reused' : 'Saved'} private owner configuration: ${result.files.owner}`);
    console.log(`Prepared runtime: ${result.files.runtime}`);
    if (result.ownerAddress) console.log(`Owner: ${result.ownerAddress}\nOperator: ${result.operatorAddress}`);
    console.log(process.argv.includes('--apply-runtime') ? 'Applied operator runtime configuration. Restart the API with a clean environment.' : 'Original .env preserved. Review setup amounts privately; deployment defaults to a read-only plan.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
