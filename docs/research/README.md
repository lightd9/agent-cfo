# NVIDIA research evidence and refresh

The checked reference is [reference-brief.md](reference-brief.md), with equivalent immutable-payload JSON in [reference-brief.json](reference-brief.json). It is an editorial reference, not a claim that an LLM generated it. The sale gate rejects its `reference-reviewed` generation method. Its original hash remains in the JSON; do not edit an artifact in place to refresh it.

The source check on 7 December 2026 retrieved NVIDIA's official SEC submissions, companyfacts, relevant subsequent filings, and the furnished earnings exhibits. [evidence-pack.json](evidence-pack.json) records retrieval timestamps, source URLs, accession identities, source-file hashes, bounded excerpts and five extracted facts. The retained source files under `sources/` are the original public response bodies, named by SHA-256. `verifyEvidenceFiles` rehashes the bodies and repeats financial extraction before writing.

The latest companyfacts/10-Q covers July 2026. It is **not** the latest financial result. The reference instead uses the unaudited supplemental tables furnished with the 17 November earnings release for the quarter ended 25 October 2026. It also incorporates the 4 December late-filing notice and the intervening governance filings. The notice's internal-control conclusions are material downside evidence. A statement about controls must not be converted into an unsupported assertion that historical financial statements were misstated.

Numbers come from matching three-month columns in the consolidated income/cash-flow tables. The nine-month columns remain distinct. Dollar amounts in millions are converted to USD by deterministic code. Revenue growth and gross margin use the unrounded table values and are rounded to two decimals; the report labels them as calculations. The earnings release's duplicate financial tables and its rounded revenue headline are independently cross-checked. Unknown layouts or mismatched values stop the refresh.

NVDAc has a separate Coinbase token-reference panel with its own source timestamp, NAV, multiplier, calendar freeze status and availability. Its values are not evidence for company earnings and are never described as an exchange share price. A telemetry outage produces explicit unavailable/null values; it cannot fabricate fresh data or prevent existing purchased-product delivery.

## Deliberate refresh

Use the locked dependencies. The writer calls the Responses API with strict JSON-schema output; it has no treasury keys or signing authority. Put the model credential in the private root environment file locally, never in the browser, source tree or chat. Choose an enabled structured-output model using `OPENAI_RESEARCH_MODEL`. `OPENAI_BASE_URL` defaults to `https://api.openai.com/v1`; an explicitly configured compatible provider is recorded as `openai-compatible`, with its origin, rather than claimed to be OpenAI's hosted API. Optional `OPENAI_RESEARCH_EXTRA_HEADERS` is a JSON object of explicit `x-*` headers, for server-only provider configuration.

```powershell
node --env-file-if-exists=.env --import tsx scripts/refresh-research.mjs --evidence-only
node --env-file-if-exists=.env --import tsx scripts/refresh-research.mjs
node --env-file-if-exists=.env --import tsx scripts/refresh-research.mjs --publish
```

The default publication directory is `.private/research`; `RESEARCH_PUBLICATION_DIR` overrides it for the CLI and API. The first command retains public evidence without a model call. The second writes a validated candidate. `--publish` first withdraws new offers, checks current disclosures and telemetry, generates/validates, durably writes the immutable artifact, then atomically updates `current.json`. A failed refresh leaves offers withdrawn and prior purchased artifacts intact. No unpaid request runs the writer. `--saved-evidence` deliberately reuses the declared evidence timestamp; it does not claim a fresh source check.

Offer validation limits the disclosure discovery check to twenty-four hours. This is separate from the financial reporting period: quarterly numbers retain their actual dates, and bought reports remain valid after the new-offer check expires. A newly discovered unsupported earnings layout, source access failure, writer timeout/refusal, malformed output, unknown citation or numeric prose cannot publish a new saleable artifact. All narrative digits are rejected, keeping amounts/dates in checked deterministic fields. Shape and citation checks do not prove qualitative reasoning; independently review each generated candidate against the retained evidence before demonstrating it.

The provider usage record includes model, response identity, latency and token counts. Dollar cost stays unavailable unless operator-supplied provider rates are available (`OPENAI_INPUT_USD_PER_MILLION`, `OPENAI_OUTPUT_USD_PER_MILLION`); any estimate is labelled and is not a treasury payment.

## Observed model-provider blocker

On 7 December, the explicitly configured compatible provider at `https://api.xingchiapi.com/v1` authenticated `/models` successfully and listed `gpt-6.1-sol`. Its `/responses` rejected a real research-generation attempt and a minimal diagnostic request with HTTP 403, `permission_error`, `client_not_allowed`. The response says the service supports programming clients and does not support script/SDK direct access. No generated report was published, and no successful LLM synthesis is claimed. A credential/provider that permits the server-side Responses API is required to close that gate; client identity spoofing is not part of this implementation.

## Protocol reference and verification

The implementation follows the official [Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs), checked directly on 7 December 2026. `text.format` uses `type: json_schema`, `strict: true`, all fields required and `additionalProperties: false`; the application separately rejects refusals/incomplete output, validates citations and verifies facts. A provider returning JSON is not proof it supports these semantics.

Run the focused research tests with:

```powershell
node --import tsx --test test/research.test.ts
```

Local fixtures test API-shape handling, corruption, citations, comparable periods, freshness, immutable publication and withdrawal. They are not evidence that the real provider generated research or that a live buyer purchased it.
