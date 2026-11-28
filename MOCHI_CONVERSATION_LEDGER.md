# Mochi Collective — Conversation Ledger Protocol

**Protocol ID:** MCLP-001  
**Status:** Active when a connected assistant is explicitly working with this repository  
**Purpose:** Preserve concise, structured continuity notes across conversations and AI instances.

## Recording rule

When an assistant is connected to this repository and the user asks to continue the Mochi Collective work, it should:

1. Read this protocol and the latest ledger entries before continuing.
2. Append one entry for the current conversation when a repository write is available.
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
