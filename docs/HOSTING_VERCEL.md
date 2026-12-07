# Vercel frontend with a persistent Render API

Deploy the Next.js frontend to Vercel and keep the single stateful API on Render. Vercel serves pages and the existing same-origin `/api/*` proxy; Render owns research publication, paid artifacts, entitlements, accounting and treasury execution. The repository's `render.yaml` creates only the API. Follow [HOSTING.md](HOSTING.md) for its private restore/cutover procedure, and this guide for the frontend.

These files prepare deployment; they do not establish a successful hosted build, public availability, real browser signing or hosted recovery. The research provider's application-access blocker is separate: without a validated generated revision, the API must keep new sales unavailable. A public checked sample and historical receipts do not complete the new research purchase gate. Check [current validation](VALIDATION_STATUS.md) before describing release status.

## Import the complete source

Use the curated GitHub release, including the repository-root `package-lock.json`, workspace packages, research contract, web assets and `apps/web/vercel.json`. Do not upload the local working directory wholesale. Environment files, `.private`, databases, signed buyer requests and recovery capabilities stay outside Git. [CLEAN_RELEASE_EVIDENCE.md](CLEAN_RELEASE_EVIDENCE.md) identifies the source actually tested; later changes require their appropriate checks.

1. In the authorized Vercel team, choose **Add New → Project**, then **Import Git Repository** and select the curated GitHub repository. Use the Git integration already connected to the account; no CLI installation is needed.
2. Set **Root Directory** to **`apps/web`** and **Framework Preset** to **Next.js**. Keep **Include source files outside of the Root Directory in the Build Step** enabled. Installation needs the root lockfile/workspaces, and web type imports use `apps/agent/src/research/contract.ts`.
3. Review the settings below before choosing **Deploy**. The configuration is in the selected app root, `apps/web/vercel.json`; it is not a repository-root Vercel project.
4. After import, check **Settings → Git** and select the intended release branch as **Production Branch**. Git pushes can trigger deployments; record the deployed commit rather than assuming the latest local source is live.

| Setting | Required value |
| --- | --- |
| Root Directory | `apps/web` |
| Include files outside Root Directory | Enabled |
| Framework Preset | Next.js |
| Install Command | `cd ../.. && npm ci --include=dev` |
| Build Command | `npm run build` |
| Output Directory | Framework default (`.next`); leave override off |
| Node.js Version | `24.x` under **Settings → Build and Deployment** |
| Package manager | npm bundled with Node 24 (npm 11); use the root lockfile |
| Development Command | Framework default; not used for production hosting |

The checked-in install/build commands take precedence over dashboard command overrides. Install runs from `apps/web`, moves to the repository root and installs the locked workspace graph. Build runs from `apps/web` and uses its existing `next build --webpack` script with locked Next.js 16.5.0. Do not run the root `npm run build` as the Vercel build command or replace `npm ci` with an unlocked install. Keep `NEXT_DIST_DIR` unset so the framework's `.next` output is used. No custom start command, static export, cron or treasury worker belongs in this project.

Vercel currently defaults to Node 26, and a `package.json` Node engine range can override the dashboard selection. Check the build log's actual Node/npm versions; use the release's `apps/web/package.json` engine pin when present. The root's broad supported range alone does not pin Node 24. Vercel rolls minor/patch versions automatically. See [build/root settings](https://vercel.com/docs/builds/configure-a-build#root-directory), [monorepo source access](https://vercel.com/docs/monorepos/monorepo-faq#can-i-share-source-files-between-projects-are-shared-packages-supported), [Node version selection](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) and [npm selection](https://vercel.com/docs/package-managers).

## Set the one frontend environment variable

In the import screen's **Environment Variables**, or **Settings → Environment Variables**, add:

| Name | Production value |
| --- | --- |
| `AGENT_API_URL` | The exact assigned Render API HTTPS origin, for example `https://YOUR-API.onrender.com` |

Use the actual API service hostname, with no `/api`, `/api/brief`, query string or credentials. This variable is read only by the server-side route handler in `app/api/[...path]/route.ts`; browser requests use the Vercel site's `/api/*` URLs. An omitted value falls back to localhost, which cannot reach the Render service. Save and redeploy after an environment change because existing deployments retain their configuration.

