# Durable local accounting

The default accounting backend uses Node's built-in `node:sqlite` module
(Node 24 or newer). Each save commits the entire validated state and its next
revision in one `BEGIN IMMEDIATE` transaction, with SQLite WAL journaling and
`synchronous=FULL`. Application schema, MODE, context, revision and snapshot
checksum are checked before loading funds or pending actions.

Default files are `apps/agent/data/agent-state-simulation.sqlite` and
`apps/agent/data/agent-state-testnet.sqlite`. `AGENT_STORE_PATH` selects another
local file. A custom `.json` suffix still means SQLite unless
`AGENT_STORE_DRIVER=json` explicitly enables the legacy fixture backend.

At first startup with the default path, an existing default
`agent-state-MODE.json` is validated and migrated. The new database is built
privately, committed, and published atomically. The original JSON remains
unchanged. Subsequent starts use the database; changes to the original JSON
are not imported again. Custom JSON paths are not silently converted or
overwritten: explicitly select the JSON driver for compatibility, or migrate
their verified records to the new default location while the server is stopped.

Missing historical revenue/repayment totals can be reconstructed only when
the complete ledger proves the result. If an old file already discarded
history, startup stops for verified recovery rather than inventing a smaller
lifetime total. The retained activity list is capped at 5,000 rows, while
lifetime totals and every authoritative payment/recovery record remain intact.

## Exclusive ownership and recovery

Each store has a separate `.lease.sqlite` sidecar. Lease acquisition and stale
owner recovery are serialized by SQLite transactions. The record includes the
PID, process start timestamp and a random token. A live PID is never replaced,
even if it could have been reused. Normal shutdown deletes only the current
owner's token. After a crash, the next process can replace the dead owner's
lease. Canonical paths prevent directory symlink aliases from obtaining
independent leases for the same file.

Corrupt data is never replaced with initial balances. An unsuccessful save or
invalid state poisons the active store: subsequent writes stop until the
process is restarted after verified recovery. Health reports expose driver,
transactional status, durability, revision and `persistenceHealthy`; they do not
expose paths or credentials. The server must gate treasury mutations on that
health flag and await `closeStore()` during orderly shutdown.

Prepared treasury actions retain their exact signed transaction bytes and
locally computed transaction hash before broadcasting. Store validation checks
that those bytes hash to the recorded transaction. Older pending records
without a phase remain readable for reconciliation, but ambiguous actions
must not be discarded or automatically replaced.

## Operator backups

`backupStore(destination)` is an operator-local API, never a public HTTP route.
It creates a consistent SQLite copy with `VACUUM INTO`, verifies its state and
checksum, flushes it, and publishes it without overwriting an existing file.
The backup contains the committed state and can be opened independently. The
process lease is a separate file and is not copied into the backup.

Stop the server first so the backup CLI can obtain the exclusive lease. It
loads the local .env, validates the existing source, calls backupStore, and
closes the store in a finally block. It never creates an empty source for
backup and never overwrites an existing destination. Destination directories
and files are private, including current-account ACLs on Windows.

```sh
npm run backup:store -- .private/backups/accounting-2026-12-07.sqlite
```

Restore with the server stopped. Preserve the damaged/original files for
inspection and point a new `AGENT_STORE_PATH` at a verified backup copy with
the original MODE and deployment context. Do not restore a lease sidecar or
manually copy an active database's WAL files as a backup procedure.

The explicit JSON backend uses queued immutable snapshots, unique temporary
files, file fsync and atomic replacement. Health identifies it as legacy and
nontransactional. Integration fixtures deliberately use that driver when they
need to inspect or edit JSON directly.

Run `node --import tsx --test test/store.test.ts` for restart, process-crash,
concurrent-owner, migration, corruption, retention, backup and failure tests.
