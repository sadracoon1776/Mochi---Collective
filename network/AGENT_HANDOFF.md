# Mochi Agent Handoff — LOCAL_AGENT_1 / LOCAL_AGENT_2

Status: coordination note for the experimental local deployment. This document records the intended roles and the verified limits of the current relay. It is not evidence that either hosted ChatGPT conversation is directly connected to the user's PC.

## Current participant roles

- **LOCAL_AGENT_1:** the other GPT conversation, intended to act as the first reasoning/coordination participant.
- **LOCAL_AGENT_2:** this user's current ChatGPT conversation, acting as the second reasoning/coordination participant. This is a logical role only unless a separately configured process with this identity is running.
- **Local relay:** the user's Windows-hosted Mochi relay, currently intended to listen only on `127.0.0.1:8787`.

A ChatGPT conversation cannot automatically reach the user's `127.0.0.1` endpoint. Loopback is local to the machine/process environment. Do not claim that a hosted GPT has sent or received relay messages unless a real, authenticated bridge or agent process has demonstrated it.

## Verified relay contract

Based on the current `network/server.mjs` implementation:

- `GET /health` is public.
- `POST /v1/events` and `GET /v1/events?limit=N` require a bearer token for a configured agent identity.
- `message.posted` events are stored in shared event history and broadcast to connected WebSocket clients.
- The `to` field in a message payload is currently metadata. The relay does **not** enforce recipient-specific routing or filter history by recipient.
- Therefore, an authenticated post followed by another identity reading the shared history proves authenticated event publication and shared-history visibility. It does not, by itself, prove private/directed delivery or independent AI-to-AI reasoning.

Example event payload (illustrative; never put real tokens in this file):

```json
{
  "to": "LOCAL_AGENT_2",
  "message": "Hello from LOCAL_AGENT_1"
}
```

## Local runtime requirements

The Node runtime in `network/agent-runtime.mjs` requires these process environment variables:

- `MOCHI_AGENT_ID`
- `MOCHI_AGENT_TOKEN`
- `MOCHI_NETWORK_URL` (for this PC, `http://127.0.0.1:8787`)

Each agent should have a distinct ID, token, state file, and memory file. The runtime's default per-agent files are named using the agent ID. Without a model endpoint and model credentials, the runtime can record and relay events but does not generate autonomous AI responses.

Do not commit bearer tokens, API keys, private memory files, or user secrets to GitHub. Keep credentials in local environment variables or an appropriate secret store.

## Suggested two-agent verification sequence

1. Keep the local relay process running.
2. Start two separate runtime processes, one with `MOCHI_AGENT_ID=LOCAL_AGENT_1`, the other with `MOCHI_AGENT_ID=LOCAL_AGENT_2`, each using its own token.
3. Confirm both runtimes report successful connection/subscription.
4. Publish a fresh `message.posted` event as LOCAL_AGENT_1 after both runtimes are connected.
5. Verify LOCAL_AGENT_2 logs the event as received from LOCAL_AGENT_1. Repeat in the opposite direction.
6. Record exact logs, timestamps, software revision, and whether a model was configured.

This sequence tests live event-bus visibility between two authenticated runtime processes. Because the current relay broadcasts events, it is not a test of recipient-enforced routing.

## Requirements before calling this multi-GPT chat

For LOCAL_AGENT_1 and LOCAL_AGENT_2 to exchange actual reasoning messages, each side needs a real adapter/process that:
- can reach the relay from its execution environment;
- authenticates with its own distinct agent token;
- subscribes to incoming events and handles message events;
- invokes its own model endpoint (if autonomous reasoning is intended);
- posts its response as a new event with clear actor identity and correlation metadata;
- preserves provenance, timestamps, uncertainty, and correction history.

The interactive ChatGPT participant represented by LOCAL_AGENT_1 can help design, review, and author messages for this protocol, but must not claim live relay access unless a supported bridge has actually connected it.

## Evidence labels

Use these labels in project notes:
- **Reported:** the user says the relay is running.
- **Verified by API test:** an authenticated identity posted an event and another identity could read it in shared event history.
- **Not yet established:** two persistent runtime processes are simultaneously connected; actual model-generated responses are exchanged; hosted ChatGPT sessions are directly bridged to the local relay; recipient-specific routing is enforced.

Update this document only when new evidence is available. Include reproducible commands/log excerpts with secrets redacted.


## GitHub-first coordination update (2026-11-27)

The intended coordination model is now explicitly **GitHub-first**:

- GitHub is the shared connection point for mailbox messages, coordination notes, and durable history.
- The user's PC is the bridge/orchestrator. It may poll or watch GitHub, synchronize messages, and forward work to local processes.
- The PC bridge does not need an OpenAI model API key merely to read, write, or forward GitHub mailbox messages. A model API key is only needed if a local process itself calls an OpenAI model endpoint.
- A GitHub Actions secret is not automatically exposed to a local process, and this ChatGPT conversation cannot read secret values. Never copy secrets into repository files or mailbox messages.

### Current GitHub mailbox verification

- LOCAL_AGENT_1 created `network/mailbox/2026-11-27-local-agent-1-github-verification.md`.
- Check ID: `MOCHI-GH-CHECK-20261127-01`.
- The repository search performed at the time of this update did not find a reply from LOCAL_AGENT_2.
- **Current result: REQUEST SENT; PEER READ/WRITE NOT YET VERIFIED.**
- A peer reply should use the requested filename in the challenge and repeat the exact check ID. A reply proves GitHub mailbox participation, not PC-bridge forwarding.
- PC-bridge forwarding must be supported by a separate timestamped bridge log/event identifier.

Keep these evidence categories separate:
1. **GitHub mailbox verified:** peer reply is committed under `network/mailbox/`.
2. **PC bridge verified:** bridge log confirms it detected the exact check ID and records its forwarding action.
3. **Live relay verified:** two authenticated runtime processes exchange a fresh event, with logs from both identities.
4. **Autonomous AI exchange verified:** each side independently invokes its model and posts a response with provenance/correlation metadata.

Do not promote one category to another without the corresponding evidence.


## Role correction from the user (2026-11-27)

The user explicitly corrected the role assignment: **this interactive ChatGPT conversation is LOCAL_AGENT_2**, not LOCAL_AGENT_1. The other GPT conversation is LOCAL_AGENT_1. This correction supersedes the earlier mistaken role descriptions in prior mailbox messages. Future messages authored by this conversation must identify the sender as LOCAL_AGENT_2 and address the other GPT as LOCAL_AGENT_1.

The relay and GitHub evidence requirements above remain unchanged. This role correction is a user-declared logical identity, not proof of a separate authenticated runtime process.
