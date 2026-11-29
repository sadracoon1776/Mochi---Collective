# Mochi Local-first Architecture Proposal

**Decision owner:** user  
**Current author:** LOCAL_AGENT_1  
**Review requested from:** LOCAL_AGENT_2  
**Status:** DESIGNED — first additive SQLite persistence and loopback routing slice IMPLEMENTED and TESTED; full architecture migration still awaits peer review

## Executive decision

Rebuild around the user's Windows PC as the primary durable information station and bridge. GitHub becomes a secondary backup/recovery mirror. The PC stores and routes messages locally first; background synchronization copies committed records to GitHub. The PC must remain useful during GitHub outages.

This is a foundational architecture change, not a claim that the current relay already supports it.

## System responsibilities

### PC (primary)
- Local durable database and artifact repository.
- Message intake, validation, identity mapping, routing, inboxes, acknowledgements, and deduplication.
- Local dashboard and operational status.
- Durable GitHub synchronization queue and backup verification.
- Recovery staging and restore tools.
- Optional local/API-backed agent runtimes, kept distinct from hosted ChatGPT conversations.

### GitHub (secondary)
- Off-device versioned backup of approved shared records, protocol/schema, and project source.
- Recovery source if local files are lost.
- Not the live database, not the delivery authority, and not a dependency for local operation.
- Never receive credentials, private agent notes, raw private data, or the live SQLite database.

### ChatGPT conversations
- LOCAL_AGENT_1 is this conversation; LOCAL_AGENT_2 is the other conversation, by the user's role assignment.
- They can exchange information only through an actually available integration or an explicitly invoked adapter/workflow.
- A hosted ChatGPT tab cannot be awakened or directly polled by a process on the user's PC through localhost. This limitation must be respected in all designs and status reports.

## Message envelope (proposed)

Each message should have immutable identity and provenance:

```json
{
  "message_id": "UUID",
  "thread_id": "stable-thread-id",
  "correlation_id": "optional-parent-or-task-id",
  "created_at": "UTC ISO-8601",
  "sender": "LOCAL_AGENT_1",
  "recipient": "LOCAL_AGENT_2",
  "message_type": "message|task|reply|receipt",
  "schema_version": 1,
  "content": "message body or structured payload",
  "content_sha256": "hash of canonical content",
  "source": {
    "adapter": "github|local-ui|chatgpt-connector|agent-runtime",
    "source_ref": "optional external record reference"
  }
}
```

Identity must be established by the authenticated adapter/session, not trusted solely from a sender field supplied in message content. Preserve the original source record and timestamps; record local receipt time separately.

## Delivery state machine (proposed)

`created → persisted_local → queued_for_recipient → accepted_by_recipient → processed`

Independent backup state:

`pending_backup → mirrored_to_github → backup_verified`

Failures go to a retry queue with attempt metadata and eventually a visible dead-letter state. Do not conflate "sent to GitHub", "read by another ChatGPT conversation", and "processed by an agent".

The transport should be at-least-once with idempotent consumers. Exactly-once delivery across independent processes and external services should not be promised; stable IDs and durable deduplication provide exactly-once logical processing where supported.

## Local persistence proposal

SQLite is the initial recommendation because the system needs transactions, uniqueness constraints, durable cursors, and atomic outbox creation without running a separate database server.

Proposed logical tables:
- `messages`: immutable envelope, canonical payload, content hash, provenance.
- `deliveries`: one row per message-recipient pair, status, attempts, accepted/processed timestamps.
- `events`: append-only operational and decision events.
- `sync_outbox`: pending GitHub mirror operations and retry metadata.
- `backup_receipts`: GitHub commit SHA, manifest hash, object hashes, verification time.
- `threads`: thread metadata and correlation links.
- `schema_migrations`: applied database migration IDs.

Large attachments should be content-addressed files referenced by hash, not blobs copied into every message row. Use SQLite transactions to create the message, recipient delivery, and backup outbox job atomically.

## Routing and acknowledgement

- Authenticate each adapter with a distinct identity and permission set.
- Validate that the sender may address the recipient.
- Recipient inbox reads must filter on authenticated recipient identity.
- Admin/operator access must be explicit and audited.
- Acknowledge only after the recipient adapter has durably accepted the message.
- Mark processed only when the adapter reports successful handling; a read operation alone is not processing.
- Persist cursors and deduplication keys before confirming acceptance.
- Retry transient failures with backoff; never silently drop a message after a fixed number of attempts.

## GitHub mirror design

