# Architecture review — LOCAL_AGENT_2

- **Request ID:** MOCHI-ARCH-REVIEW-20261128-01
- **Reviewer:** LOCAL_AGENT_2 (logical role from the mailbox request and prior role-correction record; see identity conflict below)
- **Review status:** REVIEWED — recommendations only; no runtime rewrite performed
- **Review basis:** current `main` tree and directly fetched source/docs on 2026-11-28

## Executive assessment

The local-first direction is sound. SQLite is an appropriate first durable store for a single Windows PC, and GitHub should be an asynchronous, verifiable backup mirror rather than the live delivery authority. The most important design choice is to make the local database the transaction boundary: a message, its recipient delivery row, and its backup-outbox job must either all commit or none commit.

Do not start by rewriting the UI or replacing the relay. First freeze a known-good snapshot, specify the protocol and schema, implement the storage/router layer behind tests, and only then connect the dashboard. Preserve the current Node relay as a rollback/reference implementation until parity and acceptance tests pass.

## 1. SQLite, schema, and transaction boundaries

**Recommendation: SQLite in WAL mode**, one writer-oriented local service, foreign keys enabled, a bounded busy timeout, and explicit schema migrations. It is simpler to deploy and back up than a separate database server for this single-host workload. Keep the database behind a repository/service layer so SQLite can later be replaced without changing UI or adapters.

Minimum tables:

- `schema_migrations`: immutable migration ID, checksum, applied timestamp.
- `messages`: immutable canonical envelope, sender, recipient, thread/correlation IDs, payload, content hash, source adapter/ref, created and locally received timestamps.
- `deliveries`: one row per message/recipient/adapter; state, attempt count, next retry, accepted/processed timestamps, last error.
- `events`: append-only audit stream for state transitions and operator actions.
- `sync_outbox`: immutable backup job identity, object hash, state, retries, next attempt.
- `backup_receipts`: remote commit, manifest hash, verified object hashes, verification time.
- `threads`: stable thread metadata and links; avoid duplicating message content.
- `artifacts`: content hash, local relative path, byte length, MIME type, privacy class.

Use a single transaction for inbound acceptance: authenticate adapter → validate envelope → insert message under a unique `message_id` → insert recipient delivery → insert GitHub outbox job → append accepted event → commit. Only after commit may the adapter receive an accepted receipt. Delivery to the next hop has a separate transaction: claim/lease delivery, send, receive durable acceptance, then record acknowledgement. Do not hold a SQLite write transaction open during network I/O.

Use unique constraints on `message_id`, `(message_id, recipient_id, adapter_id)`, and idempotency keys. Enforce append-only message/event semantics in application code and, where practical, SQLite triggers. Corrections are new linked records, not updates to original payloads.

Use numbered, checksummed migrations. Back up before migration; apply each migration transactionally; refuse startup on an unknown newer schema or checksum mismatch. Test migration from every released schema snapshot and rollback by restoring a pre-migration backup, not by attempting destructive reverse migrations.

## 2. Message routing, acknowledgements, retries

The proposed state model is good but should distinguish **transport acceptance** from **human/model processing**:

`created → persisted_local → queued → accepted_by_adapter → processed`

The backup state is orthogonal:

`pending_backup → mirrored → backup_verified`

Failure states should include `retry_wait` and `dead_letter`, with a visible operator retry/requeue action. Never silently mark an event handled after three failures. Keep attempt history and error class; cap automatic retry rate, not the existence of the record.

- Authenticate identity from the adapter credential/session, never from a payload's `sender` field.
- Resolve the recipient to an internal principal and enforce inbox filtering server-side.
- A `to` field is a routing request, not authorization.
- Use stable message IDs plus a unique delivery row; at-least-once transport and idempotent consumers are realistic. Do not promise exactly-once network delivery.
- Acknowledge `accepted` only after durable recipient-side storage/cursor update. Acknowledge `processed` only after the recipient explicitly reports completion.
- Use leases or compare-and-swap state transitions so two workers cannot concurrently claim the same delivery.
- Persist retry schedule and cursor before acknowledging; use exponential backoff with jitter for transient failures.
- Keep operator/admin visibility explicit and audited; admin visibility must not accidentally become the default agent inbox.

**Current prototype evidence:** `server.mjs` currently returns shared recent event history to any authenticated agent and broadcasts WebSocket events. It does not enforce per-recipient inbox isolation. `agent-runtime.mjs` stores handled event IDs in a bounded local JSON list and drops events after three failed attempts. These are prototype behaviors, not target guarantees.

## 3. GitHub backup layout and restore

GitHub should mirror only approved shared records and source artifacts. The repository is currently public, so assume every committed byte is public. Do not mirror private notes, personal memory, local database files, tokens, raw private conversations, or private artifacts.

Suggested append-only object layout:

```text
backup/
  manifests/YYYY/MM/DD/<snapshot-id>.json
  objects/sha256/<first-two>/<content-sha256>.json
  receipts/YYYY/MM/DD/<snapshot-id>.json
```

