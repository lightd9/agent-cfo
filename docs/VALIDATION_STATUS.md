# Current release validation · 7 December 2026

**Latest hosted checkpoint, 19:42 UTC:** Railway Free API https://agent-cfo-api-production.up.railway.app returns healthy 200s with the migrated private persistent SQLite store (revision 41, two historical purchases, 10 test USDC revenue, 5 reserve, no pending execution, autonomy disabled). The local API is stopped. Hash-checked backup transfer, hosted restore and full store/context verification passed. Original signed-request replay recovered the independent historical template purchase unchanged without a new signature/charge or revision change. See [DELIVERY_EVIDENCE.md](DELIVERY_EVIDENCE.md) for exact scope and hashes. This supersedes the earlier hosting/local-store statements below.

The explicitly labelled reviewed-reference-demo path now passes 17 research/sample tests, 15 buyer tests, both typechecks and isolated signed-payment/replay/restart/legacy integration. It uses a fixed, source-checked report with explicit seller/buyer opt-ins; it does not complete the real-model-generation gate. Deploying that delta, publishing it on the volume, a hosted funded machine purchase/memo, live worker receipts and post-sale hosted restart/restore are still open at this checkpoint. Vercel's API proxy still needs connection to the live backend. Real browser signing remains unproven.

## Current source and release gates

The following earlier checkpoint is retained for its original validation details; its hosting/model-dependent unavailability descriptions are superseded by the dated update above.

**Hosting update:** the frontend is publicly reachable at https://agent-cfo-six.vercel.app, deployed from release commit `1d00c0f7ff8c3219e6af3fc3fd8e5f25156b92bc`. Public page requests returned 200, but the API health proxy returned 502 with no hosted backend configured. The user requires free hosting; no paid Render service was created. A free persistent API alternative is being checked. Frontend availability does not complete payment, treasury or hosted recovery gates; the local accounting store remains authoritative. See [the deployment record](DELIVERY_EVIDENCE.md).

The research-product implementation supersedes earlier descriptions of the paid template as sourced research. See [DELIVERY_EVIDENCE.md](DELIVERY_EVIDENCE.md) and [the checked reference](research/reference-brief.md). Five financial facts and twelve retained primary sources now support an actual reference brief. The real server-side Responses writer is implemented, but the user's only credited provider rejects direct application calls with 403 client_not_allowed. No model-generated saleable report, new research purchase or new autonomous treasury run is claimed. New offers fail closed without a payment challenge; historical template purchases retain their identity and recovery.

Current product checks: 123 unit tests, twelve focused buyer tests, eight research tests, the new SQLite artifact-bound purchase integration and updated general/privacy API suites passed. Seven focused local browser cases passed. The existing API restarted safely after verified backup; two legacy entitlements retrieved unchanged and an offline restored backup validated under current code. [LOCAL_RECOVERY_EVIDENCE.json](LOCAL_RECOVERY_EVIDENCE.json) records the scope. A clean curated clone passed locked installation, source verification, production build and web smoke checks; [CLEAN_RELEASE_EVIDENCE.md](CLEAN_RELEASE_EVIDENCE.md) identifies the tested commit and later packaging/documentation changes. Public hosting remains unverified. The earlier 93-test/build results below are historical source observations, not reruns of every suite against this implementation.

The latest source implements AgentTreasuryVault custody with distinct owner/operator keys, bounded new borrowing, a finite owner stock budget, stock-purchase reserve floor and calendar/feed freshness limits. It defaults to transactional SQLite accounting with process leases, verified backups and exact signed-transaction recovery. Optional authenticated testnet autonomy can reconcile, repay/de-risk, execute eligible earned allocations and supply stock; it never originates borrowing.

**The hardened feed/hub/desk/vault is deployed and provisioned on Base Sepolia.** Current vault: `0xCE7400035d7be9F4b777054C2004B050d97bc55b`. Manifest: `deployments/sepolia-vault-2026-12-07T01-01-12-423Z.json`; independent read-only code/receipt/state checks: its `.validation.json`. Existing `sepolia-current.json` and older evidence below describe separate historical contracts. Source changes do not upgrade their bytecode.

The new operator supplied 100000000 raw tNVDAc (one setup stock token), transaction `0x47c44b43505e7603b69dc7bec0836e67c41ca2c9ea19701dfa401b06de899b8e`, then borrowed 10 test USDC under the enforced mandate, transaction `0x14df5a3bc498fb018bb2718318d728fffdc0fbd914a7e742da811b03fbcc37db`. Read-only validation matched all four creation inputs to release artifacts and deployed runtime hashes, verified distinct owner/operator and zero residual adapter approvals. Accounting remained zero through setup and borrowing; these funds are not income. Historical accounting and positions were preserved, and the prior store was privately backed up before runtime application.

