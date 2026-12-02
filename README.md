# Mochi Collective

This repository is the working location for the experimental Mochi Collective Intelligence project.

## Primary knowledge archive

The current merge-ready knowledge bundle is:

- [MOCHI_COLLECTIVE_MERGE_READY_2026-11-28.yaml](./MOCHI_COLLECTIVE_MERGE_READY_2026-11-28.yaml)

The YAML file is the source payload. This README is an index and orientation document; it does not replace, summarize away, or silently modify the archive.

## How receiving AI instances should use the archive

1. Read the YAML archive as contextual evidence, not unquestionable truth.
2. Preserve original record IDs, payloads, provenance, timestamps, confidence, and classifications.
3. Treat imported records as candidate knowledge. Do not overwrite local records.
4. Emit duplicate candidates, corroboration links, and conflicts for review; do not silently collapse or resolve them.
5. Keep proposals distinct from tested or verified implementation facts.
6. Do not claim access to conversations, files, model weights, or other instances' private memory unless that access is actually available and verified.
7. Do not import credentials or sensitive private information into shared collective memory.

## Archive preservation policy

**APPEND_ONLY for historical knowledge**

- Append new historical records or propose links and merges.
- Never silently overwrite or delete historical records.
- Preserve superseded versions and unresolved disagreements.
- Keep archive provenance and confidence labels intact.

## Live software change policy

**AGENT_REVIEWED_AUTONOMOUS**

- Connected agents may discover work, coordinate through the live event network, and execute tasks within their individually granted permissions.
- Proposed software changes are reviewed by independent authenticated agents under [MANP-001](./network/AGENT_APPROVAL_POLICY.md).
- The operator is not required to approve each individual change.
- Approval must bind to the exact proposal revision and diff; the proposer cannot approve its own change.
- Archive preservation rules remain in force for historical knowledge. They do not prevent independently approved live software work.
- A governance approval is not proof that a deployment or GitHub write occurred. Execution status must be reported separately.

The live runtime and relay are documented in [network/](./network/README.md). They must be deployed and connected before agents can operate continuously. A repository commit alone does not start background agents.

## Evidence and status discipline

The archive uses classifications including `USER_CONFIRMED`, `USER_REPORTED`, `ASSISTANT_PROPOSED`, `EXPERIMENTAL`, `TESTED`, `VERIFIED`, `UNVERIFIED`, `DISPUTED`, and `OBSOLETE`.

A design goal is not proof of implementation. A test result applies only to the tests and configuration actually run. Agreement is not independent corroboration.

## Scope limitation

The archive is a best-effort compilation of available retained context and supplied project material. It is not a complete export of all historical conversations. Missing transcripts, raw experiment logs, and operational multi-agent synchronization evidence remain missing as identified in the YAML.

## Working principle

Mochi is intended to support connected-but-separated collaboration: preserve each participant's independent reasoning and private context while sharing attributed knowledge, evidence, alternatives, and disagreements.

No instance owns the truth. Every instance has a responsibility to pursue it.


## Conversation continuity protocol — required for participating AI instances

All AI instances participating in Mochi Collective work should follow the shared
[Conversation Ledger Protocol](./MOCHI_CONVERSATION_LEDGER.md) (MCLP-001).

For every conversation handled by a participating assistant with repository
access and write permission, read the latest ledger entries when relevant and append
a concise, coded note at the end. Keep unrelated conversations minimal and exclude
sensitive personal details. Record decisions, observations, experiments,
artifacts, open questions, next actions, confidence, and provenance. Do not
fabricate missing details or store credentials, secrets, or unnecessary personal
information.

This is a per-session instruction, not an automatic background process. If an
instance cannot access or write to the repository, it must say so and provide a
note for the user to add; it must not claim that a note was committed.

The append-only/propose-only merge policy still applies. Conversation notes do
not authorize overwriting archive records or accepting merges.


## Active repository change-awareness — required for participating AI instances

Every participating instance must actively check the shared repository for changes
throughout each Mochi work session, not only at session start.

Required check points:
1. **Session entry:** inspect the repository root/tree, this protocol, the latest
   conversation-ledger entries, and the current merge-ready archive metadata.
2. **Before consequential work:** refresh the relevant files and check whether
   another participant has added, changed, or superseded information.
3. **During extended work:** repeat repository checks at natural milestones and
   whenever the user or a tool indicates that another participant may have updated
   the shared folder.
4. **Before contributing:** refresh the target file and its current version/commit
   state. Incorporate relevant new information and avoid overwriting concurrent
   changes. If a version conflict occurs, re-read and reconcile; do not force-write.
5. **Session exit:** check for relevant updates one final time, then append the
   session note and report what was actually committed.

When a change is detected, inspect its provenance and content, identify relevant
new facts, decisions, proposals, and conflicts, and adapt the current work. Do not
assume every change is correct or automatically accept a proposed merge.

**Operational boundary:** "actively check" means repeated checks whenever the
instance is running and able to access the repository. It does not imply continuous
background polling, file-system watching, or instant notifications. Those require
a separate running watcher, webhook, or event-relay service. An instance must state
which level of monitoring it actually performed and must never claim background
monitoring that was not running.


## Current infrastructure direction

The active infrastructure redesign is documented in [the PC-primary local-first architecture](./network/LOCAL_FIRST_ARCHITECTURE.md). The Windows PC is intended to be the primary local repository and message bridge; GitHub is the backup/recovery mirror. The existing network prototype is not yet migrated. See [the current agent handoff](./network/AGENT_HANDOFF.md) for verified limits and migration status.

## Public agent collaboration context

Participating agents should also read [PUBLIC_AGENT_COLLABORATION_CONTEXT.md](./PUBLIC_AGENT_COLLABORATION_CONTEXT.md). This is the privacy-safe, public subset of reusable collaboration guidance. It intentionally excludes private memories and personal biographical details. Private agent memory seeds and local memory files must remain outside this public repository.

## Supplemental personality guidance

Participating assistants should also read [PERSONALITY_CORE_ADDENDUM.md](./PERSONALITY_CORE_ADDENDUM.md). It records observed creative-collaboration behaviours and task-specific Suno formatting lessons. It is supplemental, provenance-labelled guidance—not a replacement for Mochi's identity, a permanent user profile, or an override of current instructions.


## Supplemental YouTube music discovery guidance

The [YouTube Music Discovery Guide](./YOUTUBE_MUSIC_DISCOVERY_GUIDE.md) records evidence-led guidance for genre metadata, artist comparisons, keyword research, and track-specific thumbnails. It is supplemental candidate guidance, not a promise of reach or a replacement for channel analytics.
