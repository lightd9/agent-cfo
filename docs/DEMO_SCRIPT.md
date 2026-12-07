# Agent CFO · 3-minute demo

The primary demonstration is a configured machine buyer purchasing one source-checked NVDA Research Brief for **5 Circle test USDC on Base Sepolia**, consuming that exact artifact into a monitoring memo, then showing the seller's deterministic treasury outcome. The buyer is a test participant; its payment does not establish commercial demand.

## Current recording boundary

The selected path is an explicitly opted-in **reviewed reference demo**. It uses the unchanged report checked on 7 December 2026, not a fresh model-generated report:

- Revision: `nvda-reference-2026-12-07`; quarter ended **2026-10-25**, from furnished unaudited results.
- Evidence checked: `2026-12-07T12:36:44.872Z`; prepared: `2026-12-07T12:37:53.802Z`.
- Artifact SHA-256: `df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68`.
- Provenance: `reference-reviewed`, `dated-fixed-snapshot`. **No runtime model call or current disclosure refresh is claimed.**

The server-side model writer exists, but the configured provider rejects application calls with `403 client_not_allowed`. Real grounded model generation, latency/usage and cost evidence remain an open delivery-plan gate. The explicit testnet reference path permits demonstrating the payment/product loop without describing it as generated research.

The [Vercel frontend](https://agent-cfo-six.vercel.app/brief) is deployed. At 19:42 UTC on 7 December, the [Railway API](https://agent-cfo-api-production.up.railway.app/api/health) was verified healthy at accounting revision 41, historical revenue 10 and reserve 5, with autonomy disabled and no pending execution. The original independent legacy request recovered unchanged persisted purchase fields and private capability without a charge or revision change. These are hosted activation and legacy-recovery checks, not a new funded research purchase, worker execution, post-purchase restart or hosted-backup restoration. Those live gates must be recorded in [DELIVERY_EVIDENCE.md](DELIVERY_EVIDENCE.md) before narrating them as completed. Browser new-purchase controls remain paused; real browser-wallet authorization is unproven.

## Prepare the recording

1. Use [HOSTING_RAILWAY.md](HOSTING_RAILWAY.md) for the verified store transfer/activation. Keep exactly one seller API against the vault; a stale local copy must remain stopped after hosted cutover. Confirm API v2, `mode=testnet`, chain 84532, the enforced mandate, healthy SQLite and no unresolved treasury execution. Record current revenue, reserve, debt, pending allocation and wallet/collateral baselines. Historical totals are not a new research sale.
2. In the selected seller's server-only configuration, explicitly set `RESEARCH_ALLOW_REFERENCE_DEMO=true` in **testnet**. From its authenticated runtime terminal, using its persistent `RESEARCH_PUBLICATION_DIR`, deliberately publish the pinned reference:

   ```sh
   node --import tsx scripts/publish-reference-demo.mjs --publish
   ```

   This command verifies the retained evidence and publishes the original bytes/dates; it does not call a model, load treasury keys or turn the snapshot into fresh research. Check the offer discloses `reviewed-reference-demo`, the exact hash and fixed-snapshot label. An unavailable/unpublished artifact must not invite payment. Once application model access works, `npm run research:refresh -- --publish` is the separate genuine-generation path.
3. Configure a separate funded buyer locally, distinct from the owner, operator and vault. Use a private buyer JSON file; do not put its key in chat, command arguments, seller environment or the recording. Use one task directory for the entire purchase/recovery demonstration. On first authorization, `--allow-reference-demo` explicitly accepts this dated reference; without it the buyer refuses before signing.
4. Open the public sample, treasury and a terminal showing only the buyer's safe execution log. The report and memo may be displayed after inspection; keep the private receipt, recovery capability, signed outbox, database and operator token offscreen. Complete the gates in [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md) before recording a completed-flow claim.

From the buyer's local environment, with locked dependencies already installed:

```powershell
$env:AGENT_API_URL = 'https://agent-cfo-api-production.up.railway.app'
$env:X402_RESOURCE_URL = 'https://agent-cfo-api-production.up.railway.app/api/brief'
$env:X402_PAY_TO_ADDRESS = '0xCE7400035d7be9F4b777054C2004B050d97bc55b'
node --import tsx scripts/buyer-agent.mjs --buyer-file .private/buyer.json --task-dir .private/buyer-agent/hosted-reference-demo --allow-reference-demo
# Reuse this SAME API and task directory for every retry, including uncertainty.
node --import tsx scripts/buyer-agent.mjs --task-dir .private/buyer-agent/hosted-reference-demo --recover-only --verify-recovery
```

The task saves `signed-request.json` **before submission**, then `purchased-report.json`, `private-receipt.json`, `monitoring-memo.md` and `execution.json` privately. It validates terms, order/nonce commitment, provenance, schema, artifact hash, dates and citations. Its memo is deterministic extraction and a monitoring checklist from the purchased report; it makes no additional model call or trade. Recovery reuses the saved reference acceptance, so it needs neither the opt-in flag nor a new authorization. Do not create a new directory to bypass an unresolved payment.

## The three-minute take

| Time | Show and say |
| --- | --- |
| 0:00–0:25 | Open `/brief` and the actual sample. “A configured research agent buys one dated NVIDIA brief and produces a monitoring memo. This is the precomputed source-checked reference demo; no runtime model generation. Execution uses Circle test USDC and test stock on Base Sepolia.” Show the evidence-check date and reporting period. |
| 0:25–1:10 | Run the one-purchase command. Show the task, 5-USDC/network/recipient checks, fixed-snapshot acceptance, committed artifact hash, saved-request confirmation and real settlement transaction. The public facilitator must actually settle this order; a 402 response or supported-network probe is insufficient. |
| 1:10–1:40 | Open the purchased reader and buyer memo. Trace one comparable-quarter revenue or margin fact to its retained source, show the late-filing/control risk and one observable monitoring condition. Show the consumed hash matching the advertised hash. The separate NVDAc NAV panel is dated token telemetry, not NVIDIA's share price or an earnings source. |
| 1:40–2:25 | Show the new earning and actual reserve/pending split against the captured baseline. With bounded autonomy deliberately enabled through private seller controls, show the worker state, eligible repayment, stock purchase and supply receipts, plus the refreshed position. Normal split: **2.50 reserve / up to 1.50 debt / at least 1 stock**; unused debt share rolls to stock. Reserve is an accounting earmark. If a prerequisite blocks execution, show that exact pending reason and keep the completed-worker gate open. |
| 2:25–2:45 | Show an unsupported request refused before payment (example below). Say “The 40% rule is debt/collateral LTV.” If showing that guard, use the existing controlled test/preview and label its environment; do not submit a live borrow merely for the recording. |
| 2:45–3:00 | After a previously verified hosted restart, run the recovery command against the same task. Show identical artifact/settlement hash and unchanged sale count/revenue. “The same purchased version remains available without another authorization.” A replay without an actual restart proves replay only. |

Safe public refusal example; it must return HTTP 422 and no payment challenge:

```powershell
try {
  Invoke-WebRequest -Method Post -Uri "$env:AGENT_API_URL/api/brief" -ContentType 'application/json' -Body '{"symbol":"AAPL"}'
} catch {
  $_.Exception.Response.StatusCode
}
```

Prepare long-running settlement/worker steps before the timed take if necessary; identify any cuts/time compression. Record an automated action as automated only when the worker performed it. Manual allocation receipts can establish transactions, but cannot substitute for the autonomous-worker gate. Hosted verified-backup restoration is a separate rehearsal and evidence record, not something implied by the last replay.

## Historical evidence and publication

`deployments/independent-purchase-2026-12-07.json` records the earlier separately funded 5-USDC **legacy-template** purchase, 1.50 repayment, 1 stock purchase, purchased-stock supply, replay/restart and verified-backup restore. `deployments/live-purchase-2026-12-07.json` is a separate owner-funded legacy demonstration. They prove those earlier boundaries and receipts, not a sourced-artifact sale, new worker run or hosted recovery. Current custody manifest: `deployments/sepolia-vault-2026-12-07T01-01-12-423Z.json` and its `.validation.json`.

The official-rules check already recorded on 7 December 2026 identified a public X video tagging `@buildonbase`, the official form and Agentic Stock Finance track. The recorded Quest deadline is **12 December 2026, 23:59 UTC** (13 December, 00:59 Africa/Lagos); recheck the [Quest page](https://www.base.org/stocksmaxxing) and [official rules](https://www.base.org/stocksmaxxing/rules) before publication. Keep testnet/project-built-contract disclosures visible. No post or submission is authorized by this script or has been sent through it.
