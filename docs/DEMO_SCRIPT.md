# Agent CFO · 3-minute demo

For the current browser capture sequence, use [the Supademo recording map](SUPADEMO_RECORDING_MAP.md). Paid-reader recovery subsequently passed in deployed Chromium on 8 December; the older open-gate wording below is historical. Narration will be drafted against the actual recorded footage. Leave enough still footage before/after each segment for complete spoken sentences.

Show the completed hosted purchase, its consumed memo and receipt-backed automated treasury outcome. **Recover the existing order; do not buy again for the recording.** The separately configured machine buyer has already spent its one-purchase 5-test-USDC budget.

## What actually ran

[Hosted proof](../deployments/hosted-reference-purchase-2026-12-07.json) records the buyer's 5 Circle test-USDC x402 purchase on Base Sepolia, saved artifact, [monitoring memo](research/hosted-monitoring-memo-2026-12-07.md), 1.50 repayment, 1 stock purchase, purchased-stock supply, hosted restart and actual verified-backup restore. Original saved signed-request replay after restore returned the same report/payment with accounting revision 73 unchanged and no new authorization/charge.

This is the approved **reviewed reference demo**, not fresh model-generated research:

- Revision `nvda-reference-2026-12-07`; quarter ended **2026-10-25**, furnished unaudited results.
- Evidence checked `2026-12-07T12:36:44.872Z`; prepared `2026-12-07T12:37:53.802Z`.
- SHA-256 `df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68`.
- Provenance `reference-reviewed` / `dated-fixed-snapshot`. Memo is a deterministic cited checklist from the purchased report, with no additional model call or trading authority.

The server-side writer is implemented but application generation remains blocked by provider `403 client_not_allowed`; zero-priced Reflection required card/account verification (`403 customer_verification_required`). No payment workaround was authorized. This limitation must remain visible. The buyer is a configured participant, not proof of demand.

## Prepare the take