The first separate buyer paid 5 Circle test USDC through the public facilitator. Funding inspection found its 10 test USDC came from the treasury owner (`0x6ba5027ddffd7e81179b3dd1488dbd58b5289a33eda4a51fdfc1953f3e75152e`). This is an owner-funded live demonstration, not independent external revenue. Its separately labeled evidence is `deployments/live-purchase-2026-12-07.json`. A first facilitator attempt failed without a charge; its expired, unused authorization was reconciled before a new purchase was signed, exercising recovery against live Circle state.

A fresh buyer, `0x04e69B91D70f359eDd66a32eD3d3809Fa364dE28`, then received 20 Circle test USDC directly from the separately identified faucet funding address. Funding receipt `0xb01489eaae8643490ae3ad1492e169592724fcaf32dc5329d2e20a2835ca833f` predates its independent 5-USDC payment, `0x632dc210237ef05968a4a00dd4e745b02f423e16db68a54359a2df62903bb0c7`. The exact Circle buyer-to-vault Transfer, consumed AuthorizationUsed nonce and 15-USDC buyer balance were verified. Public evidence: `deployments/independent-purchase-2026-12-07.json`.

Each purchase allocated 2.50 reserve / 1.50 repayment / 1 stock. Both repayments, stock purchases and subsequent supplies of 729948 raw purchased stock units are confirmed. After the independent purchase: 10 total recorded sales (5 owner-funded demonstration plus 5 independent), 5 reserve earmark, 35 vault USDC, approximately 7 debt and 138.995879 collateral. Unauthenticated/wrong-token retrieval failed; bearer retrieval succeeded. Original-request replay before and after allocation, after a runtime restart, and against an actual verified-backup restore returned the same private receipt without a new charge or accounting entry. Both live proof files retain their respective historical snapshots.

Latest verified local evidence:

- Backend/frontend typechecks and production builds, all 93 unit tests, all four API integration suites and all 15 hydrated production browser cases passed in this audit worktree. This includes four web-proxy privacy regressions and three deployment-evidence regressions, with de-risk repayment verification covered explicitly. Production route/proxy checks also passed, including operator authorization and x402 challenge forwarding.
- Custody contract invariants and the dedicated vault EVM rehearsal passed. The latter uses actual SQLite state and local mined receipts to exercise vault payment/allocation, restart/replay, and repayment-race handling. Its fixture is not live Circle EIP-3009 proof.
- Actual deployment-script local rehearsal passed: default read-only plan emits no transaction; fresh feed/hub/desk/vault creation input and wiring match compiled artifacts; explicit setup funding, finite budget, fresh store context and owner/operator separation are verified; rerun reuses original receipts without funding twice. All rehearsal transactions are isolated local fixtures.
- Private-setup/deployment regressions verify: original .env preservation, operator reuse, changed/partial-file rejection, private owner runtime exclusion, original signed-intent recovery and strict journal request matching.
- Supported Anvil 1.10.1 and offline solc 0.8.20 replace Hardhat's vulnerable development graph. Primary clean installation and the full zero-finding npm audit passed, alongside 26 contract tests, six deployment regressions, all four EVM suites and exact artifact-fingerprint comparisons for all four deployed contracts. No unsupported Zod override or compatibility shim was applied.
- The refreshed read-only deployment verifier checked all 10 retained onchain ledger receipts, decoded the matching hub/desk/Circle events, matched repayment/purchase amounts and independently reverified the independent buyer's funding, authorization, payment and purchased-stock supply. This verifies public evidence; private capability/restart/restore checks are recorded in the purchase proof.
- A repeated verification encountered the public RPC's explicit request limit while the dashboard was polling. Verification now serializes/paces actual HTTP reads, bounds each request, and retries only structured throttling (at most three retries). Three additional offline regressions passed for concurrent pacing, HTTP/JSON throttling, retry exhaustion and genuine-revert handling; the final public verification then passed with the live dashboard connected.
- The API restart regression now uses an orderly IPC shutdown on Windows and verifies the child's own readiness and exit. The production accounting lease remains fail-closed; corruption tests still reject invalid state and verify that its bytes are preserved.

Environment boundaries:

- Browser-wallet interaction and public hosted operation remain unproven environment-specific checks. HTTPS hosting, a persistent hosted volume and a final demo/submission are deployment deliverables, separate from the source-remediation list. The API currently runs locally with private SQLite; no public production availability is claimed.

Preparation, deployment planning and runtime application are explicit separate commands. See TESTNET_DEPLOY.md. The read-only preflight now rejects historical wallet custody and requires the verified vault, operator/recipient boundaries, healthy SQLite accounting, reserve backing and a usable finite stock budget. A health 200, a fixture pass or facilitator capability probe does not complete the public release gates.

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
