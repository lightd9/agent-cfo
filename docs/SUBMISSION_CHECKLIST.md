# Agent CFO · submission checklist

This records the completed hosted **reviewed-reference demo** separately from the full delivery plan. The configured machine buyer has already used its one-purchase budget. Recording/retries must recover the existing order, never sign another purchase. [Current proof](../deployments/hosted-reference-purchase-2026-12-07.json), [memo](research/hosted-monitoring-memo-2026-12-07.md), [delivery evidence](DELIVERY_EVIDENCE.md).

## Product and payment

- [x] Source-checked reference Markdown/JSON: five comparable facts, twelve retained hashed primary sources, bull/bear cases, risks, three monitoring conditions and separate NVDAc telemetry.
- [x] Exact revision `nvda-reference-2026-12-07`, hash `df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68`, evidence checked `2026-12-07T12:36:44.872Z`; furnished unaudited quarter ended 2026-10-25. `reference-reviewed` / `dated-fixed-snapshot`, no runtime model call or invented fresh date.
- [x] Server-only writer, deterministic validation, immutable artifacts, signed nonce/order commitment, canonical identity, private entitlement and protected pending allocation implemented.
- [x] Reference exception requires explicit seller/buyer opt-in and only the pinned snapshot. 17 research/sample cases, 15 buyer cases, both typechecks and isolated signed-purchase/replay/restart/legacy integration passed at that checkpoint.
- [x] Hosted seller durably published that snapshot; real public facilitator settled its committed order for 5 Circle test USDC. [Circle payment](https://sepolia.basescan.org/tx/0xfe21e0c6a8dc65e736927fe7e724ffbab44a9d6390aad7f3fa38e60ed86e3da1), original signature and Transfer/AuthorizationUsed verified.
- [x] Distinct configured buyer saved report/private receipt and produced a useful cited monitoring memo from the exact hash. Funding transfer independently checked; no demand, independent discovery, LLM-memo or trading claim.
- [x] Original saved signed-request replay after hosted restore returned the same report/payment/private entitlement with revision 73 unchanged, no re-signing, charge or revenue increment. Missing/wrong retrieval capabilities rejected.
- [x] Earlier controlled regressions cover swapped artifacts/orders, equivalent encodings/concurrent retry, expiry/uncertainty, old revisions, legacy replay/retrieval and post-sale treasury-read outage. Historical passes remain tied to their tested source; they are not reruns against every later edit.
- [x] [Real deployed LTV guard](../deployments/hosted-ltv-check-2026-12-07.json): read-only allowed 1-USDC control, rejected 60-USDC borrow; no transaction. Unsupported research/portfolio scope is separate from 40% debt/collateral LTV.
- [ ] **Full-plan model gate:** permitted application model generates a validated revision with latency, usage and cost evidence. Credited provider returns `403 client_not_allowed`; zero-priced Reflection requires card/account verification (`403 customer_verification_required`). User forbids payment. Reference purchase does not complete this gate.

## Seller treasury

- [x] Sale baseline captured; exactly one current sale and +5 revenue / +2.50 reserve earmark verified separately from two historical template purchases.
- [x] Bounded worker completed [1.50 repayment](https://sepolia.basescan.org/tx/0x13015a9b54bb66021da9b4bdacc72231871eaa0ce508b9954b9891f32482b960), [1 stock purchase](https://sepolia.basescan.org/tx/0x660cc7408c6404f0c433cc2c1701b966907b0bbb500b75dc413ed522900cb9bb) and [all purchased-stock supply](https://sepolia.basescan.org/tx/0xacccc555f5e8662d9f1e14c4116aa5be767844fc93428b2a56c9baaaee536477). Runtime observation/attestation establishes attribution alongside independently verified events; no manual allocation POST was issued for this demo.
- [x] Dated outcome: total revenue 15, reserve 7.50, vault USDC 37.50, debt 5.500626, collateral 139.995878, no pending execution/allocations or wallet purchased stock. Accounting earmark stays distinct from vault stock floor/budget.
- [x] Worker never initiated new borrowing; owner key stays outside API and operator mutations remain private. Disabled for backup/restore, then resumed at 60 seconds: [21:00 UTC observation](../deployments/hosted-release-observation-2026-12-07.json) enabled/idle, no error/pending execution, revision 73. Show current observed status when recording.

## Release and hosting

- [x] [Vercel web](https://agent-cfo-six.vercel.app/brief) and [Railway HTTPS API](https://agent-cfo-api-production.up.railway.app/api/health) live; public page, evidence files, API-health and sample/provenance HTTP checks passed. API source `794eb269f81749a0889194fcb8e2115edf7536bb`; final frontend source `55938d18c92865080f0db068a9145825f6eb0090`, deployment `dpl_Fxe6jcQGRk7w3aqc1ucFExXLEpuN`.
- [x] One API owns private persistent SQLite/research on a Railway Free 500-MB volume. Local funded API stays stopped; no owner/buyer key/browser-visible operator token. No paid hosting/card selected; finite allowance/cold starts disclosed.
- [x] Initial verified hosted migration preserved both legacy records. Post-sale hosted restart and a fresh 53,248-byte verified backup restored into a new unused database; full store/context validation and original signed-request recovery passed at rev73. Hash-matched private backup retained off-host.
- [x] Curated clean clone `0f08f4c3bbeab78310c64eb18a91c038f55d57de` passed locked install, release-source check, full build and web smoke. Later RPC capture `c747646e34c3c21a2b00472166928b7481636aa2` has 14 focused tests/typecheck/review and actual Railway clean install/backend build; full checks were not rerun for this delta. [Exact hashes/times](CLEAN_RELEASE_EVIDENCE.md).
- [x] Capture/package final documentation/evidence bytes with complete source and no private artifacts; final capture `4323a9c7e89d574e5395078bb5f7c328c0017608` and published source commit `55938d18c92865080f0db068a9145825f6eb0090` are documented in [clean-release evidence](CLEAN_RELEASE_EVIDENCE.md). Earlier full-build results remain tied to their original capture; the final capture also passed all four clean checks.
- [x] Actual hosted sample, synced treasury and reader/receipt recovery forms visually inspected near 500px width; dated report/five facts/citations readable and wallet controls disabled as intended.
- [x] Existing paid-browser reader recovery with the private capability verified in real Chromium on 8 December: same report/hash after tab closure and repeat authorized retrieval, zero API mutation requests. [Evidence](../deployments/hosted-browser-recovery-2026-12-08.json). This covers the deployed reader; local import changes and real wallet signing remain separate.
- [ ] Second-person quickstart/source access verified. Source is currently in **private** `lightd9/agent-cfo`, branch `codex/product-delivery-2026-12-07`, [draft PR #1](https://github.com/lightd9/agent-cfo/pull/1); public visibility has not been authorized.
- [ ] Real browser-wallet signing verified before enabling browser checkout. Until then the public purchase button stays disabled; machine purchase/recovery is primary.

Selected hosting guides: [Railway](HOSTING_RAILWAY.md), [Vercel](HOSTING_VERCEL.md). Render is an optional paid alternative and was not selected. Hosting instructions are distinct from the actual proof above.

## Recording and submission

- [ ] Record [the screen-by-screen Supademo take](SUPADEMO_RECORDING_MAP.md), with [the three-minute script](DEMO_SCRIPT.md): existing buyer task/terms/payment → actual report/citations → consumed hash/memo → automated receipts → recover SAME order. No additional purchase for the recording.
- [ ] Display original provenance/dates, testnet boundary and current observed worker/position values; label cuts, earlier footage and restored-state evidence accurately.
- [ ] Inspect/hide private receipts/capabilities, signed requests, env files, databases, keys and operator controls before recording.
- [x] Official [Quest](https://www.base.org/stocksmaxxing) and [rules](https://www.base.org/stocksmaxxing/rules) rechecked at 21:02 UTC on 7 December: deadline **12 December 2026, 23:59 UTC** (13 December, 00:59 Africa/Lagos); Agentic Stock Finance covers agent research/earning/trading; public X video tagging `@buildonbase` plus official form required. Testnet is not judged less favorably; no purchase/payment required. Automated submissions are void, so the user must submit.
- [ ] User attests individual eligibility, including age 18+ and applicable restrictions. No eligibility attestation or rules acceptance was performed by this work.
- [ ] Obtain explicit instruction before repository visibility change, video publication or form submission. No submission/post has been sent through this work.
- [ ] Final claims review: no fabricated customers, willingness-to-pay, profits, autonomous trading, compute-vendor payments, fresh model generation, issuer/Base endorsement or production securities/lending claims.

Older [independent legacy](../deployments/independent-purchase-2026-12-07.json) and [owner-funded legacy](../deployments/live-purchase-2026-12-07.json) proofs retain their own template-product identity. [VALIDATION_STATUS.md](VALIDATION_STATUS.md) current section supersedes its historical entries. The full goal remains open while the model and remaining release/presentation gates are unmet.
