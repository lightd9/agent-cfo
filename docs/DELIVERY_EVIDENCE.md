# Product delivery evidence — 7 December 2026

This is the current implementation record for PRODUCT_DELIVERY_PLAN.md. Historical chain proofs retain their original template-product identity.

## Current hosted checkpoint — 7 December, 19:42 UTC

The API is now running on Railway Free at https://agent-cfo-api-production.up.railway.app, deployment `b795986d-baeb-4b23-8cba-a881b8bcb359`, from curated release `73550fe0528df5d9ed41c2720f00ab526b87d913`. Public `/api/health` and `/api/position` returned 200: SQLite WAL/FULL healthy with its lease held, revision 41, autonomy disabled, no pending execution, historical revenue 10 and protected reserve 5 test USDC. Vercel's frontend remains at https://agent-cfo-six.vercel.app; connecting its API proxy and deploying the reference-demo delta are next, not established by this checkpoint.

The original local API was gracefully stopped before migration. Its verified 16,384-byte backup (SHA-256 `20afbaf29e70c9a7d48d09159b41082bde7a284a3cfa8578289a3a742a016c76`) was privately transferred to the 500-MB persistent Railway volume, restored into a new database path, and independently passed the hosted store/context validator. Restoration preserved revision 41 and both paid records. Only the operator runtime was uploaded; owner, buyer and model keys remain local. No paid plan, card, top-up or paid Render resource was selected. The account reports an active Free subscription; finite free allowance and sleep/cold-start behavior still apply.

The independent historical buyer's ORIGINAL signed request was replayed against HTTPS at 19:42 UTC. All persisted purchase fields, including its report and private retrieval credential, matched the retained original; legacy first-response position/execution telemetry was excluded because it was never stored as purchased content. Canonical purchased-record SHA-256: `6f269dab1ce880e630ffda55075cafa60dcbdc2f3e431943e2af8dc89c98e379`. Settlement remained `0x632dc210237ef05968a4a00dd4e745b02f423e16db68a54359a2df62903bb0c7`, and accounting stayed revision 41. No new signature, charge or sale occurred. This remains a legacy-template recovery proof.

The reviewed-reference demonstration is implemented with explicit seller and buyer opt-ins and the single pinned reference hash `df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68`. It retains original evidence/generation dates and `reference-reviewed` provenance; it makes no runtime model claim. New checks passed: 17 research/sample cases, 15 buyer cases, both typechecks and isolated signed-payment/replay/restart/legacy integration. Its hosted publication, funded buyer consumption and worker outcome have not yet been demonstrated. Real model generation remains blocked by the application's provider restriction.

The older checkpoint below is retained as history. Statements there about a local authoritative API, unavailable public API or Render being the default are superseded by this section. Historical test passes remain tied to their tested source, rather than attributed to later changes.

## Previous implementation checkpoint

| Gate | Observed result |
| --- | --- |
| Checked research reference | Reference Markdown and matching JSON exist, with five facts from retained official earnings tables and twelve hashed primary sources. Independent root review checked the late-filing notice and the extraction/period distinction. |
| Real writer | Server-only Responses structured-output integration implemented; eight focused research tests passed. The configured compatible provider lists the model but rejects direct application calls with HTTP403 client_not_allowed. No generated artifact or generation cost is claimed. |
| Immutable purchase | Order/nonce commitment, canonical authorization identity, original signed-terms hash, persisted artifact/order mapping, private entitlement and atomic pending allocation implemented. Isolated SQLite purchase integration passed, including real signatures, concurrent replay, restart, changed artifacts, legacy recovery and uncertain settlement. This fixture is not a public-facilitator purchase. |
| Machine consumption | One-purchase buyer and cited downstream memo implemented; twelve focused offline buyer tests passed. No new live research purchase has occurred. |
| Reader | Public checked sample, readable report/facts/citations, legacy reader and private receipt backup implemented. Browser new purchases paused pending real wallet verification. |
| Treasury | Existing historical independent payment/allocation receipts remain valid for their legacy product. New sale commit avoids source/model/debt reads; uncertain-settlement cash is held back from treasury spending. No new live worker outcome claimed. |
| Release | Curated source packaging and clean installation/build results are recorded in CLEAN_RELEASE_EVIDENCE.md. Concrete persistent-host configuration and restore-only startup are supplied in HOSTING.md and render.yaml. Public HTTPS/persistent hosting and hosted restart/restore remain unverified. |

## External dependencies

The user confirmed the only credited model key is restricted to programming clients. Its provider refuses the application's Responses request. A provider permitting application API use is required to complete real generation and consequently the real artifact purchase/worker demonstration. No alternative client identity is spoofed.

