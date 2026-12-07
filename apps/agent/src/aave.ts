// Mainnet address/ABI reference scaffold and shared application risk gates.
// Runtime treasury execution is Base Sepolia only through chain.ts and
// AgentTreasuryVault. This module does not implement a production Aave client.
// A mainnet implementation requires verified current reserve identifiers,
// supported ABIs, independent custody controls and a separate deployment review.
import { ADDRESSES } from '../../../packages/config/src/addresses.ts';
import { CFO_POLICY } from '../../../packages/config/src/policy.ts';
import { computeLtvBps, riskState } from '../../../packages/cfo/src/risk.ts';

export const AAVE = {
  hub: ADDRESSES.aaveEquitiesHub,
  spoke: ADDRESSES.aaveMag7Spoke,
  oracle: ADDRESSES.aaveMag7SpokeOracle,
  chainId: 8453,
} as const;

// Minimal ABIs — only the calls this scaffold makes. Pull the full ABI
// from the Aave address book / docs before production use.
export const SPOKE_ABI = [
  'function supply(uint256 reserveId, uint256 amount, address onBehalfOf)',
  'function withdraw(uint256 reserveId, uint256 amount, address to)',
  'function borrow(uint256 reserveId, uint256 amount, address onBehalfOf)',
  'function repay(uint256 reserveId, uint256 amount, address onBehalfOf)',
  'function setUsingAsCollateral(uint256 reserveId, bool useAsCollateral, address onBehalfOf)',
] as const;

export const HUB_ABI = [
  'function getAssetCount() view returns (uint256)',
  'function getAssetConfig(uint256 assetId) view returns (address underlying, uint8 decimals)',
  'function getSpokeAddress(uint256 hubId, uint256 spokeIndex) view returns (address)',
] as const;

export const CHAINLINK_ABI = [
  'function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)',
  'function decimals() view returns (uint8)',
] as const;

// Policy gate — call this BEFORE every borrow. No exceptions.
export function canBorrowNow(args: {
  currentLtvBps: number;
  currentDebtUsdc: number;
  newBorrowUsdc: number;
  collateralUsdc: number;
  isWeekend: boolean;
}): { ok: boolean; reason: string } {
  if (!Number.isFinite(args.collateralUsdc) || args.collateralUsdc <= 0) return { ok: false, reason: 'Positive collateral is required before borrowing.' };
  if (args.isWeekend) {
    if (!CFO_POLICY.weekend.allowNewBorrowsOnWeekend) return { ok: false, reason: 'New borrowing is paused while the stock NAV feed is frozen.' };
  }
  const nextDebt = args.currentDebtUsdc + args.newBorrowUsdc;
  const nextLtvBps = computeLtvBps(nextDebt, args.collateralUsdc);
  if (nextLtvBps > CFO_POLICY.maxAgentLtvBps) {
    return { ok: false, reason: `This borrow would exceed the ${CFO_POLICY.maxAgentLtvBps / 100}% agent LTV limit.` };
  }
  if (nextDebt > CFO_POLICY.maxBorrowUsdc) {
    return { ok: false, reason: `Borrow would exceed max $${CFO_POLICY.maxBorrowUsdc}` };
  }
  return { ok: true, reason: 'ok' };
}

export function evaluatePosition(debtUsdc: number, collateralUsdc: number) {
  const ltvBps = computeLtvBps(debtUsdc, collateralUsdc);
  return {
    ltvBps,
    state: riskState(ltvBps, CFO_POLICY),
    // At 40% LTV on $200 collateral / $80 debt, a 29% NVDAc drop is the
    // rough distance to liquidation at 70% factor — show it, don't hide it.
    debtUsdc,
    collateralUsdc,
  };
}

// Demo numbers (Dec 5): $200 NVDAc, $80 USDC borrowed = 40% LTV, HF ~1.75
// $200 * 0.70 / $80 = 1.75. After a 15% drop: $170 * 0.70 / $80 = 1.49.
export const DEMO_POSITION = { collateralUsdc: 200, debtUsdc: 80 };
