# Agent CFO

Agent CFO sells an educational research brief through x402 on Base Sepolia and manages a test-stock treasury through an owner-controlled custody vault. Its deterministic policy can repay test debt, buy funded test-stock inventory and supply stock collateral. Mainnet is read-only reference telemetry.

| Network | Role |
| --- | --- |
| Base Sepolia (84532) | Circle test-USDC payments, B20 test stock, custom lending hub, inventory desk and custody vault. |
| Base mainnet (8453) | Read-only NAV and stock reference data. No mainnet transactions. |

**tNVDAc is a test token, not NVDAc or a security.** TestLendingHub is a project-built test contract, not Aave. It has no liquidation mechanism. A source-checked NVDA reference brief and a server-side structured research writer now exist. New purchases require a validated generated revision; the currently configured coding-client-only provider rejects application calls, so the live research sale is unavailable. The reference is a labelled sample, not a completed paid generation. Compute-vendor payments are not integrated.

## Research product and machine buyer

Read the [checked reference brief](docs/research/reference-brief.md), [evidence/provenance](docs/research/IMPLEMENTATION_EVIDENCE.md) and [current delivery evidence](docs/DELIVERY_EVIDENCE.md). The sample uses retained SEC filings and furnished earnings, with comparable quarterly revenue, margin, EPS and cash-flow facts. Narrative, calculations and token telemetry are identified separately.

Configure an application API key locally (never a browser variable), an enabled model and optional compatible HTTPS base URL. A provider restricted to coding clients cannot power this application. Then deliberately refresh:

~~~powershell
npm run research:refresh -- --publish
~~~

This retains primary evidence, validates structured synthesis and publishes immutable bytes under the private research directory. Source/model failure withdraws new offers. Offers expire when disclosure checks are older than a day; purchased artifacts remain recoverable.

With the API running and a separate funded buyer configured in a private environment:

~~~powershell
npm run buyer:agent -- --buyer-file .private/buyer.json
npm run buyer:agent -- --recover-only --verify-recovery
~~~

The default task directory allows one 5-test-USDC purchase. It saves the signed authorization before submission, validates the delivered hash and creates a cited monitoring memo. Reuse the same directory on uncertainty. Browser purchases are paused pending actual wallet proof; browser receipt and legacy recovery remain available.

## Custody and policy

The latest source requires a verified AgentTreasuryVault for normal testnet execution. The owner and operator are distinct keys: only the operator belongs in the running API. Payments, collateral, debt and purchased stock belong to the vault. The operator cannot withdraw tokens/collateral, change its mandate or send arbitrary calls; the owner retains recovery and mandate control.

The vault bounds new borrowing by 40% LTV and 500 test USDC debt, subject to tighter owner settings, a source NAV no older than 24 hours, and the weekday/de-risk calendar. The owner can pause borrowing or revoke the operator. The custom hub and stock desk reject invalid prices or NAV older than 80 hours; this longer valuation window does not permit borrowing against a 24-hour-old price. Friday/Sunday 20:00 NAV boundaries use America/New_York daylight-saving rules; Friday de-risking begins at 18:00 UTC.

A finite owner-authorized stock budget, 12-USDC single-purchase ceiling, 20-USDC daily ceiling and minimum 20-USDC stock-purchase reserve are enforced in the vault. These defaults may be tightened by the owner. Repayment can use vault funds to reduce debt; the stock-purchase floor is not an absolute owner-withdrawal or repayment escrow. Deposits and loan proceeds do not replenish the stock budget and do not count as earned revenue.

A verified 5-USDC brief payment allocates 2.50 to the reserve earmark, 1.50 to debt repayment and 1.00 to stock. Unused debt allocation rolls into stock. Actual stock execution must additionally satisfy the onchain reserve floor, finite budget, output minimum, expiry and live inventory. Unexecuted allocations remain pending.

## Durable accounting and payment recovery

The API defaults to single-process SQLite with WAL/FULL durability, validated state/checksums and an exclusive process lease. It persists exact treasury transaction bytes before broadcast and reconciles the same hash after a restart. Invalid state or uncertain execution pauses further writes. Accounting is bound to the mode, asset, hub and payment recipient; use a new store for a new custody deployment.

A transaction hash alone does not grant access to a purchased brief. Retrieval requires its private recovery capability. Buyers retain the original payment authorization/outbox for interrupted-request recovery; signed payment/recovery files must stay private. Replaying the original payment cannot create duplicate revenue.

## Run locally