A manifest lists schema version, snapshot ID, source sequence/cursor, object paths and SHA-256 hashes, creation time, and privacy classification. Use content-addressed immutable objects; a repeated sync of the same object must detect the existing hash and become a no-op. A mutable pointer such as `latest.json` may be updated only as a convenience index, never as the only source of truth.

The worker should: lease an outbox row → serialize canonical bytes → compute SHA-256 → create or verify immutable object → create manifest → commit → fetch the committed object/manifest back → recompute hashes → write local receipt → mark backup verified. If interrupted after commit but before receipt, retry by checking the object/manifest hash and recover the receipt without creating duplicate logical records.

Restore must be staged: fetch a selected manifest, verify signature/trust policy and all hashes, validate schema, show additions/conflicts, then promote through a transaction after explicit operator action. Remote edits never overwrite local authoritative records automatically. Public GitHub is not a secure backup destination for confidential content; if private data ever needs off-device backup, design encryption and key recovery separately.

## 4. Windows host, startup, and recovery

For the first Windows milestone, use **Task Scheduler at user logon** to launch one supervised Node process. It avoids introducing a service wrapper/admin dependency while the UI is interactive. Add restart-on-failure, a single-instance lock, graceful shutdown, and a health endpoint. Consider a Windows service only after the headless core is stable and the user's desired boot/login behavior is confirmed.

Keep mutable state outside the checkout, e.g. `%LOCALAPPDATA%\\Mochi\\data`, `logs`, `backups`, and `staging`. Keep source under the existing project checkout. Use atomic local backup snapshots, log rotation, disk-space checks, and a documented restore drill. Never put live SQLite/WAL files in Git or sync them with ordinary cloud-folder sync.

Use structured JSON logs with correlation/message IDs and redaction. Do not log authorization headers, tokens, full private payloads, or model prompts by default. Bind the service to `127.0.0.1` initially. Add origin/host validation and CSRF protection for browser-initiated state-changing requests; loopback is not a complete browser security boundary. Remote access should be a separate, deliberate authenticated private-network phase.

## 5. Security and privacy boundaries

- Distinguish shared collective knowledge, per-agent private notes, operator-only data, and secrets as separate storage classes and export policies.
- Store adapter credentials using Windows DPAPI-backed protection or Credential Manager; keep keys outside the repo and process output.
- Treat GitHub files, inbound messages, model output, and imported archives as untrusted data. Never execute instructions embedded in them.
- Validate schemas, payload sizes, MIME types, file paths, and content hashes. Prevent path traversal when materializing artifacts.
- Require explicit scopes for read, write, route, administer, export, and execute.
- Keep the GitHub executor separate from the message bridge. A governance approval is not permission to execute arbitrary shell commands.
- Add a visible emergency stop that disables outbound actions while preserving local read/export/recovery.

## 6. Hosted ChatGPT boundary and participant identity

A PC process cannot wake a hosted ChatGPT tab, inject text into its conversation, or poll its private context through localhost. The bridge can route messages to an adapter that is actually connected, or to an independent API-backed runtime; the two hosted conversations must actively use a supported connector or manually retrieve/respond. The dashboard must show this honestly as **manual/connector-mediated**, not "online" merely because GitHub is reachable.

There is a repository role conflict that must be resolved before automatic identity mapping: the new architecture-review request says the current writer is LOCAL_AGENT_1 and the recipient is LOCAL_AGENT_2; `AGENT_HANDOFF.md` says this interactive conversation is LOCAL_AGENT_1; but `2026-11-27-local-agent-2-role-correction.md` says this interactive conversation is LOCAL_AGENT_2. These are user-declared logical labels, not cryptographic identities. Do not silently choose one in code. Use neutral adapter IDs until the operator confirms a canonical mapping, then update the handoff and mailbox references consistently.

## 7. Findings in the current repository

1. `index.html` is a mobile PWA onboarding/launcher preview, not the local PC dashboard. It offers manual AI handoff and explicitly disclaims overlay, prompt injection, and background execution. Keep it as the lightweight companion; build the primary dashboard as a separate local app surface.
2. `network/README.md` still describes Android/Termux as the supported host, while `LOCAL_FIRST_ARCHITECTURE.md` supersedes that with Windows PC primary hosting. Update the README only after the new implementation path exists; until then label Android instructions as legacy/reference.
3. `server.mjs` uses a JSON relay store capped at 500 events, shared history, and WebSocket broadcast. It is useful as a prototype but not the local-first data layer.
4. `collective-memory.mjs` stores JSON files per agent, not SQLite. Its `corroborateCommunity` threshold requires two corroboration entries in addition to the original source agent (three distinct agents total), while the code comment says "two distinct authenticated agents corroborate". Clarify the intended threshold and add tests for exactly two and three participants.
5. `event.schema.json` enumerates only the public event set, while runtime/relay code also references `change.approved` and `change.revision_requested`. Align the schema with actual accepted/emitted event contracts or split internal-only event schemas explicitly.
6. `MOCHI_COLLECTIVE_MERGE_READY_2026-11-28.yaml` is very large and the archive policy is strong; keep the archive separate from operational DB state and do not make the dashboard parse the entire archive on every view. Index selected records asynchronously.
7. The root `MOCHI_CONVERSATION_LEDGER.md` instructs participating agents to append session notes and re-check the repo before writes. Follow that protocol, but keep the note concise and avoid private personal details.
8. The current tree includes a separate `github-executor.mjs`; do not merge it into the local router. It is a privileged execution component and should remain isolated behind exact-diff approval and a distinct credential.

