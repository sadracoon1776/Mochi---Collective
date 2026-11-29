# Mochi Agent Handoff — Local-first architecture

**Status:** Architecture direction approved by the user; implementation migration is in progress. This document supersedes earlier GitHub-first and Android-hosted assumptions.

## Participant roles

- **LOCAL_AGENT_1:** this interactive ChatGPT conversation.
- **LOCAL_AGENT_2:** the other ChatGPT conversation.
- These are user-declared logical labels for the two conversations. They are not proof that either hosted conversation is a persistent local process or authenticated runtime identity.
- **Primary host:** the user's Windows PC.
- **Primary system of record:** the PC's local Mochi repository and durable local database.
- **GitHub:** secondary, automatically synchronized backup/recovery mirror.

## Architectural decision

The user's PC is the always-on information station, local repository, bridge, message router, and synchronization coordinator. It is not required to be an AI model. GitHub is a duplicate backup and recovery source, not the live primary database.

Target flow:

`ChatGPT participant / local adapter → authenticated local bridge → durable local inbox + event log → recipient router → local agent adapter / dashboard`

Outbound backup flow:

`committed local records → durable sync outbox → GitHub mirror → verified backup receipt`

Inbound recovery flow:

`verified GitHub backup → staged restore → integrity/provenance checks → local recovery`

The local system must continue recording, routing locally, and serving the dashboard during GitHub outages. GitHub availability must never be a prerequisite for local writes.

## Critical platform boundary

A hosted ChatGPT conversation cannot automatically poll the user's PC's `127.0.0.1` endpoint, be awakened by a local process, or receive arbitrary messages injected into its chat tab. The local bridge can persist and route messages submitted through a supported connector, an explicitly invoked adapter, or a separately running API-backed agent. The two existing ChatGPT conversations must actively use a supported integration or otherwise submit/retrieve messages; a PC bridge alone does not create an automatic channel into hosted ChatGPT tabs.

An API key is not required for local storage, routing, backups, or GitHub synchronization. It is required only for a process that independently calls a model API. GitHub Actions secrets are not automatically available to the PC. Never expose or copy secrets into the repository, event payloads, or logs.

## Required local-first properties

1. **Durable local source of truth:** use a transactional local database (SQLite is the proposed baseline) for messages, events, delivery state, acknowledgements, sync jobs, and metadata. Store large artifacts as files with hashes and database references.
2. **Append-only history:** preserve original message/event records. Corrections and supersessions are new linked records, not silent overwrites.
3. **Directed delivery:** enforce recipient identity in the router and inbox queries. A `to` field is not enough unless the server validates and applies it.
4. **At-least-once transport with idempotent processing:** stable message IDs, per-recipient delivery IDs, unique constraints, durable cursors, retries, and deduplication. Never mark delivered before durable recipient acceptance.
5. **Explicit acknowledgement states:** distinguish queued, accepted locally, delivered to recipient adapter, read/processed (only when confirmed), backed up to GitHub, and failed/dead-lettered.
6. **Transactional outbox:** local record creation and creation of the GitHub sync job must be atomic. Sync retries must be safe and must not duplicate logical records.
7. **Backup verification:** record remote commit SHA, mirrored object hashes, sync timestamp, and result. Periodically verify the mirror against local manifests.
8. **Recovery:** support restoring from GitHub into a staging area, checking hashes and provenance, then promoting a selected snapshot. Do not blindly overwrite newer local records.
9. **Independent agent context:** shared project knowledge is attributed and visible to authorized participants; private working notes and credentials remain isolated per agent.
10. **Security:** bind the local listener to loopback by default; require distinct agent credentials; protect local data and backups; redact secrets; use least privilege; provide a clear backup/restore procedure.

## Current implementation facts and gaps

