# Agent CFO · 3-minute demo

## Current research-product recording script

**Recording is blocked today:** the configured model provider refuses application requests, so no generated research revision, new live research purchase or autonomous allocation proof exists. Do not record the historical template flow as this completed product. Browser purchase controls are paused; the machine buyer is the primary flow.

| Time | Show and say |
| --- | --- |
| 0:00–0:25 | Open `/brief`: a developer's configured research agent buys one NVIDIA report. Show the actual checked sample, five facts, source dates and financial-reporting limitations. Explain that Base Sepolia USDC/stock are test assets; NVDAc NAV is separate token telemetry. |
| 0:25–1:10 | Run the one-purchase buyer task below. Show artifact/order hash and 5-USDC terms, then the confirmed settlement transaction. The configured participant has a separate funded wallet; this is a payment demonstration, not evidence of commercial demand. |
| 1:10–1:40 | Open the purchased report and private downstream monitoring memo. Follow a citation, compare a bear argument and an observable condition, and show the consumed artifact hash matching the purchase. Keep the recovery token and signed authorization offscreen. |
| 1:40–2:25 | Show the reserve earmark and pending allocations. With bounded seller autonomy deliberately enabled, show its actual action and confirmed repayment/purchase/supply receipts. Explain unused debt allocation rolls into stock. If an action waits, show its real blocker rather than implying execution. |
| 2:25–2:45 | Request an unsupported stock/portfolio action and show refusal before payment, or show the genuine debt/collateral LTV guard. The 40% cap is LTV, not concentration. |
| 2:45–3:00 | Recover the same buyer task after restart without a new authorization. Show identical artifact hash and unchanged sale/accounting totals, then close on the research → machine memo → treasury outcome. |

Before recording, complete the live gates in SUBMISSION_CHECKLIST.md and refresh baseline wallet/debt/reserve/pending values. Publish a real validated revision deliberately with `npm run research:refresh`; a reference-reviewed sample cannot be offered for sale. Record generation latency and provider token/cost evidence without inventing unavailable pricing.

```powershell
# Buyer key is in a local private buyer file, never in the recording or seller env.
$env:AGENT_API_URL = 'https://YOUR-API.onrender.com'
$env:X402_PAY_TO_ADDRESS = '0xCE7400035d7be9F4b777054C2004B050d97bc55b'
npm run buyer:agent -- --buyer-file .private/buyer.json --task-dir .private/buyer-agent/nvda-demo
# After the real purchase and seller restart, replay this SAME task directory.
npm run buyer:agent -- --task-dir .private/buyer-agent/nvda-demo --recover-only --verify-recovery
```

The task writes `purchased-report.json`, `private-receipt.json` and `monitoring-memo.md` inside the private task directory; do not display raw private outboxes. Enabling autonomy is a deliberate seller configuration change, not a new borrowing permission. Keep the owner key outside the API. See HOSTING.md for persistent hosting and restoration.

Current official rules and Quest page were fetched successfully on 7 December 2026. The Quest page gives submission by **12 December 2026, 23:59 UTC** (13 December, 00:59 Africa/Lagos): a public X video tagging `@buildonbase`, followed by the official submission form for Agentic Stock Finance. Recheck before publishing. [Official rules](https://www.base.org/stocksmaxxing/rules), [Quest page](https://www.base.org/stocksmaxxing). No post or submission has been sent.

## Superseded historical treasury demonstration

The following preserves the prior script and deployment context. Its browser purchase instructions are superseded by the machine-first script above. Its confirmed chain receipts concern the legacy template, not the newly sourced research product.

Use Base Sepolia and verify API version 2, `mode=testnet`, a verified custody mandate, the vault payment recipient, and an onchain `/api/position`. The current custody manifest is `deployments/sepolia-vault-2026-12-07T01-01-12-423Z.json`; independent live payment/allocation/supply and restart/backup proof is `deployments/independent-purchase-2026-12-07.json`. Refresh every position number before recording. Do not use a simulation transaction hash or historical wallet balance as proof. The proven payment used the CLI; a real browser-wallet prompt still needs its own demonstration.

## 0:00–0:25 · Product and network boundary

“Agent CFO earns from research, keeps a reserve earmark, and allocates surplus under a fixed mandate. Mainnet NVDAc/NAV is read-only reference data. Execution uses B20 test tokens, Circle test USDC, and our own lending contracts on Base Sepolia.”

Point out the testnet notice and the actual health/sync status.

## 0:25–1:00 · Sell the research brief

1. Request the $5 brief; show the x402 payment-required response.
2. Choose “Pay $5 test USDC with wallet” in the dashboard. Use a separate funded buyer wallet, switch to Base Sepolia, and review the authorization in the wallet. The private key stays in the wallet. The repository payer script remains an API-client alternative.
3. Show the returned brief and its x402 settlement hash. Refresh the dashboard and open the settlement transaction.
4. Explain the $5 policy earmark: $2.50 reserve / $1.50 debt / $1.00 tNVDAc allocation. These are pending allocations until their own execution succeeds; the reserve is an app-level earmark, not escrow.

## 1:00–1:35 · Execute the debt allocation

Choose “Execute eligible allocations.” If debt, wallet balance, reserve earmark, and pay-to wallet all pass reconciliation, the server repays up to the pending debt allocation on TestLendingHub and shows the confirmed transaction. Show the refreshed onchain debt afterward.

If the hub has no debt, the debt allocation rolls into the stock allocation. If a prerequisite fails, show the pending state and its reason; do not imply that funds moved.

## 1:35–2:05 · Show treasury acquisition or its honest pending state

If TestStockDesk is deployed and has explicit tNVDAc inventory, show the confirmed USDC-for-tNVDAc receipt and updated B20 balance using `balanceOfUI`. If the desk or inventory is not configured, show the stock allocation as pending and state that this purchase route still needs setup. Never describe an earmark or token mint as a completed purchase.

## 2:05–2:35 · Credit and mandate

Show collateral, debt, wallet USDC, LTV, health factor, and borrow preview together. A confirmed historical borrow can be opened in BaseScan. New borrowing is paused when the 24/5 mirrored NAV is frozen; explain that this is a deliberate oracle-risk guard. The TestLendingHub is our Sepolia test mirror, not Aave.

## 2:35–3:00 · Risk and close

Toggle the illustrative 40% LTV stress case, explain that it is hypothetical and moves no funds, then show the live-position stress case. Close with: “Agent CFO: an earnings-led agent treasury with policy-limited stock-backed credit, built and executed on Base Sepolia.”

## Submission reminder

The public X video must tag `@buildonbase`; submit the official form with the X post URL and Track 2. Keep disclosures visible: test assets are not securities, the lending hub is project-built, mainnet data is read-only, and there is no implied issuer or Base endorsement. See [the official rules](https://www.base.org/stocksmaxxing/rules).

## Recovery proof (optional extended demo)

Show a saved request from the payer outbox and recover the brief with recover-brief.mjs. The same receipt must leave revenue and allocation totals unchanged. Do not show or publish the signed request contents.

Current deployment evidence: see the custody manifest above, its `.validation.json`, the independent purchase proof and `docs/VALIDATION_STATUS.md`. The current API uses port 3001; the default UI uses port 3000. Verify API version and treasury identity before recording. Independent settlement, repayment, stock acquisition, purchased-stock supply and recovery are confirmed. The earlier owner-funded purchase remains separately labeled; the combined recorded sales total includes both purchases.