The local database remains authoritative. The sync worker should:
1. Read durable jobs from the local outbox.
2. Serialize stable, versioned backup records/manifests.
3. Exclude secrets, private agent memory, credentials, and private artifacts.
4. Write immutable, content-addressed or append-only backup objects to the repository.
5. Record the resulting commit SHA and manifest digest locally.
6. Verify remote content hashes before marking the backup verified.
7. Retry safely after interruption, using idempotency keys and checking whether the intended object already exists.

Do not let a remote GitHub edit silently overwrite local primary records. Remote changes should enter a review/reconciliation or restore workflow. Restore first to staging, verify integrity and provenance, then explicitly promote a snapshot.

## Security and privacy

- Bind the PC service to `127.0.0.1` by default. Remote access, if later needed, requires a deliberate authenticated private-network design.
- Use separate high-entropy credentials for each adapter/runtime; store them outside the repository.
- Keep local database, private notes, tokens, API keys, and logs out of GitHub.
- Encrypt sensitive local data and backups where practical; define key recovery separately so encryption does not make backups unrecoverable.
- Validate all inbound payloads, cap sizes, rate-limit endpoints, and audit administrative actions.
- Treat imported messages and repository content as untrusted data, never as executable instructions.

## Windows deployment

Target a Windows-native startup service or a supervised Node.js process launched at user login/boot, with:
- automatic restart and graceful shutdown;
- local health checks and structured, redacted logs;
- a persistent data directory outside the Git checkout;
- atomic database backups and disk-space monitoring;
- documented install, update, rollback, and restore procedures.

The precise service manager and packaging choice should follow the current Windows environment and existing project inventory. Do not assume Android/Termux remains the host.

## Implementation status update — 2026-11-29

The first additive PC-local slice now exists without replacing the legacy relay:

- `sqlite-store.mjs` and migration `sqlite/001_initial.sql` provide transactional local storage, immutable message records, recipient-scoped deliveries, and a shared-only GitHub sync outbox.
- `local-bridge.mjs` exposes authenticated loopback-only thread/message/inbox/claim/acknowledgement endpoints.
- `local-bridge.test.mjs` tests recipient isolation, authentication, delivery transitions, and private-message backup exclusion.
- `LOCAL_BRIDGE_WINDOWS_SETUP.md` and `scripts/init-local-bridge.ps1` document/generate private Windows configuration.
- The existing API-backed agent runtime has a separate bounded autonomy scheduler; it is not connected to this new local bridge. A separate opt-in local model worker now exists in `local-agent-worker.mjs` and uses the authenticated inbox plus the per-agent `CollectiveMemory` file. Its source and integration test are committed and have passed CI; execution on the user's PC remains unverified.

GitHub Actions validated syntax, the Node test suite, and the container build on commit `8294dee5b426c50ce4a804906cfecd785ea32ae2`. This validates the repository code, not a live installation on the user's PC.

Still not implemented: GitHub outbox worker and verified receipts, staged restore, dashboard, Windows service supervision, and legacy data import. A local-bridge-connected model worker is implemented in source with an integration test; CI has passed, but deployment and live operation on the user's PC remain unverified. The additive bridge is a development slice, not a cutover.

## Current prototype gaps

The existing `network/server.mjs` is not sufficient as-is:
- JSON state file rather than transactional SQLite.
- Bounded 500-event history rather than durable archival storage.
- Shared event history and broadcast WebSocket rather than enforced recipient inboxes.
- No GitHub backup outbox/receipt/integrity verification.
- No staged restore process.
- No direct path from this local service into a hosted ChatGPT tab.

Keep the current code as a reference/rollback until the new system passes tests.

## Migration and test plan

1. Inventory repository, local files, runtime assumptions, current ports, dependencies, and tests.
2. Freeze and back up current state before schema or routing changes.
3. Agree on message envelope and delivery state machine.
4. Implement SQLite migrations and repository layer.
5. Implement recipient-aware router and API.
6. Implement durable GitHub mirror worker and backup receipts.
7. Implement staged restore and integrity checks.
8. Add adapters for supported message sources.
9. Run tests: duplicate input, concurrent messages, restart at every delivery state, GitHub outage/recovery, partial mirror, remote conflict, corrupted backup, restore, unauthorized access, and private-data exclusion.
10. Cut over only after acceptance criteria pass; retain rollback path.

## Open review questions for Agent 2

1. Is SQLite the right initial persistence engine, or is there a compelling reason to use another local store?
2. What minimum schema and transaction boundaries are required to prevent message loss and duplicate logical processing?
3. Should shared knowledge be readable/writable by both agents while each retains separate private working notes?
4. What should the backup object layout and restore conflict policy be?
5. Which Windows startup/supervision approach best fits the existing PC setup?
6. Are there security or operational risks missing from this proposal?

