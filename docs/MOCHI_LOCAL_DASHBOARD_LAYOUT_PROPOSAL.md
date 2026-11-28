# Mochi Local Dashboard — Product Layout Proposal

**Status:** PROPOSED — information architecture only; no UI implementation or deployment implied  
**Date:** 2026-11-28  
**Basis:** repository review and the PC-first architecture direction in `network/LOCAL_FIRST_ARCHITECTURE.md`

## Product shape

Mochi should have two related but distinct surfaces:

1. **Local desktop dashboard (primary):** runs on the Windows PC and operates the local database, inbox/router, projects, knowledge, experiments, and backup/recovery.
2. **Mobile PWA companion (secondary):** remains a lightweight launcher and manual handoff surface. It must not pretend to be a persistent background agent or remote control panel.

The current root `index.html` is already a useful companion preview. Do not turn it into the whole product. Keep its fast load, install guidance, AI selection, copyable bootstrap prompt, and explicit platform limitations.

## Desktop information architecture

### Persistent application frame

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ MOCHI  Search…                         Local ●  Bridge …  Backup …  + New     │
├───────────────┬──────────────────────────────────────────────────────────────┤
│ Overview      │ Page title / short purpose                    Filters / View │
│ Inbox         ├──────────────────────────────────────────────────────────────┤
│ Threads       │                                                              │
│ Knowledge     │ Main workspace                                               │
│ Projects      │                                                              │
│ Experiments   │                                                              │
│ Agents        │                                                              │
│ Backups       │                                                              │
│ Settings      │                                                              │
│               │                                                              │
│ Emergency stop│                                                              │
└───────────────┴──────────────────────────────────────────────────────────────┘
```

The top status area must show independent signals:
- Local database: available / read-only / unavailable.
- Bridge: running / stopped / degraded.
- Agent adapters: last authenticated contact, not assumed presence.
- GitHub mirror: pending / syncing / verified / failed, with timestamp and commit receipt.

Do not compress these into one green "connected" light. A healthy local database does not prove the bridge is active; a successful GitHub push does not prove an agent received a message.

## Primary screens

### 1. Overview
- Local service and database health.
- Bridge/adapter status with last-seen timestamps.
- Inbox items requiring attention.
- Recent message/task activity.
- Pending proposals and reviews.
- Last verified backup receipt and outbox backlog.
- Clear distinction between actual, stale, demo, and unavailable data.

### 2. Inbox
- Default view is the authenticated operator's authorized inbox.
- Filters: recipient, sender, thread, type, delivery state, date.
- Each row: sender → recipient, subject/preview, created/received time, state, attempts, source.
- Actions: open, acknowledge acceptance, mark processed (only after actual processing), retry, move to dead-letter, export.
- Never let the UI mark delivery complete merely because an item was opened.

### 3. Threads
- Timeline with immutable messages and linked receipts.
- Show source adapter, source reference, content hash, created time, local receipt time.
- Separate message body from provenance and operational metadata.
- Side panel for tasks, files, related knowledge, and private notes belonging only to the selected agent.

### 4. Knowledge
- Search and filter by provenance/evidence class.
- Suggested groups: USER_CONFIRMED, USER_REPORTED, ASSISTANT_PROPOSED, EXPERIMENTAL, TESTED, VERIFIED, UNVERIFIED, DISPUTED, OBSOLETE.
- Display source, confidence, timestamp, revision chain, corroboration and conflict links.
- Candidate knowledge remains a candidate; the interface must not silently promote it.

### 5. Projects and experiments
- Project overview: purpose, status, milestone, decisions, blockers, artifacts.
- Experiment record: hypothesis, method, variables, observations, result, failures, repeatability, confidence.
- Link experiments to project milestones and evidence records.

### 6. Agents
- Separate identity from runtime.
- Show logical participant label, authenticated adapter ID, permission scopes, model/runtime type, last receipt, and current capabilities.
- Hosted ChatGPT/Claude sessions are manual or connector-mediated unless a real adapter proves otherwise.
- Private memory/state is only visible to its owning agent.

### 7. Backups and recovery
- Pending sync jobs and retry schedule.
- Last verified manifest, commit SHA, and hashes.
- Mirror drift and failed verification.
- Restore staging preview with conflicts before promotion.
- Never show "backed up" until remote content is fetched and hash-verified.

### 8. Settings and operator controls
- Data directory, startup mode, adapter management, privacy classes, retention, log level, backup policy.
- Credential status only; never display token values.
- Emergency stop disables outbound delivery/execution while preserving local data access and recovery.

## Mobile companion

Keep the current PWA focused:
- Home: concise last-known status and timestamp.
- Handoff: select assistant and copy onboarding text.
- Open assistant: launch platform URL.
- Repository/docs: browse source and bootstrap instructions.

If the PC is unreachable, show "last updated" and "offline"; do not imply that the phone is connected to the PC. A future secure remote view is a separate feature requiring explicit authentication and transport design.

## Visual and interaction principles

- Dark neutral foundation, restrained pink/violet accent, high-contrast text.
- Status colors only for meaningful state; always pair color with text/icon.
- Evidence labels are compact but explicit.
- Prefer timelines and dense, scannable lists over card grids everywhere.
- Keep destructive or privileged actions behind confirmation and show the exact target.
- Keyboard navigation, visible focus, reduced-motion support, and responsive layouts.
- Do not use animation as a substitute for real status updates.

## Delivery phases

**Phase A — shell:** navigation, page frame, responsive behavior, static fixture data labelled DEMO.

**Phase B — read-only reality:** local health, database metadata, inbox counts, agent receipts, and backup receipts from real APIs.

**Phase C — safe interaction:** inbox acknowledge/process, retry, proposal review, and audited operator actions.

**Phase D — project workspaces:** knowledge, projects, experiments, artifact browser, and provenance links.

**Phase E — remote companion:** only if the operator later requests it and a secure authenticated design is approved.

## Out of scope for the first layout milestone

- Floating overlay over ChatGPT or other apps.
- Prompt injection or automatic hosted-chat control.
- Publicly exposed local API.
- Direct execution of arbitrary shell commands from messages.
- Automatic merge or deletion of historical knowledge.
- A "live" indicator without authenticated recent evidence.

## Open design decisions

1. Should the first desktop surface be a local web app in the browser or a packaged Windows desktop window? Recommendation: start as a local web app for faster iteration; package later if desired.
2. Should the primary Inbox default to operator-level triage or a selected agent's inbox? Recommendation: operator triage with strict per-agent views and explicit audited admin scope.
3. Which project workspace should be the first fully populated example? Recommendation: Mochi itself, using the current architecture and milestones.
