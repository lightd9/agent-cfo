import { stockQuantity } from '../../../packages/cfo/src/stock-quote.ts';
import { publicErrorMessage } from './public-error.ts';
import { createTreasuryRpcTransport } from './rpc-transport.ts';
// Agent CFO — viem chain adapter (Base Sepolia testnet, 84532)
// Reads the deployed TestLendingHub position and executes real
// supply / borrow / repay transactions with the agent wallet.
// TESTNET ONLY. No mainnet code lives here.
// The private key is read from AGENT_PRIVATE_KEY env only, and is NEVER
// logged, printed, or returned. Every function that writes returns the
// REAL Sepolia tx hash after waiting for the receipt.

import { createPublicClient, createWalletClient, parseAbi, parseEventLogs, encodeFunctionData, keccak256 } from 'viem';
import { baseSepolia } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import { TESTNET } from '../../../packages/config/src/testnet.ts';

const RPC_URL = process.env.BASE_SEPOLIA_RPC_URL ?? TESTNET.rpc;
const treasuryRpcTransport = createTreasuryRpcTransport(RPC_URL);

export const publicClient = createPublicClient({
  chain: baseSepolia,
  transport: treasuryRpcTransport(),
});

// parseAbi gives viem a properly typed Abi (human-readable strings
// alone widen to `string` under this repo's strict:false tsconfig,
// which collapses readContract/writeContract inference).
export const HUB_ABI = parseAbi([
  'function positions(address user) view returns (uint256 collateralRaw, uint256 debt, uint256 lastAccrued)',
  'function collateralValueUsdc(address user) view returns (uint256)',
  'function debtWithInterest(address user) view returns (uint256)',
  'function ltvBps(address user) view returns (uint256)',
  'function healthFactor(address user) view returns (uint256)',
  'function supply(uint256 amount)',
  'function borrow(uint256 amount)',
  'function repay(uint256 amount)',
  'function withdraw(uint256 amount)',
]);

export const ERC20_ABI = parseAbi([
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function uiMultiplier() view returns (uint256)',
  'function balanceOfUI(address) view returns (uint256)',
  'function toUIAmount(uint256) view returns (uint256)',
]);

