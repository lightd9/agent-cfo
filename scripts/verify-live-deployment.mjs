// Read-only public-chain evidence. This script never creates a signer or transaction.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { Contract, ContractFactory, keccak256 } from 'ethers';
import { atomicUsdc, verifyCircleReceipt, verifyTreasuryReceipt } from './lib/deployment-evidence.mjs';
import { VerificationProvider } from './lib/verification-provider.mjs';

const manifestPath = process.argv[2];
if (!manifestPath || process.argv.length > 3) {
  console.error('Usage: npm run verify:deployment -- deployments/sepolia-vault-<timestamp>.json');
  process.exit(1);
}
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
assert.equal(manifest.chainId, 84532, 'Only Base Sepolia manifests are supported.');
const provider = new VerificationProvider(process.env.BASE_SEPOLIA_RPC_URL ?? 'https://sepolia.base.org');
try {
  assert.equal((await provider.getNetwork()).chainId, 84532n, 'RPC chain mismatch.');
  const block = await provider.getBlock('latest');
  const contracts = {};
  const checked = await Promise.all(Object.entries(manifest.contracts).map(async ([name, deployed]) => {
    const artifact = JSON.parse(await readFile(resolve(`artifacts/contracts/${name}.sol/${name}.json`), 'utf8'));
    const digest = createHash('sha256').update(JSON.stringify(artifact)).digest('hex');
    assert.equal(digest, deployed.artifactSha256, `${name} artifact differs from deployed release.`);
    const step = manifest.steps[`deploy-${name}`];
    const expected = await new ContractFactory(artifact.abi, artifact.bytecode).getDeployTransaction(...step.detail.constructorArguments);
    const [transaction, receipt, code] = await Promise.all([
      provider.getTransaction(deployed.transaction), provider.getTransactionReceipt(deployed.transaction),
      provider.getCode(deployed.address, block.number),
    ]);
    assert.ok(transaction && receipt, `${name} creation evidence missing.`);
    assert.equal(receipt.status, 1, `${name} creation failed.`);
    assert.equal(receipt.contractAddress.toLowerCase(), deployed.address.toLowerCase());
    assert.equal(transaction.from.toLowerCase(), manifest.owner.toLowerCase());
    assert.equal(transaction.data.toLowerCase(), expected.data.toLowerCase(), `${name} creation input mismatch.`);
    assert.equal(keccak256(code), deployed.runtimeCodeHash, `${name} runtime code mismatch.`);
    contracts[name] = new Contract(deployed.address, artifact.abi, provider);
    return [name, { ...deployed, creationInputMatchesArtifact: true, runtimeCodeMatches: true, blockNumber: receipt.blockNumber }];
  }));
  const vaultAddress = manifest.contracts.AgentTreasuryVault.address;
  const vault = contracts.AgentTreasuryVault;
  const at = { blockTag: block.number };
  const [owner, operator, hub, desk, maxLtv, maxDebt, reserveFloor, budget, maxBuy, dailyCap, collateral, debt, feed] = await Promise.all([
    vault.owner(at), vault.operator(at), vault.hub(at), vault.desk(at), vault.maxAgentLtvBps(at), vault.maxBorrowUsdc(at),
    vault.operatingReserveFloorUsdc(at), vault.stockBudgetUsdc(at), vault.maxStockBuyUsdc(at), vault.dailyStockBuyCapUsdc(at),
    contracts.TestLendingHub.positions(vaultAddress, at), contracts.TestLendingHub.debtWithInterest(vaultAddress, at),
    contracts.MirroredNavFeed.latestRoundData(at),
  ]);
  assert.equal(owner.toLowerCase(), manifest.owner.toLowerCase());
  assert.equal(operator.toLowerCase(), manifest.operator.toLowerCase());
  assert.notEqual(owner.toLowerCase(), operator.toLowerCase());
  assert.equal(hub.toLowerCase(), manifest.contracts.TestLendingHub.address.toLowerCase());
  assert.equal(desk.toLowerCase(), manifest.contracts.TestStockDesk.address.toLowerCase());
  assert.ok(maxLtv <= 4000n && maxDebt <= 500_000_000n && reserveFloor >= 20_000_000n && dailyCap <= 20_000_000n && maxBuy <= dailyCap);
  const tokenAbi = ['function balanceOf(address) view returns(uint256)', 'function allowance(address,address) view returns(uint256)'];
  const usdc = new Contract(manifest.usdc, tokenAbi, provider);
  const stock = new Contract(manifest.stock, tokenAbi, provider);
  const [walletUsdc, stockRaw, usdcHubAllowance, usdcDeskAllowance, stockHubAllowance] = await Promise.all([
    usdc.balanceOf(vaultAddress, at), stock.balanceOf(vaultAddress, at), usdc.allowance(vaultAddress, hub, at),
    usdc.allowance(vaultAddress, desk, at), stock.allowance(vaultAddress, hub, at),
  ]);
  assert.equal(usdcHubAllowance, 0n); assert.equal(usdcDeskAllowance, 0n); assert.equal(stockHubAllowance, 0n);
  const api = process.env.AGENT_API_URL ?? 'http://127.0.0.1:3001';
  const response = await fetch(`${api}/api/ledger?limit=100`, { signal: AbortSignal.timeout(20_000) });
  assert.equal(response.status, 200, 'Current API ledger unavailable.');
  const ledger = await response.json();
  const entries = new Map(ledger.ledger.map(entry => [entry.id, entry]));
  const cursors = new Set();
  let cursor = ledger.nextCursor;
  let pages = 1;
  while (cursor) {
    assert.ok(!cursors.has(cursor) && pages < 52, 'Invalid or unbounded ledger pagination.');
    cursors.add(cursor);
    const nextResponse = await fetch(`${api}/api/ledger?limit=100&cursor=${encodeURIComponent(cursor)}`, { signal: AbortSignal.timeout(20_000) });
    assert.equal(nextResponse.status, 200, 'Retained ledger changed during verification; retry the read-only scan.');
    const next = await nextResponse.json();
    for (const entry of next.ledger) entries.set(entry.id, entry);
    cursor = next.nextCursor;
    pages++;
  }
  assert.ok(entries.size >= ledger.total, 'Retained ledger evidence is incomplete.');
  const healthResponse = await fetch(`${api}/api/health`, { signal: AbortSignal.timeout(20_000) });
  assert.equal(healthResponse.status, 200);
  const health = await healthResponse.json();
  assert.equal(health.treasuryAddress?.toLowerCase(), vaultAddress.toLowerCase(), 'API belongs to another deployment.');
  assert.equal(health.accountingHealthy, true); assert.equal(health.accountingStore, 'sqlite');
  const actions = await Promise.all([...entries.values()].filter(entry => entry.execution === 'onchain' && /^0x[\da-f]{64}$/i.test(entry.txHash ?? '')).map(async entry => {
    const receipt = await provider.getTransactionReceipt(entry.txHash);
    assert.equal(receipt?.status, 1, `${entry.type} receipt not confirmed.`);
    const verifiedEvent = entry.type === 'revenue' || entry.type === 'earn'
      ? verifyCircleReceipt(receipt, { usdc: manifest.usdc, to: vaultAddress, amountUsdc: entry.amountUsdc })
      : verifyTreasuryReceipt(receipt, entry, { operator, vault: vaultAddress, hubAddress: hub, deskAddress: desk });
    return { kind: entry.type, amountUsdc: entry.amountUsdc, transaction: entry.txHash, blockNumber: receipt.blockNumber, status: 'confirmed', verifiedEvent };
  }));
  let independentBuyerProof = { status: 'pending' };
  if (manifest.independentBuyerProof?.status === 'passed') {
    const claimed = manifest.independentBuyerProof;
    const proof = JSON.parse(await readFile(resolve(claimed.evidence), 'utf8'));
    assert.equal(proof.status, 'passed'); assert.equal(proof.chainId, 84532);
    assert.equal(proof.vault.toLowerCase(), vaultAddress.toLowerCase());
    assert.equal(proof.paymentTransaction, claimed.transaction); assert.equal(proof.amountUsdc, 5);
    assert.equal(proof.buyer.toLowerCase(), claimed.buyer.toLowerCase());
    const treasuryIdentities = [owner, operator, vaultAddress].map(address => address.toLowerCase());
    assert.ok(!treasuryIdentities.includes(proof.buyer.toLowerCase()), 'Buyer is a treasury identity.');
    const payment = await provider.getTransactionReceipt(proof.paymentTransaction);
    verifyCircleReceipt(payment, { usdc: manifest.usdc, from: proof.buyer, to: vaultAddress, amountUsdc: 5, nonce: proof.authorizationNonce });
    assert.ok(actions.some(action => action.kind === 'earn' && action.transaction === proof.paymentTransaction), 'Independent purchase is not in the retained accounting evidence.');
    assert.ok(Array.isArray(proof.funding) && proof.funding.length > 0, 'Independent funding evidence is absent.');
    let totalFunding = 0n;
    for (const transfer of proof.funding) {
      assert.ok(!treasuryIdentities.includes(transfer.from.toLowerCase()), 'Buyer funding comes from the treasury.');
      const fundingReceipt = await provider.getTransactionReceipt(transfer.transaction);
      assert.ok(fundingReceipt.blockNumber < payment.blockNumber, 'Buyer funding must precede payment.');
      verifyCircleReceipt(fundingReceipt, { usdc: manifest.usdc, from: transfer.from, to: proof.buyer, amountUsdc: transfer.usdc });
      totalFunding += atomicUsdc(transfer.usdc);
    }
    assert.ok(totalFunding >= 5_000_000n, 'Independent funding does not cover the purchase.');
    for (const execution of proof.allocationExecutions) {
      assert.ok(actions.some(action => action.transaction === execution.txHash && action.amountUsdc === execution.amountUsdc && (action.kind === 'repay' || action.kind === 'buy')), 'Independent allocation is absent from verified ledger events.');
    }
    assert.equal(proof.allocationExecutions.length, 2);
    assert.ok(actions.some(action => action.kind === 'supply' && action.transaction === proof.purchasedStockSupplyTransaction && action.verifiedEvent.stockRaw === proof.purchasedStockRaw), 'Purchased stock supply is absent from verified ledger events.');
    independentBuyerProof = { ...claimed, onchainFundingPaymentAndAllocationReverified: true };
  }
  const evidence = {
    version: 1, verifiedAt: new Date().toISOString(), manifest: manifestPath, chainId: 84532,
    observationBlock: block.number, observationTimestamp: block.timestamp, contracts: Object.fromEntries(checked),
    owner, operator, treasury: vaultAddress, setupCapitalIsRevenue: false,
    mandate: { maxLtvBps: Number(maxLtv), maxDebtUsdcAtomic: String(maxDebt), reserveFloorUsdcAtomic: String(reserveFloor),
      remainingStockBudgetUsdcAtomic: String(budget), maxStockBuyUsdcAtomic: String(maxBuy), dailyStockCapUsdcAtomic: String(dailyCap) },
    chainPosition: { collateralRaw: String(collateral.collateralRaw), debtUsdcAtomic: String(debt), walletUsdcAtomic: String(walletUsdc), stockWalletRaw: String(stockRaw), residualAdapterAllowancesZero: true },
    mirroredNav: { answer: String(feed[1]), sourceTimestamp: Number(feed[3]) },
    accounting: { driver: health.accountingStore, persistenceHealthy: health.accountingHealthy, revenueTotalUsdc: ledger.totals.revenueUsdc, repaidTotalUsdc: ledger.totals.repaidUsdc },
    ledgerCoverage: { retainedEntriesAtStart: ledger.total, scannedEntries: entries.size, pages, confirmedOnchainReceipts: actions.length },
    confirmedActions: actions,
    independentBuyerProof,
    limitations: ['This read-only check revalidates public onchain evidence; private capability/restart/backup checks are recorded separately in the purchase proof. It does not create buyer settlement or prove browser-wallet interaction, HTTPS hosting or persistent-volume deployment.'],
  };
  const output = resolve(manifestPath.replace(/\.json$/, '.validation.json'));
  assert.notEqual(output, resolve(manifestPath));
  await writeFile(output, JSON.stringify(evidence, null, 2) + '\n');
  console.log(`Verified deployed code, creation input, mandate, balances and ${actions.length} confirmed ledger actions. Public evidence: ${output}`);
  console.log(`Recorded sales: ${ledger.totals.revenueUsdc} test USDC; independent buyer proof: ${evidence.independentBuyerProof?.status ?? evidence.independentBuyerProof}`);
} finally { provider.destroy(); }
