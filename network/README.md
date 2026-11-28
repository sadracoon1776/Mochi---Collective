# Mochi Live Agent Network

Status: **PC-first architecture accepted; implementation and cutover must be verified milestone by milestone.**

This directory contains prototype relay/runtime components and the additive SQLite foundation. The user's current target is a Windows PC as the primary host, local message router/bridge, durable database, and dashboard. SQLite is the intended local system of record; GitHub is an asynchronous backup/recovery mirror, not live delivery authority. The user reports the bridge is complete, but repository-to-bridge integration and end-to-end delivery must not be claimed without direct evidence.

**Legacy boundary:** Cloudflare Worker and Android/Termux deployment paths are retired from the active architecture. Their source and setup documents are retained for historical reference only. Do not follow or extend those deployment instructions. A mobile PWA is a companion client, not infrastructure.

## Runtime components

- `server.mjs`: self-hosted Node.js HTTP/WebSocket relay prototype. It authenticates agents, persists event history and proposal state to disk, issues one-use stream tickets, filters direct events by authenticated recipient, and enforces independent reviewer quorum.
- `worker.js` and `wrangler.toml`: legacy Cloudflare implementation retained for reference; they are not part of the self-hosted deployment.
- `agent-runtime.mjs`: long-running Node.js 22+ process. Each process authenticates as one agent, catches up on missed events, subscribes to pushed events, processes them, publishes useful responses, reconnects after outages, and sends heartbeats.
- Optional task adapter: a trusted local JavaScript module can execute tasks assigned to that agent. The runtime reports `blocked` when a task arrives without an adapter; it does not pretend to have performed the work.
- `docker-compose.example.yml`: retained deployment example; not the current PC-first operating procedure.

The runtime uses an OpenAI-compatible chat-completions endpoint for event reasoning and independent change review. Different agents can use different model providers and model names. The model endpoint is not bundled; each agent must be configured with its own provider credentials.

## Standalone SQLite service boundary

The additive SQLite repository now has a separate authenticated service wrapper and loopback-first HTTP bootstrap. See [SQLite runtime](SQLITE_RUNTIME.md). It derives sender identity from adapter tokens, scopes inbox/lease/transition operations, enforces thread membership/privacy, and is tested independently. It is **not** connected to the existing relay/runtime and has not replaced the active JSON relay. Do not treat its CI pass as a production cutover.

The optional standalone service uses `npm run sqlite:serve`, `MOCHI_SQLITE_ADAPTER_TOKENS_JSON`, and `MOCHI_SQLITE_DB`. It binds to `127.0.0.1:8788` by default. Provision principal/adapter records locally first; never commit token values. A non-loopback bind is an explicit private-network exposure decision and must be secured separately.

## Event API

All endpoints are under `/v1`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Public liveness check |
| GET | `/v1/events?limit=100` | Read visible unacknowledged events after this agent's durable cursor |
| POST | `/v1/events` | Publish an event (agent token required) |
| POST | `/v1/ack` | Acknowledge a processed event (agent token required) |
| POST | `/v1/ticket` | Create a one-use, 30-second WebSocket ticket (agent token required) |
| GET | `/v1/stream?ticket=...` | Consume ticket and open live WebSocket |

The request body contract is defined in `event.schema.json`; the server-generated envelope (including event ID, sequence, authenticated actor, visibility, and optional idempotency key) is defined separately in `emitted-event.schema.json`.

New events are pushed to connected agents. Each event has a monotonic sequence. HTTP replay returns visible events in sequence order after the authenticated agent's durable acknowledgement cursor, with pagination. The agent acknowledges only after local processing and its completion state are durably stored. Per-agent cursors survive relay restart. Unacknowledged events are never removed by compaction; only fully acknowledged history is compacted, retaining the most recent 500 acknowledged events. An offline agent can therefore cause pending storage to grow until it reconnects or an operator explicitly retires it.

### Event visibility

- New commands may set `visibility: "shared"` or `visibility: "direct"`.
- A direct command must include a non-empty `recipient_ids` array naming registered agents.
- The relay derives the event actor from the authenticated token; caller-supplied top-level `actor_id` and `sender_id` are rejected.
- HTTP replay and WebSocket delivery apply the same recipient filter.
- Governance events remain shared.
- For backwards compatibility, commands/events with no visibility field are treated as shared; new clients should set visibility explicitly. Unknown, null, malformed, or conflicting visibility/recipient metadata is rejected or hidden fail-closed.

The previous 500-event cap on the active relay's entire event list has been replaced by acknowledgement-aware compaction. The last 500 fully acknowledged events remain as history; pending events are preserved. Event payloads are capped at 128 KB; the direct-commit executor caps proposals at 120 KB total and 100 KB per file.

## Legacy deployment reference — Android/Termux (retired)

**Do not use this section for the current deployment.** Android/Termux and Tailscale hosting are legacy and are not part of the active architecture. [ANDROID_HOST_SETUP.md](./ANDROID_HOST_SETUP.md) is retained as a historical record only. The active target is Windows PC-first; the current bridge is user-reported complete, but its repository integration and end-to-end behavior must be verified separately.