export const STOCK_DESK_ABI = parseAbi([
  'function buy(uint256 usdcAmount, address recipient) returns (uint256 stockAmount)',
  'function navPrice() view returns (uint256)',
  'function buyWithLimits(uint256 usdcAmount, address recipient, uint256 minStockOut, uint256 deadline) returns (uint256 stockAmount)',
]);
export const VAULT_ABI = parseAbi([
  'function owner() view returns (address)', 'function operator() view returns (address)',
  'function hub() view returns (address)', 'function desk() view returns (address)',
  'function collateral() view returns (address)', 'function loanToken() view returns (address)',
  'function maxAgentLtvBps() view returns (uint256)', 'function maxBorrowUsdc() view returns (uint256)',
  'function operatingReserveFloorUsdc() view returns (uint256)', 'function borrowPaused() view returns (bool)',
  'function stockBudgetUsdc() view returns (uint256)',
  'function maxStockBuyUsdc() view returns (uint256)', 'function dailyStockBuyCapUsdc() view returns (uint256)',
  'function stockSpentTodayUsdc() view returns (uint256)', 'function stockSpendDay() view returns (uint256)',
  'function supply(uint256 amount)', 'function borrow(uint256 amount)', 'function repay(uint256 amount)',
  'function buyStock(uint256 amount, uint256 minStockOut, uint256 deadline)',
]);
function getVaultAddress(): `0x${string}` | undefined { return process.env.AGENT_TREASURY_VAULT_ADDRESS as `0x${string}` | undefined; }
export function getOperatorAddress(): `0x${string}` { return getAgentAccount().address; }
export async function readMandateStatus() {
  const vault = getVaultAddress();
  if (!vault) {
    const legacy = process.env.ALLOW_LEGACY_TESTNET_EXECUTION === 'true';
    return { mandateEnforced: false, executionReady: legacy, mandateError: legacy ? null : 'Treasury vault is not configured; application checks alone cannot constrain its signer.' };
  }
  try {
    if (await publicClient.getChainId() !== 84532) throw new Error('RPC is not Base Sepolia.');
    const read = (name: string) => (publicClient.readContract as any)({ address: vault, abi: VAULT_ABI, functionName: name });
    const [owner, operator, hub, desk, collateral, loan, ltv, debt, reserve, paused] = await Promise.all(['owner', 'operator', 'hub', 'desk', 'collateral', 'loanToken', 'maxAgentLtvBps', 'maxBorrowUsdc', 'operatingReserveFloorUsdc', 'borrowPaused'].map(read));
    const same = (a: string, b: string | undefined) => !!b && a.toLowerCase() === b.toLowerCase();
    if (same(owner, operator) || !same(operator, getOperatorAddress()) || !same(hub, getHubAddress()) || !same(desk, process.env.TEST_STOCK_DESK_ADDRESS) || !same(collateral, process.env.T_NVDAC_ADDRESS) || !same(loan, TESTNET.testUsdc) || ltv > 4000n || debt > 500_000_000n || reserve < 20_000_000n) throw new Error('Vault owner, operator, assets or mandate do not match the configured treasury.');
    return { mandateEnforced: true, executionReady: true, mandateError: null, ownerWallet: owner as string, vaultBorrowPaused: Boolean(paused), maxAgentLtvBps: Number(ltv), maxBorrowUsdc: Number(debt) / 1e6, reserveFloorUsdc: Number(reserve) / 1e6 };
  } catch (error) { return { mandateEnforced: false, executionReady: false, mandateError: publicErrorMessage(error, 'Treasury mandate unavailable. Check the Base Sepolia RPC connection and vault deployment.') }; }
}
async function requireExecutionMandate() {
  const status = await readMandateStatus();
  if (!status.executionReady) throw new Error(status.mandateError ?? 'A verified treasury mandate is required.');
}

/** Independently verify the settled USDC transfer on Base Sepolia. */
export async function confirmBriefPayment(txHash: string, payer: string, recipient: string, nonce?: string): Promise<void> {
  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash as `0x${string}`, timeout: 25_000 });
  if (receipt.status !== 'success') throw new Error('Payment transaction reverted.');
  const transfers = parseEventLogs({
    abi: parseAbi(['event Transfer(address indexed from, address indexed to, uint256 value)']),
    logs: receipt.logs.filter((entry) => entry.address.toLowerCase() === TESTNET.testUsdc.toLowerCase()),
    eventName: 'Transfer',
  });
  const paid = transfers.some((entry) => entry.args.from.toLowerCase() === payer.toLowerCase()
    && entry.args.to.toLowerCase() === recipient.toLowerCase() && entry.args.value === 5_000_000n);
  if (!paid) throw new Error('Payment receipt does not contain the expected $5 test-USDC transfer.');
  if (nonce) {
    const authorizations = parseEventLogs({
      abi: parseAbi(['event AuthorizationUsed(address indexed authorizer, bytes32 indexed nonce)']),
      logs: receipt.logs.filter((entry) => entry.address.toLowerCase() === TESTNET.testUsdc.toLowerCase()),
      eventName: 'AuthorizationUsed',
    });
    if (!authorizations.some((entry) => entry.args.authorizer.toLowerCase() === payer.toLowerCase() && entry.args.nonce.toLowerCase() === nonce.toLowerCase())) {
      throw new Error('Payment receipt does not match the original authorization nonce.');
    }
  }
}

