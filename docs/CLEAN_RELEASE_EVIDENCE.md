# Clean release reproduction evidence

The full clean-clone check passed for the reviewed-reference implementation. A later RPC reliability delta has focused validation and an actual hosted clean install/backend build; the full four-command clean check was **not rerun for that delta**. These are separate source captures.

## Complete clean-clone run

Capture commit: `0f08f4c3bbeab78310c64eb18a91c038f55d57de`. Source-set SHA-256: `6aacfc91e1ce9f4d263c4d61e3b3fad3a468fc1ccc44646fcfddbee9b28861de`. Inputs: **249 files**. Node: **v26.13.1**; npm: **11.20.0**. The private result was created at `2026-12-07T19:47:05.277Z`.

| Command | Started (UTC, 7 December 2026) | Result | Elapsed milliseconds |
| --- | --- | --- | --- |
| `npm ci --no-audit --no-fund` | 19:47:12.839 | Passed | 1,049,722 |
| `npm run verify:release` | 20:04:42.955 | Passed | 7,811 |
| `npm run build` | 20:04:51.002 | Passed | 162,425 |
| `npm run test:web:smoke` | 20:07:33.592 | Passed | 25,757 |

The clone started clean. The lockfile remained unchanged. Only Next's generated `apps/web/next-env.d.ts` changed after build. Metadata-only commit: `8dcdc7a8a6056ccdd1562247f3334bf091e98fec`; it records results and is not the tested source commit. Exact operator-local record: `.private/release-result-2026-12-07T19-46-31-956Z.json`.

## Later RPC source capture and hosted build

Capture time: `2026-12-07T20:21:33.834Z`. Capture commit: `c747646e34c3c21a2b00472166928b7481636aa2`. Source-set SHA-256: `18182f6b2dea653cbd6dd14f9b8768d11fdc05bf90479ba941eb9f0199ced54c`. Inputs: **252 files / 11,873,834 bytes**. The clone started clean. This source-only capture ran no npm install/build/smoke commands; its result has an empty `checks` array. Metadata-only commit: `a4c8c69d4c4f73653bf47a3ddd06dfd3e796a5f5`. The capture plus two generated metadata files contains 254 tracked files; 252 is the hashed input count.

The delta adds bounded RPC retry/serialization behavior and focused app/test changes, the read-only hosted LTV proof and the manifest. Fourteen focused tests, backend typecheck and review passed. Railway subsequently performed its actual clean locked installation and backend production build. Current API deployment source: `794eb269f81749a0889194fcb8e2115edf7536bb`; unchanged frontend deployment source: `c01018eac16e1115297e45f31fa63c91a56edf28`. These deployment commits are not presented as having passed a fresh full web build/smoke run. Later evidence/documentation edits require their own final capture if released.

## Source and evidence boundaries

The generated [source manifest](RELEASE_SOURCE_MANIFEST.json) and this evidence document are outside the hashed input set. Packaging retains modified/untracked implementation without staging, resetting, stashing or replacing the original working checkout. Environment files other than the blank example, identities, buyer capabilities/signed requests, journals, databases, build output, temporary files and the old non-runtime Word guide are excluded.

