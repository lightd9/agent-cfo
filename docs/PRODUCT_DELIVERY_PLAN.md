# Agent CFO: product delivery plan

Decision date: 7 December 2026. This is the implementation plan, not a claim that its unfinished features already exist.

## 1. The product we are finishing

**An agent buys a sourced NVDA Research Brief for 5 USDC through x402. The seller delivers a useful report, then its CFO directs the earned money into reserve, debt repayment and bounded stock purchases.**

The hackathon implementation uses Circle test USDC and test stock on Base Sepolia. Mainnet token data remains read-only. The research concerns NVIDIA's business; the token-reference section concerns NVDAc. Those are distinct subjects.

The intended buyer is a developer's research or treasury agent that needs a concise, inspectable NVDA update. The first demonstrated buyer will be a separately configured machine client with its own wallet and a single-purchase budget. That is a demonstration participant, not evidence of customer demand.

Success means a reviewer can see an actual report, trace its factual claims to primary sources, watch a machine purchase and consume it, and verify what happened to the proceeds. Connecting an LLM without those outcomes does not complete the product.

## 2. Scope decisions

| Keep and finish | Exclude from this release |
| --- | --- |
| One product, NVDA, one 5-test-USDC price | Multiple stocks, subscriptions and an open-ended research assistant |
| Primary-source company facts plus clearly labelled analysis | Model-invented figures, unsupported price targets and personalized portfolio advice |
| Machine purchase, readable report, structured JSON and private recovery | Autonomous trading by the buyer or claims of existing paying customers |
| Existing vault, lending hub, stock desk, policy and accounting | New protocols, mainnet execution, real securities purchases or production lending claims |
| Bounded seller allocation automation | Autonomous new borrowing, compute-vendor payments and a generalized CFO platform |
| Focused buyer/report improvements and a clear treasury outcome | Another dashboard redesign, branding exercise or feature expansion |

The research model receives evidence and produces text. It receives no wallet keys, cannot change policy and cannot submit treasury transactions. All spending and allocation limits remain deterministic.

## 3. Starting point

The existing project has implemented testnet x402 settlement, separate buyer payment, vault custody, borrowing limits, repayment, stock purchase/supply, private retrieval and restart/backup recovery. Recorded evidence is in `docs/VALIDATION_STATUS.md` and `deployments/independent-purchase-2026-12-07.json`.

What is missing is the research product itself: primary-source ingestion, actual grounded synthesis, a useful report layout, and a buyer that consumes the report. A real browser-wallet flow, a live autonomous allocation run and public persistent hosting also need their own proof. Most release-critical source is currently modified or untracked; a clean-clone release has not been established.

One current ordering problem must change: the brief route settles payment before fetching reference data and constructing content, and a later debt-read failure can prevent delivery. Source retrieval, generation and treasury observation must leave the post-payment delivery path.

## 4. Build order and completion gates

Work proceeds in this order. A milestone is complete only when its stated evidence exists. Research preparation and the buyer/report work can proceed in parallel after their shared artifact contract is fixed; live release waits for the payment and recovery gates.

### Milestone 1 — Produce one brief worth demonstrating

First create a reference report from checked evidence, before wiring generation or taking another payment. It answers: **What do NVIDIA's latest available reported results show about growth, profitability and downside risks?**

The report must contain:

- A short executive summary, reporting period, evidence-check time, generation time and product revision.
- Three to five material company facts with units, comparable periods and direct source references. Candidate facts include revenue, growth, margin, diluted EPS and operating cash flow; only reliably supported fields are included.
- At least two bull arguments, two bear arguments and three key risks. Separate reported facts from calculations, assumptions and interpretation.
- Three observable developments that would strengthen or weaken the thesis.
- A separate NVDAc reference panel with NAV, multiplier, source timestamp and availability/freeze status. Never label NAV as the exchange price of NVIDIA shares.
- Source links and limitations, including any newer disclosure that the report has not incorporated. Include the educational disclaimer and the testnet boundary.

