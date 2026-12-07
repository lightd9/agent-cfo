# Testnet treasury custody and operator mandate

`AgentTreasuryVault` is the custody boundary for the Base Sepolia test treasury.
The deployed owner must be a separate address from the automated operator.
The vault owns the lending position, USDC, and purchased stock. A compromised
operator can call only `supply`, `repay`, `borrow`, and `buyStock`; it cannot
withdraw collateral, transfer tokens, grant token approvals, change adapters,
change mandate limits, or execute arbitrary calls. Each approval to a fixed
adapter is bounded to one action and cleared after success.

The legacy `AgentCFOPolicy` contract provides metadata and advisory checks.
It never constrained an externally owned wallet. Its presence alone must never
be reported as an enforced mandate. Existing deployments do not gain the new
behavior by changing local source files.

## Provisioning a new test treasury

1. Deploy the hardened feed, test lending hub, and test stock desk on Base
   Sepolia. The vault constructor verifies the hub and desk share the stock,
   USDC, and feed. Their addresses are immutable.
2. Deploy `AgentTreasuryVault(operator, hub, desk)` from the owner's signer.
   Deployment fails outside chain ID 84532, or if owner and operator coincide.
3. Transfer collateral and at least the desired USDC operating reserve into
   the vault. Supply/borrow transactions are signed by the operator, but target
   the vault. Read the hub position at the vault address.
4. The owner calls `setStockBudget(amountAtomic)` to authorize a finite total
   stock allowance. Direct x402 transfers can arrive at the vault; they do not
   automatically expand this allowance. Stock buying decrements it.
5. Configure the backend with the vault address and verify the owner/operator,
   chain, assets, and adapter addresses before enabling mutations. Keep an
   existing EOA deployment visibly marked as lacking onchain enforcement.

The owner may use `setMandate(maxLtvBps, maxDebtAtomic, reserveFloorAtomic,
maxStockOrderAtomic, dailyStockCapAtomic)` to tighten the limits. Contract
ceilings remain 40% projected LTV, $500 aggregate debt including accrued
interest, and $20 of stock purchases per UTC day. The default per-order stock
limit is $12. The minimum reserve floor is $20; the owner can raise it to
protect a larger earmarked operating reserve. `setOperator(0)` revokes the
operator. `setBorrowPaused(true)` persists an owner pause.

## Enforcement details

- Credit checks use the actual vault position, current NAV, multiplier and
  interest. Exact cross multiplication rejects fractional basis point excess.
  NAV source timestamps must be positive, not in the future, and at most 24
  hours old for a vault borrow. The underlying test hub retains its separate
  80-hour maximum age for collateral operations. Repayment needs no NAV.
- The de-risk credit pause begins Friday 18:00 UTC and lasts until Sunday
  20:00 Eastern. The actual NAV freeze is Friday 20:00 Eastern to Sunday
  20:00 Eastern. The TypeScript helpers use `America/New_York`; the contract
  encodes US DST rules since 2007 for 2007–2099 and fails closed outside that
  range. Review the library if US DST rules change. The contract does not
  autonomously submit repayment transactions; the running backend keeper
  must do that.
- `buyStock(amountAtomic, minStockOutAtomic, deadlineSeconds)` buys only into
  the vault. Both the vault and desk enforce a positive minimum output and an
  unexpired deadline. The desk computes output using its current NAV and B20
  multiplier; adverse quote changes revert the entire purchase and budget
  debit. The caller chooses the minimum and must use a meaningful reviewed
  quote. The desk's old `buy(amount, recipient)` is retained solely as an
  explicit manual desk-owner compatibility path. Automated calls use
  `buyWithLimits`; they must never retry through `buy` after a failure.
- Stock buying cannot exceed the owner's remaining allowance, per-order cap,
  daily cap, or USDC available above the protected reserve floor. Borrowing
  and direct transfers do not replenish the allowance. This is a bounded
  owner authorization, **not cryptographic proof of x402 revenue or of the
  offchain 50/30/20 split**. Keep offchain allocation checks and raise the
  reserve floor as needed to protect reserve amounts above $20.
- Repayment may use reserves to reduce debt. Only the owner can withdraw
  assets for operating expenses or custody recovery. The operator has no
  general vendor-payment capability in this vault; its personal wallet is
  separate from the vault and must not be presented as owning vault funds.

Owner authority is deliberately stronger: the owner can withdraw idle tokens
and withdraw hub collateral subject to hub solvency. Operator compromise is
the threat addressed by this vault; owner-key compromise and malicious owner
deployment of lookalike adapters are outside that boundary. These test
contracts are not a production Aave or DEX integration.

## Local verification

`test/mandate-contracts.cjs` exercises custody, blocked bypasses, owner-only
changes, projected credit and interest limits, calendar pauses, source
freshness, stock allowance/reserve/daily caps, quote changes and deadlines.
It also compares the Solidity schedule against IANA Eastern timezone results
around DST boundaries, including leap years. `test/risk-schedule.test.ts`
tests the pure backend helpers at exact opening/closing seconds.