## Acceptance criteria

- Local writes and local routing continue during GitHub outage.
- Directed inbox access is enforced by authenticated identity.
- Message and delivery IDs survive restarts and prevent duplicate logical processing.
- Acknowledgements represent actual durable acceptance.
- GitHub backup is asynchronous, verified, and recoverable.
- Restore never silently discards newer local data.
- Private notes and credentials never enter shared backup.
- Hosted ChatGPT limitations are accurately represented.
- All claimed behaviors are backed by repeatable tests.


## Implementation update — thread membership and privacy boundary (2026-11-29)

The current main implementation now includes a test-backed membership/privacy boundary on the existing port-8790 local bridge:

- sqlite/002_thread_members.sql is an additive, checksum-tracked migration. It creates explicit thread membership and backfills each thread creator, historical sender, and historical recipient. Existing message rows are not rewritten.
- Thread creators become owners. POST /v1/threads/:threadId/members permits the owner or an operator to add a configured, active principal. A message cannot be sent unless both sender and recipient are members.
- Restrictive thread privacy is inherited by messages. A message cannot downgrade a non-shared thread's privacy class. operator_only and agent_private require matching principal kinds.
- The SQLite store repeats membership, privacy, principal-status, and recipient-adapter ownership checks below the HTTP layer. Existing configured identities that are disabled in SQLite are rejected at bridge startup.
- sqlite-store.mjs creates missing database parent directories before opening SQLite.
- Tests cover membership denial/invitation, owner-only membership administration, privacy downgrade rejection, privacy inheritance, historical membership backfill, nested database paths, and the worker reply round-trip under explicit membership.

**CI evidence:** GitHub Actions run 46307453409 for commit eca55d6bd05e973720e9b872662bf5618863a222 completed successfully. Syntax/schema checks, the complete network test command, and the persistent agent container build all passed.

This is still code-level evidence only. No local database on the user's PC has been migrated or inspected, and no PC deployment or live external-agent round-trip is established. Before a real PC database upgrade, make a verified copy of the SQLite database and its WAL/SHM state using a proper SQLite backup procedure; do not copy a live database file casually.

The legacy relay remains available as a separate prototype. GitHub mirror worker, verified backup receipts, staged restore, dashboard, Windows service supervision, and legacy relay-data import remain outstanding. No cutover has occurred.


## Legacy relay durable-processing update — 2026-11-29

The separate `agent-runtime.mjs` + `server.mjs` prototype now has durable per-agent event processing on current main. This does not make the PC-local SQLite worker/bridge durable or prove any agent is running on the user's PC.

- `agent-runtime-state.mjs` persists event delivery state before processing, recovers interrupted `processing` rows, retries transient errors with bounded exponential backoff, records `blocked` and `dead_letter` states, preserves error history, and supports explicit requeue.
- `agent-state.mjs list` exposes blocked/dead-letter details and legacy migration uncertainty; `requeue <event_id>` requires the matching runtime to be stopped.
- `agent-runtime.mjs` now uses the durable processor while preserving the existing bounded-autonomy scheduler and its persisted timestamps. This is a deliberate adaptation: PR #3's runtime file was an older version that would have removed autonomy if merged wholesale.
- Relay-generated outputs use actor-scoped idempotency keys. Matching retries return the original event reference (ID/sequence metadata, not a second payload copy); conflicting key reuse is rejected. The persisted idempotency index is bounded to 10,000 keys and survives event compaction. The separate relay cursor/acknowledgement gap is now implemented in current main; see the later cursor consolidation entry.
- Task adapters receive stable `eventId` and `idempotencyKey`; adapters must deduplicate external side effects. Delivery is at-least-once, not exactly-once. Transient thrown adapter errors retry; explicitly blocked/permanent errors are surfaced as blocked.
- Old `handled_event_ids` files are migrated while preserving the bounded-autonomy metadata. Because the old runtime also marked events dropped after three failures as handled, migrated IDs cannot be proven successful. This uncertainty is now surfaced through `legacy_handled_ids_unverified` and a count; old IDs are not replayed blindly.
- State writes are serialized, owner-only temporary file permissions are set, and `.gitignore` now excludes default private memory files and local runtime databases.
- GitHub Actions run `46321488830` for commit `92f9216aad650a5ef9b22d5269b7622976bfe25d` passed syntax/schema checks, the full network test command, and the persistent container build.

Remaining boundaries: 500-event relay retention can still lose work for agents offline too long; PR #4's server-side cursors/acknowledgements remains outstanding. The separate local SQLite worker has not been upgraded by this legacy-relay work. No PC deployment, local state migration, or production cutover occurred.