export type TestnetPosition = {
  collateralRaw: bigint; // tNVDAc raw units, 8 decimals
  debtRaw: bigint; // test USDC raw, 6 decimals (with accrued interest)
  feedUpdatedAt: number;
  feedStale: boolean;
  borrowingFeedStale: boolean;
  valuationSource: string;
  collateralUsdc: number; // $ value of collateral, 6-dec USDC units
  debtUsdc: number; // $ debt incl. interest
  ltvBps: number;
  healthFactor: number; // 1e18-scaled onchain -> plain number here (e.g. 1.75)
  navPriceUsdc: number;
};

/** True only when MODE=testnet AND every deploy address + key is set. */
export function isTestnetConfigured(): boolean {
  if ((process.env.MODE ?? 'simulation') !== 'testnet') return false;
  return Boolean(
    process.env.T_NVDAC_ADDRESS &&
      process.env.TEST_LENDING_HUB_ADDRESS &&
      process.env.MIRRORED_NAV_FEED_ADDRESS &&
      process.env.AGENT_PRIVATE_KEY,
  );
}

export function getHubAddress(): `0x${string}` {
  const a = process.env.TEST_LENDING_HUB_ADDRESS;
  if (!a) throw new Error('TEST_LENDING_HUB_ADDRESS not set — deploy first (docs/TESTNET_DEPLOY.md)');
  return a as `0x${string}`;
}

export function getAgentAddress(): `0x${string}` {
  return getVaultAddress() ?? getOperatorAddress();
}

function getAgentAccount() {
  const key = process.env.AGENT_PRIVATE_KEY;
  if (!key) throw new Error('AGENT_PRIVATE_KEY not set');
  // Never log the key. privateKeyToAccount only derives the address.
  return privateKeyToAccount((key.startsWith('0x') ? key : `0x${key}`) as `0x${string}`);
}

function getWalletClient() {
  return createWalletClient({
    account: getAgentAccount(),
    chain: baseSepolia,
    transport: treasuryRpcTransport(),
  });
}

export async function readTestnetPosition(
  hubAddress: `0x${string}`,
  agentAddress: `0x${string}`,
  blockNumber?: bigint,
): Promise<TestnetPosition> {
  blockNumber ??= await publicClient.getBlockNumber({ cacheTime: 0 });
  const read = (address: `0x${string}`, abi: any, functionName: string, args?: any[]) => (publicClient.readContract as any)({ address, abi, functionName, args, blockNumber });
  const feedAddress = process.env.MIRRORED_NAV_FEED_ADDRESS as `0x${string}`;
  const stockAddress = process.env.T_NVDAC_ADDRESS as `0x${string}`;
  const [pos, debt, feed, multiplier, hubValue, block] = await Promise.all([
    read(hubAddress, HUB_ABI, 'positions', [agentAddress]),
    read(hubAddress, HUB_ABI, 'debtWithInterest', [agentAddress]),
    read(feedAddress, parseAbi(['function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)']), 'latestRoundData'),
    read(stockAddress, ERC20_ABI, 'uiMultiplier'),
    read(hubAddress, HUB_ABI, 'collateralValueUsdc', [agentAddress]).catch(() => null),
    publicClient.getBlock({ blockNumber }),
  ]);
  const feedUpdatedAt = Number(feed[3]);
  const invalidFeed = feedUpdatedAt <= 0 || feedUpdatedAt > Number(block.timestamp) || Number(feed[1]) <= 0;
  const feedStale = invalidFeed || Number(block.timestamp) - feedUpdatedAt > 80 * 3600;
  const borrowingFeedStale = invalidFeed || Number(block.timestamp) - feedUpdatedAt > 24 * 3600;
  // Debt and repayment remain available when price() rejects an expired NAV.
  // This fallback is explicitly labeled as an estimate at the last mirrored NAV.
  const value = hubValue ?? (BigInt(pos[0]) * BigInt(multiplier) / 10n ** 18n) * (feed[1] > 0n ? BigInt(feed[1]) : 0n) / 10n ** 10n;
  const collateralUsdc = Number(value) / 1e6;
  const debtUsdc = Number(debt) / 1e6;
  return {
    collateralRaw: pos[0], debtRaw: debt, collateralUsdc, debtUsdc,
    ltvBps: collateralUsdc > 0 ? Math.round(debtUsdc / collateralUsdc * 10000) : debtUsdc > 0 ? Infinity : 0,
    healthFactor: debtUsdc > 0 ? collateralUsdc * 0.7 / debtUsdc : Infinity,
    feedUpdatedAt, feedStale, borrowingFeedStale, navPriceUsdc: Number(feed[1]) / 1e8, valuationSource: hubValue === null ? 'last-mirrored-nav-estimate' : 'hub-onchain',
  };

}

