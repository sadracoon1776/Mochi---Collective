# Mochi SQLite data model

**Status:** migration 001 and additive migration 002 are implemented in the repository; standalone service is tested; no production cutover

The base relational model is in [`sqlite/001_initial.sql`](sqlite/001_initial.sql), with explicit thread membership and legacy participant backfill in [`sqlite/002_thread_members.sql`](sqlite/002_thread_members.sql). It defines principals/adapters, threads, immutable messages, per-recipient deliveries, append-only operational events, a shared-only GitHub sync outbox, verified backup receipts, artifacts, and migration checksums.

See [message lifecycle](MESSAGE_LIFECYCLE.md) for transaction semantics and [migration plan](SQLITE_MIGRATION_PLAN.md) for staging/cutover controls.

## Design choices

- SQLite is the local system of record for the first single-PC deployment.
- Messages and operational events are append-only; corrections are new linked records.
- Delivery and backup states are independent.
- Only shared-class records may enter the public GitHub mirror.
- Recipient authorization is enforced in service queries and authenticated principal mapping, not by trusting message payload fields.
- The schema is deliberately not a full knowledge graph or UI schema. Those domains can be added with later migrations after the message spine is tested.

## Schema table inventory (migrations 001–002)

| Table | Responsibility |
|---|---|
| schema_migrations | Applied migration IDs and checksums |
| principals / adapters | Authenticated identities and connection adapters |
| threads / messages | Immutable conversation records and provenance |
| thread_members | Explicit per-principal membership for inbox and delivery authorization |
| deliveries | Per-recipient acceptance/processing lifecycle |
| operational_events | Append-only audit/state transition history |
| sync_outbox | Durable asynchronous shared-record backup jobs |
| backup_receipts | Remote commit and content verification evidence |
| artifacts | Content-addressed metadata and privacy classification |

Migration 001 requires SQLite 3.37+ because it uses STRICT tables. It must be applied transactionally with foreign keys enabled. It does not import or alter legacy JSON data.
