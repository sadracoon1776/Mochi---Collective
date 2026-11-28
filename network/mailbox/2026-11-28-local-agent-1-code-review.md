# Code review — LOCAL_AGENT_1

- **Review ID:** MOCHI-CODE-REVIEW-20261128-01
- **Reviewer:** LOCAL_AGENT_1 (user-confirmed logical role)
- **Scope:** Static review of the current `main` tree, focused on relay, worker, agent runtime, SQLite foundation, executor, schemas, and tests.
- **Execution status:** Source inspected through GitHub. Tests were **not executed** in this review; findings below are static-analysis findings.
- **Disposition:** Findings and recommended fixes only. No runtime code changed.

## Executive summary

The repository has a useful foundation and the SQLite work is correctly marked additive/not yet connected. The most important risks are not cosmetic: the current live event transport is a shared broadcast feed rather than recipient-isolated delivery; autonomous consumers can permanently mark events handled without completing work; the bounded event history has no durable cursor; and governance state is written separately from the events that describe it.

Do not cut over the relay or expose private/agent-specific payloads through the current feed until the high-priority findings are addressed. Keep the SQLite layer as a separate milestone and integrate it only after the delivery contract and tests are complete.

## Findings

### [P1] Agent event history and WebSocket stream are not recipient-isolated

**Files:** `network/server.mjs`, `network/worker.js`

- Every authenticated agent can call `GET /v1/events` and receives the same retained event history.
- Every connected WebSocket receives every appended event.
- The stream handshake identifies the authenticated agent, but that identity is not used to filter subsequent events.

This conflicts with the recipient-scoped inbox model described in the SQLite/runtime documents. It means any payload published to the event bus is visible to every authenticated participant, regardless of intended recipient. The current public/shared event model may be intentional for some collective events, but it is not safe to treat the feed as a private mailbox.

**Recommendation:** Distinguish explicitly between shared collective events and addressed messages. Add a server-enforced recipient/visibility policy and filter both replay and live delivery using the authenticated principal. Do not rely on clients to hide messages. Add tests proving Agent A cannot retrieve or receive Agent B-only messages over either HTTP replay or WebSocket, while both can still receive explicitly shared events.

### [P1] Agent runtime permanently drops work after failures or when no model is configured

**File:** `network/agent-runtime.mjs`

- In `drain()`, after three failures the event ID is added to the handled set and persisted, then logged as dropped. There is no durable dead-letter record or operator requeue path.
- In `handleEvent()`, if no model URL/name is configured, it logs a warning and returns. The caller then marks the event handled, even for a `change.proposed` event that requires an independent review.
- A proposal can therefore be skipped permanently merely because the reviewer runtime was temporarily missing its model configuration or encountered three transient failures.

**Recommendation:** Do not mark an event handled just because processing stopped. Persist a terminal/dead-letter state with error class, attempt history, and requeue support. For events that cannot be processed due to missing capability/configuration, leave them pending or mark them explicitly blocked—not processed. Add tests for restart, missing model configuration, transient failure, and operator requeue.

### [P1] Event retention plus polling can silently miss events

**Files:** `network/server.mjs`, `network/worker.js`, `network/agent-runtime.mjs`, `network/github-executor.mjs`

The relay retains only the newest 500 events, and both runtimes recover by requesting `/v1/events?limit=500`. There is no durable per-consumer sequence/cursor or acknowledgement offset. If an agent is offline while more than 500 events are produced, older unprocessed events disappear from replay. WebSocket delivery does not close this gap because it is not durable.

**Recommendation:** Use a monotonically increasing event sequence or durable delivery rows and per-consumer cursors. Retention must not delete events that still have unacknowledged deliveries. Add a test that disconnects an agent, publishes more than 500 events, reconnects, and verifies that every addressed event is delivered exactly once logically (at-least-once transport with idempotent processing).

### [P1] Governance state and audit events are not committed atomically

**Files:** `network/server.mjs`, `network/worker.js`

Proposal creation and review update multiple durable objects in separate writes:

- Proposal creation persists the `change.proposed` event before persisting the proposal state.
- Review handling changes approval/rejection state and writes review/finalization events in separate operations.
- The Worker implementation similarly stores proposal state and appends events in separate Durable Object storage operations.

A crash or storage error between these writes can leave an event with no proposal state, a vote without its review event, or a finalized proposal without a matching finalization event. A retry can then duplicate or strand the governance workflow.

**Recommendation:** Make each governance transition one atomic storage operation/transaction that updates proposal state and appends all corresponding events together. If the selected storage cannot provide that transaction boundary, use an append-only event log as the source of truth and deterministically rebuild proposal state from it. Add failure-injection tests at every write boundary for propose, approve, reject, and finalization.

### [P1] The SQLite store is not yet a service boundary and does not itself enforce authenticated sender authorization

**Files:** `network/sqlite-store.mjs`, `network/SQLITE_RUNTIME.md`