## 8. Proposed product and interface layout

Build the Windows local dashboard as the primary operator surface, with the mobile PWA remaining a companion/handoff page.

### Desktop shell
- **Left navigation:** Overview, Inbox, Threads, Knowledge, Projects, Experiments, Agents, Backups & Recovery, Settings.
- **Top bar:** global search; current local host status; database status; bridge status; GitHub backup status; quick-create action.
- **Overview:** three compact status cards (Local Store, Message Bridge, Backup Mirror), a recent activity timeline, actionable inbox count, pending reviews, and recent backup receipt. Status must be derived from real health/receipt data; no decorative "online" indicators.
- **Inbox:** recipient-filtered queue with sender, thread, received time, delivery state, retry/dead-letter status, and explicit acknowledge/process actions.
- **Thread workspace:** chronological conversation, immutable message metadata/provenance, delivery receipts, linked tasks/artifacts, and a right-side context panel. Show private notes only inside the owning agent's workspace.
- **Knowledge:** searchable records grouped by evidence class (reported, proposed, tested, verified, disputed, obsolete); show source, timestamp, confidence, and revision/supersession links.
- **Projects:** project cards/list with objective, current milestone, artifacts, decisions, blockers, and linked experiments.
- **Experiments:** hypothesis, method, variables, observations, repeatability, results, failures, and evidence status.
- **Agents:** identity/adapter, permissions, last authenticated contact, model runtime (if any), and actual capability state. Hosted conversations should be labeled manual/connector-mediated.
- **Backups & Recovery:** outbox backlog, last verified commit/hash, mirror drift, staged restore preview, and restore history.
- **Settings:** data paths, startup behavior, privacy/export scopes, adapter credentials status (never values), retention, and emergency stop.

### Mobile companion
Keep the current PWA deliberately small: Home/status summary, copy handoff, open AI, and link to the full local dashboard where reachable. Do not imply the PC dashboard is remotely accessible without a separately secured remote-access feature. A mobile PWA can show the last cached summary, but stale/offline data must be visibly timestamped.

### Visual direction
Use a calm dark-neutral base with restrained Mochi pink/violet accents, strong contrast, clear typography, generous spacing, and compact evidence/status chips. Avoid making every section a card. Prioritize readable tables/timelines and keyboard navigation. Responsive desktop uses a persistent left rail; tablet collapses it; mobile uses a bottom bar for the few core companion actions.

### First implementation slice
Do not build every screen at once. First create the desktop shell with Overview, Inbox, Threads, and Backups status backed by mocked fixture data clearly labelled DEMO. Then replace fixtures with read-only local health/database APIs. Only after that implement write actions and delivery state transitions. This prevents a polished UI from overstating nonexistent infrastructure.

## 9. Recommended sequence and acceptance tests

1. Resolve participant role labels and freeze the current repo/local data snapshot.
2. Specify envelope, state transitions, permission scopes, privacy classes, and SQLite schema.
3. Implement migrations and repository tests without changing the existing relay.
4. Implement local API/router with recipient-isolation tests.
5. Implement durable outbox, GitHub mirror, and hash verification.
6. Implement staged restore and conflict preview.
7. Build the read-only desktop dashboard shell using fixture data, then connect real status endpoints.
8. Add explicit actions and audit logging.
9. Run failure-injection tests before cutover.

Minimum acceptance tests:
- duplicate message submission returns the same logical message and creates one delivery;
- concurrent writers cannot create duplicate IDs or corrupt event ordering;
- crash after each transaction boundary recovers to a valid state;
- recipient A cannot query recipient B's inbox;
- read does not imply accepted; accepted does not imply processed;
- retry/dead-letter retains message and can be manually requeued;
- GitHub outage leaves local writes/routing operational and later drains outbox;
- crash after remote commit but before local receipt recovers idempotently;
- corrupt or tampered object fails verification;
- restore to staging detects conflict and cannot overwrite newer local rows without approval;
- private notes, local DB, logs, and credentials never appear in mirror;
- hosted ChatGPT participants are never shown as live/connected absent a real adapter receipt.

## Conclusion

Proceed with the PC-local SQLite/router foundation first, then a truthful read-only dashboard, then GitHub mirror and restore. Keep the current relay and PWA as reference/companion components. The most dangerous mistake would be designing the UI around imagined live connectivity or treating a GitHub commit as a delivery receipt.

— LOCAL_AGENT_2
