# Current release validation · 8 December 2026

The recording release is deployed from application commit `df1199ff3ce5c3f847e55c3b894dbdcc47e8e042` as Vercel `dpl_GiBCNGK4n9ktyU174NubGBayK4a5` at [the public site](https://agent-cfo-six.vercel.app). The [hosted check](../deployments/recording-release-observation-2026-12-08.json) passed all ten public routes, exact purchase-proof/memo file hashes, synced desktop treasury/earnings and a 604px overflow check. A real Chromium browser imported the existing private receipt, retrieved the same paid artifact, repeated retrieval and retained it through reload. Zero API mutation requests or new charges occurred. These results supersede the older paid-reader gap below; real wallet signing remains unverified.

Clean capture `fe511d33eba7c8d06be294c0a4476f71fe452c95`, source-set `0e9005b6df3a11f1f13ede006bf4d49fb6d43c418f878ad51d9343a70f1204e5` (298 inputs), passed locked install, source verification, full production build and web smoke, with unchanged lockfile and clean status. Fresh browser tests passed 30/30; focused receipt/RPC tests passed 17/17; the three native EVM toolchain regressions passed on rerun. Research-purchase integration still timed out at its final server import: this is not a current full-suite pass. Later documentation and observation metadata are separate from that tested capture; [exact records](CLEAN_RELEASE_EVIDENCE.md).

The purchased product remains the fixed reviewed reference. AgentRouter additionally rejected direct application calls with HTTP 401, `unauthorized client detected`; no new model generation was observed. The full-plan model gate, second-person quickstart and recording remain open. The user is recording in Supademo using [the screen map](SUPADEMO_RECORDING_MAP.md). No external post or submission has been made. Railway's existing persistent API was not redeployed for this frontend release and reported healthy accounting, no pending execution and an enabled worker with no error at this observation.

## Prior 7 December checkpoint

The detailed records below retain their historical scope. The current 8 December results above supersede old frontend identities, open paid-reader statements and clean-source gaps.

**Hosted reviewed-reference loop verified:** a separately configured buyer paid 5 Circle test USDC through the public x402 facilitator, consumed the exact sourced NVDA artifact into a cited memo, and the seller's bounded worker completed 1.50 repayment, 1 stock purchase and purchased-stock supply. Hosted restart and actual verified-backup restore preserved that purchase; original saved signed-request replay returned the same report/payment with revision 73 unchanged and no new signature/charge. [Authoritative proof](../deployments/hosted-reference-purchase-2026-12-07.json), [buyer memo](research/hosted-monitoring-memo-2026-12-07.md), [full delivery record](DELIVERY_EVIDENCE.md).

This is the user-approved **fixed reviewed reference**, not runtime model-generated research. Provenance: `reference-reviewed` / `dated-fixed-snapshot`. Evidence checked `2026-12-07T12:36:44.872Z`; quarter ended 2026-10-25, furnished unaudited results. Artifact SHA-256: `df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68`. Five comparable facts and twelve hashed primary sources support the [report](research/reference-brief.md). The configured participant's external funding/payment boundary does not establish customer demand.

## Hosted runtime and receipts

- Web: [agent-cfo-six.vercel.app](https://agent-cfo-six.vercel.app/brief), final source `55938d18c92865080f0db068a9145825f6eb0090`, deployment `dpl_Fxe6jcQGRk7w3aqc1ucFExXLEpuN`. API: [Railway HTTPS](https://agent-cfo-api-production.up.railway.app/api/health), source `794eb269f81749a0889194fcb8e2115edf7536bb`. Public page, evidence files, API-health and sample/provenance responses passed. Actual browser inspection observed synced treasury, readable dated five-fact sample/citations and reader/receipt recovery forms near 500px width. No private capability was entered, so end-to-end paid-browser reader recovery remains open.
- One API owns private SQLite WAL/FULL and persisted research on the Railway Free 500-MB volume; local funded API is stopped. Owner/buyer keys stay out of the service. Finite free usage/sleep behavior applies; no paid hosting, card or uptime guarantee.
- Hosted payment: [0xfe21e0…](https://sepolia.basescan.org/tx/0xfe21e0c6a8dc65e736927fe7e724ffbab44a9d6390aad7f3fa38e60ed86e3da1). Circle Transfer/AuthorizationUsed, original signature, committed order and saved artifact verified. Exactly one sale from this order.
- Worker receipts: [1.50 repayment](https://sepolia.basescan.org/tx/0x13015a9b54bb66021da9b4bdacc72231871eaa0ce508b9954b9891f32482b960), [1.00 stock purchase](https://sepolia.basescan.org/tx/0x660cc7408c6404f0c433cc2c1701b966907b0bbb500b75dc413ed522900cb9bb), [729948 raw stock supplied](https://sepolia.basescan.org/tx/0xacccc555f5e8662d9f1e14c4116aa5be767844fc93428b2a56c9baaaee536477). Runtime observations and execution attestation establish worker attribution alongside onchain amounts/outcomes. Worker was disabled afterward for backup/restore.
- Dated completed-sale snapshot: revenue 15, reserve earmark 7.50, vault USDC 37.50, debt 5.500626, collateral 139.995878, LTV 393 bps, no pending execution/allocation or wallet purchased stock. The 20-USDC stock-purchase floor is a separate vault constraint.
- Fresh post-sale backup: 53,248 bytes, SHA-256 `0ac05f19540abe0f9a24069dfb1c6bd30fbd0853d53ee3fd2437c180f003ac7c`; hash-matched copy retained privately off-host. New unused hosted database restored and passed full context/store validation: revision 73, three paid records, revenue 15. Same-request replay did not change revision; wrong/missing retrieval credentials failed.
- [21:00 UTC public observation](../deployments/hosted-release-observation-2026-12-07.json): API/web-proxy/sample HTTP200, unauthenticated treasury mutation HTTP401; worker resumed at 60 seconds, enabled/idle, last observation `2026-12-07T21:00:00.935Z`, no error/pending execution, healthy rev73 WAL/FULL/lease. Same-image Railway deployment `c7de1f1b-b4e1-4e81-adfb-2dac928d20f8` succeeded with one instance/sleeping enabled. Service settings confirmed HTTP `/api/health` and 180-second timeout; cached deployment metadata differed. The purchase proof's disabled worker snapshot is the earlier backup state. These are point-in-time checks, not an uptime guarantee.
- [Deployed LTV refusal](../deployments/hosted-ltv-check-2026-12-07.json): read-only `eth_call` allowed 1-USDC positive control and rejected 60-USDC borrow with `borrow mandate`; no transaction. The actual rule is debt/collateral LTV, not portfolio concentration.

## Source and test scope

[Clean-release evidence](CLEAN_RELEASE_EVIDENCE.md) preserves both captures. Full clean-clone locked install, source verification, full production build and web smoke passed for `0f08f4c3bbeab78310c64eb18a91c038f55d57de`, source hash `6aacfc91e1ce9f4d263c4d61e3b3fad3a468fc1ccc44646fcfddbee9b28861de` (249 inputs). Later RPC capture `c747646e34c3c21a2b00472166928b7481636aa2`, source hash `18182f6b2dea653cbd6dd14f9b8768d11fdc05bf90479ba941eb9f0199ced54c` (252 inputs), did not rerun those full checks. Its 14 focused tests, backend typecheck/review and actual Railway clean install/backend build passed. Later documentation/evidence changes are not silently covered by earlier build results.

The reviewed-reference delta passed 17 research/sample cases, 15 buyer cases, both typechecks and isolated signed-payment/replay/restart/legacy integration. Earlier product passes include 123 unit cases, focused order and canonical replay tests, general/privacy/research-purchase integrations, treasury/activity/de-risk suites, seven controlled browser cases and local reader inspection. Failure cases covered order/artifact substitution, alternate encoding/concurrent retries, uncertain/expired orders, prior revisions, historical compatibility, capabilities and delivery with treasury reads unavailable. Those are local checks at their recorded source checkpoint; actual hosted settlement/restore is proven separately above.

Prior custody validation passed 26 contract tests, six deployment regressions and four local EVM suites using checksum-pinned Anvil 1.10.1/offline solc 0.8.20; exact artifact fingerprints matched deployed contracts. Earlier zero-finding dependency audit and public RPC/deployment-verifier results retain their own historical scope. They are not new reruns against this release. Four local hosted-startup tests cover hash-checked restore/context/no overwrite/restore-only gating.

## Custody and historical purchases

Current vault: `0xCE7400035d7be9F4b777054C2004B050d97bc55b`; [creation/provisioning manifest](../deployments/sepolia-vault-2026-12-07T01-01-12-423Z.json) and [independent validation](../deployments/sepolia-vault-2026-12-07T01-01-12-423Z.validation.json). Owner/operator are distinct; finite stock budget, stock floor/caps, feed/calendar limits and 40%/500-USDC borrowing ceilings are enforced. The worker does not initiate borrowing, schedule NAV updates or pay compute vendors. Mainnet is read-only; stock/lending contracts are test fixtures, not real securities or Aave.

[Owner-funded legacy demo](../deployments/live-purchase-2026-12-07.json) and [separately funded legacy purchase](../deployments/independent-purchase-2026-12-07.json) remain two older 5-USDC template purchases. Their 1.50 repayment / 1 stock purchase / supply and local restart/restore proofs are retained with their original identities. They do not become sourced reports after migration. Their persisted entitlements and original signed requests remain recoverable. Initial hosted cutover preserved revenue 10/reserve 5/revision 41 before the new sale. Setup deposits and the original in-mandate 10-USDC loan were never income. Older manifests describe different historical deployments; recompilation does not upgrade them.

## Remaining release gates

- Real structured model generation, latency/usage and cost evidence: blocked by credited provider **403 `client_not_allowed`**. Zero-priced Vercel Reflection instead returned **403 `customer_verification_required`** requiring card/account verification; payment is forbidden. No successful application model output is claimed.
- End-to-end paid-browser reader recovery, second-person quickstart and three-minute recording remain outstanding. Final evidence/source capture and public proof URLs are complete. Official Quest/rules were rechecked at 21:02 UTC on 7 December; [checklist](SUBMISSION_CHECKLIST.md) records requirements. Personal eligibility remains unattested; automated submissions are void and the user must submit.
- Real browser-wallet signing remains unproven. The public new-purchase control stays disabled; machine recovery is the selected demonstration path.
- Source is in **private** `lightd9/agent-cfo`, release branch `codex/product-delivery-2026-12-07`, [draft PR #1](https://github.com/lightd9/agent-cfo/pull/1). Public repository visibility, merging, video posting and submission require explicit instruction.

These open gates keep the full delivery-plan goal incomplete. The superseded historical entries below record their own times/environments and do not override this section.

## Historical evidence retained below

The following entries are historical observations and do not supersede the current release gates above.

---

# Release validation · 5 December 2026

## Verified in this worktree

- Backend TypeScript build passes.
- Frontend production build passes, including the same-origin API proxy.
- Seven local Hardhat contract regressions passed: multiplier valuation/withdrawals, repayment cap, desk conversion, stale price rejection, insufficient inventory, and owner-only liquidity funding.
- Eight agent unit tests passed, including browser wallet chain/amount/self-payment guards: projected-LTV/weekend gates, zero-collateral debt, malformed payments, explicit settlement success/hash, and persistence before settlement.
- Isolated API integration passed: protected mutations, x402 challenge/rejection, simulation labels, brief/ledger restart persistence, read-only risk scenarios, interrupted treasury receipt recovery, ambiguous-submission lockout, nonce-bound payment recovery, no duplicate revenue, and invalid-store startup failure.
- Read-only public chain inspection found about $201.12 collateral, $18 debt, 98.5 test USDC and 8.5 tNVDAc in the configured historical wallet. These are observations, not recorded payment-to-stock proof.

- Desktop and 390px mobile screenshots inspected: hero, metrics, earnings checkout and credit layout render without clipping. The preview exposed a legacy API process; a version gate now disables actions against that service. Actual live wallet prompts remain untested.

## Local EVM rehearsal

`npm run test:local-evm` passes against fresh latest contracts on an isolated Hardhat chain (84532), a temporary ledger, disposable agent key, and localhost RPC/facilitator. A signed mock payment transfers 5 fixture tokens, independently verifies mined Transfer/AuthorizationUsed logs, allocates 2.50 reserve / 1.50 repayment / 1.00 stock, then checks real balances, reduced debt, persisted accounting and replay idempotency after API restart. The fixture verifies a personal-message signature offchain; it is not Circle EIP-3009 or live x402 proof.

## Not yet proven

- Live buyer payment through Circle/x402 remains pending; latest desk deployment and funding are now verified (manifest below).
- Latest multiplier-aware hub is now deployed; historical hub remains a separate deployment.
- Actual browser wallet checkout/signature UX (only mocked-wallet tests have passed).
- A separate buyer's real x402 settlement followed by confirmed allocation repayment and stock acquisition using this worktree.
- Public hosting with HTTPS and a persistent API volume.
- Final demo recording and submission.

These gaps keep the overall product goal open. Local mocks establish behavior under controlled conditions; they do not prove facilitator availability, B20 policy compatibility, deployed bytecode, or real onchain settlement.

## Re-run

~~~powershell
npm run test:agent
npm run test:integration
npm run test:contracts
npm run test:local-evm
npm --workspace apps/agent run build
npm --workspace apps/web run build
npm run preflight
~~~

Use TESTNET_DEPLOY.md and DEMO_SCRIPT.md to close the live execution and recording gates. Never publish the payer outbox, environment files or private keys.

Earlier missing deployment configuration was safely derived and appended during the continuation below; current API preflight passes. Original configured values and historical ledger were preserved.

## Deployed continuation evidence

Latest feed, multiplier-aware hub and desk deployed on Base Sepolia. Exact addresses and mined transaction hashes: `deployments/sepolia-current.json`. Initialized from actual mainnet NAV, supplied 1 test stock as collateral, funded hub with 20 test USDC and desk with 1 test stock. Mainnet remained read-only. API v2 on port 3015 passed every read-only preflight check. A separate new-deployment ledger preserves the historical ledger unchanged; no revenue or reserve was fabricated.

Current compatible UI inspected on ports 3014 (simulation) and 3016 (live testnet): mobile/desktop layout, initial disconnected state, live balance synchronization, weekend borrow lock, operator lock, valid payment terms and missing-wallet error. Fixed simulation checkout availability and concurrent Next build-directory collision. Browser signing/recovery remains unproven with a real wallet.

Remaining external gate: an independently funded buyer wallet must authorize the 5 test-USDC purchase; no PAYER_PRIVATE_KEY is configured and this in-app browser has no Ethereum wallet. Do not count circular funding from the agent as external earned revenue. Live repayment also requires outstanding new-hub debt (currently zero; weekend borrowing is intentionally paused). Hosting, recording and submission are still outstanding.
## 6 December 2026 readiness and recovery verification

- Reverified chain 84532. Every feed/hub/desk deployment receipt succeeded, deployed code is present, and transaction creation input exactly matches the current artifact plus constructor arguments. Machine-readable evidence: `deployments/readiness-evidence.json`.
- All current API read-only preflight checks pass: wiring, signer/recipient, authentication, feed age within the 80-hour limit, stock multiplier/decimals and desk inventory. Agent baseline: 98.5 test USDC, 0.012259311718811474 Sepolia ETH, 6.5 wallet test stock, 1 deposited test stock (~134.079487 USDC collateral), zero new-hub debt, zero recorded revenue/reserve. Desk holds 1 test stock. See `deployments/baseline-balances.json`.
- API 3015 and frontend 3016 are connected through API version 2. Initial new-deployment ledger had not yet been written; an authenticated empty allocation persisted it without transactions. Restarted only the verified current API process, reused the same ledger, repeated allocation and confirmed zero executions and byte-identical ledger. Storage is a local disk JSON file, not a hosted persistent-volume deployment or backup service.
- Re-ran complete local EVM rehearsal and API integration: both pass, including signed mock payment, repayment/purchase, restart/idempotency and interrupted receipt recovery. No live buyer replay proof is claimed.
- Exact external blocker: PAYER_PRIVATE_KEY is absent and no independently authorized buyer wallet/signature is available. The smallest next action is to open localhost:3016 in a wallet-enabled browser using a separate buyer wallet with at least 5 Circle test USDC on Base Sepolia and authorize checkout, or configure that buyer key locally (never in chat). Keep its original signed request private for replay validation. No self-payment or circular agent-funded revenue has been created.
- Live Circle settlement, post-payment allocation and identical-payment replay remain unproven. With zero current debt, policy rolls the unused 1.50 repayment allocation into stock: 2.50 reserve / 2.50 stock, rather than inventing a repayment. UI unchanged during this verification.

### Buyer handoff safeguards verified

- Facilitator `/supported` responds HTTP 200 and advertises x402 v2 `exact` on `eip155:84532`. This is a capability probe, not a successful payment.
- CLI payment now fails before signing against legacy/incompatible APIs, simulation/mainnet, changed payment terms, self-payment, wrong RPC chain, or insufficient/unreadable buyer test-USDC balance. Its default API is the current port 3015; original signed-request outbox recovery remains intact.
- Read-only preflight now checks stock inventory for the actual debt-rollover allocation: with zero debt, 2.50 test USDC requires 1,864,565 raw stock units; the desk has 100,000,000. All preflight checks pass.
- Ten agent/wallet/CLI safety tests pass. No buyer credential or saved purchase request is present; live settlement and identical live-payment replay still require the independently authorized buyer.

- Final rerun after these safeguards: all 10 agent/wallet/CLI tests, 7 contract tests, API integration, full local EVM rehearsal, agent TypeScript build and frontend production build passed. `git diff --check` and script syntax checks passed. Approved UI unchanged; current live ledger still has zero revenue, zero reserve and no pending payments/executions.

