# Agent CFO — Contracts Test Report

Date: 2026-12-05
Network in scope: Base Sepolia testnet (84532) — testnet only, no mainnet, no real funds.
Toolchain: Foundry 1.10.1 (forge 1.10.1, solc 0.8.20), installed via
`curl -L https://foundry.paradigm.xyz | bash` then `foundryup`.
Dependencies: `forge install OpenZeppelin/openzeppelin-contracts --no-git`
and `forge install foundry-rs/forge-std --no-git` (landed in `lib/`).
Config: `foundry.toml` (solc 0.8.20, src=contracts, test=test, out=out),
`remappings.txt` (`@openzeppelin/contracts/` → `lib/openzeppelin-contracts/contracts/`,
`forge-std/` → `lib/forge-std/src/`).

## What was run

```
cd ~/workspace/agent-cfo
forge test -vv
```

Result: **20 passed, 0 failed, 0 skipped** (1 suite, 20 tests, 44.05ms).

Exact output (abridged — full output ends with `20 tests passed, 0 failed, 0 skipped`):

```
Ran 20 tests for test/TestLendingHub.t.sol:TestLendingHubTest
[PASS] testBorrow60OkAt30PctLtv() (gas: 254448)
[PASS] testBorrow80OkAt40PctLtv() (gas: 215745)
[PASS] testBorrowAt70PctBoundary() (gas: 263787)
[PASS] testBorrowOver70PctReverts() (gas: 240758)
[PASS] testBorrowWithoutCollateralReverts() (gas: 67446)
[PASS] testFeedFreshAtExactly80Hours() (gas: 18442)
[PASS] testFeedSetKeeperOnlyOwner() (gas: 32562)
[PASS] testFeedUpdateOnlyKeeperOrOwner() (gas: 76407)
[PASS] testInterestAccruesOver30Days() (gas: 208164)
[PASS] testInterestAccruesOverOneYear() (gas: 208209)
[PASS] testRepayNeverOvercharges() (gas: 269584)
[PASS] testRepayReducesDebt() (gas: 257801)
[PASS] testRepayWithNoDebtReverts() (gas: 57043)
[PASS] testStaleFeedPriceReverts() (gas: 19101)
[PASS] testStaleFeedSupplyReverts() (gas: 40437)
[PASS] testSupplyValuesCollateralAtNav() (gas: 108950)
[PASS] testWithdrawAllWithDebtReverts() (gas: 240728)
[PASS] testWithdrawAllWithoutDebtOk() (gas: 160857)
[PASS] testWithdrawKeepsLtvOk() (gas: 263029)
[PASS] testWithdrawPartialBreachReverts() (gas: 240891)
Suite result: ok. 20 passed; 0 failed; 0 skipped
```

Test setup (all values asserted exactly, not approximately, except health factor):
- Mock ERC20s stand in for tNVDAc (8 dec) and Circle test USDC (6 dec);
  the hub only uses transfer/transferFrom/balanceOf, so this is faithful.
- Real `MirroredNavFeed.sol` is deployed in the tests; keeper = test contract.
- NAV $134.08 (live mainnet NVDAc NAV, Dec 5 2026). Supply 1.49 tNVDAc
  → collateral $199.78 (199,779,200 in 6-dec USDC).
- Borrow $60 → LTV 3003 bps (30.03%), HF ≈ 2.33. Borrow $80 → 4004 bps.
  $60 + $80 = $140 → 70.07% → reverts. Boundary: $139 borrows fine (6957 bps),
  $1 more reverts.
- Interest: $60 debt + 30 days → $60,197,260; + 365 days → $62,400,000 (+4% APR).
- Stale feed: price() reverts at +81h, still fresh at exactly +80h.

## Bugs fixed in contracts/TestLendingHub.sol

Public interface unchanged (same function signatures); only guards added.

1. **repay() overcharged the borrower.** It pulled the full requested `amount`
   of USDC even when the debt was smaller, then zeroed the debt — the excess
   USDC stayed in the hub. Fix: cap the transfer at the actual debt
   (`actual = min(amount, debt)`), transfer only `actual`, emit `Repaid(actual)`,
   revert `"no debt"` when there is nothing to repay. Covered by
   `testRepayNeverOvercharges` and `testRepayWithNoDebtReverts`.
2. **withdraw() panicked on division by zero.** Withdrawing all collateral
   while debt > 0 made `remainingValue == 0`, so `(debt * 10000) / remainingValue`
   reverted with a panic instead of a clean error. Fix: `require(remainingValue > 0,
   "would breach LTV")` before the division, plus `require(amount <= collateralRaw,
   "insufficient collateral")` against underflow. Covered by
   `testWithdrawAllWithDebtReverts` and `testWithdrawPartialBreachReverts`.
3. **supply() accepted collateral at a stale price.** It never checked the feed,
   so collateral could be posted against a frozen NAV. Fix: call `price()` first —
   it reverts on a bad answer or a >80h-stale feed — before any tokens move.
   Covered by `testStaleFeedSupplyReverts`.

Unchanged rules, as specified: 70% max LTV, 4% APR, stale >80h reverts,
`MirroredNavFeed` keeper/owner-only `update()` (covered by
`testFeedUpdateOnlyKeeperOrOwner`, `testFeedSetKeeperOnlyOwner`).

## SIMULATION vs REAL — read this before the Loom

- **REAL:** the Solidity in `contracts/` is real, compiles with solc 0.8.20,
  and the 20 Foundry tests above are real on-chain-logic tests (local EVM).
- **SIMULATION (local Foundry only):** the tests run on a local in-memory EVM.
  The mock ERC20s are stand-ins — real tNVDAc on Sepolia is a B20 precompile
  token, not an ERC20 contract.
- **NOT YET REAL / NOT DONE:** nothing has been deployed to Base Sepolia.
  There is no chain deployment, no wallet, and **no transaction hashes exist
  yet — none are claimed anywhere in this report.** Deploying
  `MirroredNavFeed`, `TestLendingHub`, and `AgentCFOPolicy` to Sepolia, funding
  the hub with Circle test USDC, and creating tNVDAc via the B20 factory are
  still to do (see `docs/TESTNET_DEPLOY.md`, owned by another agent — untouched here).
- The agent server / web UI (`apps/`, `scripts/`) were not touched in this task.

## Files changed (this task only)

- `foundry.toml` (new)
- `remappings.txt` (new)
- `lib/` (new — forge-installed OpenZeppelin + forge-std)
- `contracts/TestLendingHub.sol` (3 bug fixes above)
- `test/TestLendingHub.t.sol` (new, 20 tests)
- `test/TEST_REPORT.md` (this file)

Not touched: `apps/`, `scripts/`, `docs/`, `contracts/AgentCFOPolicy.sol`,
`contracts/MirroredNavFeed.sol`, `packages/`.
