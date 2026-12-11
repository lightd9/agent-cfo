# Agent CFO

**An agent that earns USDC from research and manages a stock-backed treasury on Base.**

I built Agent CFO around a practical question: once an agent earns money, how should it protect operating cash, repay its debt, and build collateral for its next credit request?

Agent CFO connects those decisions in one working loop. A separate machine buyer pays **5 Circle test USDC** through **x402** for an identified NVIDIA research brief. The buyer saves that report and produces a cited monitoring memo. The seller's deterministic CFO then applies a **50% reserve / up-to-30% repayment / at-least-20% stock allocation** policy to the confirmed proceeds, with treasury actions recorded on **Base Sepolia**.

The long-term goal is stock-backed working capital for agents, including compute expenses. This release demonstrates paid research, recoverable delivery, bounded treasury automation, collateral supply, and operator-confirmed borrowing and repayment using test assets.

[Explore Agent CFO](https://agent-cfo-six.vercel.app/) · [Read the research sample](https://agent-cfo-six.vercel.app/brief) · [Open the treasury](https://agent-cfo-six.vercel.app/overview) · [Inspect activity](https://agent-cfo-six.vercel.app/activity)

## The earning-to-treasury loop

1. **Prepare the product.** A dated research revision, its evidence, and its hash are validated and stored before a payment offer becomes available.
2. **Quote an exact purchase.** The API offers one report revision for 5 Circle test USDC on Base Sepolia. The buyer verifies the network, token, recipient, amount, dates, and report identity.
3. **Settle and verify.** The buyer signs a Circle EIP-3009 authorization. The seller verifies the x402 payment and independently checks the successful onchain receipt and matching Circle events.
4. **Deliver and consume.** The buyer receives the stored artifact, validates its SHA-256 identity, saves a private receipt, and produces a cited monitoring memo.
5. **Manage the proceeds.** The seller records the earning and its allocation together. Its bounded worker executes eligible repayments, test-stock purchases, and collateral supply.
6. **Keep the position inside policy.** Credit requests pass collateral, valuation, LTV, debt-ceiling, and calendar checks. Receipts and the durable ledger connect decisions to outcomes.

The sale is an economic input to the treasury, rather than a manually assigned revenue number. Setup transfers and borrowed USDC remain separate from earned revenue.

## What makes the CFO useful

| Capability | What it provides |
| --- | --- |
| Agent-to-agent paid delivery | A software buyer can purchase a specific report through HTTP payment terms and validate the delivered artifact. |
| Revenue allocation | Incoming sales have an explicit destination across operating reserve, repayment, and collateral growth. |
| Bounded automation | A deterministic worker selects eligible treasury actions under a fixed mandate, with observable state and receipts. |
| Stock-backed credit | The seller vault can borrow test USDC against supplied test-stock collateral within a 40% LTV ceiling. |
| Market-close protection | New borrowing pauses on the configured calendar, while valuation-age checks and de-risking rules constrain the position. |
| Purchase recovery | Retries, restarts, and restored backups return the same purchased revision without recording another sale. |
| Operator separation | Treasury operations use a restricted signer; the owner retains custody recovery and mandate control. |

### A five-USDC sale

| Allocation | Share | Treatment |
| --- | --- | --- |
| Operating reserve | 50% · 2.50 USDC | An accounting earmark inside the vault's cash balance. |
| Debt repayment | Up to 30% · 1.50 USDC | Applied to outstanding debt when execution is eligible. |
| Test stock | At least 20% · 1.00 USDC | Used to purchase tNVDAc; unused repayment allocation rolls into this amount. |

Recording an allocation and executing it are separate steps. Pending allocations remain visible when the NAV, reserve floor, stock budget, quote, or inventory prevents execution.

The reserve earmark is also separate from the vault's **minimum 20-USDC stock-purchase floor**. Stock purchases must satisfy both the application accounting protections and the vault's onchain constraints. Repayment can use vault cash to reduce debt; the reserve is an earmark rather than a separate escrow account.

## Autonomous operation and credit policy

The CFO is a deterministic policy worker. Research generation and language-model responses do not authorize treasury transactions.

With `AGENT_AUTONOMY_ENABLED=true`, the worker observes the authenticated API at a default **60-second interval**, with a minimum interval of 30 seconds. It processes at most one selected action per observation:

- Reconcile an already signed, unresolved transaction.
- De-risk an eligible position during the configured Friday/weekend window.
- Repay eligible debt when the risk threshold requires it.
- Execute pending earned-revenue allocations.
- Supply purchased test stock when enabled and the valuation is usable.

A verified custody mandate, healthy durable accounting, and the relevant balance/valuation checks gate new actions. The worker reports its enabled/running state, last observation, last action, and last error.

Borrowing is confirmed through the operator workspace. The current worker does not initiate loans. The NAV keeper is a separate process.

### Enforced vault limits

`AgentTreasuryVault` holds the seller's USDC, stock, and lending position. Its owner and automated operator are separate identities.

| Rule | Contract limit or requirement |
| --- | --- |
| Projected borrowing LTV | At most 40%, subject to tighter owner settings. |
| Total debt | At most 500 test USDC, including accrued interest. |
| Borrow valuation age | Source NAV at most 24 hours old, with a valid source timestamp. |
| Borrowing pause | Friday 18:00 UTC through Sunday 20:00 America/New_York, plus an owner-controlled pause. |
| Stock order | Default maximum 12 USDC per purchase. |
| Daily stock purchases | Maximum 20 USDC per UTC day. |
| Stock-purchase cash floor | At least 20 USDC retained after the purchase, subject to a higher owner floor. |
| Total stock allowance | Finite owner-authorized budget, reduced by purchases. |
| Quote protection | Positive minimum stock output and an unexpired deadline. |

The operator can supply, repay, borrow, and purchase stock through the fixed adapters. It cannot withdraw tokens or collateral, change the mandate, select arbitrary adapters, or execute arbitrary calls. The owner can tighten the mandate, revoke the operator, pause borrowing, and recover assets.

The calendar handles US Eastern daylight-saving transitions. The declared NAV freeze runs Friday 20:00 Eastern through Sunday 20:00 Eastern; borrowing pauses earlier for de-risking. The hub and stock desk have a separate 80-hour valuation window for their collateral operations. The vault's stricter 24-hour borrowing check still applies.

See [the custody mandate](docs/TREASURY_MANDATE.md) for exact authority and enforcement details.

## Research, evidence, and immutable revisions

The product answers:

> What do NVIDIA's latest available reported results show about growth, profitability, and downside risks?

The checked reference includes five financial facts, units and reporting periods, comparable-quarter calculations, an executive summary, bull and bear arguments, risks, and three observable thesis-change conditions. Each fact points to retained evidence. Narrative interpretation and NVDAc token-reference telemetry are presented separately.

The research pipeline discovers SEC filings, retains response bodies with SHA-256 hashes, extracts financial values deterministically, and preserves filing dates, reporting periods, and retrieval timestamps separately. Quarterly and year-to-date columns are handled explicitly. The Coinbase tokenized-stock HTTP API supplies separate read-only NAV/multiplier telemetry; it is not the source for NVIDIA business results.

The server-side writer supports Responses API structured output. Its prose must cite known fact/source IDs, while numerical facts and calculations remain deterministic. Shape and citation checks constrain output; source review remains part of assessing the analysis.

A deliberate refresh prepares and validates a new artifact before immutable publication. Unpaid requests and paid delivery do not invoke the model. Source or generation failure leaves the existing purchased artifacts intact.

### Current demonstrated research revision

| Field | Value |
| --- | --- |
| Revision | `nvda-reference-2026-12-07` |
| Method | Reviewed reference; fixed dated snapshot |
| Evidence checked | 7 December 2026, 12:36:44.872 UTC |
| Reporting period | Quarter ended 25 October 2026; furnished unaudited results |
| Artifact SHA-256 | `df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68` |

The demonstration serves this prepared reference through explicit seller and buyer opt-ins. A successful application model-generation run remains unverified because the configured providers rejected direct application calls. The writer exists, but the purchased report is not claimed as a live model-generated revision.

[Read the reference](docs/research/reference-brief.md) · [Inspect the JSON contract](docs/research/reference-brief.json) · [Review evidence and extraction](docs/research/IMPLEMENTATION_EVIDENCE.md)

## x402 payment and recovery

The payment contract uses **x402 v2**, the **exact** scheme, network **`eip155:84532`**, and Circle test USDC at `0x036CbD53842c5426634e7929541eC2318f3dCF7e`. Five USDC is `5000000` atomic units.

The API persists a report and an immutable buyer-specific order before returning HTTP 402. A checked EIP-3009 nonce commits to the order ID, report ID/hash, payer, network, asset, vault recipient, amount, unpredictable salt, and order timestamps. Unsigned request metadata cannot substitute a different artifact into the purchase.

The buyer authorization is verified, settlement is checked against the actual chain, and delivery requires the matching successful Circle `Transfer` and `AuthorizationUsed` events. Recovery preserves the original authorization and settlement identity. Historical facilitator-settled purchases retain their original recovery paths.

Canonical payment identity uses the token domain, payer, and authorization nonce. Equivalent encodings of an authorization do not create another sale. Confirmed sale, buyer entitlement, and pending allocation intent persist in the same durable snapshot. Unresolved payment attempts protect potentially received revenue from unrelated treasury spending.

Purchased delivery reads the stored revision independently of fresh source retrieval, model availability, or treasury debt observation. Existing signed attempts retain their order/artifact mapping after offer expiry or withdrawal. Original legacy purchases remain recoverable; fresh purchases require the current order commitment.

Retrieval uses the transaction hash **and a private recovery capability**. A public transaction hash alone is insufficient. The browser reader validates the report hash, supports private receipt import/export, and retains a recovered purchase locally.

### Machine buyer

`scripts/buyer-agent.mjs` runs one bounded task: **produce an NVDA monitoring memo**.

It verifies the seller and payment terms, uses a separate funded buyer wallet, and allows at most one 5-USDC purchase per task directory. It saves the signed authorization before submission and reuses that authorization on recovery. After delivery, it validates the schema, hash, dates, and sources, then saves the purchased report, private receipt, and cited memo.

The downstream memo is deterministic: it turns the purchased evidence into monitoring checks. The demonstration buyer is a configured participant; the transaction proves the payment boundary and working consumption flow.

## Architecture

```mermaid
flowchart LR
    E[SEC evidence] --> R[Prepare and validate research]
    R --> A[Immutable artifact]
    B[Machine buyer] -->|x402 offer and authorization| API[Seller API]
    A --> API
    API -->|Report and private receipt| B
    B --> M[Cited monitoring memo]
    API --> S[(Private SQLite)]
    W[Deterministic CFO worker] --> API
    API -->|Restricted operator| V[Base Sepolia vault]
    V --> H[Test lending hub]
    V --> D[Test stock desk]
    UI[Next.js workspace] --> API
```

| Area | Implementation |
| --- | --- |
| Interface | Next.js 16, React, TypeScript; public research and operator treasury views. |
| API | Node.js/TypeScript HTTP service, viem chain access, authenticated treasury mutations. |
| Accounting | Single-process SQLite, WAL journal, FULL synchronous durability, exclusive process lease, context-bound state checksums. |
| Execution | Signed transaction persistence before broadcast, receipt reconciliation, protected pending allocations. |
| Contracts | Solidity 0.8.20 custody vault, test lending hub, inventory desk, mirrored NAV feed, and market schedule. |
| Research | Retained SEC evidence, deterministic fact extraction, structured synthesis adapter, canonical artifact hashing. |
| Hosting | Vercel frontend with a server-side API proxy; one Railway API with persistent private SQLite/research storage. |

The owner key and buyer key stay outside the API deployment. `AGENT_API_TOKEN` authorizes operator mutations; it is not a wallet private key. The browser holds it in memory and clears it on reload. Public readers and machine buyers do not need operator access.

## Verified demonstration and receipts

The [hosted purchase proof](deployments/hosted-reference-purchase-2026-12-07.json) records a separate buyer purchasing the checked reference and consuming its exact artifact into a [monitoring memo](docs/research/hosted-monitoring-memo-2026-12-07.md).

| Outcome | Evidence |
| --- | --- |
| 5 test-USDC research payment | [Base Sepolia transaction](https://sepolia.basescan.org/tx/0xfe21e0c6a8dc65e736927fe7e724ffbab44a9d6390aad7f3fa38e60ed86e3da1) |
| 1.50 test-USDC debt repayment | [Repayment receipt](https://sepolia.basescan.org/tx/0x13015a9b54bb66021da9b4bdacc72231871eaa0ce508b9954b9891f32482b960) |
| 1.00 test-USDC stock purchase | [Purchase receipt](https://sepolia.basescan.org/tx/0x660cc7408c6404f0c433cc2c1701b966907b0bbb500b75dc413ed522900cb9bb) |
| Purchased stock supplied as collateral | [Supply receipt](https://sepolia.basescan.org/tx/0xacccc555f5e8662d9f1e14c4116aa5be767844fc93428b2a56c9baaaee536477) |
| Same purchased report after restart and verified-backup restore | [Hosted recovery evidence](deployments/hosted-reference-purchase-2026-12-07.json) |
| Browser receipt import, repeat retrieval, and reload persistence | [Deployed browser observation](deployments/recording-release-observation-2026-12-08.json) |
| Contract LTV rejection with positive control | [Read-only deployed check](deployments/hosted-ltv-check-2026-12-07.json) |

These are dated receipts, not current balance claims. Chain receipts establish transaction outcomes; worker attribution additionally uses the captured runtime observations and execution record.

The seller vault is [`0xCE7400035d7be9F4b777054C2004B050d97bc55b`](https://sepolia.basescan.org/address/0xCE7400035d7be9F4b777054C2004B050d97bc55b). Its [deployment manifest](deployments/sepolia-vault-2026-12-07T01-01-12-423Z.json) and [bytecode/mandate validation](deployments/sepolia-vault-2026-12-07T01-01-12-423Z.validation.json) identify the deployed contracts. Source changes do not upgrade existing bytecode.

## Development

### Local simulation

Node **24 or 26**, npm **10 or 11**, and the committed dependency lockfile are the supported setup.

```powershell
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev:agent
```

In another terminal:

```powershell
npm run dev:web
```

The web runs at `http://localhost:3000`; the API runs at `http://localhost:3001`. A fresh example configuration defaults to simulation. Simulation records carry their own labels and do not establish onchain settlement.

An existing testnet `.env` is preserved by the commands above. A funded seller must have one authoritative API/store owner; a second local seller must not be started against the hosted vault's retained configuration.

### Research refresh

The writer reads server-only `OPENAI_API_KEY`, `OPENAI_RESEARCH_MODEL`, and optional `OPENAI_BASE_URL` configuration. It requires a provider that permits application Responses API requests and the configured structured-output model.

```powershell
npm run research:refresh -- --publish
```

The command deliberately retrieves evidence, validates synthesis, and publishes an immutable revision. The API credentials never belong in browser variables or client bundles.

### Buyer and recovery

Buyer configuration uses a separate local `PAYER_PRIVATE_KEY`, the independently checked `X402_PAY_TO_ADDRESS`, and `AGENT_API_URL`. Private signed requests and receipt capabilities remain in the task directory.

```powershell
node --import tsx scripts/buyer-agent.mjs --help
```

For an existing task, recovery reuses its saved authorization:

```powershell
node --import tsx scripts/buyer-agent.mjs --task-dir .private/buyer-agent/nvda-monitoring --recover-only --verify-recovery
```

The API origin must match the original task. An empty checkout has no entitlement to another buyer's purchase. A new task directory represents a new purchase budget, not a workaround for uncertain settlement.

### Testnet deployment and hosting

[Deployment setup](docs/TESTNET_DEPLOY.md) covers separate owner/operator identities, test collateral, contract wiring, funding, NAV maintenance, and verification. [Accounting and recovery](docs/ACCOUNTING_STORE.md) covers migration, leases, verified backups, and interrupted execution.

[Vercel setup](docs/HOSTING_VERCEL.md) and [Railway setup](docs/HOSTING_RAILWAY.md) describe the split hosting arrangement. The frontend uses server-only `AGENT_API_URL`; the API owns the private persistent volume. The documented free hosting deployment has finite allowances and sleep/cold-start behavior.

## Verification

```powershell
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
```

The EVM tooling uses checksum-pinned Anvil 1.10.1 and pinned solc 0.8.20. The suites cover custody permissions, payment/order binding, accounting, uncertainty/replay, worker decisions, valuation/calendar rules, and browser recovery. These commands describe available checks, not a claim that the full suite passed for every later commit.

[Validation status](docs/VALIDATION_STATUS.md) records dated results and remaining failures. [Clean-release evidence](docs/CLEAN_RELEASE_EVIDENCE.md) identifies the scope of each captured source verification. [Delivery evidence](docs/DELIVERY_EVIDENCE.md) separates local fixtures, public-chain receipts, browser observations, and hosted persistence checks.

## Current release boundaries

| Area | Demonstrated scope |
| --- | --- |
| Network and assets | Base Sepolia writes using Circle test USDC and tNVDAc. Mainnet supplies read-only reference telemetry. |
| Stock and lending | tNVDAc is a test token; the lending hub and stock desk are project-built test contracts. The test hub has no liquidation mechanism. |
| Research | Prepared, source-checked reference with preserved evidence dates. A successful application model-generation run remains open. |
| Autonomy | Eligible revenue allocations, repayment/de-risking, reconciliation, and optional supply. Borrowing uses operator confirmation. |
| Compute | Working-capital product direction; compute-vendor payments are not integrated. |
| Browser purchase | Paid-report recovery is demonstrated. New browser-wallet checkout remains disabled pending actual signing verification. |
| Evidence | A configured machine buyer and recorded testnet transactions demonstrate behavior; they do not establish customer demand. |

[Product delivery plan](docs/PRODUCT_DELIVERY_PLAN.md) · [Technical demo guide](docs/DEMO_SCRIPT.md) · [Recording map](docs/SUPADEMO_RECORDING_MAP.md) · [Submission checklist](docs/SUBMISSION_CHECKLIST.md)
