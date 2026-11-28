# Mochi SQLite migration plan

**Status:** PROPOSED — no production data has been migrated  
**Migrations:** `001_initial.sql`, `002_thread_members.sql`  
**Minimum SQLite:** 3.37+ for STRICT tables

## Phase 0 — freeze and inventory

1. Stop writes only during a controlled snapshot window; do not terminate active runtime processes abruptly.
2. Copy the current relay state JSON, per-agent memory JSON files, environment examples, and relevant configuration to a timestamped local backup outside the Git checkout.
3. Record SHA-256 hashes, byte lengths, timestamps, and source paths in a local-only inventory file.
4. Confirm backup readability before proceeding.
5. Do not commit local state, private memories, or inventory containing private paths to the public repository.

## Phase 1 — schema and migration runner

1. Review `001_initial.sql` and `002_thread_members.sql` and approve their table/constraint semantics.
2. Migration 002 creates explicit thread membership and backfills existing thread creators, senders, and recipients.
3. The runner verifies each migration checksum and commits each DDL + marker insert atomically.
2. Implement a migration runner that opens the DB with foreign keys enabled, WAL mode, busy timeout, and explicit transaction handling.
3. Verify the SQL file checksum against the migration registry before applying.
4. Apply each migration and insert its `schema_migrations` marker in the same transaction.
5. Refuse startup on checksum drift, unknown newer schema, or partial migration.
6. Test fresh DB creation, repeated runner invocation, interrupted migration recovery, and backup/restore.

## Phase 2 — repository and service layer

Implement a storage module with narrow methods: createMessage, getMessage, listInbox, claimDelivery, recordAccepted, recordProcessed, scheduleRetry, deadLetter, appendEvent, enqueueBackup, claimBackup, recordBackupReceipt. Keep SQL out of UI and adapters.

Use parameterized statements exclusively. Enforce principal/recipient authorization in service methods, not only UI query filters. Use transactions for T1/T3/T4. Network calls occur outside transactions.

## Phase 3 — legacy staging import

1. Create a separate staging database.
2. Parse legacy relay JSON and per-agent memory JSON files independently.
3. Map source records into typed import batches; retain original source file hash and legacy ID in provenance metadata.
4. Preserve original timestamps; add import timestamp separately.
5. Map shared/personal/community memory to distinct privacy/evidence classes. Do not merge private memories into shared knowledge.
6. Quarantine invalid or ambiguous records with reason and source location.
7. Compare source counts to imported + quarantined counts; require exact reconciliation.
8. Do not promote the staging database until all counts and hashes reconcile and a human reviews the import report.

## Phase 4 — shadow validation

Run read-only comparisons between old and new stores. Do not dual-write. Compare event history, inbox visibility, memory retrieval, and state transitions using a fixed fixture set. Record every expected difference.

## Phase 5 — controlled cutover

1. Schedule a maintenance window and stop the old relay/runtime gracefully.
2. Take a final immutable snapshot and hash inventory.
3. Import/reconcile into the production SQLite path.
4. Start the new service on loopback only.
5. Run health, auth, recipient isolation, duplicate, restart, backup outage/recovery, and restore-staging checks.
6. Keep old JSON files and old runtime untouched as rollback assets.
7. If any acceptance test fails, stop the new service and restore the previous known-good path; do not attempt ad-hoc reverse SQL migrations.

## Phase 6 — retirement

Only after a stable observation period and verified backups may legacy JSON writes be retired. Keep a read-only export tool and documented rollback archive. Do not delete old data merely because the new database starts successfully.

## Exit criteria

- Every source record is accounted for as imported, intentionally excluded by policy, or quarantined with reason.
- No private memory or credentials are in shared backup output.
- Recipient isolation, deduplication, retries, crash recovery, and restore tests pass.
- Backup receipts are based on fetched-and-hash-verified remote content.
- Operator can recover to the previous version without losing post-cutover data.