Use Node 24 or 26 and the committed lockfile:

~~~powershell
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev:agent
npm run dev:web
~~~

The defaults start an offline simulation preview at localhost:3000 and an API at localhost:3001. Simulation entries are labeled and are not chain proof. Public hosting needs HTTPS, operator authentication, one API process and a persistent private accounting volume. No secret belongs in a NEXT_PUBLIC_ variable.

The default hosting path requires no payment method: [Vercel frontend](docs/HOSTING_VERCEL.md) plus [Railway Free API with persistent SQLite](docs/HOSTING_RAILWAY.md). Railway's finite usage allowance and sleeping services do not promise continuous uptime. The API must restore the existing verified accounting before serving this funded vault; Vercel receives only its public origin through server-only `AGENT_API_URL`. [Render](docs/HOSTING.md) is an optional **paid** alternative and has not been selected. `npm run release:package` captures curated working source and verifies a separate clean clone without staging or replacing this checkout.

The [public Vercel sample](https://agent-cfo-six.vercel.app/brief) is online: its original hash and 7 December evidence dates were verified, with `saleAvailable: false`. Railway account checks confirmed plan `FREE`, no payment method and one created 500-MB volume. Its API deployment is being prepared in restore mode; no operator/model key upload, live API, hosted purchase recovery or verified hosted restore is claimed. [Current product evidence](docs/DELIVERY_EVIDENCE.md) records the remaining generation, purchase and hosting gates.

For real custody setup, follow [the deployment guide](docs/TESTNET_DEPLOY.md). The prepare command preserves the original .env, moves the existing testnet owner identity into a separate ignored private file and prepares a fresh operator runtime. Deployment defaults to a read-only plan; public writes and runtime application have explicit commands. Never mount the owner file into the deployed API.

Optional autonomous operation requires testnet mode, API authentication and a verified vault. AGENT_AUTONOMY_ENABLED=true runs one bounded action per observation, at a default 60-second interval (minimum 30 seconds), with optional collateral supply. It reconciles pending submissions, handles eligible repayment/de-risking and executes eligible earned allocations. It never originates borrowing. It does not schedule the NAV keeper.

Stop the API before taking a verified accounting backup:

~~~powershell
npm run backup:store -- .private/backups/accounting-2026-12-07.sqlite
~~~

## Deployment status

The hardened custody deployment is live on Base Sepolia. Its vault is `0xCE7400035d7be9F4b777054C2004B050d97bc55b`, with separate owner/operator identities and enforced limits. [The current manifest](deployments/sepolia-vault-2026-12-07T01-01-12-423Z.json) records its creation and provisioning transactions. [Read-only validation](deployments/sepolia-vault-2026-12-07T01-01-12-423Z.validation.json) independently matched creation inputs to compiled artifacts, runtime hashes, identities, limits and confirmed supply/borrow receipts.

A fresh buyer funded directly outside the treasury paid 5 Circle test USDC through the public x402 facilitator. The vault repaid 1.50 USDC, bought 1 USDC of native test stock and supplied that stock as collateral. [Independent purchase evidence](deployments/independent-purchase-2026-12-07.json) records funding provenance, exact Circle transfer/authorization logs, treasury receipts, authenticated retrieval and replay without another charge. Retrieval and exactly-once accounting also survived a runtime restart and an actual verified-backup restore. The read-only deployment verifier rechecks the funding, payment and allocation events against the public chain.

The [earlier owner-funded demonstration](deployments/live-purchase-2026-12-07.json) remains separately labeled. Total recorded sales are 10 test USDC: 5 from that demonstration and 5 from the independent faucet-funded buyer. Setup funding and loan proceeds do not count as sales.

Other manifests describe historical deployments; source changes do not upgrade their bytecode. See [current validation](docs/VALIDATION_STATUS.md). The public Vercel checked sample is verified separately from the pending hosted API/recovery and real browser-wallet checks; historical CLI purchases and local fixtures do not prove those environments.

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

CI installs the locked npm graph and checksum-pinned Anvil 1.10.1, checks source completeness and all dependency advisories, runs custody/SQLite rehearsals and builds/tests the production web app. The local EVM installer supports Windows x64 and Linux x64; Solidity compilation uses offline lockfile-pinned solc 0.8.20. The Anvil migration removes the legacy Hardhat/elliptic graph and reproduces all four deployed contract artifacts byte for byte. Clean installation, the full zero-finding dependency audit, 26 contract tests, six deployment regressions and all four EVM suites passed in the primary worktree.
