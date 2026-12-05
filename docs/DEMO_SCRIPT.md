# Agent CFO — Loom demo script (3 minutes)
# Record in this exact order. Base's "Show us" for this idea:
# "an agent managing a financed position, repaying from revenue, and
#  reacting to a collateral drop within its permissions."

## LIVE NUMBERS — Dec 5, 2026 (Sepolia, verified onchain)
- Collateral: 1.5 tNVDAc = $201.12 (approve 0xa687b0…5d95, supply 0xcf0b02…f175)
- NAV feed: MirroredNavFeed 0x36b0…180B, price $134.07948788 (keeper tx 0x397d25…53a1ae)
- Hub: 0xc298…76Bb, funded 20 test USDC. Borrow $18 now (LTV 8.95%, HF 7.82) — the $60 / 30% weekend-cap version runs once the hub is topped up to 100 USDC via further faucet claims.
- $5 brief split: $2.50 reserve / $1.50 repay / $1.00 buy tNVDAc. Debt $18 -> $16.50.
- -15% drop: collateral $201.12 -> $170.95, LTV 8.95% -> 10.53%, HF 7.82 -> 6.65.

## 0:00-0:30 — Earn (real payment)
- Show the research API. Customer pays $5 USDC via x402.
- Show the payment landing in the ledger. Say: "real payment, not paper trading."

## 0:30-1:00 — Borrow
- Dashboard: $201.12 tNVDAc deposited in the TestLendingHub (Aave V4 Equities Hub mirror).
- Borrow $18 USDC. Show: LTV 8.95%, Health Factor 7.82, Borrow APY 4% (demo hub rate).
- Say the limits out loud: "Agent max is 40% weekday / 30% weekend. Hub max is 70%. We stay well under. The $60 version at the 30% weekend cap runs once the hub is topped up to 100 USDC."

## 1:00-1:30 — Spend
- Agent pays a $12 compute bill from borrowed USDC.
- Show operating reserve ($25) untouched. "Reserve floor is $20. The agent cannot invest it."

## 1:30-2:15 — Repay from revenue
- Next $10 revenue arrives.
- Auto-split on screen: $5.00 reserve, $3.00 repay debt, $2.00 buy NVDAc.
- Debt falls $80 -> $77, LTV falls. Show the tx hashes.

## 2:15-3:00 — The drop + the weekend (the differentiator)
- Simulate NVDAc -15%: collateral $200 -> $170, LTV 40% -> 47%, HF 1.75 -> 1.49.
- Agent: warning, stops discretionary spend, auto-repays from revenue.
- Switch to Friday mode: Chainlink NAV frozen (24/5, Sun 20:00 ET -> Fri 20:00 ET),
  shadow DEX price shown, drift flagged. Agent de-risks to 30% LTV and pauses
  new borrowing until Monday. Show the policy log entry explaining why.

## End card (5 seconds)
- "Agent CFO — Track 2, Base Stocks Maxxing. Built on Base, Aave V4, x402, Chainlink NAV."
- X post must tag @buildonbase + link the form. Submit by Dec 12, 11:59 PM UTC.
