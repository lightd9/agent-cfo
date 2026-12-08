# Vercel frontend with the live Railway Free API

**Current 8 December deployment:** application commit `df1199ff3ce5c3f847e55c3b894dbdcc47e8e042`, Vercel `dpl_GiBCNGK4n9ktyU174NubGBayK4a5`, at the same public alias. [Hosted verification](../deployments/recording-release-observation-2026-12-08.json) confirms exact public proof/memo bytes, all public routes, synced treasury and real private-receipt import/retrieval/reload without a charge. Clean capture `fe511d33eba7c8d06be294c0a4476f71fe452c95` passed locked install, source check, full build and web smoke. The prior deployment details below retain their historical scope; new browser-wallet signing remains unverified. The Railway API configuration/store was not redeployed for this frontend update.

The public frontend is [agent-cfo-six.vercel.app](https://agent-cfo-six.vercel.app/brief), deployed from final curated source `55938d18c92865080f0db068a9145825f6eb0090` as `dpl_Fxe6jcQGRk7w3aqc1ucFExXLEpuN`. Its server-side proxy targets the live [Railway API](https://agent-cfo-api-production.up.railway.app/api/health), whose source is recorded separately in [HOSTING_RAILWAY.md](HOSTING_RAILWAY.md). No card, paid upgrade or credit purchase was used for the selected hosting path.

Vercel serves Next.js pages and the same-origin `/api/*` proxy. Railway is the sole authoritative stateful seller, with a private 500-MB volume and active database `/var/data/agent-cfo/accounting/hosted-post-sale-restored-2026-12-07.sqlite`. The old local API remains stopped. Vercel has no database, treasury worker or signer.

## What has been verified

The [21:00 UTC release observation](../deployments/hosted-release-observation-2026-12-07.json) records API/web-proxy/sample HTTP 200s and unauthorized treasury mutation rejected with 401. Browser inspection loaded the public overview with its actual metrics, `/brief` with the source-checked sample, valid artifact hash, citations and dated-reference labels, and the empty reader/receipt forms. This does not establish paid-reader recovery in that browser or real browser-wallet signing. New browser purchase controls remain disabled; private receipt import/recovery remains available.

The [hosted purchase proof](../deployments/hosted-reference-purchase-2026-12-07.json) separately records a configured machine buyer paying 5 Circle test USDC through the live facilitator, consuming the exact report into a [cited memo](research/hosted-monitoring-memo-2026-12-07.md), receipt-backed treasury outcomes and same-purchase recovery after a hosted restart and actual verified backup/restore. These backend/machine checks are not browser checkout proof.

The purchased artifact is explicitly **reviewed-reference-demo**, a fixed source-checked snapshot with no runtime model call. Its SHA-256 is `df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68`, evidence checked `2026-12-07T12:36:44.872Z`, prepared `2026-12-07T12:37:53.802Z`. The real structured writer remains blocked by permitted application access: the credited provider returns `403 client_not_allowed`; the attempted free Vercel Reflection path returns `403 customer_verification_required` requiring a card. No model key is deployed to either host. Do not add a card or paid access. See [current validation](VALIDATION_STATUS.md) for the remaining gates.

## Source and build settings

Use the curated release, with the root lockfile/workspaces, research contract, web assets and `apps/web/vercel.json`. The current GitHub repository `lightd9/agent-cfo` is private, on release branch `codex/product-delivery-2026-12-07` with draft PR #1. Its visibility has not been changed. Never upload this dirty working directory or private runtime files. [CLEAN_RELEASE_EVIDENCE.md](CLEAN_RELEASE_EVIDENCE.md) identifies the exact source actually tested; later documentation is not automatically part of the deployed web source.

The actual deployment used the official Vercel CLI and verified curated source. Do not assume Git autodeploy is connected or that the latest local source is live. Retain the reviewed export/commit alongside the deployment record, because a CLI upload can omit a Git commit in its deployment metadata.

For a future authorized import, configure the project as follows:

| Setting | Value |
| --- | --- |
| Root Directory | `apps/web` |
| Include source outside Root Directory | Enabled; install uses root workspaces and web imports the research contract |
| Framework Preset | Next.js |
| Install Command | `cd ../.. && npm ci --include=dev` |
| Build Command | `npm run build` from `apps/web` |
| Output Directory | Framework default `.next`; no override |
| Node.js Version | `24.x`; confirm the actual build log and release engine pin |
| Package manager | Locked npm workspace graph; npm 10 or 11 |

The checked-in `apps/web/vercel.json` supplies install/build commands. Keep `NEXT_DIST_DIR` unset. Do not substitute the root build command, an unlocked install, static export, custom API server, cron or treasury worker. [Vercel root/build settings](https://vercel.com/docs/builds/configure-a-build#root-directory) and [monorepo source access](https://vercel.com/docs/monorepos/monorepo-faq#can-i-share-source-files-between-projects-are-shared-packages-supported) describe these settings.

## Set the one frontend environment variable

| Server-side variable | Production value |
| --- | --- |
| `AGENT_API_URL` | `https://agent-cfo-api-production.up.railway.app` |

Use the API origin with no path, query or credentials. Browser requests go to Vercel's `/api/*`; route handlers forward to Railway. Production is configured. Any Preview deployment needs its own deliberately selected origin before claiming end-to-end availability. Save and redeploy after an environment change; existing deployments retain their settings.

The sample route forwards a validated upstream sample/offer when available. If the API cannot supply one, it serves the retained dated reference with `saleAvailable: false`; that fallback neither fabricates a saleable revision nor reports a healthy backend. An omitted `AGENT_API_URL` sends the generic proxy toward localhost and cannot serve hosted paid/recovery routes. A sample 200 alone is not API readiness.

Vercel receives no `AGENT_API_TOKEN`, operator/owner/buyer key, model key, RPC credential, database or private research directory. Never import the backend `.env` or expose secrets as `NEXT_PUBLIC_*`. The proxy forwards only authorization supplied by that caller; it never supplies the backend operator token to public visitors. Operator access remains a private action in the UI. See [Next.js environment-variable behavior](https://nextjs.org/docs/app/guides/environment-variables).

## Payment resource and recovery

The API's exact payment resource is `https://agent-cfo-api-production.up.railway.app/api/brief`. A machine buyer targets that same Railway origin with its own `AGENT_API_URL`. The Vercel proxy does not authorize rewriting a saved payment resource or re-signing a purchase. Original signed request bytes and their artifact/order mapping remain the authority for recovery.

Railway already passed initial verified migration and the later post-sale verified restore. Keep its current store and previous databases intact, one writer, and owner/buyer keys outside the API. Disabled autonomy does not prevent reconciliation of an existing signed transaction on startup. Follow [the Railway maintenance procedure](HOSTING_RAILWAY.md#verified-backup-restore-and-rollback) for any future restart/restore; a Vercel redeploy does not test persistent seller recovery.

## Repeat read-only checks and finish presentation

These public checks need no operator credential:

```powershell
$webOrigin = 'https://agent-cfo-six.vercel.app'
$apiOrigin = 'https://agent-cfo-api-production.up.railway.app'
Invoke-RestMethod "$webOrigin/api/health"
Invoke-RestMethod "$apiOrigin/api/health"
Invoke-RestMethod "$webOrigin/api/brief/sample"
```

Compare API v2, testnet chain/vault, persistence health and observed worker state through both origins. Railway Free can sleep or exhaust its allowance, so an initial request can fail; recover an uncertain purchase with its saved request instead of buying again. A deployment healthcheck is distinct from these public observations and continuous uptime is not promised.

Before calling presentation complete, inspect the purchased reader/recovery on the hosted browser using a private receipt without exposing its capability, check mobile layouts and public receipt links, and record the three-minute demo. Keep wallet checkout disabled until an actual wallet-signing purchase passes on this HTTPS origin. No browser fixture, machine purchase or empty reader page substitutes for that proof.

Record exact observations in [DELIVERY_EVIDENCE.md](DELIVERY_EVIDENCE.md) and [VALIDATION_STATUS.md](VALIDATION_STATUS.md). Keep source checks, public sample, real model generation, hosted machine settlement/consumption, worker outcomes, paid browser recovery, wallet signing and demo recording distinct. Preparing this site authorizes no repository-visibility change, X post or external submission.
