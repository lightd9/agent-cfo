# Product delivery evidence — 7 December 2026

This is the current record for [PRODUCT_DELIVERY_PLAN.md](PRODUCT_DELIVERY_PLAN.md). The hosted **reviewed-reference demonstration** completed payment, consumption, bounded treasury allocation and restored-purchase recovery. The real runtime model-generation gate remains blocked; the explicitly approved temporary reference path does not satisfy it.

## Hosted demonstration

Public web: [agent-cfo-six.vercel.app](https://agent-cfo-six.vercel.app/brief). API: [agent-cfo-api-production.up.railway.app](https://agent-cfo-api-production.up.railway.app/api/health). Public page/API-health/sample responses passed. Actual browser inspection observed the synced treasury, readable dated sample with five facts/citations, and empty-browser reader/receipt recovery forms at approximately 500px width. No private capability was entered: end-to-end paid-browser reader recovery and final recording remain open. Browser new-purchase controls are disabled; actual wallet signing is unproven.

Current Railway source: `794eb269f81749a0889194fcb8e2115edf7536bb`. Final frontend source: `55938d18c92865080f0db068a9145825f6eb0090`, deployed as Vercel `dpl_Fxe6jcQGRk7w3aqc1ucFExXLEpuN` and aliased at `agent-cfo-six.vercel.app`. One hosted API owns private persistent SQLite/research state on a 500-MB Railway Free volume; the original local funded API is stopped. Only the operator runtime belongs on the API; owner and buyer keys remain outside it. No paid plan, payment method, top-up or paid Render resource was selected. Finite free allowance and sleep/cold-start behavior do not promise continuous uptime.

The authoritative [hosted purchase proof](../deployments/hosted-reference-purchase-2026-12-07.json), verified at `2026-12-07T20:26:46.691Z` and extended with post-sale restoration, records:

| Gate | Recorded result |
| --- | --- |
| Product | Immutable revision `nvda-reference-2026-12-07`: five comparable company facts, twelve retained hashed primary sources, bull/bear arguments, risks and three observable monitoring conditions. [Reference report](research/reference-brief.md). |
| Provenance | `reference-reviewed` / `dated-fixed-snapshot`; evidence checked `2026-12-07T12:36:44.872Z`, prepared `2026-12-07T12:37:53.802Z`; quarter ended 2026-10-25, furnished unaudited results. No runtime model call or new disclosure refresh. |
| Purchased identity | SHA-256 `df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68`; order `bbdb5d5b-4508-4de0-9b0e-ba1dc4b73af4`. Signed nonce/order commitment and saved report matched. |
| Separate buyer | `0x04e69B91D70f359eDd66a32eD3d3809Fa364dE28`, distinct from owner/operator/vault; original 20-test-USDC external funding receipt reverified. Transfer logs establish the boundary, not sender identity as a faucet or tracing of fungible units. Configured participant, no demand claim. |
| Real payment | 5 Circle test USDC through the public x402 facilitator on Base Sepolia; [payment receipt](https://sepolia.basescan.org/tx/0xfe21e0c6a8dc65e736927fe7e724ffbab44a9d6390aad7f3fa38e60ed86e3da1), block 68760283, `2026-12-07T20:05:25Z`. Circle Transfer/AuthorizationUsed and original signature checked; exactly one current sale ledger entry. |
| Actual consumption | Saved report/private receipt plus [cited monitoring memo](research/hosted-monitoring-memo-2026-12-07.md), produced `2026-12-07T20:26:21.943Z`. Memo SHA-256 `3d9644043425777cd6a46ba0506d4ec0d14f0671cb583eae688b0f05933731fb`. Deterministic extraction/checklist from the purchased report; no additional model call or trading. |
| Proceeds | Revenue +5, reserve earmark +2.50; 1.50 debt repayment, 1.00 stock purchase and all 729948 raw purchased stock units supplied. Confirmed receipts below; no allocation pending. |
| Hosted recovery | Process restart, verified 53,248-byte backup, restore into a new unused hosted database, full store/context validation and original signed-request replay. Same report/hash/payment and entitlement; revision 73 before/after replay; no new signature/charge/revenue. Wrong/missing private capabilities rejected. |

## Treasury receipts and worker attribution

| Action | Confirmed outcome | Base Sepolia receipt |
| --- | --- | --- |
| Repayment | 1.50 test USDC, `Repaid` | [0x13015a…](https://sepolia.basescan.org/tx/0x13015a9b54bb66021da9b4bdacc72231871eaa0ce508b9954b9891f32482b960) |
| Stock purchase | 1.00 test USDC for 729948 raw tNVDAc, `Purchased` | [0x660cc7…](https://sepolia.basescan.org/tx/0x660cc7408c6404f0c433cc2c1701b966907b0bbb500b75dc413ed522900cb9bb) |
| Supply | 729948 raw tNVDAc, approximately 0.999998704 test-USDC value, `Supplied` | [0xacccc5…](https://sepolia.basescan.org/tx/0xacccc555f5e8662d9f1e14c4116aa5be767844fc93428b2a56c9baaaee536477) |

The worker was enabled before the sale. Completion observation at `2026-12-07T20:15:58.810Z` recorded last action `supply`, revision 73 and no worker error. The execution record attests that only the configured worker initiated these actions: operator observations were GETs and unsigned diagnostics, with no manual repayment/allocation/supply POST. Chain events prove amounts and outcomes; automated attribution additionally relies on runtime observations and that execution record. The worker was disabled for backup/restore; that later snapshot does not negate the completed automated run.

After restoration, the same API image resumed the 60-second worker. The [21:00 UTC public observation](../deployments/hosted-release-observation-2026-12-07.json) records API/web-proxy/sample HTTP200, unauthenticated treasury mutation HTTP401, healthy WAL/FULL storage, lease held, revision 73, enabled/idle worker, last observation `2026-12-07T21:00:00.935Z`, no error or pending execution. Railway deployment `c7de1f1b-b4e1-4e81-adfb-2dac928d20f8` succeeded with one instance and sleeping enabled. Service settings query confirmed HTTP `/api/health` and a 180-second timeout; cached deployment metadata still differed. These later observations are separate from the purchase proof's disabled backup snapshot and do not guarantee continuous uptime.

The dated post-sale position is **15 total test-USDC revenue, 7.50 reserve earmark, 37.50 vault USDC, 5.500626 debt and 139.995878 collateral**. LTV was 393 bps; pending debt/stock/payment protections and pending execution were zero, with no purchased stock left in the wallet. The 20-USDC stock-purchase floor is separate from the 7.50 accounting earmark. Interest/NAV can change later observations.

The [actual deployed LTV check](../deployments/hosted-ltv-check-2026-12-07.json) used read-only `eth_call`: a 1-USDC positive control succeeded and a 60-USDC borrow reverted `borrow mandate` under the vault's 40% LTV / 500-USDC ceilings. No borrow transaction was signed/sent. Unsupported research/portfolio requests are a separate product refusal, never a concentration rule.

## Hosted persistence and recovery

Before initial cutover, the local API was gracefully stopped and its verified revision-41 backup privately transferred/restored. Both legacy records and historical revenue 10/reserve 5 survived; original legacy request replay against HTTPS returned unchanged persisted purchase fields without a charge or revision change. These records retain their **legacy-template** identity.

After the new reference purchase and allocations, the service was stopped for a fresh verified backup. SHA-256: `0ac05f19540abe0f9a24069dfb1c6bd30fbd0853d53ee3fd2437c180f003ac7c`; size: 53,248 bytes. An identical private copy is retained off-host. Restore targeted a new unused database path. The full validator confirmed revision 73, three paid records, revenue 15 and no pending execution. Original signed request/private receipt remained unchanged; replay after restore returned payment `0xfe21e0c6a8dc65e736927fe7e724ffbab44a9d6390aad7f3fa38e60ed86e3da1` and the same purchased hash, revision still 73. No lease/journal was deleted to bypass recovery.

Source retrieval, generation and treasury debt observation stay outside delivery of persisted purchases. New orders commit artifact identity through the signed nonce; sale, entitlement and protected pending allocation persist exactly once. Expired/withdrawn and uncertain attempts retain their original mapping. Historical requests without new order fields retain replay/reconciliation; fresh legacy-format purchases are refused.

## Checks and reproducible source

- Reviewed-reference delta: 17 research/sample cases, 15 buyer cases, both typechecks and isolated signed-payment/replay/restart/legacy integration passed. Public facilitator settlement has its separate proof above.
- Earlier implementation: 123 unit tests, order/EIP-3009 cases, general/privacy/research-purchase API suites, treasury/activity/de-risk suites, seven local browser cases and local desktop/mobile reader review passed at their earlier source checkpoint. Controlled purchase cases covered changed artifacts, equivalent authorization encodings/concurrent retries, expiry/uncertainty, old revisions, legacy recovery, capability rejection and delivery with treasury reads unavailable. These were not all rerun against every later edit.
- Complete clean-clone capture `0f08f4c3bbeab78310c64eb18a91c038f55d57de` / source hash `6aacfc91e1ce9f4d263c4d61e3b3fad3a468fc1ccc44646fcfddbee9b28861de`: locked install, source verification, full build and web smoke passed. [Exact scope/timings](CLEAN_RELEASE_EVIDENCE.md).
- Later RPC capture `c747646e34c3c21a2b00472166928b7481636aa2` / source hash `18182f6b2dea653cbd6dd14f9b8768d11fdc05bf90479ba941eb9f0199ced54c`: source-only capture, 14 focused tests, backend typecheck/review and actual Railway clean install/backend build. Full four-command verification was not repeated for that delta.
- Four hosted-startup local tests cover hash-checked restore, context validation, no overwrite and restore-only 503 without payment routes. Actual hosted restore is separately proven above. Existing custody/deployment/EVM suites retain their historical scope in [VALIDATION_STATUS.md](VALIDATION_STATUS.md).

The release branch is `codex/product-delivery-2026-12-07` in **private** `lightd9/agent-cfo`, with [draft PR #1](https://github.com/lightd9/agent-cfo/pull/1). No visibility change, merge, video post or submission is implied. Packaging excludes secrets/capabilities and preserves the dirty working checkout.

## Remaining gates and external blocker

The server-side Responses structured-output writer exists, but no successful application synthesis was observed. The credited third-party provider returns **403 `client_not_allowed`**. A zero-priced Vercel Reflection route returned **403 `customer_verification_required`** and required card/account verification. The user forbids payment; no card, upgrade, client spoofing or paid fallback was used. A permitted application API route is needed for real generation and latency/usage/cost evidence. The purchased product is the approved fixed reference, not freshly model-generated research.

End-to-end paid-browser reader recovery, second-person quickstart/source access and three-minute recording remain open. The final source/evidence capture and public evidence URLs are complete. Real browser signing is unproven; its purchase control stays disabled. Official [Quest](https://www.base.org/stocksmaxxing)/[rules](https://www.base.org/stocksmaxxing/rules) were rechecked at 21:02 UTC on 7 December; deadline/track/public-video/form requirements are in [the checklist](SUBMISSION_CHECKLIST.md). Personal eligibility remains for the user to attest; automated submissions are void. No acceptance/post/submission was performed. Public GitHub visibility and publication require explicit instruction. Historical proofs remain separate: [independent legacy purchase](../deployments/independent-purchase-2026-12-07.json), [owner-funded legacy demo](../deployments/live-purchase-2026-12-07.json), [current custody manifest](../deployments/sepolia-vault-2026-12-07T01-01-12-423Z.json).