**Done when:** one readable report and its equivalent JSON exist, every numeric claim can be checked against retained evidence, and the report adds specific company information beyond the current generic AI-demand sentence. Independently review claims and reasoning against the source pack; a model approving its own output is insufficient.

### Milestone 2 — Build the evidence and writing pipeline

Use NVIDIA's SEC submissions/companyfacts and its available filings or earnings release for company evidence. Use Coinbase token telemetry and the existing feed-maintenance path only for their respective token/NAV purposes.

Retain an evidence pack containing original source data or relevant excerpts, document URL, filing identity, publication/reporting dates, retrieval time and a content hash. Extraction must preserve units, annual versus quarterly periods and year-to-date values. Growth comparisons must use comparable periods.

Pass only that bounded evidence pack to a server-side OpenAI writer. Require structured output, valid source IDs and the report sections above. Validate numeric claims against extracted facts and validate source references in code. Schema compliance does not establish factual correctness. Source text is evidence, never instructions to the model.

Publish an immutable artifact only after validation: `artifactId`, schema version, timestamps, source manifest and a hash of the canonical report payload. Exclude payment details and private recovery credentials from that hash. Generate a new revision on a deliberate refresh, then reuse that revision for purchases until replaced or withdrawn. Do not incur a new model call on every unpaid request.

A refresh checks for new issuer disclosures and token telemetry. Financial reporting periods and token NAV have different freshness rules; do not apply the borrowing feed's 24-hour limit to a quarterly filing. Older evidence must retain its actual dates. If a newer material disclosure cannot be incorporated, withdraw the current offer rather than advertise it as current. Existing purchases remain retrievable.

Source access is a real dependency: official SEC JSON was accessible during planning, while issuer/SEC HTML encountered access blocks. Use supported official retrieval, bounded retries and retained snapshots. A manually acquired official snapshot may be used if its origin and dates are explicit. An undated fallback or fabricated fresh result cannot pass.

**Done when:** the real model produces a report grounded in a saved evidence pack; missing evidence, model timeout/refusal, malformed output or failed validation cannot publish a saleable artifact. Record generation latency and API cost. These are development costs, not vendor payments performed by the treasury.

### Milestone 3 — Sell that exact artifact reliably

Preserve `POST /api/brief`, the fixed x402 price, settlement verification and private retrieval. Add a versioned offer/order contract that identifies the prepared artifact before the buyer signs.

The sequence is:

1. Prepare, validate and persist the full report.
2. Return HTTP 402 with payment terms, artifact identity/hash, as-of information and an expiring order. If no valid report exists, return unavailable without inviting payment.
3. Bind the order and artifact to the buyer authorization. Use a checked nonce commitment to the order ID, artifact hash, payer, network, asset, recipient and amount, with an unpredictable order salt. Verify that commitment before settlement; do not rely on unsigned resource metadata or an editable request body. Exercise this with the real facilitator before release.
4. Persist the order/authorization association before submitting settlement. Enforce uniqueness by the canonical authorization identity and settlement transaction, so equivalent re-encoded requests cannot create another sale or change the artifact.
5. Confirm settlement, then durably commit the sale, private entitlement and pending allocation intent exactly once. Protect that cash from other treasury spending until earmarks reconcile. Deliver the stored report without calling sources, a model or the treasury debt reader.
6. Replays and authenticated retrieval return the same artifact and hash. A newer report never silently replaces an old purchase.
7. Reconcile the sale into CFO earmarks separately and idempotently. A treasury dependency failure leaves allocation pending with a reason; it cannot withhold the purchased report or double-count the sale.

Retain the immutable mapping for outstanding orders. Expiry or withdrawal stops new sales but cannot cancel delivery/recovery for a settled payment or replace its artifact. If an already-signed authorization settles after an offer expires, recover the original purchase. Never discard an uncertain attempt merely because its offer expired.

Existing purchased templates must remain accessible as explicitly labelled legacy artifacts. Preserve their original-request replay/reconciliation, including journaled attempts without an order or committed nonce. Apply the new commitment requirement to new offers; reject fresh purchases using the retired legacy format. Back up and migrate the store without rewriting historical accounting or deployment context. Both the browser and machine client must preserve the original order and signed request for recovery.

