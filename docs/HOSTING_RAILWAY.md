# Railway Free API with persistent SQLite

The live API is [agent-cfo-api-production.up.railway.app](https://agent-cfo-api-production.up.railway.app/api/health), paired with the [Vercel frontend](https://agent-cfo-six.vercel.app/brief). It is the **sole authoritative seller writer**. The original local API is stopped and must remain stopped; its older database is preserved for history, not safe to restart against this funded vault.

## Verified deployment · 7 December 2026

| Item | Recorded value |
| --- | --- |
| Account | Free; no payment method, paid upgrade or credit purchase |
| Persistent storage | One private 500-MB volume at `/var/data/agent-cfo` |
| Active database | `/var/data/agent-cfo/accounting/hosted-post-sale-restored-2026-12-07.sqlite` |
| API source | `794eb269f81749a0889194fcb8e2115edf7536bb`; curated source uploaded through the official CLI |
| Active deployment | `c7de1f1b-b4e1-4e81-adfb-2dac928d20f8`, successful cached-image redeploy |
| Public payment resource | `https://agent-cfo-api-production.up.railway.app/api/brief` |
| Custody | Base Sepolia, chain 84532; vault/payTo `0xCE7400035d7be9F4b777054C2004B050d97bc55b` |
| Latest health observation | 21:00 UTC: API and web-proxy HTTP 200, revision 73, healthy WAL/FULL accounting and exclusive lease, no pending execution |
| Bounded worker | Enabled, 60-second interval; last observation `2026-12-07T21:00:00.935Z`, not running at that snapshot, no reported error |
| Deployment healthcheck | Service query confirms HTTP `/api/health`, timeout 180 seconds; actual public GETs passed, but the cached-image manifest retained null and a platform probe run is not established |

The [release observation](../deployments/hosted-release-observation-2026-12-07.json) retains these point-in-time service, HTTP, accounting, worker and browser checks. It also records unauthenticated treasury mutations rejected with 401; no operator credential is needed to read the public evidence.

The [hosted proof](../deployments/hosted-reference-purchase-2026-12-07.json) records one separate configured buyer's **5 Circle test-USDC** purchase of the pinned NVDA reference, a [cited downstream memo](research/hosted-monitoring-memo-2026-12-07.md), actual worker completion, and confirmed repayment/purchase/supply receipts. The sale increased revenue by 5 and the reserve earmark by 2.50. At the post-sale checkpoint, lifetime revenue was 15, reserve 7.50, no pending allocation/execution, vault USDC 37.50, debt approximately 5.500626 and collateral approximately 139.995878. These are dated observations, not fixed live balances. Worker attribution relies on runtime observations and the execution record as well as the independently verified chain outcomes.

The hosted process restarted and an actual 53,248-byte verified backup was restored into the new database above. SHA-256: `0ac05f19540abe0f9a24069dfb1c6bd30fbd0853d53ee3fd2437c180f003ac7c`. Full application/context validation passed at revision 73 with three paid records, revenue 15 and no pending execution. The unchanged original signed request and receipt recovered the same artifact/payment after restore without another authorization, charge or revision increment. Previous databases remain intact and a hash-matched private copy is retained off-host.

## Product and credential boundary

This purchase explicitly accepted **reviewed-reference-demo**, revision `nvda-reference-2026-12-07`, SHA-256 `df514b9dcd0fd830692bdecbed60c2b14c2fabc53453be231342a69c9839aa68`. Evidence was checked at `2026-12-07T12:36:44.872Z`. It is a dated, precomputed source-checked artifact with no runtime model call; the buyer's cited memo is deterministic. The buyer is a configured demonstration participant, not evidence of customer demand.

The server-side structured writer exists, but real generation remains externally blocked: the credited provider returns `403 client_not_allowed`; the attempted free Vercel Reflection route returns `403 customer_verification_required` and requires a card. No model key is deployed on Railway. Do not add a payment method, top up, upgrade or impersonate a provider's coding client. A later model revision needs permitted application access, deterministic validation and its own retained generation evidence.

Only the existing operator signer and private operator API token are present in the API's server-side secrets. Owner, deployer, keeper and buyer keys remain outside it. Vercel receives only the public API origin via server-only `AGENT_API_URL`; no visitor inherits the operator token. Never upload `.env`, `.private`, databases, signed requests, private receipts or capabilities with source. The current repository is private; changing visibility or submitting/posting remains unauthorized.

Browser new-purchase controls remain disabled pending real wallet-signing proof. Public overview/sample and empty reader/receipt forms have been inspected; paid-reader recovery through the hosted browser and final recording remain separate gates. See [DELIVERY_EVIDENCE.md](DELIVERY_EVIDENCE.md) and [VALIDATION_STATUS.md](VALIDATION_STATUS.md).

## Free-plan limits

Railway's [Free plan](https://docs.railway.com/pricing/free-plan), checked on 7 December, needs no card and includes $5 of resource usage per month and a 0.5-GB volume. CPU, memory, egress and storage share the allowance. Exhaustion stops services until renewal; the Free documentation says volume data is retained. This is not uninterrupted or permanent uptime. The initial observed $10 account balance is not evidence of a recurring $10 grant.

[Serverless services](https://docs.railway.com/deployments/serverless) sleep after roughly five to ten minutes without outbound traffic and wake on a request, which can initially return 502. The enabled worker's RPC traffic can keep this API awake and consume allowance. Measure actual usage; do not pay to bypass limits. Preserve verified off-host backups and recover uncertain purchases with the original saved authorization. Trial retention and account restrictions are separate from the confirmed Free plan.

## Service configuration

The service uses explicit settings. New services cannot opt into the deprecated `railway.toml`/`railway.json` configuration mechanism; see [Railway's configuration notice](https://docs.railway.com/config-as-code). GitHub connection previously failed with `User does not have access`; the actual release used an official CLI upload of a verified curated export. A Git push is not proof of deployment. Keep autodeploy disabled and deployment control deliberate.

| Setting | Value |
| --- | --- |
| Source root / builder | Repository root / Railpack |
| Node version | `RAILPACK_NODE_VERSION=24`; locked npm workspaces |
| Build command | `npm ci --include=dev && npm run build --workspace agent-cfo-agent` |
| Start command | `node --import tsx scripts/start-hosted-agent.mjs` |
| Pre-deploy command | Empty; no restore/migration in build or pre-deploy |
| Instances | Exactly one; no multi-region writer |
| Serverless | Enabled for Free |
| Restart policy | On failure, at most three retries |
| Volume | `/var/data/agent-cfo`, attached only to this service |

[Volume-backed services](https://docs.railway.com/volumes/reference#caveats) have redeployment downtime and cannot share their volume between active replicas. This does not protect against a separate stale local copy. [HTTP deployment healthchecks](https://docs.railway.com/deployments/healthchecks) only gate deployment; they are not continuous monitoring. TCP/Exec selection was rejected by this account's feature gate and is not required.

| Variable | Current configuration / rule |
| --- | --- |
| `MODE`, `NODE_ENV` | `testnet`, `production` |
| `AGENT_HOSTED_MODE` | `live`; use `restore` only during the maintenance procedure below |
| `AGENT_HOSTED_DATA_DIR` | `/var/data/agent-cfo` |
| `AGENT_STORE_DRIVER` | `sqlite` |
| `AGENT_STORE_PATH` | Active database path recorded above; never replace it with an empty store |
| `RESEARCH_PUBLICATION_DIR` | `/var/data/agent-cfo/research` |
| `AGENT_BIND_HOST` | `0.0.0.0`; launcher maps Railway's assigned `PORT` to `AGENT_PORT` |
| `AGENT_PUBLIC_URL` | Exact public payment resource recorded above |
| `X402_NETWORK`, `X402_FACILITATOR_URL` | `eip155:84532`, `https://x402.org/facilitator` |
| `BASE_SEPOLIA_RPC_URL`, `BASE_MAINNET_RPC_URL` | Existing permitted endpoints; mainnet remains read-only |
| Stock/feed/hub/desk/vault addresses | Preserve the current runtime and custody manifest values |
| `AGENT_PRIVATE_KEY`, `AGENT_API_TOKEN` | Existing operator only, entered through private service controls; never logs or Git |
| `AGENT_AUTONOMY_ENABLED` | `true` in the latest observation; disable for backup/restore |
| `AGENT_AUTONOMY_SUPPLY_STOCK`, `AGENT_AUTONOMY_INTERVAL_MS` | `true`, `60000` |
| `RESEARCH_ALLOW_REFERENCE_DEMO` | Explicit testnet opt-in for the pinned dated artifact; not model generation |

Do not set owner/deployer/keeper/buyer keys, `NEXT_PUBLIC_*` credentials, `ALLOW_LEGACY_TESTNET_EXECUTION=true` or `RESEARCH_ARTIFACT_PATH`. The custody launcher never loads `.env` and refuses an empty or incompatible store. Keep the owner configuration offline. A future application model key, if available without violating the no-payment instruction, belongs only on the seller server and must never be copied to Vercel.

For another source deployment, use an independently reviewed committed export that has passed source/secret checks and the appropriate clean-install/build gates. Upload that export, never this dirty working directory, with explicit existing project/service/environment IDs:

```powershell
Push-Location 'C:\PATH\TO\VERIFIED-CURATED-EXPORT'
try {
  railway up . --path-as-root --project YOUR-PROJECT-ID --service YOUR-SERVICE-ID --environment YOUR-ENVIRONMENT-ID --ci
  if ($LASTEXITCODE -ne 0) { throw 'Deployment did not finish successfully.' }
} finally {
  Pop-Location
}
```

Do not use `--new`, `--yes`, `--no-gitignore`, a private-source directory or an unreviewed release. Compare the export's exact file set/blob hashes to the reviewed commit and retain its deployment record. CLI-upload metadata can omit a Git commit. See [official CLI options](https://docs.railway.com/cli/up) and [clean release evidence](CLEAN_RELEASE_EVIDENCE.md). A successful build alone does not establish payment or recovery readiness.

## Verified backup, restore and rollback

This is a future maintenance procedure; the completed post-sale rehearsal is recorded above. Begin from the **latest authoritative hosted store**, never the stale pre-cutover local database.

1. Stop purchases/operator actions, disable autonomy and confirm no unresolved execution. Preserve/reconcile any uncertain transaction's original signed bytes; disabled autonomy does not suppress startup reconciliation. Remove any configured HTTP deployment check before entering restore mode, because the bootstrap intentionally returns 503 on every route.
2. Set `AGENT_HOSTED_MODE=restore` and redeploy this one service. Confirm the actual API exited and only the unavailable bootstrap runs. It loads no accounting/payment/reconciliation modules. Use the official authenticated `railway ssh` with this service's explicit project/environment; the launcher log's Render wording does not change the Railway destination.
3. In `/app`, with the real API stopped and the current database still selected, create a fresh backup:

   ```sh
   umask 077
   mkdir -p /var/data/agent-cfo/backups
   npm run backup:store -- /var/data/agent-cfo/backups/UNIQUE.sqlite
   sha256sum /var/data/agent-cfo/backups/UNIQUE.sqlite
   ```

   The backup obtains the exclusive lease, validates state and creates a standalone verified copy. It refuses an existing destination. Retain a private off-host copy through authenticated SSH/SFTP and compare hashes; never use a public upload/download endpoint. Back up immutable research files/current pointer with their hashes too. Do not copy live WAL/SHM files or lease sidecars.
4. Preserve the current database. Select a **new unused** `AGENT_STORE_PATH` on the same volume while remaining in restore mode; redeploy the bootstrap to apply that path. From `/app`, run:

   ```sh
   node --import tsx scripts/start-hosted-agent.mjs --restore /var/data/agent-cfo/backups/UNIQUE.sqlite --sha256 EXPECTED_SHA256
   node --import tsx scripts/start-hosted-agent.mjs --verify-store
   ```

   Compare revision, paid records, revenue, reserve, pending state and context with the stopped checkpoint. Wrong hash, empty history, incompatible context, an existing target/sidecar or failed validation must stop activation. Never delete leases, reset a store or clear signed journals to pass.
5. Reactivate only this one writer with `AGENT_HOSTED_MODE=live`, initially autonomy disabled. Verify public health/mandate/accounting and retrieve the same purchase using its unchanged saved request/private entitlement. Compare artifact, payment, revenue and reserve; no new signature or sale is allowed. Restore an HTTP deployment check only for live startup and verify it actually took effect. Re-enable bounded autonomy deliberately after recovery passes.

For an authorized local rollback, first stop the hosted writer and privately export its **latest** verified state/research. Restore into a new local path under the original context and validate before starting the single local writer. The old local DB must never resume after hosted payments or treasury actions. [Railway SSH/private transfer](https://docs.railway.com/cli/ssh#copy-files-with-scp-and-sftp) documents the supported encrypted channel. Keep private keys, receipt capabilities and backup contents out of chat and source control.
