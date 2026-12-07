# Base Sepolia custody deployment

All writes target Base Sepolia (84532). Base mainnet (8453) supplies read-only reference NAV. B20 tNVDAc is test stock; the hub and desk are custom project contracts, not Aave or a production market. Source changes do not upgrade existing deployments.

## 1. Prepare private owner/operator separation

Use Node 24 or 26. Run npm ci and npm run compile. The initial local .env must contain its current testnet owner AGENT_PRIVATE_KEY, matching USER_WALLET_ADDRESS, T_NVDAC_ADDRESS, and appropriate RPC URLs. Never put the owner key in chat or into a public hosting secret set.

~~~powershell
npm run treasury:prepare
~~~

Preparation makes no chain calls or transactions. It preserves .env byte-for-byte and creates:

- .private/treasury-owner.json: owner signer and explicit setup amounts; never loaded into process.env.
- .private/prepared-runtime.env: fresh operator signer, API token and runtime configuration.
- .private/treasury-setup.json: public identities, source-environment fingerprint and preparation metadata.

These files are ignored by Git. Private directories/files use restricted permissions; Windows uses explicit current-account ACLs with inheritance removed before secrets are written. Repeating prepare reuses the same operator. Partial setup or changed source settings fail closed for reconciliation. Do not delete a prepared identity to bypass those checks.

Review the private owner configuration locally. Conservative default setup transfers are 40 test USDC to the new hub, 20 test USDC to the new vault reserve, 1 stock unit (100000000 raw units) to the desk, 1 stock unit to the vault and 0.0002 Sepolia ETH to the operator. Stock setup amounts are human units before uiMultiplier conversion. The owner permits a finite 20-USDC stock budget; this permission does not create a balance, income or earned allocation. Deposits and borrowed cash never replenish that budget automatically.

Existing historical hub collateral/debt and desk assets are retained. The provisioner spends only the explicit owner-wallet setup amounts; it never withdraws a historical position or migrates its accounting. Maintain access to the original owner file for any future manual recovery.

## 2. Read-only public-chain plan

~~~powershell
npm run treasury:plan
~~~

The default command checks RPC chain IDs, canonical Circle test USDC, B20 decimals/multiplier/callable metadata, owner/operator identity, current artifacts and the actual source NAV timestamp. B20 is native on Base Sepolia and may have a native-code marker or no ordinary EVM bytecode; callable metadata is checked instead. The source timestamp must be positive, not future-dated and no older than 80 hours. No refreshed timestamp is fabricated during a closure.

A successful plan signs and broadcasts nothing, creates no transaction journal and changes no environment. The CLI accepts --owner-file, --runtime-file and --journal-file for isolated local paths; use its --help output for the exact syntax.

## 3. Explicit deployment/provisioning

When the reviewed plan is ready for public writes:

~~~powershell
npm run treasury:deploy
~~~

The script deploys fresh MirroredNavFeed, TestLendingHub, TestStockDesk and AgentTreasuryVault. Owner and operator must differ. It validates creation input against compiled artifacts, deployed code, asset wiring, owner/operator, the live mandate and setup balances. It initializes the mirror from the actual source round, sets the finite stock budget, funds the new hub/desk/vault and provides operator gas. Setup capital is never recorded as earned revenue. It does not originate a loan or create a buyer payment.

Deployment and NAV maintenance share an exclusive owner-process lease, so concurrent scripts cannot race the owner nonce. Live PID leases fail closed; a dead process lease can be recovered. Every step durably journals its signed transaction and hash in .private/deployment-journal.json **before broadcast**. Reruns inspect that hash and rebroadcast identical bytes when needed; they never replace an uncertain transfer with a new nonce. Reverted or incompatible journal contexts fail closed. Preserve the journal and original signed bytes for recovery. No private payload is copied into public manifests.

A new deployments/sepolia-vault-TIMESTAMP.json records public contract addresses, creation/runtime hashes, confirmed steps and enforced limits. Historical manifests remain untouched. The prepared runtime receives the new vault as x402 payTo, fresh contract addresses and a new SQLite path containing the vault address. Public provisioning is still separate from independent-buyer proof.

Legacy deploy-current, deploy-hardhat, initialize-current, deploy-stock-desk, fund-stock-desk and direct-wallet supply entry points are retired and fail without sending transactions. Use the custody workflow.

## 4. Apply the operator runtime

Stop the old API. Back up its existing accounting under its original configuration first:

~~~powershell
npm run backup:store -- .private/backups/before-custody-switch.sqlite
npm run treasury:apply
~~~