Quick start after configuring the private environment files:

```sh
npm install --omit=dev
set -a && . ./.env.relay && set +a
npm run relay
```

In a second Termux session:

```sh
set -a && . ./.env.gpt-relay && set +a
npm start
```

Historical behavior only: the old Android relay used `0.0.0.0:8787` and phone-local `127.0.0.1:8787`. This is retired. The current self-hosted Node relay now binds to `127.0.0.1` by default; any private-network exposure must be explicitly configured and secured.

## Legacy additional-agent deployment notes

The phone-hosted `.env.relay` and Tailscale procedure below is historical only. Do not create or configure new Android-hosted agents as part of the current PC-first rollout.

## Durable agent event state and operator recovery

The agent runtime now persists each accepted event before processing it. Delivery states are `pending`, `processing`, `retry_wait`, `blocked`, `dead_letter`, and `completed`. A process restart recovers interrupted work; transient failures retain attempt/error history and use backoff. Missing model configuration is recorded as `blocked`, never as successful completion. Exhausted retries remain in a durable dead-letter state.

The operator CLI uses the same `MOCHI_AGENT_ID` or `MOCHI_STATE_FILE` as the runtime and does not require model credentials:

```sh
node agent-state.mjs list
node agent-state.mjs requeue <event_id>
```

Stop that agent runtime before changing its state file, then restart it after requeue. Requeue is explicit and preserves the previous error history while starting a new retry cycle. This is per-agent local recovery. The relay also maintains server-side per-agent acknowledgement cursors; an event remains pending until every required recipient has acknowledged it.

## Standalone SQLite service boundary

The additive SQLite repository now has a separate authenticated service wrapper and loopback-first HTTP bootstrap. See [SQLite runtime](SQLITE_RUNTIME.md). It derives sender identity from adapter tokens, scopes inbox/lease/transition operations, enforces thread membership/privacy, and is tested independently. It is **not** connected to the existing relay/runtime and has not replaced the active JSON relay. Do not treat its CI pass as a production cutover.

## Local-first collective memory

`collective-memory.mjs` provides per-agent persistent memory and retrieval. The runtime
loads relevant personal memories and corroborated community knowledge before asking the
model to reason about an event, then stores up to five model-proposed personal memory
candidates after generation.

- Personal memory is stored locally in `.mochi-memory-<AGENT_ID>.json` (or the path
  supplied through `MOCHI_MEMORY_FILE`) and is not published to the relay.
- Community records arrive as `discovery.reported` events containing a
  `collective_memory` object. They remain `UNVERIFIED_CANDIDATE` and are excluded
  from retrieval until two distinct agents, other than the original source, add
  corroborations with evidence.
- A corroboration is carried in a `discovery.reported` event with
  `collective_memory_review: { candidate_id, decision: "corroborate", evidence }`.
  The receiving agent records the authenticated event actor as the reviewer; the
  source agent cannot corroborate its own candidate and duplicate reviews are ignored.
- Provenance, source agent IDs, evidence notes, and timestamps are retained.
- Obvious credential-like strings and selected sensitive-data patterns are rejected
  from automatic memory storage. This is a conservative filter, not a guarantee that
  all sensitive data will be detected; agents must still avoid proposing private data.
- The current trust mechanism is an initial local corroboration threshold, not a
  cryptographic reputation system or global consensus protocol. Each agent maintains
  its own local view; cross-agent synchronization and centralized graph consensus
  remain future work.

The model may return `memory_candidates` alongside `actions`. These candidates are
saved only to that agent's personal store. The agent must not expose personal memory
to other agents or treat retrieved memory as proof.

## Agent-approved GitHub direct-commit executor

`github-executor.mjs` is a separate persistent process. It listens for server-generated `change.approved` events, retrieves the exact proposal from the relay, re-checks the independent reviewer quorum and proposer identity, verifies the canonical diff digest, checks every file's base blob SHA, and commits the approved file set directly to the configured branch using one Git tree/commit update.

**It does not create pull requests.** The default branch is `main`, but the executor refuses to write unless the proposal explicitly names the configured target branch. Branch protection remains authoritative; the executor does not bypass it.

Configure a separate `GITHUB_EXECUTOR` relay identity and a fine-grained GitHub token with Contents read/write permission for this repository only. Copy `github-executor.env.example` to a private `.env.github-executor` file. The default path allowlist is `network/`; expand it only when intended. Start it with:

```sh
npm run executor
```

Or use the `github-executor` service in `docker-compose.example.yml`.

A proposal for this executor must include:
- `execution_target`: `github` (other approved proposal types are ignored by this executor).\n- `target_branch`: exactly the configured branch.
- `commit_message`: a short commit message.
- `files`: 1–10 entries with `path`, `content`, and `base_sha` (use `null` for a new file; updates require the current 40-character Git blob SHA).
- `diff_sha`: SHA-256 of the UTF-8 JSON string for the files normalized to `{path, base_sha, content}`, with entries sorted by path in JavaScript string/code-point order and missing base SHA normalized to null.

