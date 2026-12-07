// Retired: legacy wallet custody and automatic .env appends are unsafe.
console.error('Retired initializer. Use npm run treasury:prepare, npm run treasury:plan, then the explicit treasury:deploy and treasury:apply phases. See docs/TESTNET_DEPLOY.md.');
process.exitCode = 1;
