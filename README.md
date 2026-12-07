# Agent CFO

Agent CFO sells a source-checked NVDA Research Brief for 5 Circle test USDC through x402 on Base Sepolia. A configured machine buyer has purchased the report from the hosted API and consumed it into a cited monitoring memo; the seller's bounded CFO then repaid debt, bought test stock and supplied it as collateral. Mainnet is read-only reference telemetry.

Open the [public sample](https://agent-cfo-six.vercel.app/brief), inspect the [hosted purchase/recovery proof](deployments/hosted-reference-purchase-2026-12-07.json) and read the [buyer memo](docs/research/hosted-monitoring-memo-2026-12-07.md). This is an explicitly labelled **reviewed reference demo**: a fixed, dated source snapshot, with no runtime model call. The buyer is a configured test participant, not evidence of customer demand.

| Network | Role |
| --- | --- |
| Base Sepolia (84532) | Circle test-USDC payments, B20 test stock, custom lending hub, inventory desk and custody vault. |
| Base mainnet (8453) | Read-only NAV and stock reference data. No mainnet transactions. |

**tNVDAc is a test token, not NVDAc or a security.** TestLendingHub is a project-built test contract, not Aave, and has no liquidation mechanism. A server-side structured research writer exists, but real generation remains blocked: the credited provider returns `403 client_not_allowed`; a zero-priced Reflection route requires card/account verification. The user has not authorized payment. The approved reference-demo purchase does not establish successful model generation. Compute-vendor payments are not integrated.

## Research product and machine buyer

Read the [checked reference brief](docs/research/reference-brief.md), [evidence/provenance](docs/research/IMPLEMENTATION_EVIDENCE.md) and [current delivery evidence](docs/DELIVERY_EVIDENCE.md). The sample uses retained SEC filings and furnished earnings, with comparable quarterly revenue, margin, EPS and cash-flow facts. Narrative, calculations and token telemetry are identified separately.

The hosted revision is `nvda-reference-2026-12-07`, checked at `2026-12-07T12:36:44.872Z`, for the quarter ended 2026-10-25 (furnished unaudited results). Its SHA-256 is `df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68`. Explicit seller/buyer opt-ins permit only this pinned fixed snapshot; they do not refresh its evidence dates.

For the separate genuine-generation path, configure an application-authorized API key locally (never a browser variable), enabled model and optional compatible HTTPS base URL. Then deliberately refresh:

~~~powershell
npm run research:refresh -- --publish
~~~

This retains evidence, validates structured synthesis and publishes immutable bytes under the private research directory. Failure cannot publish fabricated fresh output. Generated offers require a current disclosure check; the opted-in reference demo explicitly remains a dated snapshot. Purchased artifacts stay recoverable.

For the already purchased hosted demonstration, recover its existing private task without signing another payment:

~~~powershell
$env:AGENT_API_URL = 'https://agent-cfo-api-production.up.railway.app'
node --import tsx scripts/buyer-agent.mjs --task-dir .private/buyer-agent/hosted-reference-2026-12-07 --recover-only --verify-recovery
~~~

That task directory and its saved authorization are private operator-local files; an empty checkout cannot recover someone else's purchase. The bounded client permits one 5-test-USDC purchase per task, persists authorization before submission, validates the delivered hash and creates a deterministic cited memo. Reuse the original task on uncertainty. See [the demo/recovery instructions](docs/DEMO_SCRIPT.md) for setup. Browser new purchases remain disabled pending actual wallet proof; private receipt and legacy recovery remain available.

## Custody and policy

The latest source requires a verified AgentTreasuryVault for normal testnet execution. The owner and operator are distinct keys: only the operator belongs in the running API. Payments, collateral, debt and purchased stock belong to the vault. The operator cannot withdraw tokens/collateral, change its mandate or send arbitrary calls; the owner retains recovery and mandate control.

The vault bounds new borrowing by 40% LTV and 500 test USDC debt, subject to tighter owner settings, a source NAV no older than 24 hours, and the weekday/de-risk calendar. The owner can pause borrowing or revoke the operator. The custom hub and stock desk reject invalid prices or NAV older than 80 hours; this longer valuation window does not permit borrowing against a 24-hour-old price. Friday/Sunday 20:00 NAV boundaries use America/New_York daylight-saving rules; Friday de-risking begins at 18:00 UTC.

A finite owner-authorized stock budget, 12-USDC single-purchase ceiling, 20-USDC daily ceiling and minimum 20-USDC stock-purchase reserve are enforced in the vault. These defaults may be tightened by the owner. Repayment can use vault funds to reduce debt; the stock-purchase floor is not an absolute owner-withdrawal or repayment escrow. Deposits and loan proceeds do not replenish the stock budget and do not count as earned revenue.

A verified 5-USDC brief payment allocates 2.50 to the reserve earmark, 1.50 to debt repayment and 1.00 to stock. Unused debt allocation rolls into stock. Actual stock execution must additionally satisfy the onchain reserve floor, finite budget, output minimum, expiry and live inventory. Unexecuted allocations remain pending.

## Durable accounting and payment recovery

The API defaults to single-process SQLite with WAL/FULL durability, validated state/checksums and an exclusive process lease. It persists exact treasury transaction bytes before broadcast and reconciles the same hash after a restart. Invalid state or uncertain execution pauses further writes. Accounting is bound to the mode, asset, hub and payment recipient; use a new store for a new custody deployment.

A transaction hash alone does not grant access to a purchased brief. Retrieval requires its private recovery capability. Buyers retain the original payment authorization/outbox for interrupted-request recovery; signed payment/recovery files must stay private. Replaying the original payment cannot create duplicate revenue.

## Run locally

For a fresh simulation checkout, use Node 24 or 26 and the committed lockfile. Keep the current funded checkout's local API stopped after hosted cutover; do not start a second seller from its retained testnet configuration.

~~~powershell
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev:agent
npm run dev:web
~~~

The defaults start an offline simulation preview at localhost:3000 and an API at localhost:3001. Simulation entries are labeled and are not chain proof. Public hosting needs HTTPS, operator authentication, one API process and a persistent private accounting volume. No secret belongs in a NEXT_PUBLIC_ variable.

The default hosting path requires no payment method: [Vercel frontend](docs/HOSTING_VERCEL.md) plus [Railway Free API with persistent SQLite](docs/HOSTING_RAILWAY.md). Railway's finite usage allowance and sleeping services do not promise continuous uptime. The API must restore the existing verified accounting before serving this funded vault; Vercel receives only its public origin through server-only `AGENT_API_URL`. [Render](docs/HOSTING.md) is an optional **paid** alternative and has not been selected. `npm run release:package` captures curated working source and verifies a separate clean clone without staging or replacing this checkout.

The [Vercel frontend](https://agent-cfo-six.vercel.app/brief) and [Railway API](https://agent-cfo-api-production.up.railway.app/api/health) are live over HTTPS. Hosted purchase, persisted artifact/memo, worker receipts, restart and actual verified-backup restore are proven. Public sample, treasury and recovery forms were visually inspected; paid-browser reader recovery is still unproven. The original local funded API remains stopped; the owner key is excluded from the hosted runtime. Railway is Free with a private 500-MB persistent volume and finite usage allowance. [The 21:00 UTC observation](deployments/hosted-release-observation-2026-12-07.json) confirms the resumed 60-second worker enabled/idle without error, healthy revision 73, working web proxy and private treasury mutations rejected. [Current delivery evidence](docs/DELIVERY_EVIDENCE.md) separates remaining gates. Source is in private `lightd9/agent-cfo`, branch `codex/product-delivery-2026-12-07`, [draft PR #1](https://github.com/lightd9/agent-cfo/pull/1); public repository visibility has not been authorized.

For real custody setup, follow [the deployment guide](docs/TESTNET_DEPLOY.md). The prepare command preserves the original .env, moves the existing testnet owner identity into a separate ignored private file and prepares a fresh operator runtime. Deployment defaults to a read-only plan; public writes and runtime application have explicit commands. Never mount the owner file into the deployed API.

Optional autonomous operation requires testnet mode, API authentication and a verified vault. AGENT_AUTONOMY_ENABLED=true runs one bounded action per observation, at a default 60-second interval (minimum 30 seconds), with optional collateral supply. It reconciles pending submissions, handles eligible repayment/de-risking and executes eligible earned allocations. It never originates borrowing. It does not schedule the NAV keeper.

For the live seller, use the [Railway backup procedure](docs/HOSTING_RAILWAY.md#verified-backup-restore-and-rollback) against its current authoritative cloud database. The retained local database predates the hosted sale. For a separate local simulation only, stop its API before taking a verified backup:

~~~powershell
npm run backup:store -- .private/backups/accounting-2026-12-07.sqlite
~~~

## Deployment status

The hardened custody deployment is live on Base Sepolia. Its vault is `0xCE7400035d7be9F4b777054C2004B050d97bc55b`, with separate owner/operator identities and enforced limits. [The current manifest](deployments/sepolia-vault-2026-12-07T01-01-12-423Z.json) records its creation and provisioning transactions. [Read-only validation](deployments/sepolia-vault-2026-12-07T01-01-12-423Z.validation.json) independently matched creation inputs to compiled artifacts, runtime hashes, identities, limits and confirmed supply/borrow receipts.

A fresh buyer funded directly outside the treasury paid 5 Circle test USDC through the public x402 facilitator. The vault repaid 1.50 USDC, bought 1 USDC of native test stock and supplied that stock as collateral. [Independent purchase evidence](deployments/independent-purchase-2026-12-07.json) records funding provenance, exact Circle transfer/authorization logs, treasury receipts, authenticated retrieval and replay without another charge. Retrieval and exactly-once accounting also survived a runtime restart and an actual verified-backup restore. The read-only deployment verifier rechecks the funding, payment and allocation events against the public chain.

Those two earlier purchases delivered legacy templates. The [new hosted purchase](deployments/hosted-reference-purchase-2026-12-07.json) delivered the actual sourced reference and a [consumed monitoring memo](docs/research/hosted-monitoring-memo-2026-12-07.md). Its 5-USDC payment, automatic 1.50 repayment, 1 stock purchase and supply are verified. The post-sale snapshot records 15 total test-USDC sales, 7.50 reserve earmark, 37.50 vault USDC, 5.500626 debt and 139.995878 collateral, with no pending allocations. The [earlier owner-funded demonstration](deployments/live-purchase-2026-12-07.json) stays separately labelled. External transfer provenance proves a payment boundary, not customer demand or the sender's identity as a faucet. Setup funding/loan proceeds are not sales.

The hosted post-sale backup was restored into a new unused private database. Original-request replay returned the same report/payment with accounting revision 73 unchanged and no new charge. Worker attribution uses runtime observations and the execution record alongside chain receipts. Other manifests retain their own historical scope; source changes do not upgrade bytecode. See [current validation](docs/VALIDATION_STATUS.md). Real browser-wallet signing remains unproven and its purchase control stays disabled.

## Verification

~~~powershell
npm run setup:evm
npm run verify:release
npm run typecheck
npm run test:unit
npm run test:contracts
npm run test:integration
npm run test:deployment
npm run test:deployment-evm
npm run test:local-evm
npm run test:vault-evm
npm run test:crash-evm
npm run build
npm run test:web:e2e
~~~

To recheck the current public deployment without signing or sending a transaction:

~~~powershell
npm run verify:deployment -- deployments/sepolia-vault-2026-12-07T01-01-12-423Z.json
~~~

CI is configured to install the locked npm graph and checksum-pinned Anvil 1.10.1, check source completeness/advisories, run custody/SQLite rehearsals and build/test the web app. The EVM installer supports Windows x64/Linux x64; Solidity uses offline pinned solc 0.8.20. Earlier contract/deployment/EVM/audit passes retain their documented scope. The full clean-clone install/source-check/build/smoke passed for capture `0f08f4c3bbeab78310c64eb18a91c038f55d57de`; the later RPC delta passed 14 focused tests, backend typecheck and Railway's clean install/backend build. [Clean-release evidence](docs/CLEAN_RELEASE_EVIDENCE.md) identifies both source hashes without treating the earlier full checks as rerun for the delta.