The curated branch `codex/product-delivery-2026-12-07` is in **private** `lightd9/agent-cfo` with [draft PR #1](https://github.com/lightd9/agent-cfo/pull/1). Public repository visibility has not been authorized. A clean local clone proves source-package installation/build; second-person access to the private repository is separate.

Hosted settlement, machine consumption, worker receipts, restart and verified restore have independent [purchase proof](../deployments/hosted-reference-purchase-2026-12-07.json). The hosted sample/treasury/recovery forms were visually inspected. Actual model generation, real browser-wallet signing, end-to-end paid-browser reader recovery, final recording, final evidence-only capture and second-person quickstart remain separate gates. See [delivery evidence](DELIVERY_EVIDENCE.md).


## Final complete clean-clone verification

The preceding sections are retained exactly as historical checkpoint records. This later checkpoint completes a fresh four-command clean-clone run for the final documentation, proof, memo and public-brief source captured below. Earlier open-gate statements above do not supersede this later packaging result; model access, browser signing, second-person access and recording remain separate gates.

Source capture: 2026-12-07T21:08:03.830Z. Tested source-capture commit: `4323a9c7e89d574e5395078bb5f7c328c0017608`. Source-set SHA-256: `8f109befc13d8fefc0de619bf98825b32e8d951e3473118304e458ec4367b9a2`. Inputs: **257 files / 11894177 bytes**; 259 tracked files including the two generated records. Node: **v26.13.1**; npm: **11.20.0**.

| Command | Started (UTC) | Result | Elapsed milliseconds |
| --- | --- | --- | --- |
| `npm ci --no-audit --no-fund` | 2026-12-07T21:08:19.932Z | Passed | 226089 |
| `npm run verify:release` | 2026-12-07T21:12:06.217Z | Passed | 4569 |
| `npm run build` | 2026-12-07T21:12:10.946Z | Passed | 93264 |
| `npm run test:web:smoke` | 2026-12-07T21:13:44.470Z | Passed | 17322 |

The clone started clean; the lockfile remained unchanged. Git status after build: clean. The verification clone remains at the source-capture commit; the evidence is added afterward in metadata-only commits. Exact local result: `.private/release-result-2026-12-07T21-08-02-758Z.json`.

The complete earlier evidence document is preserved byte-for-byte at the beginning of this document (3826 bytes; SHA-256 `a37de120167407783838f3f38f71a7da383cac65e01cdfc838f7890cb6905f8b`). The original working checkout remains unstaged and intact. No runtime identities, model/provider credentials, signed buyer requests, recovery capabilities, accounting databases or build output are included in the curated tree. Both public evidence copies match their retained purchase-proof and memo bytes.

The final source hash covers the runnable source, complete documentation, public historical purchase proof, consumed monitoring memo and release observation. The generated manifest and this cumulative evidence remain outside their own hashed input set. Publishing this tree does not itself deploy it; API and frontend deployment commits retain their separate evidence. A private repository publication does not establish second-person access or authorize a visibility change, public post or submission.


## Final complete clean-clone verification

The preceding sections are retained exactly as historical checkpoint records. This later checkpoint completes a fresh four-command clean-clone run for the final documentation, proof, memo and public-brief source captured below. Earlier open-gate statements above do not supersede this later packaging result; model access, browser signing, second-person access and recording remain separate gates.

Source capture: 2026-12-08T18:22:24.255Z. Tested source-capture commit: `fe511d33eba7c8d06be294c0a4476f71fe452c95`. Source-set SHA-256: `0e9005b6df3a11f1f13ede006bf4d49fb6d43c418f878ad51d9343a70f1204e5`. Inputs: **298 files / 12221071 bytes**; 300 tracked files including the two generated records. Node: **v26.13.1**; npm: **11.20.0**.

| Command | Started (UTC) | Result | Elapsed milliseconds |
| --- | --- | --- | --- |
| `npm ci --no-audit --no-fund` | 2026-12-08T18:22:43.308Z | Passed | 1545125 |
| `npm run verify:release` | 2026-12-08T18:48:29.326Z | Passed | 7622 |
| `npm run build` | 2026-12-08T18:48:37.130Z | Passed | 218207 |
| `npm run test:web:smoke` | 2026-12-08T18:52:15.537Z | Passed | 21845 |

The clone started clean; the lockfile remained unchanged. Git status after build: clean. The verification clone remains at the source-capture commit; the evidence is added afterward in metadata-only commits. Exact local result: `.private/release-result-2026-12-08T18-22-22-571Z.json`.

The complete earlier evidence document is preserved byte-for-byte at the beginning of this document (6271 bytes; SHA-256 `189abae0183ce32675f07003efb1fed3f67ae63410fd1456eb498bd6bbb4a0e9`). The original working checkout remains unstaged and intact. No runtime identities, model/provider credentials, signed buyer requests, recovery capabilities, accounting databases or build output are included in the curated tree. Both public evidence copies match their retained purchase-proof and memo bytes.

The final source hash covers the runnable source, complete documentation, public historical purchase proof, consumed monitoring memo and release observation. The generated manifest and this cumulative evidence remain outside their own hashed input set. Publishing this tree does not itself deploy it; API and frontend deployment commits retain their separate evidence. A private repository publication does not establish second-person access or authorize a visibility change, public post or submission.


## Recording deployment and later metadata

Application commit `df1199ff3ce5c3f847e55c3b894dbdcc47e8e042` was deployed as Vercel `dpl_GiBCNGK4n9ktyU174NubGBayK4a5`. The hosted observation completed at 2026-12-08T18:52:29.230Z: ten public routes passed, public proof/memo bytes matched, synced desktop/compact views passed, and the existing private receipt imported/retrieved/reloaded with the same paid artifact and no mutation requests or new charge. The observation contains no capability.

After the completed clean checks, only documentation and the new deployment observation changed: `docs/DELIVERY_EVIDENCE.md`, `docs/VALIDATION_STATUS.md`, `docs/SUBMISSION_CHECKLIST.md`, `docs/HOSTING_VERCEL.md`, `deployments/recording-release-observation-2026-12-08.json`. The new complete source-set hash is `335c55aebf4abba39f456069d28e5714d8dbcc2ada51c02c795cc2a075d3630b` (299 inputs). Its manifest explicitly identifies verified source capture `fe511d33eba7c8d06be294c0a4476f71fe452c95` / `0e9005b6df3a11f1f13ede006bf4d49fb6d43c418f878ad51d9343a70f1204e5`; the application bytes and locked graph are identical. These later metadata bytes were not presented as a fresh install/build run. Model generation, real browser signing, second-person quickstart and the user's Supademo recording remain separate gates. Research-purchase integration still timed out on its last server import; no current full-suite pass is claimed.


## Design release — 8 December 2026

Nine design files update the research brief layout, report evidence detail popovers and shared branding, including the component license. The isolated source capture passed `npm run build --workspace agent-cfo-web` and 21 focused frontend recovery/public sample checks. It reused dependencies from the earlier locked installation; a new full clean-install suite was not run. Hosted verification is recorded separately after deployment. No backend runtime or accounting migration is part of this release.


## Retrieval confirmation — 8 December 2026

The reader/receipt layout now displays a persistent dismissible success popup only after retrieval validation and browser persistence complete. Production web build, web typecheck and 21 focused recovery/sample tests passed. Local Chromium recovered the existing hosted receipt, checked the exact message at desktop and 390px width, close button, Escape and reduced motion, and verified an injected retrieval failure did not show success. No API mutation requests were sent. Dependencies were reused from the earlier locked install; no full clean install was rerun. Hosted popup verification follows deployment.
