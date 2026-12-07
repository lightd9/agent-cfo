# Research implementation evidence — 7 December 2026

This is the earlier research-pipeline checkpoint. Its source checks and provider failure remain valid; its then-unfinished live-purchase status is superseded by [current delivery evidence](../DELIVERY_EVIDENCE.md) and the [hosted purchase/recovery proof](../../deployments/hosted-reference-purchase-2026-12-07.json). The explicitly approved, pinned reviewed-reference path has now completed a real hosted purchase, memo, worker outcome and restored recovery. Actual model generation remains unfinished.

## Completed source and reference work

- `reference-brief.md` and `reference-brief.json` contain one full, source-checked NVIDIA report, five financial facts, executive summary, two bull arguments, two bear arguments, three risks and three observable thesis-change conditions. The separate NVDAc snapshot is explicitly token telemetry.
- Reference artifact SHA-256: `df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68`. Method `reference-reviewed`; it deliberately fails the real-model sale gate.
- `evidence-pack.json` records twelve original official-source response bodies, their content hashes, public URLs, filing identities, publication/reporting dates, retrieval times and bounded excerpts. Financial fact extraction repeats against the hashed source bodies; the matching earnings-release table and rounded revenue headline are cross-checked independently.
- The disclosure discovery check occurred at `2026-12-07T12:36:44.872Z`. The latest financial earnings release was furnished on 17 November, reporting the quarter ended 25 October. The newest relevant filing was the 4 December late-filing notice. The latest filed quarterly report and companyfacts covered an older quarter; they were not silently presented as the newest earnings.

## Exact original financial evidence

All five facts derive from [NVIDIA's unaudited supplemental financial information](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/supplementalfinancialinfor.htm), furnished as Exhibit 99.3 to the [17 November Form 8-K](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/nvda-20261117.htm), accession `0001045810-26-000088`. Their duplicate consolidated tables appear in the [earnings release, Exhibit 99.1](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/q3fy27pr.htm). The [CFO commentary, Exhibit 99.2](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000088/q3fy27cfocommentary.htm), supports the operating interpretation and forward-looking risk discussion.

| Checked fact | Current three months ended 25 Oct 2026 | Comparable three months ended 26 Oct 2025 | Source check |
| --- | --- | --- | --- |
| GAAP revenue | USD 115,844 million | USD 57,006 million | Consolidated income statement, Revenue row, first two columns |
| Revenue growth | 103.21% | Comparison uses the revenue values above | `(115844 / 57006 - 1) × 100`, rounded to two decimals |
| GAAP gross margin | 74.82% | 73.41% | Gross profit USD 86,676m / revenue USD 115,844m; prior USD 41,849m / USD 57,006m |
| GAAP diluted EPS | USD 2.70 per share | USD 1.30 per share | Consolidated income statement, diluted net income per share, first two columns |
| Operating cash flow | USD 48,253 million | USD 23,750 million | Consolidated cash-flow statement, net cash provided by operating activities, first two columns |

The other columns are nine-month figures and were deliberately excluded from these quarterly comparisons. Exact quarter starts are not asserted because the earnings table supplies period ends. Model prose cannot supply alternative numeric values: the code supplies facts and rejects digits in generated prose. That restriction supports deterministic validation; it does not itself prove qualitative analysis.

The parent implementation agent independently opened and inspected the retained latest late-filing notice and the financial table structure in this session. The reported statement was checked narrowly: the [4 December NT 10-Q](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000095/q3fy27nt10-q.htm), accession `0001045810-26-000095`, reports material internal-control weaknesses and an ongoing independent investigation, and says the weaknesses did **not** result in a misstatement of previously issued historical consolidated financial statements. The report preserves that distinction. The [23 November governance filing](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000090/nvda-20261122.htm) reports reinstatement of the chief executive; it is not treated as proof of completed control remediation or a closed investigation.

Other current sources are the [SEC submissions JSON](https://data.sec.gov/submissions/CIK0001045810.json), [companyfacts JSON](https://data.sec.gov/api/xbrl/companyfacts/CIK0001045810.json), the [12 November governance filing](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000082/nvda-20261111.htm), [3 September acquisition filing](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000078/nvda-20260902.htm), [26 August earnings filing](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000073/nvda-20260826.htm), and [latest filed quarterly report](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000075/nvda-20260726.htm). Their complete body hashes and paths are in the evidence pack.

## Actual provider attempt and external blocker

The user configured a private key locally and explicitly selected the OpenAI-compatible provider `https://api.xingchiapi.com/v1`, model `gpt-6.1-sol`, Responses wire protocol and the provider's named actor header. The implementation sent the key only as an Authorization bearer header to that user-selected origin. No key, raw private configuration or signed payment data was printed or written to this source evidence.

- Authenticated `GET /models`: HTTP 200; the model list included `gpt-6.1-sol`.
- Actual grounded strict-schema `POST /responses`: HTTP 403. No report was published.
- Minimal `POST /responses` diagnostic: HTTP 403, error type `permission_error`, error code `client_not_allowed`.
- Sanitized explanation translated from the provider: it supports named programming clients, and does not support script/SDK direct connections or third-party chat clients. The user confirmed this is the only currently credited key and that it is restricted to coding clients. No attempt was made to spoof an approved client.

The exact remaining dependency is a provider credential that permits this server-side structured Responses call. An authenticated model listing is not successful generation. Generation latency and token cost for a completed report are therefore unavailable. No API pricing was invented; this work did not submit a compute-vendor treasury payment.

## Implemented checks and boundaries

The modules implement bounded official retrieval, checksum retention, comparable-quarter extraction, strict Responses schema, citation/date validation, numeric separation, canonical artifact hashing, durable immutable publication, explicit withdrawal and a separate offer-only twenty-four-hour disclosure-check gate. Source/model failure cannot publish a new saleable artifact. Purchased artifacts can validate/recover after that offer freshness window. Nothing calls a model on unpaid HTTP requests.

The official [OpenAI Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs) was retrieved directly in this session. Retrieved documentation body SHA-256: `a92d6c9a89c434728285f07c8a6493a897a4caee8a1af434a48a5bc6bea7c333`; the [models index](https://developers.openai.com/api/docs/models) body SHA-256 was `094e2a58645f35324410c73c3cc948bef6c770335423ba2e3db0310192067c8c`. These describe the API protocol, not permission to use a third-party provider.

Validation run in this session: `node --import tsx --test test/research.test.ts` passed all eight tests; `npm --workspace apps/agent run typecheck` passed after the research implementation and narrative-injection guard. The tests independently rehash the twelve retained bodies, re-extract all five figures, reject column ambiguity, changed hashes, unknown citations, numeric prose, mismatched period kinds and unseen disclosures, and exercise provider failures, schema injection, immutable publication, withdrawal and old-revision validity. Fixture-generated artifacts are test data and do not close the real-model gate. Live settlement, buyer consumption and hosted restart remain separate product/release checks owned by the main implementation task.