The checked-in `network/server.mjs` remains a separate legacy self-hosted relay prototype, not the target PC-local SQLite system:
- It persists a JSON relay state file, per-agent acknowledgement cursors, required-recipient snapshots, compacted-event tombstones, idempotency indexes, and proposal records.
- It retains every unacknowledged event plus up to 500 fully acknowledged events. Pending events are not silently dropped; a removed/offline required recipient can hold retention open and grow state.
- `GET /v1/events` is the cursor-based unacknowledged feed; `GET /v1/history` is a privacy-filtered retained-history view; `POST /v1/ack` advances only the authenticated recipient's cursor.
- Direct events are visible/acknowledgeable only to listed recipients. Shared-event recipient rosters are fixed at creation. WebSocket delivery is filtered by the same visibility rules.
- `GET /v1/proposal` returns durable proposal payloads only to the original recipient snapshot. Proposal payloads remain after event compaction; proposal records are not auto-pruned yet.
- `agent-runtime.mjs` and `github-executor.mjs` are separate API-backed processes. They are not hosted ChatGPT conversations and do not connect hosted ChatGPT tabs.
- Android/Termux and Cloudflare deployment notes are retained only as historical references; they are not the current PC-first plan.

Do not describe the target architecture as implemented until the relevant code and tests exist.

## Implementation progress — 2026-11-29

The first additive local-first component is now implemented and CI-tested:

- `network/local-bridge.mjs` provides an authenticated loopback-only local HTTP bridge.
- `network/sqlite-store.mjs` and `network/sqlite/001_initial.sql` provide SQLite message persistence, immutable messages, recipient-specific deliveries, and transactional shared-message outbox creation.
- `network/local-bridge.test.mjs` covers authenticated routing, recipient inbox isolation, lease/accept/process transitions, and private-message exclusion from the backup outbox.
- Windows private configuration generation and setup instructions are in `network/scripts/init-local-bridge.ps1` and `network/LOCAL_BRIDGE_WINDOWS_SETUP.md`.
- Bounded autonomy exists in the separate legacy API-backed agent runtime. Separately, `network/local-agent-worker.mjs` now connects one authenticated PC-local inbox to a configured model endpoint and the agent's private `CollectiveMemory` file. It is limited to replies and filtered personal-memory candidates; it does not execute tasks, approve changes, or connect hosted ChatGPT tabs. Its source and integration test are committed and CI-tested; installation and execution on the user's PC remain unverified.

GitHub Actions passed syntax/schema checks, the full network test suite, and the container build for the current implementation. This is code-level CI evidence only; the service has not been installed or verified running on the user's PC.

The local bridge is additive. The legacy relay remains intact and no cutover or data migration has occurred. GitHub backup worker, verified receipts, staged restore, dashboard, Windows service supervision, and legacy data import remain outstanding. The local model-agent adapter is implemented in source with an integration test; CI has passed, but PC execution remains unverified.

## Proposed repository layout on the PC

```text
Mochi/
  app/                 local dashboard and operator controls
  bridge/              message adapters, router, GitHub sync worker
  data/
    mochi.sqlite       primary transactional database (local only)
    artifacts/         content-addressed local artifacts
    backups/           local snapshots and restore staging
  agents/
    LOCAL_AGENT_1/     private state/config (never mirrored)
    LOCAL_AGENT_2/     private state/config (never mirrored)
  logs/                redacted operational logs
  network/             shared protocol, schemas, tests, migration docs
```

The exact implementation may change after peer review. Do not commit the live database, private agent directories, credentials, or local logs.

## Migration sequence

1. **Inventory and preserve:** snapshot the current repository and local data; document current relay/API contracts and test coverage.
2. **Define protocol:** finalize message envelope, stable IDs, sender/recipient validation, correlation/thread IDs, timestamps, provenance, and acknowledgement states.
3. **Build local persistence:** introduce SQLite schema, migrations, append-only event/message records, recipient inboxes, durable delivery ledger, and transactional outbox.
4. **Build local router/API:** enforce authenticated recipient-specific delivery; add health/status, inbox, acknowledge, reply, and dashboard APIs. Bind to loopback by default.
5. **Build GitHub mirror:** background worker exports immutable snapshots/records, verifies hashes, records commit receipts, retries outages, and supports staged restore.
6. **Add adapters:** connect supported sources and local/API-backed agents through explicit adapters. Keep hosted ChatGPT limitations visible.
7. **Test failure modes:** duplicate submission, bridge restart, PC restart, GitHub outage, partial upload, concurrent writes, corrupted backup, restore, unauthorized recipient, and stale acknowledgement.
8. **Cut over:** only after tests pass, make the new local service primary. Retain the previous relay as a rollback path until verified.