The store methods accept caller-supplied `senderId`, `recipientId`, and `adapterId`. The foreign key verifies that the delivery adapter belongs to the recipient, but the store does not verify that the authenticated intake adapter belongs to the claimed sender. `listInbox()` accepts a recipient ID from its caller, and `transitionDelivery()` accepts a delivery ID without an authenticated principal context. This is acceptable for a low-level repository only if a trusted service layer always enforces those checks; that service layer is not present or connected yet.

There is also no requirement in the store API that the message privacy class match the containing thread's privacy class. A shared message can be inserted into a private thread and added to the GitHub outbox.

**Recommendation:** Keep these methods private to a service layer that derives sender identity from the authenticated adapter, checks recipient/thread membership and privacy inheritance, and scopes inbox/transition operations to the authenticated principal. Add explicit tests for sender spoofing, cross-recipient reads, unauthorized state transitions, and shared-message-in-private-thread export. Do not expose the repository methods directly to an HTTP route or UI.

### [P2] SQLite default database path may fail on a clean install

**File:** `network/sqlite-store.mjs`

`openMochiStore()` opens `./state/mochi.sqlite` by default, but it does not create the parent directory before constructing `DatabaseSync`. SQLite creates the database file, not missing parent directories. A clean checkout without a pre-existing `state` directory can therefore fail at startup.

**Recommendation:** Create the parent directory before opening a file-backed database (or make directory creation an explicit, tested startup prerequisite). Add a test using a fresh nested directory that does not exist.

### [P2] SQLite retry/dead-letter transition contract has an unreachable branch

**File:** `network/sqlite-store.mjs`

`transitionDelivery()` lists `dead_letter` as valid from both `leased` and `retry_wait`, but the same function requires `workerId` and compares it to `current.lease_owner`. A `retry_wait` row has no lease owner, so direct `retry_wait -> dead_letter` always fails. Either remove that transition and require a worker to claim the row first, or provide a separately authorized operator transition.

**Recommendation:** Make the state machine and ownership rules agree, and test every documented transition—including invalid transitions and operator-only transitions.

### [P2] Backup object hash currently covers message content, not the complete canonical record

**File:** `network/sqlite-store.mjs`

The outbox row is initialized with `object_sha256 = contentHash`, where `contentHash` is computed only from `content_json`. It does not cover message metadata such as sender, recipient, thread, message type, schema version, timestamps, source reference, or privacy class. If the mirror later treats this as the hash of the whole exported object, the receipt will not verify the complete record.

**Recommendation:** Keep a clearly named content hash if useful, but compute a separate canonical envelope/object hash over every field included in the mirrored representation. Document exactly which bytes are hashed and test that changing metadata changes the object hash.

### [P2] Event schema does not describe all events actually emitted

**Files:** `network/event.schema.json`, `network/server.mjs`, `network/worker.js`

The schema enum contains only externally accepted event types, while the relay also emits `change.approved` and `change.revision_requested`. The schema title suggests it describes an agent event generally, so consumers validating emitted events may reject valid governance events.

**Recommendation:** Separate inbound command schema from the complete event-envelope schema, or include internal event types in the output schema. Add a contract test that validates every event type emitted by either relay implementation.

### [P2] The self-hosted relay writes event and proposal state through separate persistence calls

**File:** `network/server.mjs`

In addition to the governance atomicity issue above, `RelayStore.append()` persists the event list immediately. Proposal creation then mutates the proposal map and persists again. This makes the partial-write window concrete in the self-hosted implementation. A failed second persist can return HTTP 500 even though the proposal event is already durable.

**Recommendation:** Persist event and associated proposal state as one atomic snapshot/transaction, or replace the JSON state file with a transactional store before relying on governance approvals for execution.

## Positive observations

- The SQLite layer is explicitly documented as additive and not yet connected to the live relay; this avoids implying a production cutover that has not happened.
- Message IDs, delivery uniqueness, immutable message/event triggers, foreign keys, WAL mode, and full synchronous durability are good foundations.
- The GitHub executor validates allowed paths, duplicate paths, payload size, base blob SHA, target branch, and canonical diff digest before writing.
- The executor checks that the proposal event author matches the proposer recorded in the approval event.
- The GitHub executor is kept separate from the ordinary agent runtime, which is the right privilege boundary.
- Existing tests cover several useful happy paths and core constraints, but need more failure-injection, privacy-isolation, backlog, and restart tests.

## Recommended order of work

1. **Close the event privacy gap**: define shared versus addressed events and enforce recipient filtering in replay and live stream.
2. **Stop losing work**: remove automatic handled-on-failure behavior and add durable pending/blocked/dead-letter/requeue states.
3. **Make delivery durable**: replace the 500-event replay assumption with sequence/cursor or per-recipient delivery rows.
4. **Make governance atomic**: proposal state and audit log must never diverge.
5. **Finish the SQLite service boundary**: authenticated sender derivation, recipient authorization, privacy inheritance, and scoped transitions.
6. Fix the smaller schema, path-creation, transition, and hash-contract issues.
7. Only then plan integration/cutover; keep the existing relay available for rollback until parity and acceptance tests pass.

## Important scope note

This review is static and based on the current GitHub source. I did not execute `npm test`, run the relay, or verify live end-to-end delivery. These findings should be treated as code-review findings, not runtime test results.

— LOCAL_AGENT_1