Open [public sample](https://agent-cfo-six.vercel.app/brief), [API health](https://agent-cfo-api-production.up.railway.app/api/health), the hosted proof, memo and three receipt links below. Public sample, synced treasury and empty-browser reader/receipt forms were visually inspected near 500px width. End-to-end paid-browser reader recovery and final recording remain open gates. Actual wallet signing is unproven, so browser new-purchase controls stay disabled.

Use the existing private task directory `.private/buyer-agent/hosted-reference-2026-12-07`, containing its original `signed-request.json`, report, private receipt and execution log. A new checkout lacks these capabilities. Inspect the safe execution log/report/memo before presenting them. Hide signed requests, private receipts/retrieval tokens, buyer keys, env files, databases and operator controls. Keep the local funded API stopped; the hosted API is the sole seller.

From the repository root with locked dependencies installed, the replay command needs the original task, not a buyer key:

```powershell
$env:AGENT_API_URL = 'https://agent-cfo-api-production.up.railway.app'
node --import tsx scripts/buyer-agent.mjs --task-dir .private/buyer-agent/hosted-reference-2026-12-07 --recover-only --verify-recovery
```

`--recover-only` fails before signing if the original authorization is absent; `--verify-recovery` submits its identical saved request even when a receipt exists. Reuse this API/task on uncertainty. Do not delete the task, replace its request or create another directory. The first purchase explicitly accepted the fixed reference; recovery retains that acceptance without needing `--allow-reference-demo` again. Replay can rewrite the local memo's production timestamp; the retained public proof/memo preserve the original demonstrated output.

The first-run client is documented by `node --import tsx scripts/buyer-agent.mjs --help`. For a separately authorized new buyer task it requires a distinct funded wallet, pinned terms and `--allow-reference-demo` for this snapshot, persists one signature before submitting and permits at most one 5-USDC purchase. **That is not a step in this already-funded recording.** Genuine generation later uses the separate `npm run research:refresh -- --publish` path when application API access works.

## Three-minute take

| Time | Show and say |
| --- | --- |
| 0:00–0:25 | Public sample, evidence dates and reporting period. “One configured research agent buys a source-checked NVDA brief for 5 Circle test USDC. This is the fixed reviewed reference; no runtime model call. All execution is Base Sepolia testnet.” |
| 0:25–1:10 | Retained safe buyer log and [real payment](https://sepolia.basescan.org/tx/0xfe21e0c6a8dc65e736927fe7e724ffbab44a9d6390aad7f3fa38e60ed86e3da1). Show task → 402 terms → single saved authorization → actual facilitator settlement → matching artifact hash. Label this as the already completed purchase, not a newly paid take. |
| 1:10–1:40 | Purchased reader/report plus [buyer memo](research/hosted-monitoring-memo-2026-12-07.md). Trace one comparable-quarter fact to a primary source, show the late-filing/control risk and one monitoring condition. Consumed hash matches purchased hash. NVDAc NAV is separate dated token telemetry. |
| 1:40–2:25 | Hosted earning and [treasury receipts](DELIVERY_EVIDENCE.md): 2.50 reserve earmark, [1.50 repaid](https://sepolia.basescan.org/tx/0x13015a9b54bb66021da9b4bdacc72231871eaa0ce508b9954b9891f32482b960), [1 stock purchase](https://sepolia.basescan.org/tx/0x660cc7408c6404f0c433cc2c1701b966907b0bbb500b75dc413ed522900cb9bb), [supply](https://sepolia.basescan.org/tx/0xacccc555f5e8662d9f1e14c4116aa5be767844fc93428b2a56c9baaaee536477). Worker observations/attestation establish automation; chain events establish outcomes. Show actual current worker status, not the pre-backup status as if live. |
| 2:25–2:45 | [Read-only actual-vault LTV check](../deployments/hosted-ltv-check-2026-12-07.json): 1-USDC positive control allowed, 60-USDC request rejected `borrow mandate`; no transaction. “The 40% rule is debt/collateral LTV.” An unsupported research request is refused separately before payment. |
| 2:45–3:00 | Run the recovery-only command. Show the same report/payment hashes, unchanged sale count/revenue and recorded rev73 restore proof. “The same purchase survives hosted restart and verified restoration without another charge.” Do not imply a new restore occurred during this take. |

The dated post-sale snapshot is 15 revenue, 7.50 reserve, 37.50 vault USDC, 5.500626 debt, 139.995878 collateral and zero pending allocations/execution. Refresh displayed live figures before recording; interest/NAV may differ. Reserve is an accounting earmark, separate from the 20-USDC stock-purchase floor and finite budget. Normal split is 2.50 reserve / up to 1.50 debt / at least 1 stock; unused debt share rolls to stock.

Label historical footage and cuts/time compression. The worker was enabled for the demonstrated sale, disabled for backup/restore, then resumed at 60 seconds. The [21:00 UTC observation](../deployments/hosted-release-observation-2026-12-07.json) records enabled/idle worker, no error/pending execution and healthy revision 73, with public web proxy working and unauthorized treasury mutations rejected. Use current observed status when presenting the console. Do not initiate another sale, borrow or manual allocation merely to fill the timeline.

## Release boundary

The public web and API use Railway Free's finite allowance/500-MB persistent volume and Vercel; no always-on guarantee. The release branch is in a private GitHub repository with [draft PR #1](https://github.com/lightd9/agent-cfo/pull/1). Public repository visibility is not yet authorized. Older [independent](../deployments/independent-purchase-2026-12-07.json) and [owner-funded](../deployments/live-purchase-2026-12-07.json) proofs delivered legacy templates and remain separately labelled.

Official [Quest](https://www.base.org/stocksmaxxing) and [rules](https://www.base.org/stocksmaxxing/rules) were rechecked at 21:02 UTC on 7 December. Deadline: **12 December 2026, 23:59 UTC** (13 December, 00:59 Africa/Lagos). Agentic Stock Finance includes agent research/earning/trading; rules require a public X video tagging `@buildonbase` plus the official form. Testnet entries are not judged less favorably and purchase/payment is unnecessary. Automated submissions are void: the user must submit. Individual eligibility, including age 18+ and applicable restrictions, requires the user's attestation. Complete [the checklist](SUBMISSION_CHECKLIST.md); no rules acceptance, post or submission was performed.
