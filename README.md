# Agent CFO

**Base Builder Quest — Stocks Maxxing Season · Track 2: Agentic Stock Finance**
**Deadline: Dec 12, 2026, 11:59 PM UTC (Dec 13, 12:59 AM Lagos)**
**Network: Base Sepolia testnet (84532) for execution · Base mainnet (8453) read-only telemetry**

> **Testnet, done right:** Real NVDAc exists only on mainnet. On Sepolia we use a real B20 test token (`tNVDAc`, created via the B20 factory precompile — same standard, 8 decimals, `uiMultiplier`), a Mirrored NAV feed that copies the live mainnet Chainlink answer, and a TestLendingHub that mirrors Aave V4 Equities Hub rules (70% max LTV). Mainnet is read-only. Test tokens are not securities. Testnet submissions are not judged less favourably per the Official Rules.
>
> See `docs/TESTNET_DEPLOY.md` for the full deploy checklist, and `packages/config/src/testnet.ts` for every Sepolia address.

An AI agent that earns USDC, holds NVDAc as its treasury, and borrows USDC against it to pay for compute — without blowing up when the stock market closes.

## The idea in 30 seconds

1. Agent sells NVDA research briefs for $5 USDC via x402.
2. Revenue splits automatically: **50% operating reserve / 30% debt repayment / 20% buy NVDAc**.
3. Agent deposits NVDAc on **Aave V4 Equities Hub (MAG7 Spoke)** and borrows USDC at **40% LTV max** — well under Aave's 70%.
4. Borrowed USDC pays compute. Operating reserve ($20 floor) is never invested.
5. When NVDAc drops or Friday comes, the agent de-risks: auto-repay, stop spend, pause weekend borrowing.

Base's brief: combine stock collateral, a capped credit line, and rules that send part of incoming revenue to repayment while keeping an operating reserve.

## Verified addresses — checked Dec 5, 2026

### Mainnet (8453) — READ-ONLY telemetry, no funds move here

All addresses were verified live against the Coinbase Tokenized Stocks API (`api.coinbase.com/v1/tokenized-stocks`, `/nav-feeds`, `/chains`) and `bgd-labs/aave-address-book` `AaveV4Base.sol`. See `packages/config/src/addresses.ts` for sources. These are the **production swap** — one adapter change in `apps/agent/src/aave.ts`.

