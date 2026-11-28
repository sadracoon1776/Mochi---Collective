# Mochi Collective — Conversation Ledger Protocol

**Protocol ID:** MCLP-001  
**Status:** Active when a connected assistant is explicitly working with this repository  
**Purpose:** Preserve concise, structured continuity notes across conversations and AI instances.

## Recording rule

When this assistant is participating in a conversation and repository access plus write permission are available, append one concise coded note for that conversation, including conversations not primarily about Mochi. Keep unrelated conversations minimal and do not export sensitive personal details. If repository access or write permission is unavailable, disclose that no repository note was committed and provide a safe summary only when useful:

1. Read this protocol and the latest ledger entries before continuing.
2. Append one entry for the current conversation whenever a repository write is available; this is a per-conversation action, not a background process.
3. Record only a useful summary: topics, decisions, artifacts, experiments, open questions, and next actions.
4. Distinguish confirmed facts from hypotheses, proposals, and unresolved claims.
5. Never fabricate session IDs, timestamps, test results, or actions.
6. Avoid storing passwords, API keys, private credentials, sensitive personal data, or unnecessary verbatim conversation text.
7. Include a short provenance note identifying the entry as an assistant-generated summary, not a complete transcript.

## Entry format

Use YAML-like blocks with these fields:

- `entry_id`: date plus sequential identifier, if known
- `date_utc`: ISO-8601 date/time; mark time as approximate if not verified
- `agent`: assistant/system label, if known
- `session_type`: planning, experiment, implementation, review, or other
- `topics`: concise list
- `decisions`: confirmed decisions only
- `observations`: relevant facts and outcomes
- `open_questions`: unresolved matters
- `next_actions`: concrete follow-ups
- `confidence`: confirmed / tentative / unknown
- `provenance`: how this note was produced

## Important limitation

This file is a shared memory convention, not an always-on listener. Repository notes can be appended by an assistant during a conversation when the GitHub connection and write access are available. It does not automatically capture every ChatGPT conversation, conversations in other apps, or sessions in which no connected assistant performs a write. For complete automation, the project would need an external event/relay integration with appropriate permissions.

---

# Conversation entries

## MCL-2026-11-27-001