export async function readWalletBalances(walletAddress = getAgentAddress(), blockNumber?: bigint) {
  const stockAddress = process.env.T_NVDAC_ADDRESS as `0x${string}` | undefined;
  const [usdcRaw, stockRaw, uiMultiplier, uiBalance] = await Promise.all([
    (publicClient.readContract as any)({ address: TESTNET.testUsdc as `0x${string}`, abi: ERC20_ABI, functionName: 'balanceOf', args: [walletAddress], blockNumber }),
    stockAddress
      ? (publicClient.readContract as any)({ address: stockAddress, abi: ERC20_ABI, functionName: 'balanceOf', args: [walletAddress], blockNumber })
      : Promise.resolve(0n),
    stockAddress
      ? (publicClient.readContract as any)({ address: stockAddress, abi: ERC20_ABI, functionName: 'uiMultiplier', blockNumber })
      : Promise.resolve(10n ** 18n),
    stockAddress
      ? (publicClient.readContract as any)({ address: stockAddress, abi: ERC20_ABI, functionName: 'balanceOfUI', args: [walletAddress], blockNumber })
      : Promise.resolve(0n),
  ]);
  return { usdc: Number(usdcRaw) / 1e6, stockRaw: stockRaw as bigint, stockUi: Number(uiBalance) / 1e8, uiMultiplier: Number(uiMultiplier) / 1e18 };
}

async function ensureAllowance(token: `0x${string}`, spender: `0x${string}`, amount: bigint): Promise<void> {
  const account = getAgentAccount();
  const allowance = await (publicClient.readContract as any)({ address: token, abi: ERC20_ABI, functionName: 'allowance', args: [account.address, spender] });
  if (allowance >= amount) return;
  const wallet = getWalletClient();
  const hash = await (wallet.writeContract as any)({ address: token, abi: ERC20_ABI, functionName: 'approve', args: [spender, amount], chain: baseSepolia, account });
  const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 25_000 });
  if (receipt.status !== 'success') throw new Error(`Transaction reverted: ${hash}`);
}

export type SubmissionJournal = (hash: string, serializedTransaction?: string) => Promise<void>;
export class BeforeBroadcastError extends Error { readonly beforeBroadcast = true; }
/** Only this hub's receipt event for this treasury is authoritative repayment. */
export function confirmedRepaymentUsdc(receipt: { logs: readonly any[] }): number {
  const events = parseEventLogs({
    abi: parseAbi(['event Repaid(address indexed user, uint256 amount)']),
    logs: receipt.logs.filter(log => log.address.toLowerCase() === getHubAddress().toLowerCase()),
    eventName: 'Repaid',
  }).filter(event => event.args.user.toLowerCase() === getAgentAddress().toLowerCase());
  if (events.length !== 1) throw new Error('Confirmed repayment requires exactly one matching hub repayment event.');
  return Number(events[0].args.amount) / 1e6;
}
/** Hash and persist the exact signed transaction before broadcasting it. */
async function sendJournaled(address: `0x${string}`, abi: any, functionName: string, args: any[], journal?: SubmissionJournal): Promise<{ txHash: string }> {
  const wallet = getWalletClient();
  const account = getAgentAccount();
  let serialized: `0x${string}`, hash: `0x${string}`;
  try {
    await requireExecutionMandate();
    await (publicClient.simulateContract as any)({ address, abi, functionName, args, account });
    const data = encodeFunctionData({ abi, functionName, args });
    const request = await wallet.prepareTransactionRequest({ type: 'eip1559', account, to: address, data, chain: baseSepolia });
    serialized = await wallet.signTransaction(request as any);
    hash = keccak256(serialized);
    await journal?.(hash, serialized);
  } catch (error) { throw new BeforeBroadcastError(error instanceof Error ? error.message : 'Transaction preparation failed.'); }
  const broadcastHash = await publicClient.sendRawTransaction({ serializedTransaction: serialized });
  if (broadcastHash.toLowerCase() !== hash.toLowerCase()) throw new Error('RPC returned an unexpected transaction hash; reconcile the signed transaction.');
  const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 25_000 });
  if (receipt.status !== 'success') throw new Error(`Transaction reverted: ${hash}`);
  return { txHash: hash };
}

