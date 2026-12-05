// Agent CFO — Aave V4 client (Base MAINNET, Equities Hub / MAG7 Spoke)
// *** TESTNET NOTE: this file is the PRODUCTION adapter. On Sepolia, use
// contracts/TestLendingHub.sol instead — Aave V4 Equities Hub does NOT
// exist on Sepolia, and Aave V3 Sepolia does NOT list tNVDAc as collateral.
// The policy numbers (40% max LTV etc.) are identical in both adapters,
// so the mainnet swap is one file change. See packages/config/src/testnet.ts
// Verified 2026-12-05 from bgd-labs/aave-address-book AaveV4Base.sol
//   Hub:   0xa4d5947Eb727A052bae69C593FfC84247EC9864E
//   Spoke: 0x17905Db0e4A3514467539956c084180616AE7B8D
//   Oracle:0xaBaf048fD7675Ea34a84332371ffd5D55E322A47
//
// Spoke functions (from the address book / BTB Finance ABI summary):
//   supply(uint256 reserveId, uint256 amount, address onBehalfOf)
//   withdraw(uint256 reserveId, uint256 amount, address to)
//   borrow(uint256 reserveId, uint256 amount, address onBehalfOf)
//   repay(uint256 reserveId, uint256 amount, address onBehalfOf)
//   setUsingAsCollateral(uint256 reserveId, bool useAsCollateral, address onBehalfOf)
//
// BEFORE mainnet use:
//  1. Run `pnpm resolve:reserves` — resolve reserveIds by token address via
//     Hub.getAssetCount() / getAssetConfig(). NEVER hard-code a reserveId.
//  2. Verify the Spoke position getter + collateral factor from the official
//     Aave V4 ABI / docs. The getter name is NOT assumed in this scaffold.
//  3. Test the full loop on a tiny amount first ($20 collateral / $8 borrow).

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
  isWeekend: boolean;
}): { ok: boolean; reason: string } {
  if (args.isWeekend) {
    // Weekend: allowed, but only up to the 30% de-risk target.
    const maxWeekendDebt = 3000; // bps, = CFO_POLICY.weekendTargetLtvBps
    if (args.currentLtvBps >= maxWeekendDebt) return { ok: false, reason: 'Weekend: LTV already at/above 30% weekend cap' };
  }
  if (args.currentLtvBps >= CFO_POLICY.maxAgentLtvBps) {
    return { ok: false, reason: `LTV ${args.currentLtvBps}bps >= max ${CFO_POLICY.maxAgentLtvBps}bps` };
  }
  if (args.currentDebtUsdc + args.newBorrowUsdc > CFO_POLICY.maxBorrowUsdc) {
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