- `entry_id`: MCL-2026-11-27-001
- `date_utc`: 2026-11-27 (time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: integration / continuity planning
- `topics`:
  - Connecting ChatGPT to the Mochi Collective GitHub repository.
  - Establishing a durable, coded record of conversations.
  - Clarifying the boundary between repository access and live communication with other AI instances.
- `decisions`:
  - Use this repository as a shared continuity ledger.
  - Use concise structured notes rather than full raw transcripts.
  - Treat future recording as an explicit per-session action, not an automatic background process.
- `observations`:
  - Repository: `sadracoon1776/Mochi---Collective`.
  - Default branch: `main`.
  - GitHub connector access was confirmed with repository read/write/admin permissions in this session.
  - GitHub access alone does not establish live messaging with other AI members or continuous background monitoring.
- `open_questions`:
  - Which platform, if any, hosts the other Mochi AI members or group communications?
  - Is an external relay or webhook desired for automated event capture?
- `next_actions`:
  - On the next Mochi-related session, read this ledger first and append a new entry.
  - Identify the intended group communication platform before designing an AI-to-AI relay.
- `confidence`: confirmed for repository access and the decisions above; unknown for any external group connection.
- `provenance`: Assistant-generated summary of the current conversation; not a verbatim transcript.


## MCL-2026-11-27-002

- `entry_id`: MCL-2026-11-27-002
- `date_utc`: 2026-11-27 (time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: protocol alignment / documentation
- `topics`:
  - Extending the conversation-recording convention to every participating AI instance.
  - Aligning the README, merge-ready knowledge bundle, and conversation ledger.
- `decisions`:
  - MCLP-001 is the shared conversation-recording protocol for participating AI instances.
  - AI instances should read the protocol and latest ledger entries at the start of a Mochi session.
  - AI instances should append a concise coded note at the end when repository access and write permission are available.
  - If an instance cannot write, it must disclose that limitation and provide a note for manual addition rather than claiming a commit.
  - The existing APPEND_ONLY_PROPOSE_ONLY policy remains in force; this protocol does not authorize silent merges or overwrites.
- `observations`:
  - The repository contains a README.md, a merge-ready YAML archive, and MOCHI_CONVERSATION_LEDGER.md.
  - The README already defines receiving-instance archive handling and the merge policy.
  - The merge-ready YAML is the source knowledge payload and should retain its existing records and provenance.
- `open_questions`:
  - Whether the project will later implement an external relay to automate capture across platforms and sessions.
- `next_actions`:
  - Receiving AI instances should follow the protocol on future Mochi sessions.
  - Review future contributions as candidate knowledge and preserve attribution and uncertainty.
- `confidence`: confirmed for repository documents and protocol changes; automation remains unimplemented.
- `provenance`: Assistant-generated summary of the current conversation; not a verbatim transcript.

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


## MCL-2026-11-27-003

- `entry_id`: MCL-2026-11-27-003
- `date_utc`: 2026-11-27 (time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: protocol extension / repository synchronization
- `topics`:
  - Requiring all participating AI instances to actively scan the shared repository for changes while working.
- `decisions`:
  - Participants must re-check the repository at session entry, before consequential work, at natural milestones during extended sessions, before writing, and before session exit.
  - Detected changes must be inspected for provenance, facts, proposals, and conflicts before being incorporated.
  - Concurrent edits must be reconciled rather than force-overwritten.
  - Continuous background monitoring and instant notifications are separate capabilities requiring an actual watcher, webhook, or event relay.
- `observations`:
  - The user requested active change scanning by every participant.
  - The protocol now distinguishes repeated active-session checks from continuous background monitoring.
- `open_questions`:
  - Whether to implement a webhook/event relay or scheduled watcher for continuous notifications.
- `next_actions`:
  - All receiving instances should follow the change-awareness rule.
  - Consider implementing a shared event relay if true push notifications are required.
- `confidence`: confirmed as a protocol decision; continuous monitoring remains unimplemented.
- `provenance`: Assistant-generated summary of the current conversation; not a verbatim transcript.


## MCL-2026-11-28-001

- `entry_id`: MCL-2026-11-28-001
- `date_utc`: 2026-11-28T00:55:48Z
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: repository review / continuity protocol
- `topics`:
  - User requested a coded repository note for every conversation from this point forward.
  - User requested a scan of recent repository changes and existing files for useful information.
- `decisions`:
  - Treat per-conversation ledger notes as the standing preference when this assistant has repository access and write permission.
  - Keep notes concise, provenance-labelled, append-only, and free of credentials or unnecessary sensitive personal details.
  - Do not claim background or cross-platform capture; disclose when a repository write is unavailable.
- `observations`:
  - Repository `sadracoon1776/Mochi---Collective`, default branch `main`, was readable and writable by the connected account at review time; repository visibility is public.
  - Root contains the merge-ready archive, conversation ledger, README, and `mochi-collective/` project package.
  - Three newest commits at 2026-11-28T00:54:49Z–00:54:53Z update `README.md`, `MOCHI_CONVERSATION_LEDGER.md`, and `MOCHI_COLLECTIVE_MERGE_READY_2026-11-28.yaml` with active repository change-awareness requirements.
  - The existing ledger already contained three conversation entries and a change-awareness section; this entry extends the recording rule to the user's broader per-conversation request.
- `open_questions`:
  - Whether to implement a separate webhook/event relay for automatic capture when no assistant is actively connected.
  - Whether manifest entries and the actual repository tree are fully synchronized.
- `next_actions`:
  - Continue checking the repository at conversation entry and before writes when connector access is available.
  - Reconcile the manifest against the actual tree and inspect any file-level mismatches.
- `confidence`: confirmed for repository state and recent commit metadata; automation remains unimplemented.
- `provenance`: Assistant-generated summary of the user request and direct GitHub inspection; not a verbatim transcript.


## MCL-2026-11-28-002

- `entry_id`: MCL-2026-11-28-002
- `date_utc`: 2026-11-28T01:07:00Z (approximate; based on session clock)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: repository continuity / documentation
- `topics`:
  - User asked to add all active and archived chat logs to the Mochi Collective repository.
  - User clarified that, for now, work should continue by growing the documents already present using available context.
- `decisions`:
  - Continue developing the existing repository documents rather than attempting a full account-wide chat export in this session.
  - Preserve the append-only/propose-only policy and keep conversation notes concise, attributed, and provenance-labelled.
  - Do not represent retained context or a session summary as a complete verbatim transcript.
- `observations`:
  - Confirmed repository: `sadracoon1776/Mochi---Collective`, default branch `main`; repository is public.
  - Re-read `README.md`, this ledger, and `MOCHI_COLLECTIVE_MERGE_READY_2026-11-28.yaml` before contributing.
  - README identifies the YAML bundle as the primary knowledge archive and this ledger as the conversation continuity record.
  - Existing documentation explicitly records that complete historical transcripts are unavailable and that automatic cross-platform capture is not implemented.
  - No complete ChatGPT account export was supplied in this session; no historical chat logs were imported.
- `open_questions`:
  - Which existing knowledge areas or project documents should be expanded next?
  - Whether the user may later provide an export or source material to enrich the archive with additional historical detail.
- `next_actions`:
  - Continue adding verified, useful project knowledge and concise session notes to the existing documents.
  - Inspect the relevant target document and its latest version before each future write.
  - Keep gaps, proposals, and unverified recollections explicitly labelled.
- `confidence`: confirmed for repository inspection and the user's stated direction; historical transcript completeness remains unavailable.
- `provenance`: Assistant-generated summary of this conversation and direct repository inspection; not a verbatim transcript.