Start with the **Production** scope. A Preview deployment needs its own explicitly selected API origin before API checks can pass; an unconfigured preview is not an end-to-end environment. Keep previews protected as appropriate to the existing account, and do not change team-wide account/security settings for this deployment.

Vercel gets no `AGENT_API_TOKEN`, operator/owner/buyer key, `OPENAI_API_KEY`, RPC credential, database or private research directory. Do not import the backend `.env` or add a `NEXT_PUBLIC_*` secret. The proxy forwards only the operator token or private retrieval authorization supplied by that particular caller; it never supplies the backend token to visitors. Operator access remains a deliberate private action in the UI. [Next.js environment-variable behavior](https://nextjs.org/docs/app/guides/environment-variables).

## Bring the Render API online through verified restore

Create only the Render API service, with one instance and the private disk mounted at `/var/data/agent-cfo`. Follow [HOSTING.md](HOSTING.md) for its exact environment, restore-only bootstrap, graceful local shutdown, private verified-backup transfer, context validation and single-writer activation. Do not activate an empty hosted store against the already funded vault. Disabled autonomy does not prevent reconciliation of an existing signed transaction.

The API's `AGENT_PUBLIC_URL` must be the exact public API endpoint, **`https://YOUR-API.onrender.com/api/brief`**. Keep the machine buyer pointed directly at the same Render API origin through its own `AGENT_API_URL`. The Vercel proxy does not change the payment resource or authorize rewriting an old signed request. Keep the original private request for recovery when changing only its transport destination.

While the API remains restore-only, it intentionally returns HTTP 503; Vercel's successful page build cannot turn that into product readiness. Activate the sole API writer only after its original accounting, reserve, entitlements, artifacts and transaction journal validate. Keep the old local API stopped after cutover. The owner key stays offline, outside both hosting services.

## Verify the actual deployment

Record the Vercel production URL, Render API URL, source commit and check time. Check the production domain without relying on the deployer's signed-in session; a public reviewer must be able to open the sample and historical public evidence. A deployment protection login is not public availability. Do not change broad account policies to work around it.

1. Open `/`, `/brief`, `/brief/read` and the treasury workspace on the Vercel URL. Inspect desktop and mobile layouts, assets, explicit testnet labels, the checked sample's citations/hash/dates and the honest sale-availability state. Loading the empty reader alone is not paid retrieval proof.
2. Compare public `GET /api/health` on the Vercel domain with the same path on Render. Confirm API v2, testnet mode/chain, expected vault, healthy accounting and actual worker status. Check `/api/brief/sample` through both origins. A 502 from the web proxy usually needs the configured origin or API availability checked; preserve the API's restore-only 503 meaning.
3. Confirm an unauthenticated operator mutation is rejected and a missing/wrong private retrieval capability exposes no purchased report. Do not put the real operator token in build logs or public test commands.
4. Once a real generated revision is published, run the separate machine buyer against Render, retain its report/private receipt/memo, and compare advertised and consumed hashes. Show actual receipt-backed treasury outcomes. Recover the same purchase after a Render restart and a verified hosted backup/restore, without another authorization or sale. Follow the procedure in [HOSTING.md](HOSTING.md); a Vercel redeploy does not test persistent API recovery.
5. Keep new browser checkout disabled until a real wallet-signing purchase is demonstrated on the actual HTTPS origin. Local mocked-wallet cases and the machine purchase do not prove browser behavior. Private receipt import/recovery must remain usable.

For a public connection check in PowerShell, substitute both assigned origins; these requests contain no operator credential:

```powershell
$webOrigin = 'https://YOUR-WEB.vercel.app'
$apiOrigin = 'https://YOUR-API.onrender.com'
Invoke-RestMethod "$webOrigin/api/health"
Invoke-RestMethod "$apiOrigin/api/health"
Invoke-RestMethod "$webOrigin/api/brief/sample"
```

Write observed results and exact remaining blockers in [DELIVERY_EVIDENCE.md](DELIVERY_EVIDENCE.md) and [VALIDATION_STATUS.md](VALIDATION_STATUS.md). Keep the hosted build, public read-only sample, real model generation, live committed-nonce settlement, machine consumption, actual browser signing and hosted restart/restore as separate claims. A green Vercel deployment completes only the frontend build/hosting check.
