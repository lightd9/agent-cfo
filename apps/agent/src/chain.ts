// Agent CFO — viem chain adapter (Base Sepolia testnet, 84532)
// Reads the deployed TestLendingHub position and executes real
// supply / borrow / repay transactions with the agent wallet.
// TESTNET ONLY. No mainnet code lives here.
// The private key is read from AGENT_PRIVATE_KEY env only, and is NEVER
// logged, printed, or returned. Every function that writes returns the
// REAL Sepolia tx hash after waiting for the receipt.

import { createPublicClient, createWalletClient, http, parseAbi } from 'viem';
import { baseSepolia } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import { TESTNET } from '../../../packages/config/src/testnet.ts';

const RPC_URL = process.env.BASE_SEPOLIA_RPC_URL ?? TESTNET.rpc;

export const publicClient = createPublicClient({
  chain: baseSepolia,
  transport: http(RPC_URL),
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
]);

export type TestnetPosition = {
  collateralRaw: bigint; // tNVDAc raw units, 8 decimals
  debtRaw: bigint; // test USDC raw, 6 decimals (with accrued interest)
  collateralUsdc: number; // $ value of collateral, 6-dec USDC units
  debtUsdc: number; // $ debt incl. interest
  ltvBps: number;
  healthFactor: number; // 1e18-scaled onchain -> plain number here (e.g. 1.75)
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
  return getAgentAccount().address;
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
    transport: http(RPC_URL),
  });
}

export async function readTestnetPosition(
  hubAddress: `0x${string}`,
  agentAddress: `0x${string}`,
): Promise<TestnetPosition> {
  // Explicit generics: with strict:false, viem cannot infer functionName
  // from the object literal (it widens to `string`), so pin it per call.
  const pos = await (publicClient.readContract as any)({ address: hubAddress, abi: HUB_ABI, functionName: 'positions', args: [agentAddress] });
  const collateralValue = await (publicClient.readContract as any)({ address: hubAddress, abi: HUB_ABI, functionName: 'collateralValueUsdc', args: [agentAddress] });
  const debt = await (publicClient.readContract as any)({ address: hubAddress, abi: HUB_ABI, functionName: 'debtWithInterest', args: [agentAddress] });
  const ltv = await (publicClient.readContract as any)({ address: hubAddress, abi: HUB_ABI, functionName: 'ltvBps', args: [agentAddress] });
  const hf = await (publicClient.readContract as any)({ address: hubAddress, abi: HUB_ABI, functionName: 'healthFactor', args: [agentAddress] });
  return {
    collateralRaw: pos[0],
    debtRaw: debt,
    collateralUsdc: Number(collateralValue) / 1e6,
    debtUsdc: Number(debt) / 1e6,
    ltvBps: Number(ltv),
    healthFactor: Number(hf) / 1e18,
  };
}

async function ensureAllowance(token: `0x${string}`, spender: `0x${string}`, amount: bigint): Promise<void> {
  const account = getAgentAccount();
  const allowance = await (publicClient.readContract as any)({ address: token, abi: ERC20_ABI, functionName: 'allowance', args: [account.address, spender] });
  if (allowance >= amount) return;
  const wallet = getWalletClient();
  const hash = await (wallet.writeContract as any)({ address: token, abi: ERC20_ABI, functionName: 'approve', args: [spender, amount], chain: baseSepolia, account });
  await publicClient.waitForTransactionReceipt({ hash });
}

function usdcToAtomic(amountUsdc: number): bigint {
  // USDC has 6 decimals. Round to the nearest atomic unit.
  return BigInt(Math.round(amountUsdc * 1e6));
}

/** Supply tNVDAc collateral to the hub. amountRaw is in tNVDAc raw units (8 dec). */
export async function supplyToHub(amountRaw: bigint): Promise<{ txHash: string }> {
  const hub = getHubAddress();
  const tNvdac = process.env.T_NVDAC_ADDRESS as `0x${string}`;
  if (!tNvdac) throw new Error('T_NVDAC_ADDRESS not set');
  await ensureAllowance(tNvdac, hub, amountRaw);
  const wallet = getWalletClient();
  const hash = await (wallet.writeContract as any)({ address: hub, abi: HUB_ABI, functionName: 'supply', args: [amountRaw], chain: baseSepolia });
  await publicClient.waitForTransactionReceipt({ hash });
  return { txHash: hash };
}

/** Borrow test USDC against posted tNVDAc. Returns the REAL Sepolia tx hash. */
export async function borrowFromHub(amountUsdc: number): Promise<{ txHash: string }> {
  const hub = getHubAddress();
  const wallet = getWalletClient();
  const hash = await (wallet.writeContract as any)({ address: hub, abi: HUB_ABI, functionName: 'borrow', args: [usdcToAtomic(amountUsdc)], chain: baseSepolia });
  await publicClient.waitForTransactionReceipt({ hash });
  return { txHash: hash };
}

/** Repay test USDC debt (approves the hub to pull USDC first). Returns the REAL tx hash. */
export async function repayToHub(amountUsdc: number): Promise<{ txHash: string }> {
  const hub = getHubAddress();
  const amount = usdcToAtomic(amountUsdc);
  await ensureAllowance(TESTNET.testUsdc as `0x${string}`, hub, amount);
  const wallet = getWalletClient();
  const hash = await (wallet.writeContract as any)({ address: hub, abi: HUB_ABI, functionName: 'repay', args: [amount], chain: baseSepolia });
  await publicClient.waitForTransactionReceipt({ hash });
  return { txHash: hash };
}