The user authorized GitHub publication and Vercel deployment, then explicitly rejected paid hosting. No paid Render service or disk was created. The curated source is on `codex/product-delivery-2026-12-07` in the existing private GitHub repository, with draft PR https://github.com/lightd9/agent-cfo/pull/1. Commit `1d00c0f7ff8c3219e6af3fc3fd8e5f25156b92bc` deployed successfully to https://agent-cfo-six.vercel.app (Vercel deployment `dpl_8qaSY2jZ1aXcL9tyoJ4ZJs9DQPNF`). Unauthenticated GETs of `/`, `/brief` and `/brief/read` returned 200; `/api/health` returned 502 because no hosted backend is configured. This proves frontend hosting, not a working payment API. A subsequent change bundles the checked public sample independently of API availability; it retains the original evidence dates/hash and advertises no sales on fallback. Its focused tests and web typecheck passed; deployment of that change is recorded separately when observed.

Browser automation was blocked by URL verification; official CLI device logins were completed by the user. A dedicated Neon resource `agent-cfo-db` was provisioned on the explicit `free_v3` plan while evaluating free durable storage; it is not connected to any app and contains no migrated accounting. No paid plan or automatic upgrade was selected. Current official Railway documentation advertises a free plan with a persistent volume, so its actual account eligibility is being checked before changing the SQLite architecture. The original local API/store remains authoritative. Hosted API availability, persistent-state migration, hosted restart/restore and final demo/submission remain open. Submission on the user's behalf is not authorized.

## Recovery and migration

The store accepts historical records without order fields and preserves their private retrieval and original signed-request recovery. New purchases require committed orders. Same-nonce changed authorization windows cannot erase an uncertain original attempt. All paid bytes and accounting are persisted together; post-settlement company-source, model and debt outages do not enter delivery.

The existing API was checked healthy, autonomy disabled and no pending treasury transaction. The exact API process was stopped, a verified SQLite backup was taken privately, and one updated API was started against the original store. Its revision remained 41, total historical revenue 10 and reserve 5. Both historical purchased templates were privately retrieved byte-for-byte, missing capabilities returned 404, and a separate backup copy loaded successfully through the new store validator with identical entitlements, requests, ledger, context and accounting. See LOCAL_RECOVERY_EVIDENCE.json. No lease/journal was deleted and no second funded treasury API was started.

The updated local sample endpoint returns the checked reference hash and saleAvailable=false. POST /api/brief returns 503 without a PAYMENT-REQUIRED header while no real generated revision is published. These checks establish safe local unavailability, not finished generation or a hosted release.

## Checks run in this implementation

- Research: eight focused tests passed; backend typecheck passed.
- Buyer: twelve focused tests passed.
- Order module: seven focused tests passed, including actual EIP3009 signing/recovery.
- Full unit suite: 123/123 passed using an ignored workspace TEMP/TMP directory for Windows child-process permission compatibility. An earlier migration-fixture dependency-copy failure was corrected before this full pass.
- API integration: updated general API, public-error/privacy and new research-purchase suites passed. Treasury/activity and backend de-risk suites also passed against the shared edits. The new SQLite suite intentionally disables treasury reads to prove purchased delivery does not depend on them.
- Frontend: typecheck and seven focused browser cases passed; installed Chrome desktop/mobile sample/reader inspection found no overflow or page errors. Treasury render fixtures additionally checked sourced/legacy earnings, receipt links, protected cash and disabled/blocked worker states. These are controlled local cases, not real browser-wallet authorization or hosted proof.
- Backend typecheck and payer/recovery CLI syntax/help checks passed. The final canonical replay regression additionally covers equivalent leading-zero uint encodings alongside casing, whitespace and JSON/base64 representations.
- Release source check initially found generated preview Next declarations; only known generated declaration paths are allowed. Final clean-clone verification is recorded separately in CLEAN_RELEASE_EVIDENCE.md.
- Four focused hosted-startup tests passed for hash-checked restore, full store/context verification, no overwrite and restore-only 503 without payment routes. This tests the launcher locally, not Render itself.
- Clean curated source commit `2f710e8e6192a8d3b927e119bc45e2c2397b81a2` passed `npm ci --no-audit --no-fund`, `npm run verify:release`, `npm run build` and `npm run test:web:smoke`. The lockfile was unchanged; only Next's generated type declaration changed after build. Later packaging/evidence-only changes are identified in CLEAN_RELEASE_EVIDENCE.md rather than attributed to those build results.
- A later complete clean-clone run passed those same four checks for capture commit `8e19212a502eaf6d0ba08a1635c6dc7a9d2fdbb4` (source-set SHA-256 `3fdd90fc34739a0baf253d1e88d8fc5ce8690fee7f3facaad364e92d13fabbca`); its metadata-only commit is `f60fdd9c25655aab7f001983ae45a1ee98d5f8a7`. The subsequent Vercel configuration, API-only hosting blueprint, packaging inclusion and hosting documentation are configuration changes, with focused checks recorded separately; the earlier clean build is not claimed as a build of those later bytes.