| What | Address |
|---|---|
| NVDAc (NVIDIA, 8 dec) | `0xb20000000000000000000078ee7ce2fE4908108C` |
| USDC (6 dec) | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` |
| Aave Equities Hub | `0xa4d5947Eb727A052bae69C593FfC84247EC9864E` |
| Aave MAG7 Spoke | `0x17905Db0e4A3514467539956c084180616AE7B8D` |
| MAG7 Spoke Oracle | `0xaBaf048fD7675Ea34a84332371ffd5D55E322A47` |
| Chainlink NVDAc NAV feed | `0x04689a41629776563E6822F76f2e57D148d28513` |

### Sepolia (84532) — LIVE execution, test tokens only

| What | Address |
|---|---|
| Chain / RPC / Explorer | 84532 / `https://sepolia.base.org` / `https://sepolia.basescan.org` |
| Circle test USDC (6 dec) | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` — faucet.circle.com, 20 USDC / 2h |
| B20 Factory precompile | `0xB20f000000000000000000000000000000000000` — same on mainnet + Sepolia |
| Activation Registry | `0x8453000000000000000000000000000000000001` |
| x402 facilitator | `https://x402.org/facilitator`, network `eip155:84532` |
| tNVDAc | `0xb2000000000000000000009b665e0de8a0508af3` — "Test NVIDIA Corporation", 8 dec, 10 minted Dec 5, 2026 |
| MirroredNavFeed | `0x36b0313051B79308e9EaD2714BBb1EEB6F6A180B` — keeper = deployer; keeper tx [0x397d25…53a1ae](https://sepolia.basescan.org/tx/0x397d25299139b0e7a544f102e09e5be6ec7d3bdae20d6c887f29c079853a1ae6) mirrored NAV $134.07948788 (2026-12-04T23:01:48Z) |
| TestLendingHub | `0xc298cFA0356f267a653B5e387A682bf2E50176Bb` — collateral=tNVDAc, loanToken=Circle test USDC, priceFeed=MirroredNavFeed; funded with 20 test USDC Dec 5, 2026 |
| AgentCFOPolicy | `0x5bdE2833D064858738868E6147EC6340Cac14029` — agent + owner = deployer |
| Collateral supplied | 1.5 tNVDAc ($201.12) — approve [0xa687b0…5d95](https://sepolia.basescan.org/tx/0xa687b00418a234028bf0175c099851da12763b55e70633a5853c434ba47a5d95), supply [0xcf0b02…f175](https://sepolia.basescan.org/tx/0xcf0b02ad95ff801710e4cfd33c8e2f825a3ece1cf5185d78cfeaf3325a61f175) |
| Hub liquidity | 20 test USDC (faucet gives 20 / 2h — top up to 100 for the $60 borrow; until then the live loop runs at $18 borrow, LTV ~9%) |

**Trap — do not mix USDCs on Sepolia:** Circle test USDC `0x036C…CF7e` is the CFO's USDC. Aave faucet USDC `0xba50…D5f` is a different token for Aave V3 Sepolia only, and Aave V3 Sepolia does **not** list tNVDAc as collateral. Aave V3 Pool on Sepolia is `0x8bAB6d1b75f19e9eD9fCe8b9BD338844fF79aE27` — do not use it for stock-backed borrowing.

NVDAc snapshot, Dec 5: multiplier `1.0005379395763694`, NAV $134.08 (2026-12-04T23:01:48Z), total supply 79,904.12, ISIN US67066G1040. NAV is a Chainlink total-return value — **not** the DEX price. Always use `balanceOfUI` (raw × multiplier) for B20 balances.

Aave NVDAc (observed Dec 5, verify onchain): max LTV 70%, ~$1.39m borrowable, borrow APY ~3.68%. Collateral factors reported 65–79% across MAG7.

**Do NOT hard-code Aave reserveIds.** Spokes take a `uint256 reserveId`. Run:
```
pnpm resolve:reserves
```
It reads `Hub.getAssetCount()` / `getAssetConfig()` and matches by token address. If it can't match NVDAc + USDC, stop.

## Why Aave, not Morpho (first)

Morpho Blue has 39 markets listing a Coinbase stock as collateral, but only 7 hold real loans ($41,681 collateral vs $14,413 borrowed). Most are empty. Aave V4 Equities Hub is the live venue with real USDC liquidity. Use Morpho as a comparison / fallback only.

## The weekend problem — your edge

Chainlink 24/5 feeds run Sun 20:00 ET → Fri 20:00 ET, then hold last close. Tokens keep trading on Aerodrome on weekends, drifting up to 1.9% from the frozen oracle price. The weakest Morpho borrower was ~9.7% from liquidation during that freeze.

Agent CFO handles it:
- Friday 18:00 UTC: de-risk to 30% LTV, pause new borrowing Sat/Sun
- Show Chainlink NAV **and** Aerodrome/0x shadow price side by side
- Flag drift >1%, do not borrow on drift
- Stress test on screen: -10% / -20% / -29% drops with LTV + Health Factor

## Policy (the mandate)

In `packages/config/src/policy.ts` and `contracts/AgentCFOPolicy.sol`:

- Max borrow $500 (demo live at $80), max agent LTV 40%, warn 50%, auto-repay 60%
- Revenue split 50/30/20, reserve floor $20, daily spend cap $20, max single spend $12
- Agent can NEVER: withdraw collateral, change policy, borrow on weekends, spend reserve on stocks

## Repo layout

```
agent-cfo/
  apps/web/app/page.tsx        Dashboard: CFO / Mandate / Ledger / Risk
  apps/agent/src/aave.ts       Aave V4 client + policy gate (canBorrowNow)
  apps/agent/src/revenue.ts    Revenue splitter + spend guard
  apps/agent/src/x402-service.ts  $5 research brief via x402 exact
  packages/config/src/addresses.ts  Verified addresses (above)
  packages/config/src/policy.ts     Mandate numbers
  packages/cfo/src/risk.ts     LTV, health factor, stress test, weekend freeze
  contracts/AgentCFOPolicy.sol Onchain mandate
  scripts/resolve-reserves.ts  Resolve Aave reserveIds at runtime
  docs/DEMO_SCRIPT.md          3-min Loom, in Base's "Show us" order
```

## How to run — wired app + agent server (Sepolia testnet)

**Tested Dec 5, 2026 — full loop works in simulation mode. Real Sepolia txs need the deploys in `docs/TESTNET_DEPLOY.md`.**

```bash
# 1. Install
npm run install:all

# 2. Agent server (port 3001, MODE=simulation by default)
cd apps/agent && npm run dev
# -> Agent CFO server on http://localhost:3001 — MODE=simulation — Base Sepolia 84532

# 3. Web dashboard (port 3000, in a second terminal)
cd apps/web && npm run dev
# -> http://localhost:3000

# 4. Run the full demo loop from the terminal
node scripts/run-demo.mjs
```

Tested run, Dec 5 (Saturday — weekend cap applied):
- `/api/health` → mode simulation, chain 84532, test USDC `0x036C…CF7e`
- `/api/position` → NAV $134.08 live from mainnet, LTV 40% weekday / 30% weekend
- `POST /api/brief` → 402 first ($5 test USDC, `eip155:84532`), then paid → split $2.50 reserve / $1.50 repay / $1.00 buy
- `POST /api/borrow` $60 (weekend) → debt $60, cash $60
- `POST /api/spend` $12 compute → cash $48, reserve untouched
- `POST /api/earn` $10 → $5 reserve / $3 repay / $2 buy
- `POST /api/simulate-drop` -15% → LTV 33.03%, HF 2.12
- `POST /api/friday-derisk` → repaid $5.23, LTV exactly 30%, HF 2.33, weekend borrowing paused

**x402 is v2, not v1 (verified Dec 5 against the live facilitator):** `GET https://x402.org/facilitator/supported` advertises only x402Version 2 for `eip155:84532` — v1 returns `"No facilitator registered for scheme: exact and network: eip155:84532"`. `apps/agent/src/x402.ts` implements v2 verify + settle, fail-closed. A real EIP-3009 signature from a throwaway $0-balance wallet was accepted as valid by the facilitator and failed only on `invalid_exact_evm_insufficient_balance` — i.e. with $5 of Circle test USDC, this exact flow settles. `scripts/pay-brief.mjs` is the real payer client.

**Type-check clean:** `npx tsc --noEmit` in `apps/agent` = 0 errors (Dec 5, after fixing viem 2.58 generic inference with call-site casts + `allowImportingTsExtensions` in tsconfig).

**Deploy:** `script/Deploy.s.sol` deploys MirroredNavFeed + TestLendingHub + AgentCFOPolicy in one `forge script` run. See `docs/TESTNET_DEPLOY.md`.
- `MODE=simulation` (default): no contracts needed. Tx hashes start `sim-`. Use for local UI/logic testing only — **do NOT use sim txs in the Loom.**
- `MODE=testnet`: set `T_NVDAC_ADDRESS`, `TEST_LENDING_HUB_ADDRESS`, `MIRRORED_NAV_FEED_ADDRESS`, `AGENT_PRIVATE_KEY` in `.env`. Borrow/repay then send real Sepolia txs. See `docs/TESTNET_DEPLOY.md`.

**Weekend rule (important — Dec 5 and Dec 12 are both Saturdays):** borrowing is allowed on weekends, but capped at 30% LTV, not 40%, because the 24/5 Chainlink feed is frozen. The server enforces this — try to borrow $80 on a Saturday and it will tell you to borrow $60 instead.

## Quickstart — Dec 5 (testnet)

```bash
cp .env.example .env   # Base Sepolia RPC, fresh test wallet only
# 0. Faucets: ETH from faucets.chain.link/base-sepolia, USDC from faucet.circle.com
# 1. Deploy tNVDAc via B20 factory — see docs/TESTNET_DEPLOY.md step 1
# 2. Deploy MirroredNavFeed + run scripts/mirror-nav-keeper.ts
# 3. Deploy TestLendingHub, fund with 100 test USDC
# 4. Deploy AgentCFOPolicy
# 5. x402 brief on eip155:84532, one $5 test payment
# 6. Full demo: $200 tNVDAc -> $80 borrow -> $12 spend -> $10 revenue split -> -15% drop -> Friday freeze
# 7. Loom + X post + form by Dec 12, 11:59 PM UTC
```

## Demo numbers

Weekday: $200 tNVDAc collateral, $80 USDC debt = 40% LTV, Health Factor 1.75 ($200 × 0.70 / $80).
Weekend (Sat/Sun, feed frozen): $200 collateral, $60 debt = 30% LTV, HF 2.33.
After -15%: $170 collateral, LTV 47.1% weekday / 35.3% weekend.
$10 revenue → $5.00 reserve, $3.00 repay, $2.00 buy tNVDAc.

## Compliance — state this in the demo

- Eligible jurisdictions only, no US trading. Regulation S, non-US persons.
- Tool, not financial advice. User approves the mandate; agent executes inside it.
- Show borrow cost, liquidation risk, and weekend freeze on the same screen as borrow.
- No voting rights / endorsement claims from Nvidia, Coinbase, or Base.
- Testnet submissions are not judged less favourably per the rules — use testnet first, then a tiny real run.

## What to cut if you're behind

Cut: Morpho support, multi-stock, onchain Policy contract.
Never cut: repay path, risk screen, weekend handling. That's the product.