**Done when:** one purchase returns the advertised revision; a lost response, crash, concurrent retry and alternate encoding of the same authorization recover that same purchase without another charge, entitlement or revenue increment. A source/model/debt outage after settlement cannot change the purchased content. Durable recovery covers a lost HTTP response; immediate network delivery cannot be guaranteed.

### Milestone 4 — Make a machine buy and use the product

Extend the existing payer client into a small buyer workflow with the explicit task: **produce an NVDA monitoring memo from the purchased research.**

It must inspect the offer, enforce a maximum of one 5-test-USDC purchase, validate the network/asset/recipient and use a wallet distinct from seller owner, operator and vault. Save the original signed request before submission. Recover uncertainty before authorizing any new purchase.

After delivery, validate the artifact identity, content hash, schema, dates and source references. Save the report and receipt privately. Produce a separate cited monitoring memo containing supporting facts, counterarguments and conditions to watch. The buyer's synthesis can use an LLM, but it has no trading authority and cannot increase its payment budget.

Show the buyer's task, terms, payment, consumed artifact hash and resulting memo in a clear execution log. Call this a configured demonstration buyer. Do not imply it independently discovered demand or decided the report was worth $5.

**Done when:** a single command performs the real 402/payment/delivery flow and creates the validated report plus a useful downstream memo. Printing the seller's thesis sentence alone does not pass.

### Milestone 5 — Make the buyer and CFO outcomes visible

Improve only the screens needed for this loop:

- `/brief`: actual sample, report contents, evidence dates, price, network and machine-client instructions. Unsupported requests are refused before payment.
- `/brief/read`: a designed report with readable sections, clickable citations, separate fact/analysis labels and the purchased version. Replace the current generic object dump.
- Receipt/recovery: payment, report hash, private receipt backup and a clear way to retrieve the original purchase.
- Treasury: last confirmed sale, reserve earmark, pending repayment/stock, automation status, next action or blocking reason, and separate confirmed execution receipts. Historical activity is labelled as history.

Keep research refusals honest: another stock, unsupported claims and portfolio/trade execution are outside this product. An “80% in one stock” request is outside scope; do not invent a 40% concentration rule. Separately demonstrate the CFO's genuine 40% debt/collateral LTV guard in a controlled test.

Run the existing allocation worker against one deliberate test sale. Record the $2.50 reserve earmark, up to $1.50 debt repayment and at least $1 stock allocation. If debt is zero, its share rolls to stock; nothing is invented to match a script. Record actual repayment, stock acquisition and supply receipts, or an explicit pending reason. Preserve the vault reserve floor, budget, quote and freshness checks.

**Done when:** the buyer can read and recover the real report, and the seller's worker produces a visible receipt-backed treasury outcome. A privately operated console may use the existing operator token; buyers and public reviewers do not receive that token. No browser receives the backend secret automatically.

### Milestone 6 — Release a reproducible, presentable build

Package all required source, migrations, lockfile and scripts. Exclude secrets, buyer capabilities, signed outboxes, private databases and temporary artifacts. Run the release checks and relevant research/payment/recovery tests, then verify installation and build from a clean checkout.

Host the web/API on HTTPS with correct public x402 resource URLs, one API process and a persistent private SQLite volume for artifacts, entitlements and accounting. Keep the model key and operator signer server-side; keep the vault owner's key outside the API. Confirm startup migration, service restart, private retrieval and a verified backup/restore against the hosted configuration.

Make the machine-client route the primary demonstration. Verify real browser-wallet checkout if that control is shipped publicly; fixture tests are insufficient. A public reviewer should be able to inspect a clearly labelled sample and historical proof without needing an operator secret or funding a wallet.

**Done when:** a second person can follow the quickstart, understand what is sold, inspect its evidence and reproduce the client workflow. The public URL, clean-clone result, demo recording and submission materials are ready. Check the official track requirements before publication. No submission or public post is sent merely because this plan exists.

## 5. Required failure tests