function usdcToAtomic(amountUsdc: number): bigint {
  // USDC has 6 decimals. Round to the nearest atomic unit.
  return BigInt(Math.round(amountUsdc * 1e6));
}

/** Supply tNVDAc collateral to the hub. amountRaw is in tNVDAc raw units (8 dec). */
export async function supplyToHub(amountRaw: bigint, journal?: SubmissionJournal): Promise<{ txHash: string }> {
  await requireExecutionMandate();
  const hub = getHubAddress();
  const tNvdac = process.env.T_NVDAC_ADDRESS as `0x${string}`;
  if (!tNvdac) throw new Error('T_NVDAC_ADDRESS not set');
  const vault = getVaultAddress();
  if (!vault) await ensureAllowance(tNvdac, hub, amountRaw);
  return sendJournaled(vault ?? hub, vault ? VAULT_ABI : HUB_ABI, 'supply', [amountRaw], journal);
}

/** Borrow test USDC against posted tNVDAc. Returns the REAL Sepolia tx hash. */
export async function borrowFromHub(amountUsdc: number, onSubmitted?: SubmissionJournal): Promise<{ txHash: string }> {
  const hub = getHubAddress();
  const vault = getVaultAddress();
  return sendJournaled(vault ?? hub, vault ? VAULT_ABI : HUB_ABI, 'borrow', [usdcToAtomic(amountUsdc)], onSubmitted);
}

/** Repay test USDC debt (approves the hub to pull USDC first). Returns the REAL tx hash. */
export async function repayToHub(amountUsdc: number, onSubmitted?: SubmissionJournal): Promise<{ txHash: string; repaidUsdc: number }> {
  await requireExecutionMandate();
  const hub = getHubAddress();
  const amount = usdcToAtomic(amountUsdc);
  const vault = getVaultAddress();
  if (!vault) await ensureAllowance(TESTNET.testUsdc as `0x${string}`, hub, amount);
  const result = await sendJournaled(vault ?? hub, vault ? VAULT_ABI : HUB_ABI, 'repay', [amount], onSubmitted);
  const receipt = await publicClient.getTransactionReceipt({ hash: result.txHash as `0x${string}` });
  return { ...result, repaidUsdc: confirmedRepaymentUsdc(receipt) };
}