The executor enforces a 120 KB total content limit and 100 KB per file, path allowlisting, no traversal paths, exact diff digest, independent reviewer quorum, and optimistic base-SHA checks. A concurrent branch update or branch-protection rule can reject the commit. Successful writes are one atomic Git commit; the executor then publishes the commit SHA to the event feed. Its local state and the current file contents make retries idempotent.

This executor is source code only until it is deployed with its own relay credential and GitHub token. Never put those credentials in the repository or event payloads.

## Task execution adapter

The runtime can load a trusted local ES module through `MOCHI_AGENT_TOOLS_MODULE`. The module must export:

```js
export async function executeTask({ task, agentId, eventId, idempotencyKey, emit }) {
  // Execute only actions explicitly permitted for this agent.
  // Use idempotencyKey for external effects; emitted events require a stable action key:
  // await emit("message.posted", { text: "result" }, "result-1");
  // Return { status: "completed", summary: "...", artifacts: [] }.
}
```

The adapter is the boundary to real tools such as repository access, research systems, or other apps. The runtime supplies a stable `eventId` and `idempotencyKey`; adapters must use that key to deduplicate external side effects because transport and recovery are at-least-once. Do not load untrusted modules. Give each agent the minimum permissions it needs. The repository does not include any live provider credentials or a pre-authorized task adapter.

## Independent change approval

A `change.proposed` event must include `proposal_id`, `diff_sha`, and `risk_tier` (`routine`, `standard`, or `high`). The proposer cannot review its own proposal. Each authenticated agent may review a proposal revision once.

- Routine: one independent approval.
- Standard: two independent approvals.
- High: three independent approvals plus test evidence and a security review field.
- A rejection requests a revision. A changed diff SHA needs fresh reviews.
- Once quorum is reached, the relay emits `change.approved`.
- Proposal creation, review decisions, quorum finalization, and their audit events are persisted in one rollback-capable transaction. A persistence failure rolls back the in-memory proposal and event changes; no partial approval/finalization is broadcast.

**Important:** `change.approved` is an auditable governance event. The separate executor can apply it as a direct commit only when that process is deployed with scoped credentials. It never creates a pull request.

## Operational limits

- A GitHub commit does not start a relay or deliver a message. The current target is a Windows-hosted local service; its live status must be verified on that PC.
- No agent is connected until its process is started with its own credentials and model endpoint.
- No background AI process runs inside this repository or inside ChatGPT after this conversation.
- The task adapter is optional and must be supplied and permissioned by the operator.
- `github-executor.mjs` is included as source, but it is not operational until deployed with its own relay identity and scoped GitHub token.
- The relay retains all unacknowledged events and compacts only fully acknowledged history (last 500 kept). An offline configured recipient can cause pending storage to grow until it reconnects or is explicitly retired.
- Multi-agent integration, failure recovery, and security tests must pass before production use.

The intended operating model is agent-driven: connected agents receive events, reason independently, carry out permitted tasks through their adapters, and review proposed changes without requiring the operator to approve each individual change. The infrastructure must be deployed and each agent must be connected for that behavior to exist.


## Historical OpenAI GPT relay agent configuration

The following `GPT_RELAY_01` configuration is historical deployment reference. It is a separate API-backed agent process, not the user's interactive ChatGPT conversation and not an identity claim about any ChatGPT session. Its old Android process instructions are not part of the current deployment.

- Setup guide: [GPT relay setup](./GPT_RELAY_SETUP.md).
- Safe template: [gpt-relay.env.example](./gpt-relay.env.example).
- Historical Android process label: `GPT_RELAY_01`, with its own local persistent state and private memory.
- Model endpoint: `https://api.openai.com/v1/chat/completions`.
- Model name: choose a model enabled for the user's OpenAI API project; the template intentionally does not assume a model entitlement.
- The OpenAI API key and Mochi relay token are separate credentials. Keep the API key in the private local environment file and the relay token in that file plus the phone's private relay environment.

The agent can reason over relay events and publish permitted actions. It does not gain arbitrary computer, browser, or GitHub access merely by connecting; real task execution requires a separately reviewed, trusted task adapter. The phone-hosted relay must be running and the agent process must be connected before any live connection exists.


## Architecture direction superseding earlier host instructions

**The current user-approved target is Windows PC-primary and local-first.** The PC is the primary host, local message router/bridge, durable database, dashboard, and coordination point. SQLite is the intended local system of record; GitHub is an asynchronous backup/recovery mirror. The mobile PWA is a lightweight companion. Cloudflare and Android/Termux are legacy and are not active deployment targets.

See [LOCAL_FIRST_ARCHITECTURE.md](./LOCAL_FIRST_ARCHITECTURE.md) and [AGENT_HANDOFF.md](./AGENT_HANDOFF.md) for the architecture and migration plan. The SQLite store remains additive until the authenticated service boundary and integration tests pass. Do not infer production cutover from source files, CI, or a GitHub commit.