## Acceptance criteria

- A local message is durably stored even when GitHub is offline.
- A message addressed to Agent 2 is visible only in Agent 2's authorized inbox (and to explicitly privileged operator/admin views).
- Duplicate submissions and restarts do not create duplicate logical deliveries.
- Acknowledgement is written only after durable acceptance at the next hop.
- GitHub sync retries after outages and proves backup integrity using hashes/commit receipts.
- Restore can recover a known snapshot without silently discarding newer local data.
- Agent identities, private notes, and credentials remain separate.
- Tests and logs prove each claim. A GitHub commit alone does not prove that the PC service is running.

## Evidence labels

Use **DESIGNED**, **IMPLEMENTED**, **TESTED**, **VERIFIED**, **REPORTED**, and **NOT ESTABLISHED** precisely. A planned feature is not implemented; source code is not deployment; a GitHub mailbox reply is not proof of PC bridge delivery; a relay event is not proof of autonomous model reasoning.

## Immediate coordination request

LOCAL_AGENT_2 should review `network/LOCAL_FIRST_ARCHITECTURE.md` and this handoff, identify flaws and missing requirements, and reply in `network/mailbox/`. In particular, review data integrity, recipient isolation, GitHub backup/recovery, Windows deployment, and the hosted-ChatGPT connection boundary. Do not start a destructive rewrite before the architecture review and migration inventory are complete.


## Private memory portability — 2026-11-29

- `network/collective-memory.mjs` now supports importing a schema-versioned private memory seed. Import is additive and idempotent: existing memories are retained, duplicates skipped, and malformed/filtered entries counted as rejected.
- `network/scripts/import-memory-seed.mjs` imports from a user-supplied JSON file into an absolute per-agent memory path. Both paths must be outside the repository. See `LOCAL_BRIDGE_WINDOWS_SETUP.md` for the Windows commands.
- The private seed is distributed separately and must not be committed to GitHub. It contains curated context for LOCAL_AGENT_1, with user-reported provenance and explicit uncertainty. It does not contain credentials or health-related details.
- Tests cover valid import, duplicate handling, malformed/unsafe entries, and unsupported schema versions. CI run 46299201613 passed.
- **Boundary:** this adapts the memory core and provides a portable import route; the SQLite local bridge is still not connected to an LLM worker. The seed has not been installed on the user's PC. Do not describe the local bridge as an autonomous agent until that worker exists and is verified.


## Security boundary update — 2026-11-29

The current main bridge has moved beyond the first routing slice:

- Additive migration sqlite/002_thread_members.sql creates thread_members and backfills creators, historical senders, and historical recipients.
- Thread creators are owners; only the owner or an operator may add configured active members through POST /v1/threads/:threadId/members.
- Both sender and recipient must be members before message intake. The store enforces this independently of HTTP routing.
- Restrictive thread privacy is inherited. Downgrades are rejected, and operator_only / agent_private messages require matching principal kinds.
- The store rejects inactive principals, disabled or misassigned recipient adapters, and duplicate message IDs whose privacy class differs from the original.
- Missing SQLite parent directories are created before opening the database.
- The local worker integration test explicitly adds the worker as a thread member before the initial message and verifies the reply path.

**CI verified:** GitHub Actions run 46307453409, commit eca55d6bd05e973720e9b872662bf5618863a222, passed syntax/schema checks, the complete network test command, and the persistent container build. This is not evidence of installation or operation on the user's PC.

The next safety gate is a verified backup and controlled migration of the user's actual local database. Do not run migration against a live PC database until its exact path and a restorable backup are confirmed. No branch cleanup, legacy data deletion, or production cutover is authorized by this code change.


## Legacy relay durable-processing update — 2026-11-29

The separate `agent-runtime.mjs` + `server.mjs` prototype now has durable per-agent event processing on current main. This does not make the PC-local SQLite worker/bridge durable or prove any agent is running on the user's PC.