/** Buy test B20 inventory against the mirrored NAV. Never call without a configured Base Sepolia desk. */
export async function buyTestStock(amountUsdc: number, onSubmitted?: SubmissionJournal, limits?: { minStockOut: bigint; deadline: bigint }): Promise<{ txHash: string; stockRaw: bigint }> {
  await requireExecutionMandate();
  const desk = process.env.TEST_STOCK_DESK_ADDRESS as `0x${string}` | undefined;
  const stock = process.env.T_NVDAC_ADDRESS as `0x${string}` | undefined;
  if (!desk || !stock) throw new Error('TEST_STOCK_DESK_ADDRESS and T_NVDAC_ADDRESS are required');
  if (!limits || limits.minStockOut <= 0n || limits.deadline <= BigInt(Math.floor(Date.now() / 1000))) throw new Error('A positive reviewed stock quantity and unexpired deadline are required.');
  const amount = usdcToAtomic(amountUsdc);
  const account = getAgentAccount();
  const vault = getVaultAddress();
  if (!vault) await ensureAllowance(TESTNET.testUsdc as `0x${string}`, desk, amount);
  const { txHash } = vault
    ? await sendJournaled(vault, VAULT_ABI, 'buyStock', [amount, limits.minStockOut, limits.deadline], onSubmitted)
    : await sendJournaled(desk, STOCK_DESK_ABI, 'buyWithLimits', [amount, account.address, limits.minStockOut, limits.deadline], onSubmitted);
  const stockRaw = await (publicClient.readContract as any)({ address: stock, abi: ERC20_ABI, functionName: 'balanceOf', args: [getAgentAddress()] });
  return { txHash, stockRaw };
}

/** Read-only executable stock quote using the same integer arithmetic as the desk. */
export async function quoteTestStock(amountUsdc: number, anticipatedRepaymentUsdc = 0): Promise<{eligible:boolean;reason:string;stockRaw:string;amountUsdc:number}> {
 const desk=process.env.TEST_STOCK_DESK_ADDRESS as `0x${string}`|undefined;
 const stock=process.env.T_NVDAC_ADDRESS as `0x${string}`|undefined;
 if(!desk||!stock) return {eligible:false,reason:'Stock desk is not configured.',stockRaw:'0',amountUsdc:0};
 try {
 const block = await publicClient.getBlock({ blockTag: 'latest' });
 const read=(input: any) => (publicClient.readContract as any)({ ...input, blockNumber: block.number });
 let amount = usdcToAtomic(amountUsdc);
 const vault = getVaultAddress();
 if (vault) {
   const names = ['stockBudgetUsdc','maxStockBuyUsdc','dailyStockBuyCapUsdc','stockSpentTodayUsdc','stockSpendDay','operatingReserveFloorUsdc'];
   const [budget, maxBuy, daily, spent, day, reserve] = await Promise.all(names.map(functionName => read({address:vault,abi:VAULT_ABI,functionName})));
   const balance = await read({address:TESTNET.testUsdc,abi:ERC20_ABI,functionName:'balanceOf',args:[vault]});
   const todaySpent = day === block.timestamp / 86400n ? spent : 0n;
   const cash = balance - usdcToAtomic(anticipatedRepaymentUsdc) - reserve;
   for (const cap of [budget,maxBuy,daily - todaySpent,cash]) if (cap < amount) amount = cap;
   if (amount <= 0n) return {eligible:false,reason:'Vault stock budget, daily allowance or protected reserve leaves no available stock spend.',stockRaw:'0',amountUsdc:0};
 }
 const [price,multiplier,inventory]=await Promise.all([read({address:desk,abi:STOCK_DESK_ABI,functionName:'navPrice'}),read({address:stock,abi:ERC20_ABI,functionName:'uiMultiplier'}),read({address:stock,abi:ERC20_ABI,functionName:'balanceOf',args:[desk]})]);
 if(multiplier<=0n) throw new Error('Invalid stock multiplier');
 const quantity=stockQuantity(amount,BigInt(price),BigInt(multiplier));
 return {eligible:quantity>0n&&inventory>=quantity,reason:quantity<=0n?'Amount is too small.':inventory<quantity?'Stock desk inventory is insufficient.':'Desk inventory, NAV and treasury allowances verified at quote time.',stockRaw:quantity.toString(),amountUsdc:Number(amount)/1e6};
 } catch {return {eligible:false,reason:'Stock desk NAV, inventory or treasury allowances are unavailable; stock remains pending.',stockRaw:'0',amountUsdc:0};}
}