The backup command loads/validates the existing store, obtains its exclusive process lease, calls backupStore and always closes the store. It refuses a missing source, active lease or existing destination. SQLite backups are verified copies; the lease sidecar is not included. The destination and its parent directories receive private permissions. Stop the API before a separate backup process; never copy live WAL files as a substitute.

Apply refuses a changed source environment, signer mismatch or missing vault/payTo. It retains the original .env privately at .private/treasury-owner.json.original-env and atomically installs the prepared operator environment. This step sends no transaction. Start the API from a clean shell/service environment so inherited owner/deployer/keeper secrets cannot override the prepared settings. Deploy only the runtime environment, not the .private owner directory, original environment backup or transaction journals.

The generated SQLite path is absolute and includes the vault address, so starting the API from a workspace subdirectory cannot select a different store. For an explicit repository-root launch:

~~~powershell
node --env-file=.env --import tsx apps/agent/src/server.ts
npm run dev:web
~~~

The vault initially holds setup stock without a hub position. Use the authenticated supply action or opt in to AGENT_AUTONOMY_ENABLED=true with AGENT_AUTONOMY_SUPPLY_STOCK=true. Health must first verify the vault mandate. The worker can reconcile, repay/de-risk, execute earned allocations and supply; it never originates borrowing. Default interval is 60000ms, clamped to at least 30000ms. Tighter owner limits are reported from chain and remain enforceable.

## 5. NAV maintenance and borrowing

~~~powershell
npm run treasury:nav
npm run treasury:nav -- --apply
~~~

The first command is read-only. The explicit --apply command uses the owner/keeper file separately from the API, validates chain IDs, owner/keeper identity and actual source NAV, and journals the update before submission. It pauses Friday 20:00 through Sunday 20:00 America/New_York, including daylight-saving changes. The legacy keeper scripts that accepted a runtime KEEPER_KEY are retired. NAV maintenance is an operator job; the API worker does not schedule it.

The hub/desk valuation window is 80 hours. New vault borrowing additionally needs a source NAV no older than 24 hours, no owner pause, the calendar window and debt within both 40% LTV and 500-USDC hard ceilings (or tighter owner values). Friday de-risking begins at 18:00 UTC. Reopening the calendar does not make a frozen Friday round fresh. Borrowing is explicitly requested through the authenticated interface; repayment remains available during a freeze. The onchain 20-USDC reserve floor governs stock purchases; an owner recovery or debt repayment can still use vault cash.

## 6. Verification and hosting

Run npm run preflight against the current API. It must confirm a real vault mandate, distinct identities, vault payTo, healthy transactional accounting, protected mutations, live balances, feed wiring and enough stock inventory for the next allocation. A 200 health response alone is insufficient.

`npm run verify:deployment -- deployments/sepolia-vault-TIMESTAMP.json` independently verifies the manifest against public creation receipts, exact compiled creation input, runtime code hashes, current identities/limits/balances, zero residual adapter approvals and all retained onchain ledger receipts. It decodes the matching Circle/hub/desk events and matches repayment/purchase amounts. When an independent buyer proof is attached, it also rechecks the funding source, exact payment/authorization nonce and purchased-stock supply against mined receipts. Private capability and restart/backup tests remain separate evidence. It writes a public `.validation.json` alongside the manifest and never creates a signer. This command requires the original release artifacts; it fails if a later compile changes them.

Verification paces public RPC reads and permits at most three retries for explicit request-limit responses. Contract reverts and other errors remain failures. Existing evidence is replaced only after the complete verification passes.

Use a separate, independently funded buyer. The vault, owner and operator cannot create independent revenue by paying themselves. The 5-USDC payment must be verified/settled by the live facilitator and independently matched to its USDC transfer/nonce receipt. Preserve the original signed request and its recovery capability privately. A transaction hash or public ledger entry alone cannot retrieve a brief. Retry the original request or use scripts/recover-brief.mjs; do not authorize a second purchase while its settlement outcome is unresolved.

Record successful separate-buyer settlement, receipt recovery, identical-payment replay without duplicate revenue, and actual treasury allocation after confirmation. With zero debt, unused repayment allocation rolls into stock; do not invent a repayment. If a repayment demonstration is needed, first create a legitimate in-mandate test loan during a fresh eligible borrowing window, then verify its actual reduction.

Public hosting needs HTTPS, one API instance, an authenticated private upstream, persistent storage and verified stopped-service backups. Set AGENT_API_URL on the web service and the exact public /api/brief AGENT_PUBLIC_URL on the API. Never expose keys as NEXT_PUBLIC_ values. The owner config must remain outside the hosted runtime.

Latest release evidence and outstanding public checks are in VALIDATION_STATUS.md. Historical evidence files describe their own deployments and do not prove this source's vault is deployed.