| Case | Passing behavior |
| --- | --- |
| Missing/stale required evidence; model timeout/refusal/invalid output | No new saleable artifact; no charge offered for unavailable research |
| Failed artifact/order persistence | No settlement attempt |
| Unsupported research or portfolio request | Clear refusal before payment, without a fictional concentration limit |
| Artifact/order swapped after authorization | Rejected; payment cannot be reassigned |
| Successful purchase | One charge, one sale, one entitlement; advertised hash matches delivered report |
| Lost response, process crash or equivalent concurrent retries | Original purchase recovered exactly once |
| New revision published | Old buyer still retrieves the original version |
| Offer expires/withdraws during a settlement attempt | Settled or uncertain original payment retains its mapping and recovery path |
| Legacy paid template or journaled attempt after migration | Retrieval/replay/reconciliation preserved; fresh legacy-format purchase refused |
| Missing/wrong private capability | No paid content exposed |
| Debt/NAV/desk unavailable after sale | Purchased report still delivered; treasury work remains honestly pending |
| Allocation reconciliation waits | Unreconciled revenue is protected from other treasury spending |
| Buyer consumes report | Saved memo cites facts in the exact purchased version |
| Hosted restart and verified restore | Same report, entitlement and accounting remain available |

Existing contract, deployment and accounting suites remain release gates. Add focused tests for new behavior; do not spend the product work repeating unrelated audits with no new failure or code change.

## 6. Three-minute demonstration

| Time | What the viewer sees |
| --- | --- |
| 0:00–0:25 | The product, intended machine buyer, actual report sample and primary sources; testnet boundary visible |
| 0:25–1:10 | Buyer task → 402 terms → one authorization → confirmed payment → purchased report/hash |
| 1:10–1:40 | Report facts/citations, bull/bear reasoning and the buyer's resulting monitoring memo |
| 1:40–2:25 | Seller reserve/pending split → bounded worker action → repayment/purchase/supply receipts and updated position |
| 2:25–2:45 | One genuine refusal or policy guard, with its actual reason |
| 2:45–3:00 | Retrieve the same purchased report without another charge; close on the completed research-to-revenue-to-treasury loop |

Record baseline values first. Do not fabricate current data, customer demand, profits, trade execution or an automatic action that was performed manually. If a required live step fails, fix that step before recording a completed-flow claim.

## 7. Implementation map and immediate next deliverable

| Work package | Main code areas |
| --- | --- |
| Evidence extraction, report contract and grounded writer | New research modules under `apps/agent/src`; replace unused/inaccurate product specification in `x402-service.ts` |
| Immutable artifacts, offers and entitlements | `store.ts`, `brief-access.ts`, `server.ts`; backward-compatible store migration |
| Order-bound settlement and exactly-once accounting | `x402.ts`, `brief-access.ts`, payment-safety helpers and brief route |
| Machine buyer and monitoring memo | `scripts/pay-brief.mjs`, recovery client and a focused buyer-agent entry point |
| Readable product and outcome screens | `app/brief`, `components/brief-library.tsx`, existing workspace panels |
| Seller worker proof and release | `autonomy.ts`, focused integration/browser tests, deployment configuration and submission docs |

**The next deliverable is Milestone 1: one complete, source-checked NVDA brief and its JSON contract.** Once it passes review, implement the real generator and immutable sale path against that concrete example. A new slogan, another placeholder or an API-key field does not satisfy this milestone.

## Technical references

- Existing source and evidence: `README.md`, `docs/VALIDATION_STATUS.md`, `docs/TREASURY_MANDATE.md`, `docs/ACCOUNTING_STORE.md`, the current brief handler and public deployment proofs.
- [NVIDIA SEC submissions](https://data.sec.gov/submissions/CIK0001045810.json) and [companyfacts](https://data.sec.gov/api/xbrl/companyfacts/CIK0001045810.json): official issuer evidence discovery and structured facts. Availability does not establish that extraction or every field has been verified.
- [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs): schema-constrained generation; application code still handles refusals/errors and validates business rules and factual support.
