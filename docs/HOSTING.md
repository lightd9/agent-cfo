# Optional paid Render API and safe custody cutover

**Render is not the selected host.** The default path is [Vercel](HOSTING_VERCEL.md) plus [Railway Free with persistent SQLite](HOSTING_RAILWAY.md), with no payment method. The Render blueprint below requires a paid service/disk. It is retained as an optional alternative only; do not create it, add billing or switch to it under the current no-payment requirement. No paid Render service has been created.

Use the repository-root `render.yaml` to create one **paid Node API service** with a 1-GB private persistent disk. Deploy the frontend separately using [the Vercel guide](HOSTING_VERCEL.md); the blueprint creates no Render frontend. The API first runs in **restore-only mode**, serving HTTP 503 for every route. That gives you a running instance for authenticated Shell/SSH without starting accounting, payments or treasury reconciliation. Render's initial TCP status only means this restore listener is running; it does not mean the product is ready.

No deployment has been performed or verified by writing this guide. The real research generation gate is also open: the currently credited provider rejects application calls with `403 client_not_allowed`. Use a provider-issued application API key that permits Responses/structured output. Do not impersonate its coding client. Without a validated published report the live API correctly refuses a new purchase without requesting payment; the checked sample and historical private recovery remain distinct.

## 1. Create the API from the complete release source

1. Put the curated release source in a GitHub/GitLab repository you control. Include the lockfile, all runtime source, retained research evidence and these hosting files. Do not upload the working directory wholesale: `.env`, `.private`, databases, owner files, signed buyer requests and recovery capabilities must remain private. `npm run release:package` creates and checks a curated source copy; read `CLEAN_RELEASE_EVIDENCE.md` for its actual result. Publishing a repository or creating paid services is your separate manual action.
2. In Render, choose **New → Blueprint**, connect that repository and select its `render.yaml`. It defines only `agent-cfo-api`. Keep its root directory at the repository root, not `apps/agent` or `apps/web`. Review the API plan/disk charges shown by Render before creating it.
3. Supply the prompted nonsecret deployment settings from the **current operator runtime** and current manifest. Use the existing vault/context, not the older `DEPLOYED_TESTNET` constants. Set the API's `AGENT_PUBLIC_URL` to `https://YOUR-API.onrender.com/api/brief`. Set server-only `AGENT_API_URL` on **Vercel** to `https://YOUR-API.onrender.com`, with no `/api/brief` suffix, following [HOSTING_VERCEL.md](HOSTING_VERCEL.md). If Render assigns a different hostname, update both settings before activation.
4. Keep API `AGENT_HOSTED_MODE=restore`, `AGENT_AUTONOMY_ENABLED=false`, and one instance. Automatic deploys are disabled. The blueprint installs the locked graph with `npm ci --include=dev`; it does not reinstall a different dependency graph. Node 24 is selected (the project also supports Node 26).
5. The API disk must be mounted at `/var/data/agent-cfo`. Render does **not** mount it during build, pre-deploy or a one-off job. Restore/backup commands below run in the running service's **Shell/SSH**, never a build command. A disk restricts the API to one instance and introduces deployment downtime. [Render disks](https://render.com/docs/disks), [Blueprint specification](https://render.com/docs/blueprint-spec).

The API launcher maps Render's assigned `PORT` to `AGENT_PORT` and binds `0.0.0.0`. Restore mode starts only the unavailable bootstrap listener; the real API starts only after live checks pass. Vercel manages the Next.js runtime separately.

## 2. API Environment settings