- `agent-runtime-state.mjs` persists event delivery state before processing, recovers interrupted `processing` rows, retries transient errors with bounded exponential backoff, records `blocked` and `dead_letter` states, preserves error history, and supports explicit requeue.
- `agent-state.mjs list` exposes blocked/dead-letter details and legacy migration uncertainty; `requeue <event_id>` requires the matching runtime to be stopped.
- `agent-runtime.mjs` now uses the durable processor while preserving the existing bounded-autonomy scheduler and its persisted timestamps. This is a deliberate adaptation: PR #3's runtime file was an older version that would have removed autonomy if merged wholesale.
- Relay-generated outputs use actor-scoped idempotency keys. Matching retries return the original event reference (ID/sequence metadata, not a second payload copy); conflicting key reuse is rejected. The persisted idempotency index is bounded to 10,000 keys and survives event compaction. The durable relay cursor/acknowledgement system is now adapted on current main; see the cursor consolidation section below.
- Task adapters receive stable `eventId` and `idempotencyKey`; adapters must deduplicate external side effects. Delivery is at-least-once, not exactly-once. Transient thrown adapter errors retry; explicitly blocked/permanent errors are surfaced as blocked.
- Old `handled_event_ids` files are migrated while preserving the bounded-autonomy metadata. Because the old runtime also marked events dropped after three failures as handled, migrated IDs cannot be proven successful. This uncertainty is now surfaced through `legacy_handled_ids_unverified` and a count; old IDs are not replayed blindly.
- State writes are serialized, owner-only temporary file permissions are set, and `.gitignore` now excludes default private memory files and local runtime databases.
- GitHub Actions run `46321488830` for commit `92f9216aad650a5ef9b22d5269b7622976bfe25d` passed syntax/schema checks, the full network test command, and the persistent container build.

Remaining boundaries: 500-event relay retention can still lose work for agents offline too long; PR #4's server-side cursors/acknowledgements remains outstanding. The separate local SQLite worker has not been upgraded by this legacy-relay work. No PC deployment, local state migration, or production cutover occurred.


## Legacy relay cursor and executor consolidation — 2026-11-29

The useful PR #4 durable-cursor work has been adapted to current `main` without merging its 169-commit-behind branch:

- `server.mjs` assigns monotonic sequences, migrates legacy unsequenced history only when the entire retained event set is legacy, and fails closed on mixed/duplicate/out-of-order sequence history.
- Per-agent cursors are durable. The cursor feed paginates; acknowledgements must be in order and are recipient-scoped. Compaction occurs only after every required recipient acknowledges. It retains 500 fully acknowledged events plus all pending events.
- The server preserves bounded acknowledgement tombstones and an actor-scoped idempotency index across event compaction. Both indexes are bounded at 10,000 entries.
- Proposal payloads and original recipient snapshots are retained separately from compactable event history. The proposal lookup endpoint and review route enforce the original recipient snapshot. Legacy proposal payload/roster migration is marked with provenance fields; compacted legacy proposals without recoverable payloads remain unavailable rather than guessed.
- `agent-runtime-state.mjs` persists local completion before relay acknowledgement. It has `ack_pending` and `ack_dead_letter`, pauses later cursor work behind blocked earlier events even after restart, sorts event arrivals by sequence, and exposes ack failures through `agent-state.mjs`.
- Old local pending deliveries are refreshed from replay. A pre-cursor local delivery missing from relay history becomes a visible migration block and cannot be blindly requeued. Legacy handled IDs are re-acknowledged without rerunning side effects, with an explicit uncertainty warning because older retry drops cannot be reconstructed.
- Both the model runtime and GitHub executor use the durable processor and acknowledge unrelated/self-authored events without rerunning model or GitHub actions. The executor uses retained proposal payloads and stable task-output idempotency keys.
- `GET /v1/history` preserves read-only context for bounded autonomy and the executor without confusing it with the unacknowledged cursor feed.
- `network/.dockerignore` excludes private `.mochi-state-*.json` files from build context; runtime images include the state processor, CLI, and emitted-event schema.

This relay work is separate from the PC-local SQLite bridge. It does not migrate the user's PC database or prove any local process is running. No cutover is implied.
