# Railway Free API with persistent SQLite

This is the default no-payment API hosting path alongside the [live Vercel frontend](https://agent-cfo-six.vercel.app/brief). Keep the existing SQLite design and one API process. [Render](HOSTING.md) is an optional paid alternative and is not selected. The original local API/store remains authoritative until verified transfer and explicit hosted activation finish.

Account checks on 7 December 2026 confirmed plan `FREE`, **no payment method**, up to 0.5 GB RAM/1 vCPU and one created **500-MB volume** for `/var/data/agent-cfo`. The initial credit balance observed was $10; its possible composition is not established here, and it is not evidence of a recurring $10 grant. The documented recurring Free allowance below is separate. No operator or model keys have been uploaded; the API is configured for restore mode. A CLI upload/build is in progress, with no live API, migrated accounting or hosted recovery/restore proof claimed.

## Confirm the actual Free plan first

Railway's official documentation checked on 7 December 2026 describes **Free at $0/month, no credit card, with $5 of resource usage renewed each month**. It includes one project, up to three services, one replica per service, up to 0.5 GB RAM and 1 vCPU, and **one persistent 0.5-GB volume**. CPU, RAM, outbound traffic and used volume storage all consume the same allowance. When that allowance is exhausted, services stop until the next cycle; the Free-plan page says volume data is kept. This does not promise uninterrupted availability. [Free plan](https://docs.railway.com/pricing/free-plan), [resource limits and pricing](https://docs.railway.com/pricing/plans), [volume limits](https://docs.railway.com/volumes/reference).

Before creating or transferring anything, inspect this account's **Plans**, remaining usage, project/volume availability, SSH access and outbound-network eligibility. Select the actual **Free** plan only. Do not accept a Hobby upgrade, add a payment method, buy credits or enable a paid add-on. If the account cannot use the documented Free resources or cannot reach Base RPC, SEC, Coinbase, the facilitator and the permitted model endpoint over HTTPS, record the exact blocker and leave the original store authoritative. A successful login alone does not establish these capabilities.

The 30-day Trial is a separate one-time grant. Limited Trial accounts can have restricted outbound access, and Trial volumes have a documented deletion period after credit expiry. Do not treat temporary Trial retention as Free-plan durability. Confirm the workspace actually continues on Free before entrusting its only hosted copy to it, and retain a verified private off-host backup regardless. Never upgrade to work around failed verification. [Free versus Trial and verification](https://docs.railway.com/pricing/free-plan#trial).

Free services sleep after about five to ten minutes without outbound traffic and wake on a request. RPC polling, an enabled allocation worker, dashboard traffic or other repeated external requests can keep this API awake and use its allowance. Cold starts can delay or fail an initial HTTP request. Keep autonomy disabled during migration, measure actual usage, and recover an uncertain payment with its original saved authorization instead of authorizing another charge. The Vercel checked sample remains readable independently of API availability. [Serverless behavior](https://docs.railway.com/deployments/serverless).

## Configure one new API service

**New Railway services cannot use `railway.toml` or `railway.json`.** Current docs deprecate that configuration mechanism; only existing services already using it retain support until 1 January 2027. This guide uses service settings directly. There is deliberately no new legacy config file or IaC expansion. [Current configuration notice](https://docs.railway.com/config-as-code).

The dedicated Free project and empty API service are created. Connecting the GitHub repository failed with `User does not have access`; this is a repository-integration failure, not evidence that the source was unavailable or that the account needs a paid upgrade. The supported alternate path is the official CLI upload of an independently validated `git archive` export of the curated release, described below. Never upload this dirty local working directory: `.env`, `.private`, buyer requests, journals and databases must not enter the build context.

Keep manual deployment control. If GitHub integration later works, disable autodeploy using **Service Settings → Source → Disable** and select the intended release branch; deploy deliberately with **Deploy Latest Commit**. Until then, the explicit-project CLI upload below targets only the existing service and cannot rely on GitHub push triggers. [Autodeploy controls](https://docs.railway.com/deployments/github-autodeploys).

Apply these settings to the API service before its first deployment:

| Setting | Value |
| --- | --- |
| Source root | Repository root; keep the npm workspace lockfile and all API source |
| Builder | Railpack |
| Build command | `npm ci --include=dev && npm run build --workspace agent-cfo-agent` |
| Start command | `node --import tsx scripts/start-hosted-agent.mjs` |
| Pre-deploy command | Empty; no database restore or migration during build/pre-deploy |
| Replicas | Exactly one; no multi-region configuration |
| GitHub autodeploy | Disabled; manual deployments only |
| Serverless | Enabled, as required by Free |
| Healthcheck during restore | Type/path omitted (`null` in observed deployment metadata); every HTTP route intentionally returns 503 |
| Restart policy | On failure, at most three retries |
| Volume | The one created private 500-MB volume, mounted at `/var/data/agent-cfo` |
| Region | Use the region available on this account; do not assume Free allows region selection |

Add the volume to this same service, not another process or a database template. Railway mounts it in the running service, not the build; volume-backed services cannot use replicas and have deployment downtime. The attached volume keeps deployments from mounting the same data concurrently, but it cannot protect against a separate local API acting on a copied store. [Volumes](https://docs.railway.com/volumes), [volume caveats](https://docs.railway.com/volumes/reference#caveats).

The account rejected TCP/Exec healthcheck selection with **“TCP and Exec healthchecks require the Liveness Checks feature flag.”** Do not select those types or upgrade to bypass the gate. Restore mode omits healthcheck inputs; `null` metadata is not a successful HTTP healthcheck. An HTTP `/api/health` check remains usable after live activation and does not provide continuous monitoring. [HTTP healthchecks](https://docs.railway.com/deployments/healthchecks).

Set **Variables** explicitly; enter secrets through the account's private service controls, never this document, Git, chat or shell history:

| Variable | Initial value / source |
| --- | --- |
| `RAILPACK_NODE_VERSION` | `24`; Railpack's supported Node-version override takes precedence over the root package's broad engine range |
| `NODE_ENV` | `production` |
| `MODE` | `testnet` |
| `AGENT_HOSTED_MODE` | `restore` |
| `AGENT_HOSTED_DATA_DIR` | `/var/data/agent-cfo` |
| `AGENT_STORE_DRIVER` | `sqlite` |
| `AGENT_STORE_PATH` | `/var/data/agent-cfo/accounting/railway-restored-2026-12-07.sqlite`; an unused filename |
| `RESEARCH_PUBLICATION_DIR` | `/var/data/agent-cfo/research` |
| `AGENT_BIND_HOST` | `0.0.0.0`; the launcher maps Railway's assigned `PORT` to `AGENT_PORT` |
| `AGENT_AUTONOMY_ENABLED` | `false` |
| `AGENT_AUTONOMY_SUPPLY_STOCK`, `AGENT_AUTONOMY_INTERVAL_MS` | `true`, `60000`; neither enables autonomy by itself |
| `X402_NETWORK`, `X402_FACILITATOR_URL` | `eip155:84532`, `https://x402.org/facilitator` |
| `BASE_SEPOLIA_RPC_URL` | Existing permitted Base Sepolia RPC; chain 84532 |
| `BASE_MAINNET_RPC_URL` | Existing read-only mainnet RPC; no mainnet signer |
| `T_NVDAC_ADDRESS`, `MIRRORED_NAV_FEED_ADDRESS`, `TEST_LENDING_HUB_ADDRESS`, `TEST_STOCK_DESK_ADDRESS` | Exact current operator-runtime values, checked against the current custody manifest |
| `AGENT_TREASURY_VAULT_ADDRESS`, `X402_PAY_TO_ADDRESS` | Both `0xCE7400035d7be9F4b777054C2004B050d97bc55b` for the existing funded deployment |
| `AGENT_PUBLIC_URL` | Exact assigned HTTPS `https://YOUR-API.up.railway.app/api/brief`; set before live activation |
| `AGENT_PRIVATE_KEY`, `AGENT_API_TOKEN` | Add the existing operator key and private operator token only at the activation step; restore-only startup needs neither |
| `OPENAI_API_KEY`, `OPENAI_RESEARCH_MODEL`, `OPENAI_BASE_URL` | Server-only application-authorized key/model/HTTPS base, when available; the coding-client-only provider remains blocked for application generation |

Railpack detects root npm workspaces and the lockfile. Verify the build log actually uses Node 24 and npm 10 or 11 and that runtime `tsx` remains available. Do not select an unlocked dependency graph, install Playwright browsers or build the web workspace on this API host. No Dockerfile is needed for this Node API. [Railpack Node version, package-manager and workspace support](https://railpack.com/languages/node).

Do not set owner/deployer/keeper/buyer keys, `NEXT_PUBLIC_*` credentials, `ALLOW_LEGACY_TESTNET_EXECUTION=true` or `RESEARCH_ARTIFACT_PATH`. Do not copy the complete local `.env` into Railway. Keep the owner file offline, outside both hosts. Vercel receives only the Railway origin through server-only `AGENT_API_URL`, after the API's live checks pass.

Generate the service's free Railway HTTPS domain and select its actual listening port. Deploy manually in restore mode. An active container or green deployment at this point means only that the bootstrap listener is reachable: `GET /api/health` must still return 503 and no payment challenge. The launcher's existing log mentions Render Shell/SSH; on this host use Railway's authenticated SSH instead. No seller reconciliation or SQLite store loads in restore mode.

## Upload only a verified curated release export

The current upload uses release commit **`73550fe0528df5d9ed41c2720f00ab526b87d913`**, containing **249 tracked files**. The existing export was checked against that commit's Git tree and every file's Git blob SHA-1 before upload. The Railway attempt `5785f54f-7468-4fc2-93e8-b8cad3b18c75` was observed building, which does not establish a running API. These later documentation edits are not claimed to be part of that already selected commit.

For a repeat, point the following commands at the **curated release Git checkout**, not the original dirty workspace. Create an unused export outside that workspace so its parent `.private/` ignore rule cannot affect tools. The fixed commit/count identify this reviewed release; a future release needs its own review and expected count, not a relaxed check.

```powershell
$env:RAILWAY_RELEASE_REPO = 'C:\PATH\TO\CURATED-RELEASE-CHECKOUT'
$env:RAILWAY_RELEASE_COMMIT = '73550fe0528df5d9ed41c2720f00ab526b87d913'
$env:RAILWAY_RELEASE_EXPORT = Join-Path ([IO.Path]::GetTempPath()) ('agent-cfo-railway-' + [guid]::NewGuid().ToString('N'))
@'
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, lstatSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const repo = resolve(process.env.RAILWAY_RELEASE_REPO);
const commit = process.env.RAILWAY_RELEASE_COMMIT;
const output = resolve(process.env.RAILWAY_RELEASE_EXPORT);
assert.equal(commit, '73550fe0528df5d9ed41c2720f00ab526b87d913');
assert.equal(existsSync(output), false, 'Export destination must be unused.');
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { maxBuffer: 32 * 1024 * 1024 });
assert.equal(git('cat-file', '-t', commit).toString().trim(), 'commit');
const tree = git('rev-parse', commit + '^{tree}').toString().trim();
const entries = git('ls-tree', '-rz', '--full-tree', commit).toString().split('\0').filter(Boolean).map(line => {
  const match = /^([0-7]{6}) blob ([a-f0-9]{40})\t(.+)$/.exec(line);
  assert.ok(match, 'Only regular Git blobs are allowed.');
  const [, mode, oid, path] = match;
  assert.ok(['100644', '100755'].includes(mode), 'No symlinks or submodules.');
  assert.ok(!path.startsWith('/') && !path.split('/').some(part =>
    ['..', '.git', '.private', 'node_modules', 'data', 'artifacts', '.tools'].includes(part)
    || part.startsWith('.next') || (part.startsWith('.env') && part !== '.env.example')));
  assert.ok(!/\.(sqlite(?:-wal|-shm)?|db|key|pem|pfx)$/i.test(path));
  return { path, oid };
});
assert.equal(entries.length, 249, 'Unexpected release tree count.');
mkdirSync(output);
const archive = git('archive', '--format=tar', commit);
execFileSync('tar', ['-xf', '-', '-C', output], { input: archive });
const expected = new Set(entries.map(entry => entry.path));
const actual = [];
function walk(directory, prefix = '') {
  for (const entry of readdirSync(directory)) {
    const path = prefix + entry;
    const absolute = join(directory, entry);
    const stat = lstatSync(absolute);
    assert.equal(stat.isSymbolicLink(), false);
    if (stat.isDirectory()) walk(absolute, path + '/');
    else { assert.ok(stat.isFile()); actual.push(path); }
  }
}
walk(output);
assert.equal(actual.length, expected.size);
for (const path of actual) assert.ok(expected.has(path), 'Unexpected export file.');
for (const { path, oid } of entries) {
  const bytes = readFileSync(join(output, path));
  const actualOid = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  assert.equal(actualOid, oid, `Git blob differs: ${path}`);
}
console.log(JSON.stringify({ commit, tree, trackedFiles: entries.length, exportVerified: true, output }));
'@ | node --input-type=module
if ($LASTEXITCODE -ne 0) { throw 'Release export verification failed; do not upload.' }
```

This builds the export solely from committed blobs; ignored and untracked files cannot enter it. It is not a Git checkout. The source checker previously failed inside an export nested under `.private` because Git discovered the parent checkout's ignore rule; **no passing source-checker result is claimed for that export**. Direct tree/count/blob verification passed instead. Clean-install/build evidence remains tied to the releases actually tested in [CLEAN_RELEASE_EVIDENCE.md](CLEAN_RELEASE_EVIDENCE.md).

After reviewing the verifier's commit/tree/count result and the existing service's restore settings, use the authenticated official CLI against that export only, with explicit IDs for the already created Free project/service/environment:

```powershell
Push-Location $env:RAILWAY_RELEASE_EXPORT
try {
  railway up . --path-as-root --project YOUR-PROJECT-ID --service YOUR-SERVICE-ID --environment YOUR-ENVIRONMENT-ID --ci
  if ($LASTEXITCODE -ne 0) { throw 'Railway deployment did not finish successfully.' }
} finally {
  Pop-Location
}
```

Do not use `--new`, `--yes`, `--no-gitignore`, a dirty-workspace path or a source directory containing credentials. A queued upload or successful build is not live readiness, and a restore-mode container must still return 503. The default CLI honors ignore files and excludes `.git`/`node_modules`; exact export verification is the additional source boundary here. [Official `railway up` options and file handling](https://docs.railway.com/cli/up).

## Transfer the original verified accounting privately

Keep the hosted service in restore mode while making this checkpoint. Inspect the original local API privately: expected testnet vault, healthy SQLite, autonomy disabled and no `pendingExecution`. Resolve any original uncertain transaction before cutover, preserving its exact signed bytes. Stop accepting purchases and operator actions, gracefully stop the actual local API in its owning terminal and wait for it to exit. Do not kill unrelated services, remove leases, clear journals or initialize an empty hosted store against the funded vault.

From the unchanged original local runtime, with that API stopped:

```powershell
npm run backup:store -- .private/backups/railway-cutover-UNIQUE.sqlite
if ($LASTEXITCODE -ne 0) { throw 'Verified backup failed; keep the original store authoritative.' }
$railwayBackupPath = (Resolve-Path '.private/backups/railway-cutover-UNIQUE.sqlite').Path
$railwayBackupHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $railwayBackupPath).Hash.ToLowerInvariant()
$railwayBackupHash
```

Use a new name; the backup command refuses existing destinations and validates the original store under an exclusive lease. Keep the original database untouched. Never copy live SQLite/WAL/SHM files or a lease sidecar as a backup procedure. Record the checkpoint revision, paid-brief count, revenue, reserve and pending status privately for comparison after restore. Hashes can be compared openly; the database and capabilities cannot.

Use the authenticated official `railway ssh` for this **single service**. Register only your public SSH key if required; its private half stays local. Specify the actual project, service and environment so a linked unrelated project is never selected:

```powershell
railway ssh --project YOUR-PROJECT-ID --service agent-cfo-api --environment production
```

Inside the running restore-only container, confirm the repository is `/app` and contains the launcher before continuing:

```sh
cd /app
test -f scripts/start-hosted-agent.mjs
umask 077
mkdir -p /var/data/agent-cfo/incoming /var/data/agent-cfo/accounting /var/data/agent-cfo/research
chmod 700 /var/data/agent-cfo /var/data/agent-cfo/incoming /var/data/agent-cfo/accounting /var/data/agent-cfo/research
```

Transfer the standalone backup through authenticated SSH/SFTP, never an HTTP upload endpoint, Git or a public download. Railway supports system OpenSSH `scp`/`sftp` to `ssh.railway.com`, using the service's domain as username; without a domain use **Copy Service Instance ID**, not Service ID. These reach the running container and its mounted volume. [Railway SSH and private transfer](https://docs.railway.com/cli/ssh#copy-files-with-scp-and-sftp).

For a PowerShell-safe upload that opens the destination exclusively, replace the target below with this service's assigned domain or copied instance ID. This pipes base64 over encrypted SSH without displaying it; the remote file receives the original SQLite bytes:

```powershell
$railwaySshTarget = 'YOUR-API.up.railway.app@ssh.railway.com'
$railwayBackupBase64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($railwayBackupPath))
$railwayBackupBase64 | ssh $railwaySshTarget 'umask 077; set -C; base64 --decode > /var/data/agent-cfo/incoming/railway-cutover-UNIQUE.sqlite'
if ($LASTEXITCODE -ne 0) { throw 'Private upload failed; keep restore mode.' }
Remove-Variable railwayBackupBase64
```

Do not paste the payload into a terminal, dashboard or chat. A failed partial upload stays under its own name; retry with a new unused filename. In the existing authenticated Railway session, compare the SHA-256 against the local hash, then restore and run the full application validator:

```sh
cd /app
sha256sum /var/data/agent-cfo/incoming/railway-cutover-UNIQUE.sqlite
node --import tsx scripts/start-hosted-agent.mjs --restore /var/data/agent-cfo/incoming/railway-cutover-UNIQUE.sqlite --sha256 LOCAL_SHA256
node --import tsx scripts/start-hosted-agent.mjs --verify-store
```

Restore requires the original deployment context and refuses a wrong hash, empty history, an existing target/sidecar or unhealthy store. It acquires and releases its own lease; it does not sign or broadcast transactions. Compare `restored-and-verified` and `verified` summaries with the original checkpoint. Never delete a lease or reset history to make verification pass.

If a private published-research directory exists, stop refresh while snapshotting it, transfer its immutable files and current pointer through the same authenticated channel, compare recorded hashes and preserve the original revision identities. Keep evidence packs and model usage records privately off-host as well: the checkout is ephemeral. A checked reference sample must not be installed as a generated saleable revision. Check total disk use before storing multiple backups inside the 0.5-GB volume; retain verified off-host copies.

## Activate one writer and prove recovery

Confirm the local API remains stopped. Separate disks have separate leases, so a stale local copy and a hosted copy can both act on the same vault if started; never allow that. Add only the existing operator key/private API token to Railway, confirm the exact HTTPS `AGENT_PUBLIC_URL`, and deliberately change `AGENT_HOSTED_MODE` to `live`. Keep autonomy false. Deploy manually using the same mounted volume. The launcher validates existing nonempty history, full store schema/context and the live owner/operator mandate before starting the API.

After live startup, set the HTTP healthcheck path to `/api/health`, then verify public API v2, testnet chain/vault, accounting health/revision, original earned totals, reserve, entitlements and no unresolved execution. Keep one instance and autodeploy disabled. Point Vercel's server-only `AGENT_API_URL` to `https://YOUR-API.up.railway.app` with no path, and redeploy the frontend deliberately. Verify the web proxy reaches this exact service; no browser visitor inherits the operator token.

Before any new sale, recover one original private legacy purchase against the hosted API with its original signed request unchanged:

```powershell
$env:AGENT_API_URL = 'https://YOUR-API.up.railway.app'
node scripts/recover-brief.mjs PATH-TO-ORIGINAL-PRIVATE-REQUEST.json
```

This changes transport only. Do not rewrite the signed resource or buy again to conceal failed recovery. Existing machine task directories bind their original API; use the recovery client for historical cross-host proof and a fresh bounded task directory for a later hosted purchase. A generated revision requires genuine application model access. The temporary testnet reference demonstration instead requires explicit `RESEARCH_ALLOW_REFERENCE_DEMO=true`, deliberate `node --import tsx scripts/publish-reference-demo.mjs --publish` into the private publication directory, and buyer `--allow-reference-demo`. It accepts only the pinned, dated source-checked reference and never claims model generation. Both paths require validated durable publication and real committed-nonce facilitator settlement; free hosting alone does not establish those gates.

For hosted restart/restore proof, stop purchases/actions, disable autonomy and check unresolved execution. Clear any HTTP healthcheck before switching back to restore mode; omit its type/path and preserve the observed null state rather than selecting the feature-gated TCP/Exec types. The 503 bootstrap must remain available for SSH while the actual API is stopped. In that running container, create a fresh verified backup with `npm run backup:store -- /var/data/agent-cfo/backups/UNIQUE.sqlite`, transfer a private copy off-host and record its hash. Select a new unused `AGENT_STORE_PATH`, restore through the same commands above, fully verify, then activate only that one writer. Recover the same purchased artifact/hash and compare unchanged entitlement, revenue and reserve. Preserve the previous DB; volume snapshots alone do not establish this application-level restore gate.

If rolling back locally, first stop the hosted writer and export its latest verified state. Never restart the stale pre-cutover local DB after hosted payments or treasury execution. Keep unresolved signed transactions and recover those exact attempts. Record actual URLs, source commit, plan/usage observations, migration, restart and verified restore evidence in [DELIVERY_EVIDENCE.md](DELIVERY_EVIDENCE.md) and [VALIDATION_STATUS.md](VALIDATION_STATUS.md). Account eligibility, quota exhaustion, outbound access, real generation, live purchase, autonomous outcomes and browser signing remain separate checks; none are established by writing this guide.