Enter each value in **API service → Environment**. Do not copy the entire local `.env`, mount `.private`, or add a shared environment group containing owner/buyer keys. Enter private keys directly in the dashboard, never in chat or a command recorded in shell history. The Vercel frontend receives only its server-side `AGENT_API_URL`; select Node 24 in its project settings. It receives no API token, signer or model key. See [the frontend environment settings](HOSTING_VERCEL.md#set-the-one-frontend-environment-variable).

| Setting | Value / source |
| --- | --- |
| `MODE` | `testnet` |
| `AGENT_HOSTED_MODE` | `restore` initially; `live` only at the cutover below |
| `AGENT_HOSTED_DATA_DIR` | `/var/data/agent-cfo` |
| `AGENT_STORE_DRIVER` | `sqlite` |
| `AGENT_STORE_PATH` | `/var/data/agent-cfo/accounting/restored-2026-12-07.sqlite`; use a new filename for each restore |
| `RESEARCH_PUBLICATION_DIR` | `/var/data/agent-cfo/research` |
| `AGENT_BIND_HOST` | `0.0.0.0`; launcher takes the assigned `PORT` |
| `AGENT_PUBLIC_URL` | Exact public HTTPS API `/api/brief` endpoint |
| `BASE_SEPOLIA_RPC_URL` | Your Base Sepolia RPC; chain 84532, not mainnet |
| `BASE_MAINNET_RPC_URL` | Read-only Base mainnet RPC; blueprint defaults to `https://mainnet.base.org` |
| `T_NVDAC_ADDRESS`, `MIRRORED_NAV_FEED_ADDRESS`, `TEST_LENDING_HUB_ADDRESS`, `TEST_STOCK_DESK_ADDRESS` | Preserve current runtime/manifest addresses exactly |
| `AGENT_TREASURY_VAULT_ADDRESS`, `X402_PAY_TO_ADDRESS` | Both current vault `0xCE7400035d7be9F4b777054C2004B050d97bc55b` |
| `X402_NETWORK`, `X402_FACILITATOR_URL` | `eip155:84532`, `https://x402.org/facilitator` |
| `AGENT_PRIVATE_KEY` | **Existing operator only**, from the applied runtime; add before live activation. Do not generate a replacement operator or use the owner key. Startup independently checks its onchain operator identity. |
| `AGENT_API_TOKEN` | Existing private operator token or a deliberate new strong token (at least 32 characters); add before activation |
| `AGENT_AUTONOMY_ENABLED` | `false` for migration and recovery verification; enable deliberately after the sale gate |
| `AGENT_AUTONOMY_SUPPLY_STOCK`, `AGENT_AUTONOMY_INTERVAL_MS` | `true`, `60000` |
| `OPENAI_API_KEY`, `OPENAI_RESEARCH_MODEL` | Server-only application API key and enabled structured-output model; needed to publish a real revision |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1`, or the provider's supported HTTPS Responses-compatible base |
| `OPENAI_RESEARCH_EXTRA_HEADERS` | Optional explicit supported `x-*` headers as JSON; no client impersonation |
| `OPENAI_INPUT_USD_PER_MILLION`, `OPENAI_OUTPUT_USD_PER_MILLION` | Optional verified provider rates; otherwise cost is honestly unavailable |

Do not set `OWNER_PRIVATE_KEY`, `DEPLOYER_PRIVATE_KEY`, `KEEPER_KEY`, `PAYER_PRIVATE_KEY`, `BUYER_PRIVATE_KEY`, `NEXT_PUBLIC_*` secrets, `ALLOW_LEGACY_TESTNET_EXECUTION=true`, or `RESEARCH_ARTIFACT_PATH`. The owner identity/configuration stays offline. `USER_WALLET_ADDRESS` is not required for this custody launcher; the configured vault and operator are independently read from chain. Do not change a wallet identity to make a failed check pass.

## 3. Stop the original writer and create the transfer checkpoint

**Do not start hosted live mode from an empty store.** This vault already has historical earned revenue, reserve earmarks and entitlements. The last local checkpoint observed revision 41, 10 test USDC sales and 5 reserve; those are historical observations, so check the current service again.

On your local machine, fetch `/api/health` and `/api/position` privately. Confirm the expected vault, `mode=testnet`, healthy SQLite, disabled autonomy and **no `pendingExecution`**. If an original transaction remains uncertain, preserve its signed bytes and reconcile that original attempt before migration; disabling autonomy does not disable startup reconciliation. Stop accepting buyer purchases and operator actions for the transfer window. Then stop the actual API gracefully (Ctrl+C in its owning terminal, or the service's normal stop action). Wait for its process/port to exit. Do not force-kill it as a routine stop and do not delete any lease file.

From the repository root in PowerShell, using the unchanged original runtime:

```powershell
$health = Invoke-RestMethod 'http://127.0.0.1:3001/api/health'
if ($health.mode -ne 'testnet' -or -not $health.accountingHealthy -or $health.pendingExecution -or $health.autonomy.enabled) { throw 'Resolve the original API checkpoint before stopping it.' }
# Stop the API gracefully in its owning terminal now; do not run it again after backup.
npm run backup:store -- .private/backups/render-cutover.sqlite
if ($LASTEXITCODE -ne 0) { throw 'Verified backup failed; do not continue.' }
$backupHash = (Get-FileHash -Algorithm SHA256 -LiteralPath '.private/backups/render-cutover.sqlite').Hash.ToLowerInvariant()
$backupHash
```

The hash is safe to compare; the database is private and contains recovery credentials. `backup:store` obtains the exclusive lease, validates the source, makes a consistent `VACUUM INTO` backup, checks it and releases its own lease. It refuses a missing source or an existing destination. Choose a new backup name if that name already exists; never overwrite history. Do not copy the active DB, WAL, SHM or lease as a backup procedure. Preserve the local original DB and configuration offline.

If a private research publication directory exists, archive its immutable reports and `current.json` while refresh is stopped, and record a SHA-256 of that archive. The database already retains purchased artifacts, orders and entitlements; the research directory additionally retains the current offer. No generated saleable revision currently exists, so do not copy a reference sample into `current.json` to create one. A hosted refresh can produce a new revision once application API access is available.

## 4. Upload and verify privately while Render remains restore-only

Enable account SSH with your **public SSH key** as described in [Render SSH/Shell](https://render.com/docs/ssh). Open the API's Connect menu and copy the actual SSH destination/command. The root source directory is `/opt/render/project/src`. The dashboard Shell is also usable for verification, but use an authenticated private transfer for the database; never expose a public upload/download endpoint or put the database in Git.

In Render Shell/SSH:

```sh
cd /opt/render/project/src
umask 077
mkdir -p /var/data/agent-cfo/incoming /var/data/agent-cfo/accounting /var/data/agent-cfo/research
chmod 700 /var/data/agent-cfo /var/data/agent-cfo/incoming /var/data/agent-cfo/accounting /var/data/agent-cfo/research
```

From local PowerShell, substitute the destination copied from Render (including its SSH user/host and any required options). This uses SSH stdin with base64 text so PowerShell never transforms binary SQLite bytes; it does not display the backup payload. It opens a new upload filename exclusively on the remote side.

```powershell
$renderSsh = 'RENDER-SSH-USER@RENDER-SSH-HOST'
$backupBase64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path '.private/backups/render-cutover.sqlite')))
$backupBase64 | ssh $renderSsh 'umask 077; set -C; base64 --decode > /var/data/agent-cfo/incoming/render-cutover.sqlite'
if ($LASTEXITCODE -ne 0) { throw 'Private upload failed; do not activate.' }
Remove-Variable backupBase64
```

If your SSH client/shell changes quoting, use your trusted private file-transfer client for that same destination instead; verify the exact hash before restore regardless. Do not paste base64 into the dashboard, logs or chat. A partial upload remains preserved under its own filename; retry with a new filename.

In Render Shell/SSH, compare the local hash and restore (replace `LOCAL_SHA256` with the 64-character hash):

```sh
cd /opt/render/project/src
sha256sum /var/data/agent-cfo/incoming/render-cutover.sqlite
node --import tsx scripts/start-hosted-agent.mjs --restore /var/data/agent-cfo/incoming/render-cutover.sqlite --sha256 LOCAL_SHA256
node --import tsx scripts/start-hosted-agent.mjs --verify-store
```

Restore refuses the wrong hash, empty history, changed context, any existing target/sidecar or a failed full application validator. Nothing overwrites a DB or deletes a lease. `--verify-store` acquires/releases the actual exclusive lease and validates payments, retained artifacts and signed transactions **without chain writes**. The expected result is `restored-and-verified`, followed by `verified`; compare revision, paid-brief count and revenue to the local checkpoint. A pending execution in this output requires reconciliation of the original journal before activation, not clearing the record.

For an existing research archive, use the same private transfer/hash comparison, inspect its file list, then extract into `/var/data/agent-cfo/research` without replacing any newer report. Preserve existing immutable filenames and hashes. Do not restore process lease sidecars.

## 5. Activate exactly one writer

1. Confirm the **local API remains stopped**. SQLite leases protect only their own disk. Two copied stores on different hosts can both acquire leases and act against the same funded vault; this is prohibited. Keep local buyer work independent of the stopped seller service.
2. In the API Environment dashboard, add the **existing operator** key and private API token, check exact HTTPS `AGENT_PUBLIC_URL`, and change `AGENT_HOSTED_MODE` from `restore` to `live`. Keep autonomy false. Save/redeploy. The launcher requires existing nonempty context-matching SQLite, the full application validator and a live verified separate owner/operator mandate before importing the server. It cannot silently initialize zero accounting.
3. Once live, set API **Health Check Path** to `/api/health` in Render Settings (or add `healthCheckPath: /api/health` to the API block in your deployed blueprint). Do not set that path while restore-only: HTTP 503 is intentional. If returning to restore for maintenance, remove the HTTP check first so the bootstrap can remain available for Shell/SSH. Keep one instance and auto-deploy disabled.
4. Check API `/api/health` and `/api/position`: mode/chain/vault/operator, enforced mandate, accounting revision/history, original reserve and receipts, no pending execution. Check the web `/brief` and that its `/api/health` proxy reaches this exact API. The proxy forwards only a caller-supplied operator token; a public visitor does not inherit the server token.
5. Recover an original private legacy purchase against the hosted API before taking a new sale. Keep its original signed request/outbox unchanged, including its original resource URL and legacy format; changing transport to the new HTTPS API does not authorize rewriting a saved signature or re-signing a purchase. In local PowerShell set `$env:AGENT_API_URL = 'https://YOUR-API.onrender.com'`, then run `node scripts/recover-brief.mjs PATH-TO-ORIGINAL-PRIVATE-REQUEST.json`. This transport override preserves the original header/body. The machine buyer's existing task directories deliberately bind their original API and cannot be retargeted; use the recovery client for this historical cross-host check and a new one-purchase task directory for the subsequent hosted demonstration. If the original resource no longer matches a current offer, the durable old request mapping remains the authority. Do not delete it or buy again to conceal a failed migration.

## 6. Publish research and complete the hosted gates

Once a real application API key/model is configured, use **the running API service's Shell/SSH** from the repository root:

```sh
cd /opt/render/project/src
npm run research:refresh -- --publish
```

The refresh never uses the treasury signer. It writes immutable reports/current pointer on the persistent research directory, and retained fetched evidence/candidate output under the checkout's `docs/research`. Those checkout outputs are ephemeral on Render, so retain a private copy of the exact new evidence pack/snapshots/candidate and the generation usage record before the next deploy. Their hashes must match the artifact source manifest. Provider failures withdraw new offers. Record latency, usage and verified cost or the explicit unavailable cost basis.

From the buyer's separate local environment (no seller/owner key), target the hosted API and reuse one task directory:

```powershell
$env:AGENT_API_URL = 'https://YOUR-API.onrender.com'
$env:X402_PAY_TO_ADDRESS = '0xCE7400035d7be9F4b777054C2004B050d97bc55b'
npm run buyer:agent -- --buyer-file .private/buyer.json --task-dir .private/buyer-agent/hosted-nvda
npm run buyer:agent -- --task-dir .private/buyer-agent/hosted-nvda --recover-only --verify-recovery
```

One deliberate real 5-test-USDC purchase must produce the advertised artifact/hash and a cited monitoring memo. Check the real public facilitator accepts the committed nonce; a supported-networks response is insufficient. Then deliberately enable bounded seller autonomy and record actual reserve/pending split and eligible repayment/purchase/supply receipts, or its precise pending reason. Stop/restart with the same disk and run the **same buyer recovery task** again; no second authorization, sale or revenue increment is permitted. Current browser purchase remains paused pending actual wallet-signing proof; a public sample/recovery reader can still be shown.

`npm run preflight` is a read-only release gate. It inspects configured x402 terms, the public checked sample and published-revision availability without creating a buyer order. Its research-availability check fails while model access is blocked, even if custody and historical recovery are healthy. A passing preflight does not prove committed-nonce facilitator settlement. Do not mark hosting complete from green TCP/HTTP health alone.

## 7. Hosted verified backup, restore rehearsal and rollback

For every backup/restore, stop accepting purchases/actions, disable autonomy, confirm no unresolved execution and switch the API to `restore` (remove the HTTP health check first). The restore listener loads no store. This allows the running instance's Shell/SSH to use its mounted disk while the real API is stopped.

In that running instance's Shell/SSH:

```sh
cd /opt/render/project/src
umask 077
mkdir -p /var/data/agent-cfo/backups
npm run backup:store -- /var/data/agent-cfo/backups/hosted-checkpoint-UNIQUE.sqlite
sha256sum /var/data/agent-cfo/backups/hosted-checkpoint-UNIQUE.sqlite
```

Choose a new `AGENT_STORE_PATH` filename in the dashboard while keeping restore mode. Redeploy the restore listener, run `--restore BACKUP --sha256 HASH` then `--verify-store` using that **new** target, and reactivate live mode only after verification. Keep the original database and sidecars untouched. Retrieve the same purchased artifact after activation and compare hash, receipt, revenue and reserve; record this as actual hosted restore proof. Back up the research directory alongside the database and keep off-host private copies through authenticated SSH. Disk snapshots alone do not establish the application's verified recovery gate.

For rollback to the local host, keep hosted live mode **stopped**, take its latest verified backup and research snapshot, transfer them privately, and restore locally under the original deployment context with a new local store path. Verify before starting the single local writer. **Never restart the stale pre-cutover local database after the hosted service has accepted payments or executed transactions.** Any uncertain hosted transaction keeps its original exact signed bytes and hash for reconciliation. Do not discard it or authorize a replacement transaction merely to finish migration.

Record public URLs and actual evidence in `DELIVERY_EVIDENCE.md`/`VALIDATION_STATUS.md` only after these checks run. Keep local fixtures, historical chain receipts, new machine purchase, real browser signing and hosted restart/restore as separate claims. These optional instructions establish no Render deployment or recovery result; the selected no-payment hosting status is documented in HOSTING_RAILWAY.md and HOSTING_VERCEL.md.
