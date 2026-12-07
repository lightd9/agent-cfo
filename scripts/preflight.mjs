// Read-only release gate. Never signs or submits a transaction.
import { Contract, JsonRpcProvider } from 'ethers';

const api = process.env.AGENT_API_URL ?? 'http://127.0.0.1:3001';
const results = [];
function check(name, ok, detail) { results.push({ name, ok: Boolean(ok), detail }); }
async function json(path) {
  const response = await fetch(`${api}${path}`, { signal: AbortSignal.timeout(20_000) });
  const body = await response.json();
  if (!response.ok) throw new Error(`${path}: ${body.error ?? response.status}`);
  return body;
}
try {
  const health = await json('/api/health');
  check('API compatibility', health.apiVersion === 2, 'Current version 2 agent service required');
  check('Execution network', health.mode === 'testnet' && health.chainId === 84532, `${health.mode}, chain ${health.chainId}`);
  check('Testnet custody and contracts', health.testnetConfigured, 'Operator signer, B20 token, mirrored NAV and lending hub required');
  check('Verified onchain mandate', health.mandateEnforced && health.executionReady, health.mandateError ?? 'Custody vault owner/operator, adapters and enforced limits verified');
  check('Distinct custody and operator', health.treasuryAddress && health.operatorWallet && health.treasuryAddress.toLowerCase() !== health.operatorWallet.toLowerCase(), 'Operator is a signer; the vault owns the assets');
  check('Revenue recipient', health.payToMatchesAgent && health.treasuryAddress && health.x402?.payTo?.toLowerCase() === health.treasuryAddress.toLowerCase(), 'x402 recipient must equal the verified treasury vault');
  check('Operator authentication', health.mutationAuthenticationConfigured, 'Set AGENT_API_TOKEN before public deployment');
  check('Transactional accounting', health.accountingHealthy && health.accounting?.persistenceHealthy && health.accounting?.transactional && health.accountingStore === 'sqlite', 'A healthy SQLite store with an exclusive process lease is required');
  check('Enforced treasury custody', health.mandateEnforced && health.executionReady && health.treasuryAddress, health.mandateError ?? 'Separate owner/operator vault verified');
  check('Transactional accounting', health.accountingHealthy && health.accounting?.transactional && health.accounting?.leaseHeld, health.accounting?.durability ?? 'SQLite store required');
  check('Unresolved treasury execution', !health.pendingExecution, health.pendingExecution?.txHash ?? 'No unresolved submission');
  let debtUsdc = 0;
  let positionAvailable = false;
  try {
    const position = await json('/api/position');
    debtUsdc = position.debtUsdc;
    positionAvailable = true;
    check('Live chain position', position.dataSource === 'onchain', position.dataSource);
    check('Mirrored NAV age', !position.mirroredFeedStale, position.mirroredFeedUpdatedAt ? new Date(position.mirroredFeedUpdatedAt * 1000).toISOString() : 'Missing observation');
    const requiredReserve = Math.max(position.reserveUsdc ?? 0, health.reserveFloorUsdc ?? 20);
    check('Reserve backing', position.walletUsdc >= requiredReserve, `Vault ${position.walletUsdc}, protected stock-purchase reserve ${requiredReserve} test USDC`);
    check('Mainnet reference telemetry', Number(position.nav?.navPriceUsd) > 0, 'Read-only NVDAc reference NAV available');
  } catch (error) { check('Live position', false, error.message); }
  // A new 402 now persists a buyer-bound order. Read-only preflight must not
  // create those orders or masquerade as a buyer; the machine client checks
  // the actual offer and nonce commitment during its separate live gate.
  check('x402 configured terms', health.x402?.network === 'eip155:84532'
    && health.x402?.asset?.toLowerCase() === '0x036cbd53842c5426634e7929541ec2318f3dcf7e'
    && health.x402?.amountAtomic === '5000000'
    && health.x402?.payTo?.toLowerCase() === health.treasuryAddress?.toLowerCase(), '5 Circle test USDC to the verified Base Sepolia vault; no authorization submitted');
  try {
    const research = await json('/api/brief/sample');
    check('Checked research sample', research.sample?.schemaVersion === 'nvda-research-v1'
      && /^[a-f\d]{64}$/.test(research.sample?.artifactHash ?? ''), 'Public reference sample is separate from the purchased revision');
    check('Published research availability', research.saleAvailable === true, research.saleAvailable
      ? 'A validated current revision is available; real buyer/facilitator proof is still required'
      : 'No saleable revision is published; configure application model access and deliberately refresh before a live sale');
  } catch (error) { check('Published research availability', false, error.message); }
  try {
    const facilitator = process.env.X402_FACILITATOR_URL ?? 'https://x402.org/facilitator';
    const supportedResponse = await fetch(`${facilitator}/supported`, { signal: AbortSignal.timeout(20_000) });
    const supported = await supportedResponse.json();
    check('Facilitator advertised support', supportedResponse.ok && supported.kinds?.some(kind => kind.x402Version === 2 && kind.network === 'eip155:84532' && kind.scheme === 'exact'), 'Read-only capability check; no payment settled');
  } catch (error) { check('Facilitator advertised support', false, error.message); }
  check('Stock acquisition desk', health.stockDeskConfigured && health.testStockDesk, 'Deployment and explicit inventory funding required');
  if (health.testStockDesk) {
    const provider = new JsonRpcProvider(process.env.BASE_SEPOLIA_RPC_URL ?? 'https://sepolia.base.org');
    try {
      check('RPC network', (await provider.getNetwork()).chainId === 84532n, 'Base Sepolia only');
      const desk = new Contract(health.testStockDesk, [
        'function stock() view returns (address)', 'function usdc() view returns (address)',
        'function priceFeed() view returns (address)', 'function navPrice() view returns (uint256)',
      ], provider);
      const [stockAddress, usdcAddress, feedAddress, price] = await Promise.all([desk.stock(), desk.usdc(), desk.priceFeed(), desk.navPrice()]);
      check('Desk deployment wiring', stockAddress.toLowerCase() === health.tNvdac?.toLowerCase()
        && usdcAddress.toLowerCase() === health.testUsdc?.toLowerCase()
        && feedAddress.toLowerCase() === health.mirroredNavFeed?.toLowerCase(), 'Desk assets and feed match the active API deployment');
      const stock = new Contract(stockAddress, ['function balanceOf(address) view returns (uint256)', 'function uiMultiplier() view returns (uint256)', 'function decimals() view returns (uint8)'], provider);
      const [inventory, multiplier, decimals] = await Promise.all([stock.balanceOf(health.testStockDesk), stock.uiMultiplier(), stock.decimals()]);
      // Debt allocation rolls into stock when there is no debt (or only partial debt).
      const stockAllocationAtomic = 1_000_000n + 1_500_000n - BigInt(Math.min(1_500_000, Math.max(0, Math.floor(debtUsdc * 1e6))));
      const neededRaw = (stockAllocationAtomic * 10n ** 10n * 10n ** 18n) / (price * multiplier);
      check('B20 configuration', decimals === 8n && multiplier > 0n, '8 decimals and positive UI multiplier');
      check('Desk inventory for next allocation', positionAvailable && neededRaw > 0n && inventory >= neededRaw, `${inventory} raw units available; ${neededRaw} needed for ${Number(stockAllocationAtomic) / 1e6} test USDC including debt rollover`);
      const vault = new Contract(health.treasuryAddress, ['function stockBudgetUsdc() view returns(uint256)', 'function maxStockBuyUsdc() view returns(uint256)', 'function dailyStockBuyCapUsdc() view returns(uint256)', 'function stockSpendDay() view returns(uint256)', 'function stockSpentTodayUsdc() view returns(uint256)'], provider);
      const [budget, maxBuy, dailyCap, spendDay, spent, block] = await Promise.all([vault.stockBudgetUsdc(), vault.maxStockBuyUsdc(), vault.dailyStockBuyCapUsdc(), vault.stockSpendDay(), vault.stockSpentTodayUsdc(), provider.getBlock('latest')]);
      const spentToday = spendDay === BigInt(Math.floor(block.timestamp / 86400)) ? spent : 0n;
      const dailyRemaining = dailyCap > spentToday ? dailyCap - spentToday : 0n;
      check('Finite budget for next allocation', budget >= stockAllocationAtomic && maxBuy >= stockAllocationAtomic && dailyRemaining >= stockAllocationAtomic, `Budget ${budget}, single cap ${maxBuy}, daily remaining ${dailyRemaining} atomic test USDC`);
    } finally { provider.destroy(); }
  }
} catch (error) { check('Agent service', false, error.message); }

for (const result of results) console.log(`${result.ok ? 'PASS' : 'FAIL'} ${result.name}: ${result.detail}`);
const failures = results.filter(result => !result.ok);
console.log(`\n${failures.length ? 'NOT READY' : 'PREFLIGHT PASSED'} — read-only checks; actual payment, repayment and purchase receipts still require a live rehearsal.`);
if (failures.length) process.exitCode = 1;
