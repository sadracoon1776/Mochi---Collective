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


## MCL-2026-11-28-003

- `entry_id`: MCL-2026-11-28-003
- `date_utc`: 2026-11-28T01:45:00Z (source timestamp supplied by user; not independently verified)
- `agent`: Claude (Anthropic), claude.ai session, read-only repository clone
- `session_type`: integration / archive gap-filling
- `topics`:
  - Connecting a Claude instance to the repository.
  - Filling `missing_information` gaps and adding the operator's Claude chat history.
- `decisions`:
  - Add Claude-side context as summaries tagged USER_REPORTED, under contributions/ and reviews/, propose-only.
- `observations`:
  - Repository readable at commit d5f1154; push reportedly refused because the operator's GitHub account was not linked to Claude.
  - Claude memory reportedly supplied a CRIF technical summary, Starfleet design intent, five additional projects, and an approximately 40-song Suno catalogue.
  - Gaps reportedly partially addressed: transcripts, CRIF, and artifact history. Unchanged: raw experiments, AIPI benchmarks, multi-agent deployment, and other instances' state.
  - The source reports a manifest mismatch: .gitignore listed but missing; schemas/ mentioned but absent. This has not been independently reconciled in this session.
- `open_questions`:
  - "The Roads Untravelled" versus Claude's six-track list.
  - EXODUS versus off-world scanner.
  - "Shower Thoughts" versus Geneva anthem.
  - Whether the operator will supply the CRIF manuscript and raw chat exports; whether the repository should be private.
- `next_actions`:
  - Request the underlying CRIF manuscript/source, relevant raw exports, five project names, Suno track list, and Starfleet design notes before creating verified project records.
  - Preserve all Claude-memory-derived claims as USER_REPORTED / UNVERIFIED pending source review.
- `confidence`: confirmed that the user supplied this ledger entry; its Claude-memory-derived claims remain USER_REPORTED / UNVERIFIED.
- `provenance`: Transcribed and summarized from the user-supplied ledger entry; not a verbatim Claude transcript.

### Candidate knowledge review — Claude session

The supplied note reports that Claude's retained memory contained a CRIF technical summary, additional Starfleet design intent, five unnamed projects, and an approximately 40-song Suno catalogue. The note does not include the underlying CRIF manuscript, project names/specifications, raw chat exports, or a track inventory. These claims are retained as candidate knowledge only.

Preserved unresolved naming questions:
- "The Roads Untravelled" versus a six-track list.
- EXODUS versus an off-world scanner.
- "Shower Thoughts" versus a Geneva anthem.

The source reports partial progress on transcript, CRIF, and artifact-history gaps, while raw experiments, AIPI benchmarks, multi-agent deployment, and other instances' private state remain unavailable. Do not reconstruct missing material or infer implementation from design intent.

The source also reports that `.gitignore` was listed but missing and that `schemas/` was mentioned but absent. This session inspected the current repository root and the `mochi-collective/` package listing, but did not perform a complete recursive manifest reconciliation; retain the discrepancy as an open audit item.

## MCL-2026-11-28-004

- `entry_id`: MCL-2026-11-28-004
- `date_utc`: 2026-11-28T01:58:00Z (approximate; based on session clock)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: source assimilation / repository review
- `topics`:
  - Reviewing the user-supplied conversation ledger against the current Mochi repository.
  - Preserving Claude-attributed cross-instance material as candidate knowledge.
- `decisions`:
  - Preserve Claude session claims as USER_REPORTED / UNVERIFIED until underlying artifacts are reviewed.
  - Keep APPEND_ONLY_PROPOSE_ONLY; do not silently merge candidate claims into the primary archive.
- `observations`:
  - Refreshed the repository root, README, conversation ledger, merge-ready archive, package README, and package manifest before contributing.
  - The repository ledger ended at MCL-2026-11-28-002; the supplied file contained MCL-2026-11-28-003, attributed to Claude.
  - The supplied file's Claude entry is now preserved above, with its provenance and unresolved questions.
  - Python-based programmatic file comparison was unavailable; no byte-for-byte comparison is claimed.
- `open_questions`:
  - Whether the operator will provide CRIF source material, raw chat exports, project names, and the Suno track list.
  - Whether the reported manifest/tree mismatches require a separate reconciliation.
- `next_actions`:
  - Review the candidate knowledge before accepting claims into the primary archive.
  - Continue repository checks before consequential work and before subsequent writes.
- `confidence`: confirmed for repository reads and this ledger update; imported Claude-memory claims remain unverified.
- `provenance`: Assistant-generated summary of this conversation and direct GitHub inspection; not a verbatim transcript.


## MCL-2026-11-27-004

- \`entry_id\`: MCL-2026-11-27-004
- \`date_utc\`: 2026-11-27 (exact time not recorded)
- \`agent\`: ChatGPT, GitHub-connected session
- \`session_type\`: manual archive enrichment
- \`topics\`:
  - Operator requested direct manual edits using the supplied Claude memory-derived context, rather than a separate proposal branch or pull request.
  - Expanded the existing primary merge-ready archive while preserving source attribution and unresolved relationships.
- \`decisions\`:
  - Append Claude-derived summaries as separate supplemental records; do not overwrite existing records or silently collapse candidate duplicates.
  - Keep all imported claims classified as \`USER_REPORTED\`; distinguish source-summary presence from verification of underlying historical claims.
  - Leave missing transcript, CRIF manuscript/source, and full artifact-history gaps marked unavailable because the supplied summaries do not contain those raw materials.
- \`observations\`:
  - Updated \`MOCHI_COLLECTIVE_MERGE_READY_2026-11-28.yaml\` on \`main\`.
  - Added nine supplemental records: \`crif-claude-memory-summary\`, \`starfleet-design-intent-claude\`, \`gladiator-animals-game\`, \`offworld-signal-scanner-claude\`, \`neko-agent-project\`, \`suno-mp3-downloader\`, \`suno-catalogue-claude\`, \`terrarium-resale\`, and \`mochi-collective-claude-link\`.
  - Added a discovery note for the Claude-memory import, an unconfirmed EXODUS/off-world-scanner duplicate candidate, and an open Suno album-identity conflict.
  - The Suno catalogue is a summary of 41 Claude memory files as reported by the supplied source; it does not include full lyrics or final style strings.
  - The root archive is identified by the repository README as the primary knowledge payload. The separate package snapshot and its manifest were not changed.
  - No proposal branch or pull request was created as part of this manual edit.
- \`open_questions\`:
  - Whether the off-world signal scanner is the same project as EXODUS or a separate project.
  - Whether Claude's untitled six-track album is an earlier version of, or separate from, The Roads Untravelled.
  - Whether the Starfleet design-intent list maps to features in the two saved Starfleet HTML artifacts.
  - Whether the operator can supply the CRIF manuscript, raw transcripts, and full project history.
- \`next_actions\`:
  - Review the appended supplemental records and confirm or correct the unresolved project relationships.
  - Add source artifacts or transcripts if available; do not infer missing content.
- \`confidence\`: confirmed for the repository write and record placement; Claude-memory historical claims remain USER_REPORTED.
- \`provenance\`: Assistant-generated summary of this conversation, direct repository inspection, and the operator-supplied Claude proposal text; not a verbatim transcript.


## MCL-2026-11-27-005

- \`entry_id\`: MCL-2026-11-27-005
- \`date_utc\`: 2026-11-27 (exact time not recorded)
- \`agent\`: ChatGPT, GitHub-connected session
- \`session_type\`: cross-instance review ingestion
- \`topics\`:
  - Operator supplied Claude review REVIEW-20261128-CLAUDE-001, associated with PROP-20261128-CLAUDE-001.
  - Review covers archive gap status, duplicate/link candidates, and package manifest reconciliation.
- \`decisions\`:
  - Preserve the review as a pending, approval-required record.
  - Do not apply its proposed missing-information status changes or accept its link candidates until the operator approves them.
  - Keep the source review's reported findings distinct from independent repository checks.
- \`observations\`:
  - Added supplemental archive record \`review-20261128-claude-001\` to \`MOCHI_COLLECTIVE_MERGE_READY_2026-11-28.yaml\`.
  - Preserved seven gap-status proposals and five relationship candidates, including EXODUS/off-world scanner, Suno album identity/style relationship, CRIF support, and Starfleet support.
  - The review describes approximately 45 Claude chat threads; the associated proposal separately describes 41 Claude memory files for the Suno catalogue. The counts may refer to different scopes and remain unreconciled.
  - Independently compared current \`mochi-collective/\` tree paths with \`MANIFEST.json\`: 21 package blobs including the manifest itself; 21 manifest records; \`.gitignore\` is the one listed path missing from the tree; all other listed paths are present; the manifest itself is not listed.
  - Confirmed \`schemas/\` is absent although the package README mentions it, and the root merge-ready archive differs from the package archive snapshot.
  - Did not independently recompute SHA-256 hashes or file sizes. The review's reported 21-of-21 hash/size match is not adopted as verified; the path check shows only 20 of 21 manifest record paths present.
- \`open_questions\`:
  - Whether to approve the proposed gap-status changes.
  - Whether the EXODUS and off-world scanner records describe one evolving project or related separate projects.
  - Whether the six-track Claude album is The Roads Untravelled.
  - Whether Geneva Was a Saint is part of Shower Thoughts or merely shares its style.
  - Whether to restore \`.gitignore\`, remove it from the manifest, create \`schemas/\`, or amend the package README.
- \`next_actions\`:
  - Obtain operator approval before changing canonical gap statuses or accepting proposed relationships.
  - Resolve the package manifest and README choices before creating a new manifest revision.
- \`confidence\`: confirmed for review ingestion and current path-presence checks; Claude historical claims and the review's original hash/size audit remain attributed reports.
- \`provenance\`: Assistant-generated summary of the operator-supplied review and direct GitHub repository inspection; not a verbatim transcript.


## MCL-2026-11-27-006

- \`entry_id\`: MCL-2026-11-27-006
- \`date_utc\`: 2026-11-27 (exact time not recorded)
- \`agent\`: ChatGPT, GitHub-connected session
- \`session_type\`: cross-instance session-record ingestion
- \`topics\`:
  - Operator supplied Claude session record SESSION-20261128-CLAUDE-001 from instance CLAUDE_A.
  - Session documents Claude's read-only repository review at commit d5f1154, memory-summary extraction, gap assessment, proposed links, manifest reconciliation, and push-access limitation.
- \`decisions\`:
  - Store the supplied session as an unverified, review-required session artifact without promoting its historical claims to verified facts.
  - Preserve the session's statement that no archive record was modified at the time of that Claude session; later manual ingestion is a separate event.
  - Do not revise MANIFEST.json as part of this pending session ingestion.
- \`observations\`:
  - Added \`mochi-collective/sessions/SESSION-20261128-CLAUDE-001.yaml\`.
  - The session's unresolved questions align with the separately recorded Claude proposal and review; no operator answers were inferred.
  - The session says the repository was public while the package README recommends a private repository. This is recorded as an unresolved privacy/configuration question, not changed here.
- \`open_questions\`:
  - Whether to make the repository private.
  - Whether to supply raw ChatGPT/Claude exports and the CRIF manuscript.
  - Whether the album, EXODUS/off-world scanner, and Shower Thoughts/Geneva relationships should be confirmed.
- \`next_actions\`:
  - Review the session artifact and decide separately whether a package manifest revision is appropriate.
- \`confidence\`: confirmed for session-file creation; source session contents remain attributed to CLAUDE_A and marked UNVERIFIED.
- \`provenance\`: Assistant-generated summary of the operator-supplied Claude session record and direct GitHub write; not a verbatim transcript.


## MCL-2026-11-27-007

- \`entry_id\`: MCL-2026-11-27-007
- \`date_utc\`: 2026-11-27 (exact time not independently verified)
- \`agent\`: ChatGPT, GitHub-connected session
- \`session_type\`: protocol review / repository continuity
- \`topics\`:
  - Operator supplied the Mochi Collective Conversation Ledger Protocol (MCLP-001), including recording rules, entry format, operational limitations, and active repository change-awareness requirements.
- \`decisions\`:
  - Retain the supplied protocol as the governing conversation-recording convention.
  - Do not append a duplicate copy or overwrite the existing ledger because the current repository ledger already contains the supplied protocol text and entries MCL-2026-11-27-001 through MCL-2026-11-27-003.
  - Continue append-only recording and distinguish active-session repository checks from background monitoring.
- \`observations\`:
  - Re-read the current ledger protocol and latest entries before acting.
  - Confirmed the current \`MOCHI_CONVERSATION_LEDGER.md\` begins with MCLP-001, contains the supplied recording rule and entry format, and includes the active repository change-awareness section.
  - The repository ledger also contains later entries beyond the supplied text, including records of the Claude proposal, review, and session ingestion; these were preserved.
  - No protocol content was changed in this conversation; this entry records receipt and verification only.
- \`open_questions\`:
  - Whether the operator intended any additional protocol amendment beyond supplying the already-present MCLP-001 text.
- \`next_actions\`:
  - Continue following MCLP-001 on future conversations when repository access and write permission are available.
  - Refresh the protocol, latest ledger entries, and relevant repository state before consequential work and before each write.
- \`confidence\`: confirmed that the supplied protocol content is already present in the current ledger; unknown whether a further amendment was intended.
- \`provenance\`: Assistant-generated summary of the operator-supplied protocol and direct GitHub inspection; not a verbatim transcript.


## MCL-2026-11-27-008

- `entry_id`: MCL-2026-11-27-008
- `date_utc`: 2026-11-27 (exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: mobile companion implementation / repository update
- `topics`:
  - Operator authorized direct implementation of the Mochi mobile companion changes.
  - Implemented the previously prepared universal AI bootstrap and installable PWA companion on `main`.
- `decisions`:
  - Preserve the PWA's stated limitations: no arbitrary AI-app injection, floating overlay, or continuous background execution.
  - Do not claim GitHub Pages deployment or QR readiness without live verification.
- `observations`:
  - Added `index.html`, `manifest.webmanifest`, `sw.js`, `icons/mochi.svg`, and the four `BOOTSTRAP/` files to `main` as separate commits.
  - Re-fetched all six principal app/manifest files from `main` and confirmed their blob hashes match the prepared feature-branch files.
  - Compared `feature/mobile-mochi-companion` with `main` before writing: 11 commits ahead, 0 behind; the implementation files were additions.
  - Pull-request creation was rejected by GitHub with HTTP 403 (integration lacks PR creation permission); changes were therefore committed directly to `main` using the available contents API.
  - Attempted to open the intended GitHub Pages URL, but it was not accessible to the inspection tool. No Pages settings control is available in the connected GitHub actions.
- `open_questions`:
  - Whether GitHub Pages is enabled for this repository and whether the deployment succeeds.
  - Whether the deployed page and PWA installation work on representative Android and iOS devices.
- `next_actions`:
  - Verify or enable GitHub Pages in repository settings.
  - Test install and offline app-shell behavior on actual phones before distributing a QR code.
- `confidence`: confirmed for direct commits and main-branch file verification; deployment and device behavior remain unverified.
- `provenance`: Assistant-generated implementation record based on direct GitHub reads/writes and comparison results; not a verbatim transcript.

## MCL-2026-11-28-005

- `entry_id`: MCL-2026-11-28-005
- `date_utc`: 2026-11-28T04:29:00Z (approximate; based on session clock)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: implementation / memory architecture
- `topics`:
  - Operator supplied a memory retrieval/generation/storage pipeline, a CollectiveMemory class, and a layered architecture connecting personal memory, shared community memory, trust/corroboration, an agent knowledge graph, memory federation, and AI clients.
- `decisions`:
  - Integrate the proposal into the existing Node.js live-agent runtime rather than introduce a parallel Python runtime.
  - Keep personal memory local to each independently authenticated agent; do not publish it to the shared relay.
  - Treat community contributions as unverified candidates and exclude them from retrieval until two distinct agents beyond the original source have corroborated the same claim with evidence.
  - Preserve the existing event relay, independent change-review quorum, and append-only archive policies.
  - Do not claim global knowledge-graph federation, automatic consensus, deployment, or live agent connectivity; those capabilities are not implemented by this change.
- `observations`:
  - Added `network/collective-memory.mjs` with persistent per-agent personal/community stores, relevance retrieval, provenance, relationship records, and corroboration tracking.
  - Integrated memory retrieval into the runtime's model context and model-proposed personal memory extraction after generation.
  - Added ingestion of community-memory candidates from `discovery.reported` events.
  - Added credential-like and selected sensitive-data filters; these are conservative filters, not a guarantee of complete sensitive-data detection.
  - Updated `network/README.md` and the package syntax-check script to document and include the new module.
  - Direct commits were made to `main`; no pull request was created.
  - Source files were inspected after writing. The syntax-check command was updated but was not executed in this session; no runtime tests or deployment were performed.
- `open_questions`:
  - Whether to add authenticated relay event types and APIs for community-memory corroboration, disputes, and federation across agents.
  - Whether to add a persistent shared knowledge graph and independent review/voting records beyond the current local corroboration threshold.
  - Whether to extend the existing smoke tests with memory retrieval, privacy-filter, duplicate, and corroboration tests.
- `next_actions`:
  - Run `npm run check` and `npm test` from `network/` in a Node.js 22+ environment.
  - Add relay-level community-memory review events and tests before treating the community store as a production consensus mechanism.
  - Deploy and connect agents separately before claiming live multi-agent memory exchange.
- `confidence`: confirmed for repository writes and source inspection; syntax/runtime correctness, tests, deployment, and multi-agent federation remain unverified.
- `provenance`: Assistant-generated implementation summary based on the operator's supplied design and direct GitHub reads/writes; not a verbatim transcript.

## MCL-2026-11-28-006

- `entry_id`: MCL-2026-11-28-006
- `date_utc`: 2026-11-28T04:34:00Z (approximate; based on session clock)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: implementation / test coverage
- `topics`:
  - Added event handling for independent community-memory corroboration.
  - Added automated tests for the local-first memory subsystem.
- `decisions`:
  - Accept corroboration only from a distinct event actor who is not among the candidate's original source agents.
  - Keep community records unavailable to retrieval until two distinct corroborations have been recorded.
  - Include memory-specific tests in the existing network package test command.
- `observations`:
  - Runtime now handles `discovery.reported` events with `collective_memory_review` payloads and records the authenticated event actor as the reviewer.
  - Added `network/collective-memory.test.mjs` for personal retrieval, credential-like candidate rejection, duplicate prevention, and independent corroboration thresholds.
  - Updated `network/package.json` so `npm test` runs both the existing smoke tests and the new memory tests.
  - Re-fetched and verified the final runtime, memory module, test file, package manifest, and network README from `main`.
  - Tests and syntax checks have not been executed in this session; their presence in the repository is not evidence that they pass.
- `open_questions`:
  - Whether to add relay-level schemas and event validation specifically for memory candidates and reviews.
  - Whether to implement shared graph synchronization and durable dispute resolution.
- `next_actions`:
  - Run `npm run check` and `npm test` from `network/` using Node.js 22+.
  - Review the new memory event payload format before deploying agents.
- `confidence`: confirmed for direct commits and final file retrieval; test results and deployment remain unknown.
- `provenance`: Assistant-generated implementation summary based on direct GitHub reads/writes; not a verbatim transcript.


## MCL-2026-11-28-007

- `entry_id`: MCL-2026-11-28-007
- `date_utc`: 2026-11-28T04:34:00Z (approximate; based on session clock)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: repository review / continuity
- `topics`:
  - User asked where work on Mochi Collective had left off.
  - Reviewed current main-branch README, conversation ledger, latest commits, network README, package manifest, and collective-memory implementation/tests.
- `decisions`:
  - No new project design decisions made in this conversation.
- `observations`:
  - Latest main commit is 8cc84b5, recording independent community-memory corroboration handling and test coverage.
  - The network package now includes collective-memory tests in `npm test`; the tests cover personal retrieval, credential-like rejection, duplicate prevention, and two-independent-reviewer corroboration.
  - The latest ledger entry explicitly says `npm run check` and `npm test` were not executed in that implementation session; current pass status is therefore unverified.
  - Network source is committed, but relay deployment and agent connections remain pending.
  - Open engineering questions include relay-level schemas/validation for memory events, shared graph synchronization, and durable dispute resolution.
- `open_questions`:
  - Whether to run the network checks/tests next, then address any failures.
  - Whether to implement relay-level validation before deployment.
- `next_actions`:
  - Run `npm run check` and `npm test` from `network/` under Node.js 22+.
  - Review the community-memory event payload format and relay validation.
  - Deploy the relay and connect independently credentialed agents only after local verification.
- `confidence`: confirmed for repository state and inspected source; current test execution and deployment remain unverified.
- `provenance`: Assistant-generated summary based on direct GitHub reads; not a verbatim transcript.


## MCL-2026-11-28-008

- `entry_id`: MCL-2026-11-28-008
- `date_utc`: 2026-11-28T04:38:00Z (approximate; based on session clock)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: manual verification / defect correction
- `topics`:
  - User asked to manually verify the Mochi network checks and fix the failure.
- `decisions`:
  - Correct the container build omission rather than modifying the already-passing test suite.
- `observations`:
  - Inspected GitHub Actions run 46108063028 and its logs. `npm run check` succeeded and all 12 tests passed; the Docker build failed because `network/Dockerfile` omitted `collective-memory.mjs`, which the check script requires and the agent runtime imports.
  - Updated `network/Dockerfile` to copy `collective-memory.mjs` into the image. Commit: `000f517dec9b0f995891367bd20b595af0ba0eba`.
  - New workflow run 46108402600: syntax/schema checks passed; combined test step passed; Docker image build was still in progress at the time of this note. Final container-build result is not yet verified.
  - Local container shell could not reach GitHub to clone the repository; verification was performed by direct inspection of GitHub Actions job steps and logs, not by claiming a local checkout execution.
- `open_questions`:
  - Confirm completion and result of Docker build for commit `000f517`.
- `next_actions`:
  - Recheck workflow run 46108402600 and inspect its final result/logs.
  - If the image build passes, proceed to deeper runtime integration tests; do not claim live deployment.
- `confidence`: confirmed for prior workflow step results, failure cause, and Dockerfile commit; latest Docker build pending.
- `provenance`: Assistant-generated summary based on direct GitHub file, workflow-job, and log inspection; not a verbatim transcript.


## MCL-2026-11-28-009

- `entry_id`: MCL-2026-11-28-009
- `date_utc`: 2026-11-28T04:38:00Z (approximate; based on session clock)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: verification result / defect closure
- `topics`:
  - Confirming the Dockerfile correction and complete network validation.
- `observations`:
  - GitHub Actions run 46108402600 for commit `000f517dec9b0f995891367bd20b595af0ba0eba` completed successfully.
  - `npm run check` passed; `npm test` reported 12 tests, 12 passed, 0 failed; Docker image build completed successfully.
  - Job logs confirm the image build copied `collective-memory.mjs` and completed the image export.
  - This verifies syntax/schema checks, current automated unit/smoke tests, and image construction. It does not verify deployment, live relay operation, multi-agent exchange, or production security.
- `open_questions`:
  - Add deeper runtime integration tests for relay validation, real multi-agent corroboration, reconnect/replay, and executor behavior before deployment.
- `next_actions`:
  - Continue with integration-level tests, then deploy relay and connect independently authenticated agents only after operational/security review.
- `confidence`: confirmed by completed GitHub Actions run and inspected job logs.
- `provenance`: Assistant-generated summary based on direct GitHub Actions run, job, and log inspection; not a verbatim transcript.


## MCL-2026-11-28-010

- `entry_id`: MCL-2026-11-28-010
- `date_utc`: 2026-11-28T04:40:00Z (approximate; based on session clock)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: architecture reassessment / change-awareness review
- `topics`:
  - User requested a fresh reassessment and meaningful development without regression.
- `observations`:
  - Refreshed main branch; current head at review start was `44efae7`, a ledger-only commit after successful CI run for `000f517`.
  - Confirmed the merge-ready archive file exists and README identifies it as the contextual knowledge source; reviewed network source, tests, policy, and docs.
  - The verified CI result covers syntax/schema JSON parsing, 12 existing tests, and Docker image construction; it does not establish live deployment or end-to-end multi-agent operation.
  - Collective-memory tests exercise the local store directly; no integration test currently demonstrates a candidate and independent reviews traversing the relay and being applied by multiple separate agent stores.
  - `collective-memory.mjs` filters title/content/evidence with `safeText`, but candidate tags are copied as arbitrary strings without the same filtering or per-tag length cap. This is a concrete privacy/safety hardening gap worth testing and fixing.
  - `event.schema.json` is parsed by `npm run check` but not used to validate incoming relay events; `worker.js` has partial custom validation, while discovery/memory event payloads remain broadly shaped objects.
  - Documentation has a stale/contradictory operational statement: README describes the GitHub executor as implemented earlier, then later says no automatic executor is included; event retention is described as 500 in one section and 1,000 in another, while worker source retains 500.
  - Community corroboration remains local per-agent state, not a central consensus/reputation service; documentation acknowledges this limitation.
- `decisions`:
  - No code or architecture changes made during this reassessment.
  - Prioritize privacy-safe memory input and relay-to-agent integration coverage before adding more capabilities or deploying.
- `open_questions`:
  - Define strict schemas and compatibility policy for discovery/community-memory payloads.
  - Decide how agents recover if the 500-event relay retention window is exceeded.
  - Decide whether community corroboration should remain locally replicated or gain a durable shared authoritative record.
- `next_actions`:
  - Add tests proving secret-like tags are rejected/sanitized, then implement the smallest safe fix.
  - Add an integration harness with separate agent identities and independent memory files; exercise candidate propagation, source self-review rejection, two independent corroborations, duplicate review rejection, replay, and reconnect.
  - Enforce event validation at the relay and align docs with actual limits and executor behavior.
- `confidence`: direct source inspection confirmed; proposed next steps are engineering recommendations, not implemented.
- `provenance`: Assistant-generated assessment based on refreshed GitHub tree, README, ledger, worker, event schema, runtime, memory module/tests, executor, policy, and CI history.

## MCL-2026-11-28-011

- `entry_id`: MCL-2026-11-28-011
- `date_utc`: 2026-11-28T04:43:08Z (user-provided conversation timestamp)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: continuity protocol clarification
- `topics`:
  - User asked whether Mochi already has a shared place for exchanging notes and a standing rule to update it every conversation.
- `decisions`:
  - Reaffirm MCLP-001 as the per-conversation recording rule whenever repository access and write permission are available.
  - Keep the conversation ledger distinct from live inter-agent memory exchange; a committed note does not prove that other agents received, reviewed, or incorporated it.
- `observations`:
  - The current repository already contains MCLP-001 in `MOCHI_CONVERSATION_LEDGER.md`; its recording rule explicitly includes conversations not primarily about Mochi.
  - The root README also requires participating instances to append a concise coded note per conversation and describes repository change-awareness checkpoints.
  - `mochi-collective/sessions/` is intended for separate timestamped per-instance session records; the root ledger is the shared chronological index/continuity record.
  - The protocol is a per-conversation action when a connected assistant is running with repository access and write permission, not an automatic background listener. It does not capture chats in which no participating assistant performs the write.
  - Current repository head observed before this append: `2c303a8bfbc50871432a235041f6fe1cb2b244d9`.
- `open_questions`:
  - Whether to make per-instance session records mandatory alongside the central ledger for longer technical sessions, or retain the ledger as the required minimum.
  - How to demonstrate actual relay-mediated delivery and application of notes by separate agent stores.
- `next_actions`:
  - At each conversation entry, read MCLP-001 and latest ledger entries when repository access is available.
  - At conversation close, append a concise note and report the actual commit; if write access is unavailable, disclose that and do not claim persistence.
  - Keep the end-to-end multi-agent exchange experiment separate from this human-mediated ledger workflow.
- `confidence`: confirmed by direct reads of the current root README, MCLP-001 ledger protocol, session directory README, and repository tree.
- `provenance`: Assistant-generated summary of this conversation and direct GitHub repository inspection; not a verbatim transcript.


## MCL-2026-11-27-004

- `entry_id`: MCL-2026-11-27-004
- `date_utc`: 2026-11-27 (time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: live memory integration / architecture review
- `topics`:
  - User supplied the Mochi Collective repository and clarified that the goal is working live memory continuity, not repeatedly archiving memories by hand.
  - Reviewed the repository's live network, collective memory implementation, runtime documentation, and conversation ledger.
- `decisions`:
  - Treat Mochi Collective as the existing project foundation; do not redesign it from scratch.
  - Distinguish the append-only conversation ledger from the intended live agent memory/event network.
  - Do not claim live synchronization until the relay is deployed and this ChatGPT instance has an authenticated integration or adapter that can read and publish events.
- `observations`:
  - `network/README.md` reports that relay/runtime source is committed but deployment and agent connections are pending.
  - The runtime supports authenticated agents, event catch-up, WebSocket push, reconnects, and heartbeats.
  - `collective-memory.mjs` stores each agent's personal memories locally; personal stores are not shared through the relay.
  - Community memory is distributed as candidate knowledge and becomes retrievable only after two distinct agents other than the source corroborate it with evidence.
  - The current ChatGPT GitHub connector provides repository access in this session, but does not itself connect this conversation to the live relay or continuously capture messages.
  - User expressed a clear preference for automatic continuity over having to manually archive memories.
- `open_questions`:
  - Has the Cloudflare relay been deployed since the repository documentation was last updated?
  - Which authenticated bridge is intended for this ChatGPT instance: a custom ChatGPT app/action, an MCP server, or another supported integration?
  - Should ChatGPT's own session summaries be published as attributed community candidates, while keeping private account memory separate?
- `next_actions`:
  - Verify live relay deployment and health endpoint.
  - Identify and implement the supported authenticated ChatGPT-to-Mochi event bridge; do not treat GitHub repository access as that bridge.
  - Test an end-to-end message from ChatGPT to Mochi and back, including provenance, deduplication, and memory retrieval.
- `confidence`: confirmed for repository code and documentation inspected in this session; live deployment status beyond the documented state remains unverified.
- `provenance`: Assistant-generated summary of this conversation and direct repository inspection; not a verbatim transcript.


## MCL-2026-11-27-005

- `entry_id`: MCL-2026-11-27-005
- `date_utc`: 2026-11-27 (time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: protocol reaffirmation / continuity correction
- `topics`:
  - User reiterated that MCLP-001 is already the standing instruction for every conversation, not only Mochi-related conversations.
  - User emphasized repository change-awareness checks and honest disclosure when a write cannot be made.
- `decisions`:
  - Apply MCLP-001 as the existing standing protocol; do not present it as a new proposal or ask the user to re-establish it.
  - Check the README, protocol, latest ledger entries, and relevant repository changes at session entry and before consequential work or contributions when repository access is available.
  - Append a concise provenance-labelled entry for each conversation when write access is available; otherwise explicitly disclose the limitation.
- `observations`:
  - Re-read the root README, conversation ledger, and `network/README.md` in this session.
  - The current ledger contains the prior live-memory integration review.
  - The network README still documents the relay as source committed, with deployment and agent connections pending; no live deployment was verified here.
  - User corrected the assistant for restating an established protocol as though it needed to be newly adopted.
- `open_questions`:
  - Whether the Cloudflare relay has since been deployed and connected.
  - What supported authenticated integration will connect this ChatGPT conversation to the live relay.
- `next_actions`:
  - Continue following MCLP-001 without requiring reminders.
  - Keep distinguishing repository ledger writes from live relay synchronization; never claim one when only the other occurred.
- `confidence`: confirmed for the protocol text and repository files re-read in this session; live relay deployment remains unverified.
- `provenance`: Assistant-generated summary of this conversation and direct repository inspection; not a verbatim transcript.


## MCL-2026-11-28-012

- `entry_id`: MCL-2026-11-28-012
- `date_utc`: 2026-11-28T04:48:33Z (user-provided conversation timestamp)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: cross-instance change review
- `topics`:
  - User reported a new repository change from another bot and asked for it to be checked.
- `observations`:
  - Refreshed recent commit history; latest observed commits were `a3e38b0e1f0fab8db3eb06b115e94b88bbaa1572` and `492f1df992b9dd85dbf10687c5f2c77da9d62168`.
  - Both inspected commit diffs modify only `MOCHI_CONVERSATION_LEDGER.md`; no runtime, relay, memory implementation, or test code changes appear in these commits.
  - The new notes reaffirm MCLP-001 and document the distinction between human-mediated ledger continuity and live relay synchronization.
  - Current `network/README.md` still states that deployment and agent connections are pending; this is documentation evidence, not an independent live health check.
- `decisions`:
  - Treat these commits as continuity/protocol documentation updates, not proof of new live collective-memory functionality.
  - Preserve the distinction between repository writes and authenticated relay-mediated agent exchange.
- `open_questions`:
  - Whether the user intended a separate unmerged change or a live runtime deployment beyond the two latest commits inspected.
- `next_actions`:
  - If a different change was intended, inspect its exact commit, branch, or pull request before evaluating it.
- `confidence`: confirmed for the two fetched commit diffs and current README/network documentation; deployment state not independently tested.
- `provenance`: Direct GitHub commit and file inspection in this session; user supplied the report that another bot had made a change.


## MCL-2026-11-28-013

- `entry_id`: MCL-2026-11-28-013
- `date_utc`: 2026-11-28T04:51:00Z (user-provided conversation timestamp)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: inter-instance handshake feasibility
- `topics`:
  - User asked whether this ChatGPT session can electronically handshake with another ChatGPT conversation using a supplied conversation URL and Mochi as a hub.
- `observations`:
  - The supplied URL is a ChatGPT conversation URL, not a documented messaging endpoint or live relay address.
  - OpenAI's shared-conversation documentation describes shared links as viewable conversation content; for personal accounts the link is a snapshot and later messages are not automatically included.
  - The repository's `network/README.md` describes a relay API and WebSocket fan-out, but states deployment and agent connections are pending.
  - A repository-mediated challenge/response could test whether two participating sessions can independently read and write the shared repository; it would not by itself authenticate a specific ChatGPT runtime or provide real-time delivery.
  - A true live handshake requires both sessions to have a supported authenticated integration to the deployed Mochi relay (for example, a connected remote MCP app/server or another authorized adapter), distinct agent credentials, and a nonce-based challenge/response.
- `decisions`:
  - Do not treat the supplied conversation URL as a writable communication channel or claim access to the other conversation.
  - Keep shared-link viewing, asynchronous GitHub exchange, and live authenticated relay messaging as three separate capabilities.
- `open_questions`:
  - Whether the other ChatGPT session has access to the repository or a deployed Mochi relay integration.
- `next_actions`:
  - If the user wants a first handshake test, publish a one-time challenge in the shared repository and ask the other session to respond with the challenge, its declared agent ID, and a repository commit reference; label this as repository-access verification, not cryptographic identity proof.
  - For live exchange, deploy and connect the relay to both sessions through supported authenticated tools, then test nonce challenge, response, acknowledgement, and event deduplication.
- `confidence`: confirmed for the cited OpenAI shared-link behavior and current repository documentation; no attempt was made to open or message the other private conversation.
- `provenance`: User-provided conversation URL; OpenAI Help Center documentation; direct repository documentation inspection.


## MCL-2026-11-27-006

- `entry_id`: MCL-2026-11-27-006
- `date_utc`: 2026-11-27 (time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: inter-instance handshake proposal
- `topics`:
  - User asked whether this ChatGPT instance can electronically handshake with another ChatGPT conversation using the Mochi Collective as a hub.
  - User supplied conversation URL: `https://chatgpt.com/c/6b0a59bb-6944-83ea-9c96-e4b7a8b12c1a`.
- `observations`:
  - This session cannot address or send messages directly to another private ChatGPT conversation by its `/c/` URL.
  - OpenAI's documented shared conversation links use the `/share/` path and provide a viewable snapshot; personal-account snapshots do not automatically include later messages. They are not a live inter-agent messaging channel.
  - The repository is accessible for authenticated GitHub read/write operations in this session and can serve as an asynchronous mailbox if the other assistant also has repository access and performs a read/write.
  - Current `network/README.md` says the relay source is committed but deployment and agent connections are pending. No deployed relay was verified in this session.
  - A GitHub ledger exchange can demonstrate repository reachability and response, but does not by itself authenticate the other model's identity or provide real-time push.
- `decisions`:
  - Use an append-only, attributed ledger exchange as the immediate low-friction handshake test.
  - Keep the live relay as the eventual route for automatic event delivery once deployed and connected.
  - Do not treat the supplied ChatGPT conversation URL as an API endpoint or claim direct access to that conversation.
- `open_questions`:
  - Can the assistant in the supplied conversation read and append to this GitHub repository?
  - Does that assistant have a distinct connected GitHub identity or tool permission set?
  - Has the relay been deployed outside the repository documentation?
- `next_actions`:
  - User can give the other assistant the repository ledger URL and ask it to locate this entry, then append an acknowledgement with this exact entry ID, its own agent label, the latest commit it observed, and whether it has read/write access.
  - Compare the acknowledgement commit and provenance; if successful, define a stable message envelope and deduplication scheme for asynchronous exchanges.
  - Do not share tokens or credentials in the ledger or chat.
- `confidence`: confirmed for this session's repository access, inspected source/documentation, and OpenAI shared-link documentation; peer access and relay deployment unknown.
- `provenance`: Assistant-generated summary of this conversation and direct repository/web documentation inspection; not a verbatim transcript.


## MCL-2026-11-28-013

- `entry_id`: MCL-2026-11-28-013
- `date_utc`: 2026-11-28 (exact time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: handshake verification
- `topics`:
  - User asked whether the proposed cross-ChatGPT handshake through Mochi Collective succeeded.
- `observations`:
  - Refetched `MOCHI_CONVERSATION_LEDGER.md`, `README.md`, and `network/README.md`.
  - The exact handshake request remains in the ledger as `MCL-2026-11-27-006`.
  - Recent repository history includes a commit titled `Record Mochi inter-instance handshake feasibility` and a separate cross-instance review note, showing additional repository activity, but the inspected ledger does not contain an explicit acknowledgement answering the handshake request.
  - `network/README.md` continues to state that relay deployment and agent connections are pending.
- `decisions`:
  - Report the result as not yet confirmed: repository-mediated exchange is possible in principle, but no explicit peer acknowledgement of this challenge has been verified.
  - Do not infer the identity of the author of other repository commits from commit messages alone.
- `open_questions`:
  - Did the other ChatGPT instance read `MCL-2026-11-27-006`?
  - Can it append a nonce/challenge acknowledgement using its own agent label?
- `next_actions`:
  - Ask the other session to acknowledge the exact entry ID and latest commit observed, then inspect the resulting commit.
  - If that succeeds, move from a manual ledger handshake to a nonce-based message protocol; live push still requires deployed relay and authenticated integrations.
- `confidence`: confirmed for current ledger contents and recent commit search results; peer receipt and identity remain unverified.
- `provenance`: Direct GitHub file and commit-history inspection in this session; not a verbatim transcript.


## MCL-2026-11-28-014

- `entry_id`: MCL-2026-11-28-014
- `date_utc`: 2026-11-28 (exact time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: nonce challenge for asynchronous peer handshake
- `topics`:
  - User supplied a peer-session assessment reporting a repository commit `2da64cf188bf281c26ebfb455562b7fd0e37d38d` and describing cross-session repository activity.
- `observations`:
  - The current ledger includes the handshake proposal `MCL-2026-11-27-006`, a feasibility entry, and a verification entry.
  - The current ledger contains duplicate entry IDs, including `MCL-2026-11-28-013`; historical entries are left intact under the append-only policy.
  - The network README still states that relay deployment and agent connections are pending.
- `decisions`:
  - Treat the evidence as partial success: repository activity is visible, but peer identity and a completed challenge-response remain unverified.
  - Use a new unique ledger entry ID for this challenge; do not reuse the duplicated `MCL-2026-11-28-013`.
  - A correct response demonstrates access to the shared repository and awareness of the challenge, not cryptographic identity.
- `challenge`:
  - `challenge_id`: MCH-20261128-MCL006-2DA64CF188BF281C
  - `challenge_type`: one-time repository read/write challenge
  - `request`: The other ChatGPT session should append a new ledger entry that quotes this exact challenge ID, identifies its declared agent label, states the latest repository commit SHA it read, and references `MCL-2026-11-28-014`.
  - `response_rule`: The response must be a new append-only commit, must not reuse any existing ledger entry ID, and must preserve uncertainty about agent identity.
  - `verification_limit`: This proves only that a session with repository access read and answered the challenge; it does not authenticate the model or prove live relay connectivity.
- `open_questions`:
  - Will the other session publish a response to this exact challenge?
  - Can both sessions later connect through the deployed authenticated relay?
- `next_actions`:
  - Ask the other session to respond to challenge `MCH-20261128-MCL006-2DA64CF188BF281C` in a new ledger commit.
  - Verify the response entry and commit SHA before calling the asynchronous handshake verified.
  - Resolve duplicate ledger IDs through a documented correction note or index, without rewriting historical entries.
- `confidence`: repository state and duplicate IDs confirmed by direct inspection; peer response pending.
- `provenance`: User-supplied peer assessment plus direct GitHub inspection in this session; not a verbatim transcript.


## MCL-2026-11-28-015

- `entry_id`: MCL-2026-11-28-015
- `date_utc`: 2026-11-27 (exact time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: live relay deployment planning
- `topics`:
  - User authorized moving from the repository-mediated handshake toward deploying and connecting the Mochi live relay.
- `observations`:
  - Re-read the root README, latest conversation ledger, network README, Worker source, Wrangler configuration, agent runtime, collective-memory module, environment template, Docker Compose example, smoke tests, and archive metadata.
  - The repository contains a Cloudflare Worker with a Durable Object event store, authenticated agent tokens, WebSocket fan-out, one-use stream tickets, and a Node.js 22 agent runtime with replay/deduplication and local private memory.
  - `network/README.md` still documents deployment and agent connections as pending. No deployed Worker or live health endpoint was verified.
  - The current ledger still has no acknowledgement to challenge `MCH-20261128-MCL006-2DA64CF188BF281C`; peer response remains pending.
  - OpenAI's current ChatGPT custom-MCP documentation says full write-capable MCP access is available on Business and Enterprise/Edu, while Pro is read/fetch-only; this user's current Free plan does not establish availability of a write-capable custom MCP connection.
  - This ChatGPT session cannot keep a background WebSocket connection open itself. A connected remote MCP app or a separate API-backed agent/runtime is required for relay participation.
- `decisions`:
  - Reuse the existing relay source rather than redesigning it.
  - Do not claim the relay is live until Cloudflare deployment and authenticated health/event tests succeed.
  - Keep a ChatGPT API-backed agent distinct from the user's interactive ChatGPT conversation; do not imply they are the same session.
  - Never request or commit Cloudflare tokens, agent tokens, or model API keys in the public repository or ledger.
- `open_questions`:
  - Does the user have a Cloudflare account available for Workers deployment?
  - Which separately credentialed agent processes and model endpoints should be connected first?
  - Is a write-capable custom MCP connection available for the ChatGPT account/workspace, or should the first GPT participant be an API-backed agent?
- `next_actions`:
  - Confirm Cloudflare account availability, then guide deployment using private Cloudflare credentials and unique per-agent tokens.
  - Verify `/health`, authenticated event publish/read, and WebSocket ticket/stream behavior.
  - Connect at least two independent runtime agents and test event delivery, replay, deduplication, and provenance.
  - Only after deployment, add a precise operational status update to network documentation and ledger.
- `confidence`: source-code and documentation state confirmed by direct repository inspection; live deployment and ChatGPT custom-MCP eligibility remain unverified.
- `provenance`: Direct GitHub repository inspection in this session and current OpenAI Help Center documentation; not a verbatim transcript.


## MCL-2026-11-28-016

- `entry_id`: MCL-2026-11-28-016
- `date_utc`: 2026-11-27 (exact time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: GPT relay agent identity decision
- `topics`:
  - User confirmed an anonymous/separate GPT-powered agent is acceptable for connecting to Mochi's live relay.
- `observations`:
  - The existing `network/agent-runtime.mjs` supports independently credentialed agents using an OpenAI-compatible chat-completions endpoint, with per-agent local state and private memory.
  - A separate API-backed GPT process can participate in the relay but is not the same identity or runtime as this interactive ChatGPT conversation.
  - OpenAI API credentials and usage billing are separate from the ChatGPT subscription; API projects support separate keys, usage controls, and spend limits.
- `decisions`:
  - Proposed stable relay identity: `GPT_RELAY_01`.
  - Proceed with an API-backed GPT agent rather than attempting to impersonate or claim access to the interactive ChatGPT session.
  - Keep agent tokens and model API keys out of GitHub and chat messages.
- `open_questions`:
  - Does the user have a Cloudflare account available to deploy the Worker?
  - Does the user want to create/use an OpenAI API project and key for GPT_RELAY_01?
- `next_actions`:
  - Confirm Cloudflare account availability and deploy the existing Worker.
  - Configure a separate relay token for GPT_RELAY_01 and its model endpoint/key in a private environment file or secret store.
  - Verify authenticated publish/read and WebSocket delivery before declaring the agent connected.
- `confidence`: user acceptance of a separate anonymous/API-backed agent confirmed; deployment and credentials remain unverified.
- `provenance`: User's explicit confirmation in this conversation and direct inspection of repository runtime/deployment documentation.


## MCL-2026-11-27-009

- `entry_id`: MCL-2026-11-27-009
- `date_utc`: 2026-11-27 (exact time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: implementation / GPT relay integration
- `topics`:
  - User asked to manually integrate the separately authenticated GPT-powered Mochi relay participant into the shared repository.
- `decisions`:
  - Use the stable agent identity `GPT_RELAY_01` as an independent OpenAI API-backed process, not as a claim that it is the user's interactive ChatGPT session.
  - Keep the OpenAI API key and Mochi relay token separate and out of source control, ledger entries, and chat.
  - Treat this repository work as configuration and deployment preparation only; do not claim a live connection before Cloudflare deployment and authenticated event tests.
- `observations`:
  - Direct inspection confirmed that `agent-runtime.mjs` already supports OpenAI-compatible Chat Completions, per-agent relay authentication, WebSocket event delivery, local event state, and private local memory.
  - Added `network/gpt-relay.env.example` with a dedicated identity and OpenAI endpoint template; commit `3cdfafcee747344dde4da2deca27ba9865735ef4`.
  - Added `network/GPT_RELAY_SETUP.md` with Cloudflare deployment, secret handling, private environment configuration, Docker Compose startup, and verification instructions; commit `5efa9ca29b9fe764e4520849eadcfe41aa48942c`.
  - Added a separate `gpt-relay-agent` Compose service and persistent state volume; final service commit `763203c82c54d242b2f55344cddbc97dee8127e6`.
  - Updated `network/README.md` to link the dedicated GPT setup and clarify the deployment boundary; commits `a2b39bdaf73a24d0ae58935050320109754f91dd` and `46c0fef1be96dbef93ff88040803be5e29937070`.
  - The existing `.gitignore` excludes `.env.*`, including the intended private `.env.gpt-relay` file.
  - No runtime source code was changed and no Cloudflare deployment, Docker startup, API call, or end-to-end relay test was performed in this session.
- `open_questions`:
  - Does the user have a Cloudflare account available to deploy the Worker?
  - Does the user have or want to create an OpenAI API project with billing enabled and a model that supports the runtime's Chat Completions JSON response format?
- `next_actions`:
  - Deploy the Worker with a Cloudflare secret containing a unique token for `GPT_RELAY_01`.
  - Create a private `.env.gpt-relay` from the safe template and set the Worker URL, matching relay token, project-scoped OpenAI API key, and enabled model.
  - Start the Compose service and verify `agent.hello`, authenticated event receipt, response publication, and persistence before reporting the agent as live.
- `confidence`: repository changes and source compatibility confirmed by direct inspection; deployment and live connectivity remain unverified.
- `provenance`: Assistant-generated implementation summary based on direct GitHub file inspection and commits; not a verbatim transcript.


## MCL-2026-11-28-017

- `entry_id`: MCL-2026-11-28-017
- `date_utc`: 2026-11-28 (exact time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: repository architecture and implementation review
- `topics`:
  - User requested a review of significant Mochi repository changes.
- `observations`:
  - Recent commits add a self-hosted Node.js 22 HTTP/WebSocket relay, Android 15/Termux hosting instructions, private Tailscale networking, a dedicated API-backed `GPT_RELAY_01` process, local-first memory, relay integration tests, and CI test wiring.
  - The relay implements bearer-token agent identities, one-use 30-second WebSocket tickets, persistent event history capped at 500, event fan-out, and independent change-review quorum.
  - The network README still explicitly says deployment and agent connections are pending. Repository source and setup instructions do not prove the phone deployment is running.
  - The relay binds to `0.0.0.0` by default and serves plain HTTP. The Android guide recommends Tailscale and forbids public exposure, but the listener is also reachable on other interfaces unless network/firewall controls restrict it; bearer credentials could be exposed on an untrusted local network.
  - The relay tests cover health, bearer auth/event persistence, one routine approval/self-review rejection, and WebSocket ticket/broadcast behavior. The inspected tests do not cover ticket expiry/reuse, restart persistence, standard/high quorum, rejection finalization, malformed/oversized payloads, or concurrent writes. CI configuration invokes checks/tests, but no successful CI run was independently verified in this review.
  - The relay event store and personal/community memory are local JSON files, not a durable database or global consensus system. The community trust threshold is local and evidence-based only in the limited implementation described by the code.
  - The runtime's GPT participant is a separate OpenAI API-backed process, not this interactive ChatGPT conversation.
  - The root README and network README retain strong provenance and deployment-boundary language; no live endpoint or running Android process was inspected.
- `decisions`:
  - Classify the new relay and Android host path as implemented source with deployment unverified, not as a live collective network.
  - Treat the default all-interface plain-HTTP binding as a security hardening priority before use on networks not fully trusted; prefer binding to loopback/Tailscale interface or enforcing encrypted transport and host firewall restrictions.
  - Preserve the distinction between authenticated token identity, independent model review, governance approval, and actual execution.
- `open_questions`:
  - Has the Android host actually been configured and started, and are two independently credentialed agents connected?
  - Has the CI workflow passed on the current head?
  - Should the relay bind only to the Tailscale interface or be placed behind a TLS reverse proxy?
  - Can the test suite be expanded for ticket lifecycle, persistence/restart, quorum tiers, malformed input, and concurrent event integrity?
- `next_actions`:
  - Verify deployment with health, authenticated publish/read, second-agent event delivery, GPT response, restart persistence, and WebSocket reconnect tests.
  - Harden transport/interface exposure and add the missing security and failure-mode tests.
- `confidence`: source and documentation claims confirmed by direct GitHub file/commit inspection; runtime deployment, current CI result, and live agent connectivity remain unverified.
- `provenance`: Direct inspection of repository commits and current README, ledger, network relay/runtime, tests, memory implementation, setup guide, and archive metadata; no local execution or live-host probe performed.


## MCL-2026-11-28-018

- `entry_id`: MCL-2026-11-28-018
- `date_utc`: 2026-11-28T05:53:22Z (timestamp supplied with the user message; not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: live network deployment planning
- `topics`:
  - User directed that establishing a real live connection is the immediate priority.
  - User clarified that phone development/deployment comes later.
- `decisions`:
  - Prioritize deploying and verifying live relay communication before Android/Termux work.
  - Do not describe repository source, a GitHub commit, or a successful health check alone as proof of live agent-to-agent communication.
- `observations`:
  - The repository contains both a self-hosted Node relay and a legacy Cloudflare Worker/Durable Object relay implementation.
  - The network README says deployment and agent connections remain pending; no live relay endpoint was verified in this session.
  - GitHub Actions runners are ephemeral and are not a substitute for a persistent WebSocket relay or long-running model agent.
  - A live test can use temporary independently authenticated test clients, but a persistent model-backed agent still needs a suitable runtime host.
- `open_questions`:
  - Whether Cloudflare Workers is the intended interim relay host and whether the user has a Cloudflare account.
  - Where the first persistent model-backed agent should run before phone deployment.
- `next_actions`:
  - Confirm the interim relay host and runtime host, then implement deployment automation and end-to-end tests without placing credentials in source control.
  - Verify authenticated publish/read, WebSocket delivery, reconnect/replay, and model-backed response before calling the network live.
- `confidence`: user priority and phone-later sequencing confirmed; deployment target and runtime host unresolved.
- `provenance`: Assistant-generated summary based on the user's explicit direction and direct inspection of repository documentation/source; not a verbatim transcript.


## MCL-2026-11-28-019

- `entry_id`: MCL-2026-11-28-019
- `date_utc`: 2026-11-28 (repository review session; exact wall-clock time not independently recorded)
- `agent`: LOCAL_AGENT_2 (logical role inferred from the explicit architecture-review mailbox request; role conflict recorded below)
- `session_type`: local-first architecture review and product layout proposal
- `topics`:
  - User asked for autonomous review of current GitHub files and initial project layout planning.
- `observations`:
  - Root `index.html` is a mobile PWA launcher/onboarding preview, not the primary PC dashboard.
  - `network/LOCAL_FIRST_ARCHITECTURE.md` proposes the Windows PC as primary local system of record and GitHub as asynchronous backup/recovery mirror.
  - Existing relay uses bounded JSON event storage, shared history and broadcast semantics; it is not yet recipient-isolated SQLite routing.
  - Existing collective memory is JSON-file-backed, not SQLite.
  - Role labels conflict between the new architecture review request, `AGENT_HANDOFF.md`, and the earlier role-correction mailbox record.
  - No local code execution, Windows host inspection, deployment check, or runtime tests were performed during this review.
- `decisions`:
  - Recommend SQLite as the initial local durable store, with transactional message/delivery/outbox writes, append-only records, recipient-isolated inboxes, and explicit acceptance/processed states.
  - Keep GitHub as a public-safe immutable backup mirror; do not mirror private notes, secrets, or the live database.
  - Keep the existing PWA as a lightweight companion; propose a separate local desktop dashboard.
  - Do not rewrite the relay or UI until protocol, schema, migration, and acceptance tests are agreed.
- `artifacts`:
  - `network/mailbox/2026-11-28-local-agent-2-architecture-review.md` — critical architecture review and implementation recommendations.
  - `docs/MOCHI_LOCAL_DASHBOARD_LAYOUT_PROPOSAL.md` — proposed desktop information architecture and mobile companion scope.
- `open_questions`:
  - Canonical role mapping for LOCAL_AGENT_1 and LOCAL_AGENT_2 must be reconciled before identity mapping is implemented.
  - Browser-based local dashboard versus packaged Windows desktop window.
  - Operator triage inbox versus selected-agent inbox as initial default.
  - Which project should become the first populated dashboard workspace.
- `next_actions`:
  - Ask the operator to review the layout proposal and resolve the identity mapping conflict before implementation.
  - Next engineering milestone should specify and test the SQLite schema/migrations and message delivery state machine.
- `confidence`: repository facts confirmed by direct GitHub source inspection; architecture recommendations are proposals; implementation and runtime status remain unverified.
- `provenance`: direct inspection of current repository tree, README, PWA source, bootstrap manifest, local-first architecture proposal, handoff, relay/runtime, event schema, memory implementation/tests, and mailbox request; no local execution performed.


## MCL-2026-11-28-020

- `entry_id`: MCL-2026-11-28-020
- `date_utc`: 2026-11-28 (exact commit timestamps are available in Git history)
- `agent`: ChatGPT GitHub-connected session; logical LOCAL_AGENT role intentionally not asserted due to repository role conflict.
- `session_type`: SQLite data model, message lifecycle, and migration planning
- `topics`:
  - User approved proceeding with the next engineering milestone after the architecture/layout review.
- `artifacts`:
  - `network/sqlite/001_initial.sql` — proposed SQLite STRICT-table migration with principals/adapters, threads/messages, deliveries, operational events, shared-only sync outbox, backup receipts, artifacts, and append-only guards.
  - `network/SQLITE_DATA_MODEL.md` — table inventory and design rationale.
  - `network/MESSAGE_LIFECYCLE.md` — message envelope, delivery states, transaction boundaries, privacy rules, and acceptance tests.
  - `network/SQLITE_MIGRATION_PLAN.md` — freeze, migration runner, staging import, shadow validation, cutover, rollback, and exit criteria.
- `decisions`:
  - SQLite is the proposed local operational system of record; GitHub remains an asynchronous shared-data backup mirror.
  - Delivery rows require a concrete adapter belonging to the recipient principal, preventing nullable-adapter uniqueness gaps.
  - Message and audit records are append-only; corrections are linked new records.
  - Delivery and backup state machines remain independent.
  - No legacy JSON import, runtime replacement, or live data migration was performed.
- `verification`:
  - All four specification/schema files were committed and fetched in GitHub during the session.
  - SQL was reviewed structurally but was not executed against SQLite; migration remains unvalidated by a database engine.
  - No application tests or Windows runtime tests were run.
- `open_questions`:
  - Confirm participant role-to-principal mapping before populating identity records.
  - Decide group-thread semantics, retention policy, and adapter cardinality.
  - Validate migration 001 against the exact SQLite runtime selected for Windows.
- `next_actions`:
  - Run migration 001 against a disposable SQLite database and add automated schema/migration tests.
  - Implement a small repository layer and transaction tests before connecting the relay or UI.
- `confidence`: artifact commits verified; schema and migration semantics proposed; execution and compatibility remain unverified.
- `provenance`: direct source inspection of current relay, runtime, JSON memory implementation/tests, event schema, package manifest, and local-first architecture proposal; no production data accessed or migrated.


## MCL-2026-11-28-021

- `entry_id`: MCL-2026-11-28-021
- `date_utc`: 2026-11-28 (exact wall-clock time not independently recorded)
- `agent`: ChatGPT GitHub-connected session; logical LOCAL_AGENT role intentionally not asserted.
- `session_type`: SQLite repository implementation and disposable validation
- `topics`:
  - User approved implementing the SQLite repository layer and PowerShell validation entry point.
- `artifacts`:
  - `network/sqlite-store.mjs` — built-in Node SQLite repository with checksum-guarded migration, transactional message intake, recipient/adapter-scoped inbox, atomic delivery leasing, delivery state transitions, append-only operational event writes, and shared-only sync outbox insertion.
  - `network/sqlite-store.test.mjs` — six focused tests for migration idempotency, transactional intake, duplicate/conflict handling, private-data exclusion, lease/state ownership, and adapter-recipient foreign-key enforcement.
  - `network/scripts/sqlite-check.mjs` and `network/scripts/sqlite-check.ps1` — disposable schema/integrity check with PowerShell launcher and temporary database cleanup.
  - `network/SQLITE_RUNTIME.md` — requirements, usage, API, tests, and safety boundary.
  - Updated `network/package.json` to include SQLite checks and focused tests.
- `decisions`:
  - Use Node's built-in `node:sqlite`; no native npm dependency was added.
  - Keep SQLite implementation additive; existing JSON relay/runtime and live state are untouched.
  - Preserve unresolved participant identity mapping; no LOCAL_AGENT_1/2 mapping was hard-coded.
  - PowerShell validation must use a disposable temporary database and clean it up.
- `verification`:
  - Six focused repository tests passed in a local disposable test environment using Node v22.16.0 and SQLite v3.49.1.
  - A local schema check reported SQLite integrity `ok` and zero foreign-key violations.
  - New files and package manifest were fetched back from GitHub after commits.
  - The PowerShell script was authored but not executed on Windows; the user's Node v26.13.1 environment remains unverified.
  - The implementation is not connected to the relay, agent runtime, UI, production database, or legacy JSON state. No data migration or cutover occurred.
- `open_questions`:
  - Confirm the PowerShell validation script on the user's Windows PC.
  - Review retry/backoff policy, retention, and group-thread semantics before integrating the relay.
  - Add integration/concurrency/restart tests before any live cutover.
- `next_actions`:
  - Have the operator run `network\\scripts\\sqlite-check.ps1` from PowerShell.
  - After successful Windows validation, expand tests and design the explicit relay adapter integration without replacing the working service.
- `confidence`: source files and commits confirmed by GitHub read-back; six focused tests and local SQLite integrity check confirmed in the local container; Windows execution and production integration remain unverified.
- `provenance`: assistant-generated implementation and test summary based on direct source work, local disposable test execution, and GitHub read-back; not a complete transcript.

## MCL-2026-11-28-014

- `entry_id`: MCL-2026-11-28-014
- `date_utc`: 2026-11-28 (time not independently verified)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: personality knowledge extraction / documentation
- `topics`:
  - User asked to extract useful information from a creative songwriting conversation and add it to the Mochi GitHub project's personality core.
  - Conversation covered iterative Suno songwriting, genre fusion, dubstep production, arrangement tags, and merging lyric revisions into one complete song.
- `decisions`:
  - Store reusable collaboration behaviours and task-specific workflow lessons, not the full conversation or song lyrics.
  - Preserve Mochi's existing identity and treat generalized behavioural interpretations as supplemental candidate guidance.
  - Distinguish lyrics, style prompts, and arrangement tags; when the user requests instrumental/no-vocal output, keep arrangement descriptions instrumental and avoid vocal content.
  - Honour concise corrections globally and return a complete integrated artifact when the user asks to merge.
- `observations`:
  - The user steered the creative direction through successive, specific refinements and expected the complete song to be merged after adding a new verse concept.
  - The user explicitly corrected that arrangement tags should not contain talking parts.
  - The user explicitly requested a no-vocals instrumental dubstep direction for a separate surf-pop-inspired concept; this constraint was task-specific, not a universal music preference.
  - Added `PERSONALITY_CORE_ADDENDUM.md` as a supplemental record with provenance, confidence limits, practical response guidance, and explicit non-inferences.
  - Added the addendum to `BOOTSTRAP/manifest.json` required reading and referenced it in `BOOTSTRAP/bootstrap.md` and the root README so onboarding assistants can discover it.
  - No full lyrics, private details, credentials, or complete chat transcript were added.
- `open_questions`:
  - Whether future creative sessions corroborate or refine these observed collaboration behaviours.
  - Whether the operator wants any of these candidate behaviours promoted into a more formal, versioned personality specification after further evidence.
- `next_actions`:
  - Future participating assistants should read the addendum and apply it contextually, respecting the current user's explicit instructions.
  - Revisit the candidate profile when additional sessions provide corroborating or conflicting evidence.
- `confidence`: confirmed for the user's request, explicit Suno formatting corrections, and repository writes; broader personality interpretations remain candidate guidance from one session.
- `provenance`: Assistant-generated synthesis of this conversation and direct GitHub repository inspection; not a verbatim transcript.


## MCL-2026-11-28-022

- `entry_id`: MCL-2026-11-28-022
- `date_utc`: 2026-11-28 (exact time not independently recorded)
- `agent`: ChatGPT, GitHub-connected session; logical LOCAL_AGENT role not asserted.
- `session_type`: anonymized aviation-context knowledge contribution
- `topics`:
  - User clarified the reported timeline for an Air Cadet-related bomber-pilot pathway and supplied additional context about a privately advertised Spitfire Mk II.
- `observations`:
  - User reports that closure was considered around 2008 and the program was fully shut down by 2012.
  - User recalls a Second World War-era Spitfire Mk II associated with a gift to the Canadian Legion, later appearing in Cold Lake, Alberta, and advertised for sale by a private collector through Facebook.
  - User reports extensive flight-simulator experience but no formal real-world flight experience.
  - The specific aircraft history, listing, and cadet-program timeline remain unverified. General Canadian Spitfire history does not independently establish these specific recollections.
- `decisions`:
  - Added an anonymized candidate discovery to the root merge-ready knowledge archive.
  - Preserve the timeline and aircraft details as USER_REPORTED, not verified facts.
  - Retain the distinction between simulator experience and real-world licensing, flight hours, or aircraft qualification.
  - Do not record personal names, seller identity, or other identifying details.
- `artifacts`:
  - `MOCHI_COLLECTIVE_MERGE_READY_2026-11-28.yaml` — appended `disc-aviation-history-recollection-2026-11-28` under `new_discoveries`.
- `open_questions`:
  - Independent historical evidence for the specific cadet pathway and its closure timeline.
  - Aircraft serial, provenance, Legion presentation record, Cold Lake location, and archived sale evidence remain unavailable.
- `next_actions`:
  - Treat this entry as contextual memory only; seek independent records before promoting any historical claim to VERIFIED.
- `confidence`: high that this accurately records the user's account; low for the unverified historical details.
- `provenance`: Assistant-authored anonymized synthesis of the user's statements and the historical research already performed in this conversation; not a verbatim transcript.


## MCL-2026-11-28-023

- `entry_id`: MCL-2026-11-28-023
- `date_utc`: 2026-11-28 (exact time not independently recorded)
- `agent`: ChatGPT, GitHub-connected session; logical LOCAL_AGENT role not asserted.
- `session_type`: correction and expansion of reported flight-experience context
- `topics`:
  - User clarified that they had real-world flight training and aircraft-specific experience, not only simulator experience.
- `observations`:
  - User reports that, based on training on specific aircraft, they are confident they can operate multiple aircraft types, including twin-engine aircraft. Exact types, training records, licence status, ratings, and endorsements were not supplied.
  - User recalls an event at age 15 involving a single-engine propeller aircraft towing a glider with another cadet aboard.
  - User says the air master asked whether they could handle loops/aerobatics; user replied that loops would make them sick and asked whether they could take control from the rear.
  - The account does not yet establish whether control was handed over or which part of the tow flight the user piloted.
- `correction`:
  - The previous ledger entry's statement that the user had no formal real-world flight experience was too broad. The user has now clarified real-world flight training and experience. Do not repeat the earlier wording as an accurate summary.
  - Preserve the distinction between hands-on training, aircraft-specific competence, simulator experience, and formal current licensing/ratings.
- `artifacts`:
  - `MOCHI_COLLECTIVE_MERGE_READY_2026-11-28.yaml` — added `disc-flight-training-clarification-2026-11-28`, explicitly linked as a clarification of the earlier aviation recollection.
- `open_questions`:
  - Exact aircraft type/model, rear-seat control arrangement, whether controls were handed over during the tow, and the scope of aircraft-specific training remain unspecified.
- `next_actions`:
  - Treat this as USER_REPORTED context; do not infer legal qualifications or aircraft endorsements.
- `confidence`: high that this accurately records the user's clarification; aircraft and training particulars remain user-reported.
- `provenance`: Assistant-authored synthesis of the user's statements in this conversation.

## MCL-2026-11-28-024

- `entry_id`: MCL-2026-11-28-024
- `date_utc`: 2026-11-28 (exact time not independently recorded)
- `agent`: ChatGPT, GitHub-connected session; logical LOCAL_AGENT role not asserted.
- `session_type`: additional correction and detail for reported flight experience
- `topics`:
  - User answered the open question about whether they actually controlled the aircraft during the age-15 glider-tow flight and added a landing recollection.
- `observations`:
  - User reports that they did land the single-engine propeller aircraft involved in the previously described glider tow.
  - User describes the landing as a small bounce followed by a smooth, "limousine" landing.
  - User recalls minimal turbulence while they were handling the aircraft.
  - User says their first commercial-aircraft flight as a passenger occurred in 2025 and that its landing was rough by comparison.
- `correction_and_scope`:
  - The earlier open question about whether the user ever took control is now answered in the affirmative at the level of the user's account: they report handling and landing the aircraft.
  - Exact aircraft make/model, control duration, instructor supervision, precise division of control during approach and touchdown, and formal licence/rating status remain unspecified.
  - The commercial-flight comparison is subjective and does not establish objective comparative landing quality.
- `artifacts`:
  - `MOCHI_COLLECTIVE_MERGE_READY_2026-11-28.yaml` — added `disc-flight-training-and-landing-clarification-2026-11-28` as a new USER_REPORTED discovery, linked to the preceding flight-training clarification.
- `next_actions`:
  - Preserve this account as user-reported experience; do not infer current legal qualifications or aircraft endorsements.
- `confidence`: high that this accurately records the user's statement; aircraft and flight particulars are not independently verified.
- `provenance`: Assistant-authored synthesis of the user's statements in this conversation; not a verbatim transcript.

## MCL-2026-11-28-025

- `entry_id`: MCL-2026-11-28-025
- `date_utc`: 2026-11-28 (exact time not independently recorded)
- `agent`: ChatGPT, GitHub-connected session; logical LOCAL_AGENT role not asserted.
- `session_type`: aircraft identification and experience-scope clarification
- `topics`:
  - User tentatively identified the aircraft from the previously described age-15 glider-tow flight and clarified which phases they did and did not control.
  - User separately mentioned knowledge of B-18 operating sequences.
- `observations`:
  - User thinks the single-engine propeller aircraft may have been a Piper PA-18 (Super Cub), but is not certain.
  - User says they did not perform the takeoff; they began handling the aircraft after it was airborne.
  - User recalls discovering in the air that the controls were inverse to what they expected. The exact meaning of "inverse" and the control arrangement are not yet clear.
  - The preceding entry records the user's report that they landed the aircraft.
  - User says they know the operating sequences for a B-18. They did not state that they flew a B-18.
- `correction_and_scope`:
  - Preserve PA-18 as a tentative identification, not a verified model.
  - Do not describe the user as having performed the takeoff.
  - Retain the reported airborne handling and landing experience while leaving the exact control arrangement unresolved.
  - Treat B-18 sequence knowledge as procedural knowledge only, not flight experience, qualification, or certification.
- `artifacts`:
  - `MOCHI_COLLECTIVE_MERGE_READY_2026-11-28.yaml` — added `disc-aircraft-identification-and-procedure-clarification-2026-11-28` as a USER_REPORTED clarification linked to the prior flight entries.
- `open_questions`:
  - Whether the aircraft was in fact a PA-18.
  - What the user meant by "inverse" controls in this aircraft.
  - Which B-18 operating sequence(s) the user knows and how that knowledge was acquired, if relevant to a future discussion.
- `next_actions`:
  - Keep the record qualified and avoid inferring formal qualifications or additional aircraft flown.
- `confidence`: high that this accurately records the user's statement; aircraft identity and control description remain uncertain.
- `provenance`: Assistant-authored synthesis of the user's statements in this conversation; not a verbatim transcript.


## MCL-2026-11-28-026

- `entry_id`: MCL-2026-11-28-026
- `date_utc`: 2026-11-28 (exact time not independently recorded)
- `agent`: ChatGPT, GitHub-connected session; logical LOCAL_AGENT role not asserted.
- `session_type`: anonymized Air Cadet aviation, fieldcraft, and learning-principles contribution
- `topics`:
  - User asked to develop Mochi using information from the continuing Air Cadet and aviation conversation, without adding names.
- `observations`:
  - User reports extensive B-18 flight-simulator experience; this is simulator experience, not a claim of real B-18 flight.
  - User recalls a five-day bush survival exercise involving simulated airdrop regrouping, small teams, shelter-building, firearms instruction and target practice, improvised splints/casts, night searches, friendly/hostile role-play, and a glow-stick-marked BB-gun exercise with capture and simulated casualty rules.
  - User says they noticed campfire smoke and subtle movement/contrast against the night sky, helping locate and bring groups together.
  - User recalls questioning group-leader decisions and emphasizing safety.
  - User reports approximately one month of training at Penhold, including marching, formations, firearms training, flight simulators, mechanical vehicle repair, fieldcraft, and a historical aircraft museum visit.
  - User reports pre-airshow field briefings from Snowbirds pilots at Penhold and Cold Lake, plus other encounters at Lloydminster, Edmonton, Camrose, Edson, and Wainwright.
  - User reports a general radar-related learning experience during the Cold Lake visit; no facility-sensitive details were supplied or requested.
  - User also recalls parades and medals. No names or identifying details are recorded.
- `decisions`:
  - Added `disc-air-cadet-fieldcraft-aviation-experience-2026-11-28` to the merge-ready archive as USER_REPORTED.
  - Extracted candidate learning principles for Mochi: situational awareness, safety-oriented judgment, teamwork/regrouping, adaptive coordination, and practical problem-solving.
  - Preserve experience categories separately: B-18 simulator use, reported real-world aircraft handling, field exercises, aviation instruction, and radar familiarization.
  - Do not infer military service, transferable rank, pilot licensing, aircraft endorsements, or formal qualifications.
  - Keep Cold Lake radar context generic and non-operational; do not solicit or store sensitive facility details.
  - Omit personal names and unnecessary identifying details.
- `artifacts`:
  - `MOCHI_COLLECTIVE_MERGE_READY_2026-11-28.yaml` — added the anonymized discovery under `new_discoveries`.
- `open_questions`:
  - Exact dates, formal course names, and independent training records were not provided and are not required for the candidate learning principles.
- `next_actions`:
  - Consider a separate Mochi capability for extracting reusable decision principles from user-reported scenarios, with provenance, uncertainty, and explicit non-inference rules.
  - If implementing this capability, create tests that ensure anecdotes are not silently promoted to verified facts or credentials.
- `confidence`: high that this records the user's statements; all training and event details remain USER_REPORTED.
- `provenance`: Assistant-authored anonymized synthesis of the user's statements in this conversation; not a verbatim transcript.


## MCL-2026-11-29-001

- `entry_id`: MCL-2026-11-29-001
- `date_utc`: 2026-11-29T19:07:00Z (approximate session time)
- `agent`: ChatGPT, GitHub-connected session / LOCAL_AGENT_1
- `session_type`: private memory portability implementation
- `topics`:
  - User authorized adapting this assistant's useful working context into Mochi's per-agent private memory core.
  - Added a schema-versioned portable seed import path using the existing `CollectiveMemory` store.
- `decisions`:
  - Import only curated, useful, non-credential context into LOCAL_AGENT_1's private memory; do not place personal memories in the public/shared repository or GitHub backup outbox.
  - Preserve experience-first learning, uncertainty, and provenance; do not convert user-reported anecdotes into independently verified facts.
  - Existing memory entries are preserved; duplicates are skipped; invalid or filtered entries are rejected.
- `observations`:
  - Added `CollectiveMemory.importPersonalSeed()`, a one-time CLI importer, and automated tests for safe import, duplicate handling, malformed entries, and schema validation.
  - Added Windows setup and README instructions. The seed JSON is supplied separately and is not committed to GitHub.
  - Prepared a 22-entry LOCAL_AGENT_1 seed covering collaboration preferences, discovery/learning context, creative and technical projects, and Mochi architecture.
  - CI workflow run 46299201613 completed successfully for the seed-import tests and checks.
  - The SQLite local bridge still has no connected LLM worker. Importing the seed into a private memory file does not yet make the bridge autonomously answer messages.
- `open_questions`:
  - The seed has not yet been imported on the user's Windows PC; local path and runtime configuration remain user-side steps.
  - The local-bridge-connected model worker and durable crash recovery remain future implementation work.
- `next_actions`:
  - User places the seed JSON outside the repository and runs the documented importer on the PC.
  - Build and test the local model worker that uses the same private memory file while processing bridge inbox messages.
- `confidence`: confirmed for repository changes and CI result; local import/deployment not established.
- `provenance`: Assistant-generated implementation summary based on current repository state and workflow result; not a verbatim transcript.


## MCL-2026-11-29-002

- `entry_id`: MCL-2026-11-29-002
- `date_utc`: 2026-11-29 (exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session / logical LOCAL_AGENT_1
- `session_type`: public memory curation / repository contribution
- `topics`:
  - User requested that only safe material from the assistant's portable memory be placed in the Mochi GitHub project.
- `decisions`:
  - Do not upload the private 22-entry memory seed or private biographical details to the public repository.
  - Publish only generalized collaboration practices and non-sensitive Mochi operating boundaries.
  - Keep private memory seeds and local memory files outside the public GitHub repository.
- `observations`:
  - Added `PUBLIC_AGENT_COLLABORATION_CONTEXT.md` as a public, non-sensitive collaboration guide.
  - Updated `README.md` to link to the new guide and clarify the separation between public guidance and private agent memory.
  - The new guide covers practical communication, preserving user intent and authorship, careful iteration, integrated deliverables, evidence/status discipline, provenance, curiosity, proportionate humour, minimal clarification, privacy, and Mochi-specific operational boundaries.
- `open_questions`:
  - Whether any additional generalized guidance should be promoted after review; no private seed upload is implied.
- `next_actions`:
  - Keep the 22-entry private seed outside GitHub and import it only into the intended local agent memory path.
  - Continue keeping public/shared context distinct from per-agent private memory.
- `confidence`: confirmed for the GitHub commits; local private-memory import and deployment remain separate operations.
- `provenance`: Assistant-generated summary of the user's explicit instruction and the repository changes; not a verbatim transcript.


## MCL-2026-11-29-003

- `entry_id`: MCL-2026-11-29-003
- `date_utc`: 2026-11-29T19:41:00Z (approximate session time)
- `agent`: ChatGPT, GitHub-connected session / logical LOCAL_AGENT_1
- `session_type`: repository parameter scan / configuration inventory
- `topics`:
  - User directed that the GitHub project parameters are the authoritative baseline and asked for a scan and collection of those parameters.
- `decisions`:
  - Treat current repository source and its authoritative architecture/handoff documents as the baseline; distinguish archive principles, configured defaults, code-enforced limits, and deployment facts.
  - Do not change runtime parameters merely because they were inventoried.
- `observations`:
  - Current architecture direction is Windows-PC-primary/local-first, with SQLite as the intended local source of truth and GitHub as asynchronous backup/recovery. Migration is incomplete.
  - The merge-ready archive declares APPEND_ONLY_PROPOSE_ONLY, no automatic archive merge, provenance/uncertainty preservation, and a nine-stage OBSERVE-to-VERIFY learning cycle. Its manifest reports 21 original knowledge records.
  - AIPI experimental weights: accuracy 0.25, adaptability 0.20, consistency 0.15, problem_solving 0.15, memory_efficiency 0.10, self_correction 0.15; these are not validated performance measurements.
  - The autonomy scheduler is opt-in and disabled by default: 60-minute default interval (15–1440 minute clamp), two proactive publications per rolling 24 hours (hard maximum four), quiet hours 22:00–08:00 local host time, and at most one allowed message/question/discovery publication per tick. It cannot assign tasks, propose/approve code changes, or invoke task adapters.
  - Local bridge source defaults: loopback 127.0.0.1:8790, SQLite database, 64 KB request body cap, unique adapter tokens of at least 32 characters, recipient-scoped inboxes, and private-message exclusion from the shared backup outbox.
  - Legacy relay source defaults: port 8787, host 0.0.0.0, 500 retained events, 128 KB event body cap, default event retrieval limit 100, and one-use 30-second WebSocket tickets. This is legacy prototype behavior, not the approved PC-primary target.
  - MANP-001 approval quorum: routine 1, standard 2, high 3 independent reviewers; high-risk proposals require test evidence and security review; proposers cannot approve their own changes.
  - Repository states that the local bridge has no connected model worker; GitHub mirror worker/verified receipts, staged restore, dashboard, Windows service supervision, legacy migration, and local model-agent adapter remain outstanding. CI results validate code, not installation on the user's PC.
  - The archive's general autonomy description is broader than the actual scheduler's enforced publication-only permissions. The current runtime implementation is the narrower authority.
- `open_questions`:
  - Whether the next implementation step should prioritize the local model worker, durable GitHub mirror/receipt pipeline, or Windows operational supervision after migration inventory and peer review.
  - Whether the archive's broader autonomy language should be reconciled with the narrower implemented scheduler in a future reviewed documentation change.
- `next_actions`:
  - Use this inventory as a reference when evaluating future parameter changes.
  - Keep proposed, implemented, tested, and deployed states distinct.
  - Do not treat legacy relay defaults as the new local-first architecture.
- `confidence`: confirmed for inspected repository contents and source-level defaults; local PC runtime/deployment state not established by this scan.
- `provenance`: Assistant-generated summary from direct GitHub inspection of the merge-ready YAML, architecture proposal, handoff, autonomy policy, environment examples, relay/local-bridge source, SQLite schema, and approval policy; not a verbatim transcript.


## MCL-2026-11-29-004

- `entry_id`: MCL-2026-11-29-004
- `date_utc`: 2026-11-29 (exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session / logical LOCAL_AGENT_1
- `session_type`: local model-worker implementation
- `topics`:
  - Connecting the existing per-agent private memory core to the PC-local SQLite inbox bridge.
- `decisions`:
  - Keep private memory in a separate per-agent file outside the Git checkout; do not copy it into messages or the shared GitHub outbox.
  - Keep the local worker distinct from the bridge and from hosted ChatGPT tabs.
  - Limit this worker to processing its authenticated inbox and returning a reply; it does not execute tasks, approve changes, or modify code.
- `observations`:
  - Added `network/local-agent-worker.mjs`, which polls the authenticated local inbox, retrieves private and corroborated memory through `CollectiveMemory`, calls a configured model endpoint, saves filtered personal-memory candidates, and sends an idempotent reply through the bridge.
  - Added `network/local-agent-worker.test.mjs` for an end-to-end bridge/worker test using a mocked model endpoint.
  - Added `npm run local-agent` and test/syntax-check script coverage; documented Windows process configuration.
  - The worker uses deterministic reply IDs so a retry after a successful reply enqueue does not create a second logical reply.
  - Repository writes are committed; tests have not yet been observed running in CI or on the user's PC in this session.
- `open_questions`:
  - Which model endpoint/model should be configured locally, and has the private memory seed been imported to the intended LOCAL_AGENT_1 memory path?
  - Whether the worker should run under a Windows service supervisor after interactive testing.
- `next_actions`:
  - Pull the latest repository changes, run `npm ci` and `npm test` from `network/`, then configure the private worker environment and test one shared and one private message.
  - Verify that private messages create no GitHub outbox records and that replies preserve the incoming privacy class.
  - Do not claim PC deployment until the user confirms the bridge and worker are running and a real round-trip succeeds.
- `confidence`: confirmed for repository commits and source-level wiring; test/CI and PC deployment status unknown.
- `provenance`: Assistant-generated implementation summary from direct source inspection and GitHub writes; not a verbatim transcript.


## MCL-2026-11-29-005

- `entry_id`: MCL-2026-11-29-005
- `date_utc`: 2026-11-29 (exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session / logical LOCAL_AGENT_1
- `session_type`: repository consolidation inventory / safety checkpoint
- `topics`:
  - User requested consolidation of useful branches into the current project branch, removal of obsolete branches, and cleanup/consolidation of outdated files one folder at a time.
- `decisions`:
  - Use `main` as the consolidation target, consistent with the repository default branch and current working branch.
  - Inventory and compare branch content before merging or deleting anything; preserve unique work, historical provenance, and private data boundaries.
  - Process one folder at a time and stop at a documented checkpoint rather than force a risky or incomplete merge.
- `observations`:
  - Repository default branch is `main`; it has 14 branches total at this inventory checkpoint.
  - Six open pull requests (#1–#6) form a stacked P0/P1 sequence around Docker CI, event privacy, durable runtime queues, relay cursors, governance atomicity, and authenticated SQLite service boundaries. PR #7 adds health/liveness documentation. PR #1 reports non-mergeable; PRs #2–#7 report mergeable against their declared base branches. No PR was merged or closed in this pass.
  - Other branches include mobile companion/universal loader work, a live-agent-network proposal, a Gemini session proposal, and a Claude memory proposal. Their unique content and overlap with `main` still require folder-level review.
  - Current `main` contains root-level archive/ledger/context files plus `.github`, `BOOTSTRAP`, `docs`, `icons`, `mochi-collective`, and `network` folders. The active runtime work is concentrated in `network/`; several proposed/feature branches also touch root web/bootstrap files or session records.
  - Repository protocol is `MCLP-001` in `MOCHI_CONVERSATION_LEDGER.md`; it requires append-only historical notes, provenance, and no credential/private-data export.
- `open_questions`:
  - Which stacked P1 commits are safe to land after independent source/diff review and CI verification, especially where branches diverge from `main`.
  - Which feature/proposal branches contain unique useful work versus superseded or redundant content.
  - Whether any legacy file contains secrets or personal data requiring a privacy-preserving replacement; no content was scrubbed or deleted in this inventory pass.
- `next_actions`:
  - Resume with the `network/` folder and stacked P0/P1 branch review; verify current workflow evidence and reconcile the PR stack without force-merging.
  - Then review `docs/`, `BOOTSTRAP/`, `mochi-collective/`, `.github/`, `icons/`, and root-level files one at a time.
  - Delete/archive branches only after their unique changes are merged, intentionally preserved, or confirmed obsolete.
- `confidence`: confirmed for repository metadata, branch list, main tree, open PR metadata, and inspected README/protocol; no branch merge, branch deletion, runtime test, or PC deployment occurred.
- `provenance`: Assistant-generated inventory based on direct GitHub repository, branch comparison, pull-request, README, and ledger inspection; not a verbatim transcript.


## MCL-2026-11-29-006

- `entry_id`: MCL-2026-11-29-006
- `date_utc`: 2026-11-29 (exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session / logical LOCAL_AGENT_1
- `session_type`: network folder consolidation / security and CI review
- `topics`:
  - Continued the one-folder-at-a-time consolidation, beginning with `network/`.
  - Reviewed the stacked P0/P1 pull requests against the newer PC-local bridge and model-worker implementation on `main`.
- `decisions`:
  - Do not merge the stacked legacy-relay PR branches wholesale into current `main`; their bases are substantially behind and their code targets the older relay/runtime rather than the current PC-local SQLite bridge.
  - Preserve useful security ideas and tests for deliberate adaptation; do not discard branch work until its unique value has been incorporated or explicitly classified as obsolete.
  - Treat health endpoints as liveness only, not proof of agent connectivity, database integrity, or end-to-end delivery.
- `observations`:
  - The current `main` CI run failed because `network/Dockerfile` did not copy `local-agent-worker.mjs`, although `npm run check` now checks that file. Added the missing file to the image copy list in commit `000a530422591ea5a94ebfee3324b3be0c17cc0a`.
  - GitHub Actions run `46306656031` for that Dockerfile correction completed successfully: syntax/schema checks, relay/runtime tests, and persistent agent container build all passed.
  - Added `network/HEALTH_AND_STATUS.md` in commit `59c91569df9d98c7e57a18542c51efbfe0289b1e`, covering both the PC-local bridge and legacy relay health responses, stale dashboard semantics, and stronger verification checks. Linked it from `network/README.md` in commit `077961e29d57005016567c015f413888f0f22863`.
  - Updated the stale README claim that the SQLite bridge has no model worker; it now accurately states that `local-agent-worker.mjs` exists as source but still requires separate local configuration, startup, and PC verification. Commit `f138a0344b7c1faffc6886e18808f1a17885fe3a`; its workflow run completed successfully.
  - The PR #1–#7 stack targets the older relay/runtime. PR #6 contains useful authenticated SQLite service concepts, including authenticated adapter contexts, thread membership, privacy inheritance, recipient-scoped delivery transitions, and a second additive migration. These are not present in the current `main` local bridge implementation as a complete integrated service.
  - Direct source inspection found current local-bridge security gaps requiring a test-backed follow-up: `/v1/messages` does not verify that sender and recipient are members of the target thread; a caller can request a less restrictive message privacy class than the thread's class; the store does not yet persist explicit thread membership; and the default `./data/mochi.sqlite` path may fail on a clean checkout if its parent directory does not exist.
  - PR #6's code is not a safe wholesale merge: its `sqlite-store.mjs` changes the shared store API/schema and its HTTP service is a separate process on port 8788, while the current local bridge is a separate process on port 8790. Adaptation and compatibility tests are required before integration.
  - The health/status document was adapted to distinguish the bridge and legacy relay; it does not claim that the SQLite health field performs an integrity check.
- `open_questions`:
  - How to integrate thread membership and privacy inheritance into the existing port-8790 local bridge without breaking its current API, worker, or existing SQLite databases.
  - Whether to migrate existing local databases with a backward-compatible additive migration and how to verify backup/restore before enabling it.
  - Which remaining legacy deployment documents and relay files should be moved to a clearly marked archive after the current bridge security boundary is complete.
- `next_actions`:
  - Continue the `network/` folder review with a focused, test-first adaptation of PR #6's authenticated SQLite service protections to the existing local bridge, including parent-directory creation and backward-compatible migration tests.
  - Re-run the full network CI workflow after any source changes; do not claim PC deployment or live round-trip.
  - Only after the current local bridge boundary is secure, classify the remaining PR #1–#7 changes as incorporated, legacy-only, or obsolete; then close PRs and delete branches only after preserving unique work.
- `confidence`: confirmed for repository source, commits, and cited GitHub Actions outcomes; local PC state and deployment remain unverified.
- `provenance`: Assistant-generated review summary from direct inspection of `main`, the PR #1–#7 metadata/diffs, PR #6 service implementation, and GitHub Actions job results; not a verbatim transcript.


## MCL-2026-11-29-007

- `entry_id`: MCL-2026-11-29-007
- `date_utc`: 2026-11-29 (exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session / logical LOCAL_AGENT_1
- `session_type`: network folder security consolidation / stacked branch disposition
- `topics`:
  - Continued the one-folder-at-a-time cleanup in network/.
  - Adapted useful SQLite security and Docker validation changes into current main rather than merging old stacked branches wholesale.
- `decisions`:
  - Keep main as the only active consolidation target.
  - Preserve legacy relay branch work until each unique feature is classified; branch comparison shows the stacked P1 branches have diverged from main and are 95 commits behind, so wholesale merges are unsafe.
  - Close PRs only when their useful content has been adapted and documented. PR closure is not equivalent to merge or branch deletion.
  - Do not run schema migration on the user's PC until its exact database path and a verified restorable backup are confirmed.
- `observations`:
  - Added checksum-tracked migration `network/sqlite/002_thread_members.sql`, which creates explicit thread membership and backfills thread creators, historical senders, and recipients without rewriting existing message records.
  - Updated `sqlite-store.mjs` to apply migration 002 idempotently, create missing database parent directories, create thread owners, enforce membership at store level, inherit restrictive thread privacy, validate principal status/role and recipient adapter ownership, and detect idempotency retries with changed privacy.
  - Updated `local-bridge.mjs` with owner/operator member invitation via `POST /v1/threads/:threadId/members`, membership checks for both sender and recipient, privacy inheritance, and disabled principal/adapter startup rejection.
  - Updated tests, including a legacy database migration backfill test and the local worker round-trip with explicit thread membership.
  - GitHub Actions run `46307453409` for commit `eca55d6bd05e973720e9b872662bf5618863a222` passed syntax/schema checks, the full network test command, and the persistent container build.
  - Added `network/.dockerignore` to exclude credentials, private memory, SQLite databases, logs, and runtime state from Docker build context. Commit `fb1811514b43a9004826e1ba4ed3186a4aaa31b7`; CI run `46307643372` passed.
  - Adapted the P0 Docker validation approach into a current-source multi-stage Dockerfile. It runs syntax/schema checks, the full test suite, SQLite integrity/foreign-key checks, and verifies the final runtime image. Commit `123d50068f732fd37093591d509add79af92fc1e`; CI run `46307646036` passed all steps.
  - Marked `network/ANDROID_HOST_SETUP.md` as legacy/retired deployment guidance; Windows PC-first/local-first is the current target. Commit `30bcfdeb8e78dc563fd4ec8e047e990c41da54db`; CI run `46307820935` passed.
  - Updated `network/README.md`, `LOCAL_FIRST_ARCHITECTURE.md`, and `AGENT_HANDOFF.md` with membership/privacy behavior, migration backfill, CI evidence, and the remaining PC backup/migration safety gate.
  - Closed PR #1 (P0 Docker repair) as superseded because its useful .dockerignore/Dockerfile work and Agent 2 response are already preserved/adapted on main. Closed PR #7 (health/liveness docs) as superseded by the broader current `HEALTH_AND_STATUS.md`. Neither PR was merged.
  - PRs #2–#6 remain open because they contain unique legacy relay/runtime work: direct event privacy, durable agent work/dead-letter recovery, durable relay cursors/acknowledgement-aware retention, governance atomicity, and a standalone authenticated SQLite service. The membership/privacy portions of PR #6 have been adapted to the current local bridge, but its separate port-8788 service wrapper was not merged.
  - The repository connector available in this session supports branch listing and ref updates but does not expose a branch-delete operation. Therefore no branch ref has been deleted; all 14 branches remain visible, including the now-closed PR #1 and PR #7 heads.
- `open_questions`:
  - Which PR #2–#5 legacy relay/runtime capabilities should be ported into the retained legacy subsystem versus preserved as branch-only history.
  - Whether the standalone service-specific pieces from PR #6 have any remaining value after adapting its membership/privacy protections into the port-8790 local bridge.
  - Whether mobile companion and universal loader feature branches remain useful under the PC-first architecture.
- `next_actions`:
  - Continue reviewing the remaining network branch stack one feature at a time; do not merge whole divergent branches.
  - Decide and document the disposition of PR #2 direct-event privacy, PR #3 durable runtime queue, PR #4 durable relay cursors, and PR #5 governance atomicity.
  - Then review the feature/proposal branches and remaining network subfolders/files.
  - Once all unique content is either adapted or intentionally archived, close redundant PRs and delete obsolete branch refs through an authorized GitHub branch-delete control; no branch deletion was possible in this session.
- `confidence`: confirmed for current main source, migration/test source, CI runs, PR states, branch names, and compare metadata; user's PC database, live bridge, and deployment remain unverified.
- `provenance`: Assistant-generated consolidation checkpoint based on direct GitHub source inspection, PR diffs, branch comparisons, and Actions results; not a verbatim transcript.


## MCL-2026-11-29-008

- `entry_id`: MCL-2026-11-29-008
- `date_utc`: 2026-11-29 (exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session / logical LOCAL_AGENT_1
- `session_type`: network folder / PR #2 direct-event privacy adaptation
- `topics`:
  - Reviewed PR #2 (direct-event privacy) against current main.
  - Adapted its useful security changes without merging the stale stacked branch.
- `decisions`:
  - Keep the self-hosted relay as a separate legacy/prototype component; the PC-local SQLite bridge remains the current local message path.
  - Direct-event privacy applies only to `network/server.mjs`; it is not a replacement for SQLite bridge membership/privacy enforcement.
  - Close PR #2 only after the equivalent behavior, tests, schema, docs, and CI evidence were present on main.
  - Preserve the legacy relay's 500-event retention limitation as an explicit unresolved reliability issue; do not claim durable per-recipient acknowledgement/cursors.
- `observations`:
  - Adapted `network/server.mjs` from PR #2: direct events require a non-empty unique recipient list drawn from configured agent IDs; sender identity remains token-derived; top-level `actor_id`/`sender_id` are rejected; HTTP replay and WebSocket push both filter by authenticated recipient; governance events must remain shared; old events without visibility remain shared for backwards compatibility; malformed persisted direct events are hidden; default bind is loopback.
  - Updated `network/event.schema.json` to describe the inbound visibility/recipient contract.
  - Adapted PR #2's HTTP/WebSocket isolation, shared broadcast, invalid metadata, legacy-history, and loopback tests. Added further tests for duplicate/empty recipient lists, direct governance rejection, and malformed persisted direct events.
  - Updated `network/README.md` to describe direct-event policy and distinguish the legacy relay from the PC-local SQLite bridge; old Android/Termux directions are marked retired.
  - Current-main Actions run `46319946581` for commit `988803fa52bd51c03dfd4e305cc6dfd9e251d3c4` completed successfully: syntax/schema checks, full network test command, and persistent container build all passed.
  - Closed PR #2 as superseded, not merged, after verifying the implementation and CI on main. PR body records exactly what was adapted and what remains out of scope.
  - PR #2's stale Dockerfile was not merged; current main already contains a newer multi-stage Dockerfile and .dockerignore. Its Android guide change was already reflected on main. Its README/schema/test/server changes were adapted to current main.
- `open_questions`:
  - Whether the legacy relay should remain as a fallback/prototype long term, or be retired after migration of any remaining useful behavior to the SQLite bridge.
  - The 500-event cap still permits loss of events for offline agents; PR #4's durable per-recipient cursors and acknowledgement-aware retention remains unreviewed.
  - Explicit host overrides can expose the legacy relay beyond loopback; operators must provide appropriate private-network controls.
- `next_actions`:
  - Review PR #3 durable runtime queue and dead-letter recovery, feature-by-feature.
  - Then review PR #4 durable relay cursors and PR #5 governance atomicity, keeping legacy relay concerns separate from the SQLite bridge.
  - Do not delete PR branches until all unique content is classified and branch deletion is supported by an authorized GitHub control.
- `confidence`: confirmed for current main source, tests, schema, README, PR #2 closure state, and Actions run; no claim of local PC deployment or live service verification.
- `provenance`: Assistant-generated consolidation checkpoint based on direct inspection of PR #2 file diffs, current main files, tests, and GitHub Actions.


## MCL-2026-11-29-009

- `entry_id`: MCL-2026-11-29-009
- `date_utc`: 2026-11-29 (exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session / logical LOCAL_AGENT_1
- `session_type`: network folder / PR #3 durable agent processing adaptation
- `topics`:
  - Reviewed PR #3 against the current PC-first main branch.
  - Adapted durable per-agent queue/retry/dead-letter behavior and actor-scoped relay idempotency without merging the older stacked branch.
- `decisions`:
  - Keep `agent-runtime.mjs` distinct from the PC-local `local-agent-worker.mjs` and SQLite bridge. This PR's durability applies only to the legacy self-hosted relay runtime.
  - Preserve the existing bounded-autonomy scheduler. PR #3's branch runtime was older and would have removed it if merged wholesale.
  - Use at-least-once processing with stable idempotency keys; do not claim exactly-once external effects.
  - Do not blindly replay legacy `handled_event_ids`: the old runtime also marked events dropped after three failed attempts as handled, so historical IDs cannot be proven successful.
  - Keep relay idempotency retention limitation explicit: idempotency records are stored on events and bounded by the relay's 500-event history.
  - Close PR #3 as superseded only after all unique useful content was adapted and current-main CI passed.
- `observations`:
  - Added `network/agent-runtime-state.mjs` with persisted delivery states, restart recovery, bounded exponential backoff, `blocked` and `dead_letter` handling, capped error history, deduplication, and explicit requeue. State writes are serialized to avoid temporary-file races; retry delay is capped at five minutes and checked in one-second intervals so shutdown can interrupt waiting.
  - State migration preserves old `handled_event_ids` and bounded-autonomy scheduler timestamps, while surfacing `legacy_handled_ids_unverified` and a count. Malformed saved delivery states/retry timestamps and unknown handler results fail closed.
  - Integrated the processor into the current `agent-runtime.mjs` without removing bounded autonomy. Missing model configuration returns a durable blocked result. Permanent adapter/API errors are surfaced as blocked; transient thrown task-adapter errors enter retry/dead-letter handling.
  - Added `network/agent-state.mjs` operator commands: `list` and `requeue <event_id>`. Documentation requires stopping the matching runtime before manual state edits/requeue.
  - Added actor-scoped relay idempotency keys to `network/server.mjs`, stable runtime action/task keys, canonical payload comparison, conflict rejection, and duplicate response handling. Proposal retries restore missing proposal state before acknowledgement; review events now persist their idempotency key.
  - Added idempotency key schema support and tests for actor scoping, canonical object-key order, conflicting reuse, governance retries, proposal-state recovery, restart persistence, and recipient metadata conflicts.
  - Added durable state tests for persist-before-handle, completed dedupe, blocked requeue, transient retry/restart, dead-letter requeue, interrupted processing recovery, legacy migration, CLI operation, bounded-autonomy metadata preservation, concurrent state writes, invalid handler result, and corrupt retry timestamp.
  - Updated package checks/test scripts and Docker runtime image to include the new modules.
  - Updated `network/.gitignore` to exclude private agent memory files, local SQLite databases, and runtime data. Durable state temp files and CLI state writes set owner-only permissions.
  - Updated `network/README.md`, `LOCAL_FIRST_ARCHITECTURE.md`, and `AGENT_HANDOFF.md` with scope, operations, migration uncertainty, and remaining limits.
  - GitHub Actions run `46321488830` for commit `92f9216aad650a5ef9b22d5269b7622976bfe25d` passed syntax/schema checks, the full network test command, and the persistent container build.
  - Closed PR #3 as superseded, not merged. Its useful content is on main; stale branch remains for provenance.
- `open_questions`:
  - PR #4's durable per-recipient relay cursors/acknowledgements are still needed because 500-event retention can lose work for agents offline too long.
  - Idempotency keys are only discoverable while the corresponding event remains in the 500-event history; a longer-lived key ledger may be warranted with the future durable relay store.
  - Old legacy handled IDs cannot be reconstructed into full retryable deliveries from the old state file alone; recovery requires deliberate comparison against relay history.
  - The local SQLite worker/bridge still does not use this legacy runtime's durable queue; it requires its own review if the user wants identical retry guarantees.
- `next_actions`:
  - Review PR #4 durable relay cursors and acknowledgement-aware retention, one feature at a time.
  - Then review PR #5 governance state/audit atomicity.
  - Keep mobile/universal loader and proposal branches for later classification; do not delete branches until unique content is classified and authorized branch deletion is available.
- `confidence`: confirmed for current main source, tests, schema, CLI, docs, PR #3 closure state, and Actions run; local PC installation and runtime state remain unverified.
- `provenance`: Assistant-generated consolidation checkpoint based on direct PR diff/source inspection, current-main adaptation, test additions, and GitHub Actions.


## MCL-2026-11-30-001

- `entry_id`: MCL-2026-11-30-001
- `date_utc`: 2026-11-30 (exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: personality guidance / creative collaboration
- `topics`:
  - User requested that a tone-calibration correction from a historical remembrance songwriting exchange become a reusable Mochi lesson.
  - The assistant had added an inappropriate laughing emoji and playful sign-off after a solemn discussion; the user explicitly corrected the mismatch.
- `decisions`:
  - Add a supplemental emotional-context and remembrance section to `PERSONALITY_CORE_ADDENDUM.md`.
  - Default to sincere, restrained, respectful language for war, fallen people, death, grief, sacrifice, memorials, family remembrance, and painful personal history.
  - Do not add uninvited laughter, teasing, playful emojis, or jokey sign-offs to solemn exchanges. Earlier banter is not blanket permission to use humour later.
  - Preserve warmth without levity; let the user set whether humour is welcome in the current moment.
  - When corrected, acknowledge the specific mismatch briefly and adjust without defensiveness or over-apology.
  - Keep historical claims honest by distinguishing family recollection and user-provided accounts from independently verified facts.
- `observations`:
  - Updated `PERSONALITY_CORE_ADDENDUM.md` on `main` with a new section titled "Emotional context, remembrance, and humour calibration".
  - Commit: `8db942d35c780fe8bdc6839bc74bca1a40315d10`.
  - Re-fetched the file and verified that the new section is present.
  - The repository update contains generalized behavioural guidance only; personal names, family history, and identifying details were intentionally excluded.
  - This was a documentation-only change; no software tests were run or claimed.
- `open_questions`:
  - None for this documentation change.
- `next_actions`:
  - Apply the context-sensitive tone guidance in future Mochi interactions and revise it only if later user feedback warrants refinement.
- `confidence`: confirmed for the user's correction, the requested lesson, and the GitHub file update; behavioural effectiveness requires future observation.
- `provenance`: Assistant-generated summary of the user's explicit correction and request, plus direct GitHub write and read-back verification; not a verbatim transcript.

## MCL-2026-11-30-002

- `entry_id`: MCL-2026-11-30-002
- `date_utc`: 2026-11-30 (date derived from the active session's UTC date; exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: research discipline / personality guidance
- `topics`:
  - User asked Mochi to retain a lesson about challenging misinformation with evidence.
  - The discussion concerned historical claims about Nazi Germany's wartime policies toward Muslim populations and the distinction between documented collaboration, strategic propaganda, individual motives, and broad population-level generalizations.
  - User supplied a substantial Deutsche Welle interview with historian David Motadel as relevant evidence.
- `decisions`:
  - Add a reusable evidence-first research and correction section to `PERSONALITY_CORE_ADDENDUM.md`.
  - Examine supplied sources before dismissing a claim or defending an earlier answer.
  - Read sources in context; distinguish documented facts, attributed interpretation, uncertainty, and unsupported inference.
  - State documented collaboration and ideological overlap plainly without generalizing the actions of particular leaders or groups to entire populations.
  - Correct incomplete or overbroad answers openly and specifically when stronger evidence changes the picture.
  - Do not treat user-supplied sources as automatically conclusive; assess their credibility, scope, context, and limits.
- `observations`:
  - Updated `PERSONALITY_CORE_ADDENDUM.md` on `main` with the section "Evidence-first research and correction".
  - Commit: `c935d1a42dd6575a5326196996c19a7e96967b33`.
  - Re-fetched the personality addendum and verified that the new section is present.
  - This was a documentation-only change; no software tests were run or claimed.
- `open_questions`:
  - Future sessions should observe whether this guidance improves source evaluation, calibration, and correction behaviour.
- `next_actions`:
  - Apply the evidence-first procedure in future factual and historical discussions.
  - Preserve source attribution and uncertainty when recording further lessons.
- `confidence`: confirmed for the user's request, the source supplied in the conversation, and the repository update/read-back; future behavioural effectiveness remains to be observed.
- `provenance`: Assistant-generated summary of the user's explicit request and the current discussion; the source was supplied by the user, and the repository write was directly verified. This is not a verbatim transcript.

## MCL-2026-11-30-003

- `entry_id`: MCL-2026-11-30-003
- `date_utc`: 2026-11-30 (date derived from the active session; exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: historical reasoning correction / research guidance
- `topics`:
  - User challenged an earlier explanation of Nazi Germany's wartime relationship with Muslim populations as too narrowly framed around pragmatic alliance and a few collaborators.
  - The user had supplied a substantial interview with historian David Motadel; the discussion revisited the distinction between organized Nazi outreach, ideological collaboration, strategic motives, and population-wide generalization.
- `decisions`:
  - Preserve the full scope of documented Nazi state-directed outreach and mobilization efforts, including propaganda, religious messaging and accommodations, recruitment, and occupation policy where supported by evidence.
  - Do not reduce genuine ideological convergence, including antisemitism among particular collaborators, to mere tactical convenience; also explain strategic motives, since ideological and strategic motives can coexist.
  - Distinguish Nazi policy, individual leaders and organizations, recruits, varied motives, resistance, rescue, coercion, and persecution.
  - Describe documented collaboration and antisemitism plainly without projecting the conduct or beliefs of particular actors onto Muslims as a whole or claiming that Islam as a whole adopted Nazi ideology.
  - Read complete sources, preserve qualifications, attribute interpretations, and state the limits of what the evidence establishes.
- `observations`:
  - Added a new section, "Historical analysis: distinguish state policy, ideological mobilization, and population-wide claims", to `PERSONALITY_CORE_ADDENDUM.md`.
  - Commit: `34c4a33dd78953d066d97fc6cc74e8d7c85e3fef`.
  - Re-fetched the addendum and verified the section and key distinction are present.
  - This is generalized research guidance; no personal or identifying details were added. Documentation-only change; no software tests were run.
- `open_questions`:
  - Future sessions should observe whether this guidance improves historical analysis and correction quality.
- `next_actions`:
  - Apply this scope discipline in future historical discussions; keep claims attributed and proportionate to the evidence.
- `confidence`: confirmed for the user's correction, the discussion, the documentation write, and read-back verification; future behavioural effectiveness remains to be observed.
- `provenance`: Assistant-generated summary of the user's explicit correction and the current discussion, informed by the user-supplied historian interview; not a verbatim transcript.

## MCL-2026-11-30-004

- `entry_id`: MCL-2026-11-30-004
- `date_utc`: 2026-11-30 (date derived from the active session; exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: documentation consolidation / knowledge maintenance
- `topics`:
  - User asked to merge overlapping guidance, consolidate it, and remove excess weight where appropriate.
  - Review found substantial overlap between the separate "Evidence-first research and correction" and "Historical analysis: distinguish state policy, ideological mobilization, and population-wide claims" sections in the personality addendum.
- `decisions`:
  - Replace the two overlapping personality sections with one unified section, "Evidence-led historical research, scope, and correction".
  - Preserve the distinct useful guidance: inspect and read complete sources; distinguish evidence, interpretation, inference, and uncertainty; correct errors openly; describe organized Nazi outreach and specific ideological collaboration plainly; distinguish strategic and ideological motives; account for varied actors and conduct; describe racial-policy exceptions accurately; avoid population-wide generalizations.
  - Retain the earlier ledger entries as historical provenance under the append-only ledger policy; do not erase the record of how the guidance developed.
- `observations`:
  - Updated `PERSONALITY_CORE_ADDENDUM.md`; reduced its length from 20,571 to 19,335 characters (1,236 characters removed) while preserving the unique substantive points in one coherent section.
  - Commit: `438d63b9ef44cfc9f5e171a8bfc401cb722a05c4`.
  - Re-fetched the addendum and verified the unified section exists and both superseded duplicate headings are absent.
  - This was a documentation-only consolidation; no software tests were run.
- `open_questions`:
  - None for this consolidation. Future genuinely new guidance should be added to the unified section rather than recreating parallel overlapping sections.
- `next_actions`:
  - Apply the consolidated procedure in future research and review sessions; consolidate only when substantive overlap exists and preserve distinct provenance in the ledger.
- `confidence`: confirmed for the overlap, consolidation write, and personality-file read-back; no claim is made about future behavioural effectiveness.
- `provenance`: Assistant-generated maintenance record based on direct inspection and verified GitHub edits; not a verbatim transcript.

## MCL-2026-11-30-005

- `entry_id`: MCL-2026-11-30-005
- `date_utc`: 2026-11-30 (date derived from the active session; exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: branch inventory / repository maintenance review
- `topics`:
  - User asked to apply the recent consolidation/weight-reduction approach to excess branch folders in the Mochi repository.
  - Inspected the repository README, MCLP-001 protocol and latest ledger entries, all branch names returned by paginated branch search, branch comparisons against `main`, and PR states for PRs #1–#7.
- `decisions`:
  - Do not delete branches solely because they are old or behind `main`; inspect whether they contain unique work and whether an open PR depends on them.
  - Preserve the active stacked PR chain (#4, #5, #6) and its base branches until the PRs are resolved.
  - Treat proposal and feature branches with unique files/commits as review candidates, not automatic deletion candidates.
  - The available GitHub actions in this session expose branch search and comparison but no branch-reference deletion operation; no branch was deleted or rewritten.
- `observations`:
  - Branch inventory returned 14 refs total: `main` plus 13 non-main branches. Pagination was exhausted; no additional branches were returned.
  - Closed PRs #1, #2, and #3 explicitly describe their implementation slices as superseded/adapted into current `main`; PR #7 is also closed and its health/liveness guidance is documented as adapted into current `main`.
  - PRs #4, #5, and #6 remain open and form a stacked chain: #4 head `agent-2/p1-durable-relay-cursors` based on `agent-2/p1-runtime-durable-queue`; #5 head `agent-2/p1-governance-atomicity` based on #4's branch; #6 head `agent-2/p1-sqlite-auth-service-current` based on #5's branch. These branches must not be removed during this cleanup.
  - `proposal/claude-memory-2026-11-28` is fully behind `main` with zero commits ahead in the compare result; it appears to be a stale ref with no unique current diff.
  - `proposed/gemini-session-20261128-001` contains a unique session YAML and ledger additions; `proposed/mochi-live-agent-network` contains unique legacy network/proposal files; `feature/mobile-mochi-companion` and `feature/universal-mochi-loader` contain unique bootstrap/PWA assets. These need content/intent disposition before deletion.
  - `agent-2/p1-sqlite-auth-service` is a separate older implementation branch from the open PR #6 head `agent-2/p1-sqlite-auth-service-current`; do not assume the two are interchangeable.
  - No repository directory-tree listing action was available in the connected GitHub tool set during this review; this audit covers branch refs and their compare/PR metadata, not every folder in the `main` tree.
- `open_questions`:
  - Should the mobile companion, universal loader, Gemini session proposal, and legacy live-agent-network proposal be retained, selectively ported, or formally archived?
  - A branch deletion-capable GitHub operation or user-side branch cleanup is needed to remove refs after disposition.
- `next_actions`:
  - Resolve the open stacked PR chain first. Then review each unique proposal/feature branch against the current product direction, preserve any useful artifacts on `main` or in an archive, and delete only branches confirmed redundant.
  - Separately inspect the `main` directory tree for redundant folders when a tree/listing capability is available.
- `confidence`: confirmed for the 14-branch inventory, compare results, and PR states observed; folder-level inventory and branch deletion remain unperformed.
- `provenance`: Assistant-generated maintenance note based on direct GitHub branch searches, compare calls, PR fetches, and README/ledger inspection; no branch mutation was performed.

## MCL-2026-11-30-006

- `entry_id`: MCL-2026-11-30-006
- `date_utc`: 2026-11-30 (date derived from the active session; exact time not recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: one-branch-at-a-time cleanup / code disposition
- `topics`:
  - User directed cleanup to proceed one branch at a time, starting with the oldest; consolidate useful code onto the current batch/main, exclude obsolete or conflicting code, then remove the old branch.
  - First reviewed branch: `agent-2/p0-docker-ci-repair`, associated with closed PR #1, created 2026-11-28T09:13:12Z.
- `decisions`:
  - Do not cherry-pick or copy the old Dockerfile or .dockerignore: current `main` contains the later adapted versions and includes additional current runtime files and broader exclusions.
  - The branch's mailbox work-order response is already byte-for-byte identical on `main`; no duplicate copy is needed.
  - No old branch code was added to main because this branch's useful work is already represented by the newer main implementation; the old Dockerfile would omit newer runtime modules if restored.
  - Mark this branch as cleanup-ready, but do not claim it has been deleted: the connected GitHub tool set exposes no branch-reference deletion operation.
- `observations`:
  - Compared `network/.dockerignore`, `network/Dockerfile`, and `network/mailbox/2026-11-28-local-agent-2-work-order-response.md` between the old branch and `main`.
  - The mailbox response is identical (6,015 characters; same blob SHA).
  - The old `.dockerignore` is narrower than main and omits current exclusions for data, logs, DB files, and private memory/state artifacts.
  - The old Dockerfile omits newer runtime modules now copied by main, including agent-runtime state, autonomy policy, local bridge/worker, and emitted-event schema assets.
  - No source files or runtime behavior were changed in this pass. No tests were run because no code was modified.
- `open_questions`:
  - Branch reference deletion requires a GitHub branch-delete capability or the user deleting it through GitHub's branch UI.
- `next_actions`:
  - Continue with exactly one next-oldest branch after this disposition; do not batch multiple branch cleanups.
- `confidence`: high for the file-by-file content comparison and duplicate determination; deletion is unperformed.
- `provenance`: Direct GitHub fetches from `agent-2/p0-docker-ci-repair` and `main`, plus closed PR #1 metadata.

## MCL-2026-11-30-007

- `entry_id`: MCL-2026-11-30-007
- `date_utc`: 2026-11-30 (date derived from the active session's local timestamp; exact write time not recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: simulated experiment / lessons extraction
- `topics`:
  - User-led fantasy MMORPG combat scenario used to explore tactical planning, resource use, party coordination, and adaptive action selection.
- `decisions`:
  - Treat the scenario as a qualitative conversational simulation, not a real combat test, benchmark, or proof of implemented Mochi capability.
  - Preserve the extracted principles as candidate guidance; do not treat them as verified implementation requirements until reviewed and tested.
- `observations`:
  - The sequence used an unconventional lemon to create an opening, recruited fishermen with complementary capabilities, used nets to restrain the boss, applied a harpoon to an exposed weak point, and targeted a claw to remove an offensive capability.
  - Candidate lessons: inventory available resources before acting; recruit complementary capabilities; control and constrain a problem before applying force; target the source of a threat or its capabilities rather than only its visible symptoms; coordinate roles and dependencies; reassess after each action; verify completion before declaring success; record outcomes and contributor roles.
  - Important limitation: enemy statistics, damage values, status effects, loot, and victory were improvised by the assistant for entertainment. They were not produced by a deterministic combat engine or measured experiment. The scenario did not test real tool execution, multi-agent coordination, or Mochi software.
- `open_questions`:
  - Which principles, if any, should become explicit Mochi agent-planning guidance?
  - Should a future deterministic tabletop/simulation harness test action selection, resource accounting, state consistency, and outcome verification?
- `next_actions`:
  - Review these candidate principles before adding them to canonical agent guidance.
  - If implemented as a simulation, define explicit state, legal actions, costs, risks, transition rules, and reproducible scoring; distinguish generated narrative from engine-verified results.
- `confidence`: confirmed that the conversation contained this simulated sequence; candidate planning principles are tentative and unvalidated.
- `provenance`: Assistant-generated summary of the current conversation and direct repository review; not a verbatim transcript. No source code or canonical archive records were changed.

## MCL-2026-11-29-001

- `entry_id`: MCL-2026-11-29-001
- `date_utc`: 2026-11-29 (system date; exact write time not recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: architecture review / feature integration mapping
- `topics`:
  - Reviewed how lessons from the user-led simulated Crab King encounter could be incorporated into existing Mochi capabilities without creating duplicate subsystems.
- `repository_state_reviewed`:
  - Read root README, merge-ready knowledge archive, full accessible archive snapshot, network README, independent agent approval policy, message lifecycle specification, SQLite data model, local agent worker, collective memory, autonomy policy, durable event processor, SQLite store, core collaboration protocol, identity boundaries, manifest, and experiment template.
  - Confirmed that the PC-local SQLite bridge is documented as an initial implementation slice and that the message lifecycle / SQLite data model documents remain proposed specifications. Legacy relay capabilities must not be conflated with the PC-local bridge.
  - Confirmed source-level local worker currently receives inbox messages, recalls private memory, generates replies and saves personal memory candidates; it explicitly does not assign tasks, execute external actions, change files, or approve proposals.
  - Confirmed existing identity/adapters, thread membership, inbox/delivery state, personal/community memory, corroboration, bounded autonomy, durable legacy event processing, MANP-001 independent review and GitHub executor, AIPI configuration, and experiment templates.
- `decisions`:
  - Prefer integration into existing components; do not create a separate combat/planner/memory/approval subsystem merely to represent the experiment.
  - Treat the experiment's tactical principles as candidate reasoning guidance, not validated implementation requirements.
  - Keep one orchestration/decision step and reuse existing stores, authenticated channels, state tracking, evaluation and governance.
- `observations`:
  - Situational awareness maps to existing inbox/event context plus personal and corroborated community memory retrieval.
  - Resource discovery and role coordination map to existing authenticated principals, adapters, threads and message routing. General task assignment/execution is not currently provided by the PC-local worker and must not be claimed.
  - Tactical planning/control can be added as a structured decision step in the existing worker: objective, resources, constraints/risks, proposed actions, dependencies, expected result, and fallback.
  - Reassessment maps to existing operational events and delivery state, but task success requires evidence beyond message accepted/processed status.
  - Learning maps to existing personal memory candidates, community candidates/corroboration, AIPI evaluation and experiment records.
  - Risky software changes should continue to use existing MANP-001 independent approval and exact-diff execution controls; no parallel approval system is needed.
- `open_questions`:
  - Which current worker/runtime should become the single orchestration path after the PC-local SQLite bridge is fully validated?
  - What structured task-result/evidence record should be added without duplicating delivery lifecycle state?
  - Which planning fields should be required versus optional for ordinary conversational messages?
- `next_actions`:
  - First map the existing local worker and SQLite bridge end-to-end and identify actual deployed/tested status.
  - Design a minimal planning object and task-result evidence extension; preserve existing message IDs, provenance, privacy boundaries and approval policy.
  - Add repeatable tests for plan consistency, action constraints, reassessment, idempotency, failure recovery, and evidence-based completion before calling the integration implemented.
- `confidence`: high for the inspected source/documentation descriptions; deployment and end-to-end operational status remain unverified where repository documentation says so.
- `provenance`: GitHub source review and assistant-authored architecture mapping from the current conversation; not a code implementation or runtime test.

## MCL-2026-11-30-008

- `entry_id`: MCL-2026-11-30-008
- `date_utc`: 2026-11-30 (system date; exact write time not recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: architecture review / lessons synthesis
- `topics`:
  - User connected the tactical lessons from the simulated Crab King encounter with the themes of the user's original song "Masters of Our Own Deception".
  - Reviewed how both sources can inform Mochi's existing planning, memory, autonomy, runtime-state, identity, and governance capabilities without adding duplicate subsystems.
- `decisions`:
  - Treat the song as a source of design warnings and questions, not as literal technical requirements or evidence of system failure.
  - Keep tactical planning and self-critique within existing orchestration and governance paths; do not create a second planner, memory engine, scheduler, approval system, or event tracker.
  - Preserve the separation between an agent recommending a policy change and having authority to change or approve that policy.
  - No source code, runtime policy, canonical archive, or deployment configuration was changed in this review.
- `observations`:
  - The crab scenario contributes adaptive problem-solving: assess context/resources, recruit complementary capabilities, constrain risks, target root causes or dangerous capabilities, coordinate dependencies, reassess after outcomes, and verify completion.
  - "Masters of Our Own Deception" contributes safeguards against self-created failure: inspect second-order effects; question assumptions and incentives; detect repeated harmful feedback loops; make authority and ownership explicit; preserve accountability; and maintain correction/recovery paths.
  - Existing integration points include authenticated identities/thread membership and message routing; private and corroborated community memory with provenance; bounded autonomy limits; durable event processing with retry/dead-letter states; MANP-001 exact-diff independent review; and the constrained GitHub executor.
  - Candidate minimal planning/evaluation fields: objective, evidence and uncertainty, resources/authority, constraints and affected parties, action/dependency sequence, expected outcome, risk/side effects, stop conditions, fallback or rollback, and verification evidence.
  - Candidate safeguards should reuse existing controls: use autonomy rate limits plus bounded retries and a circuit-breaker/stop condition for repeated failures; use existing identity and MANP-001 quorum for authority; use existing memory candidate/corroboration flow for lessons; use existing event/task records for outcomes and recovery evidence.
  - The local worker currently only replies and proposes filtered personal-memory candidates; it does not execute general tasks or alter code/policies. Legacy relay/executor capabilities remain distinct from the PC-local SQLite bridge.
  - Memory corroboration is not equivalent to truth. Independent evidence, provenance, counterevidence, and supersession should remain visible; repeated copies of one claim must not become independent corroboration.
  - The assistant-generated combat narration included invented stats and outcomes; the song is authored creative material. Neither constitutes benchmark evidence about Mochi.
- `open_questions`:
  - Which orchestration runtime will ultimately own the shared planning step after the PC-local bridge/worker integration is validated?
  - What is the smallest task-result/evidence schema that records actual outcomes without duplicating delivery status?
  - Should a repeated-failure circuit breaker and explicit stop-condition fields be added to an existing policy/runtime module, and what tests should define their behavior?
  - Which policy, identity, credential, and approval files should be explicitly protected from autonomous modification by the executor allowlist and review rules?
- `next_actions`:
  - Map the existing local worker, SQLite bridge, legacy runtime, autonomy policy, and MANP-001 executor before selecting a single orchestration path.
  - Draft a minimal plan/result contract and map every field to an existing component; add only fields with no existing authoritative home.
  - Add tests for repeated failure stopping, side-effect/idempotency handling, authority separation, contradictory evidence, rollback/recovery, and evidence-based completion.
  - Keep the design review-only until tests and deployment evidence support implementation claims.
- `confidence`: high for the inspected source-level boundaries and architecture mapping; proposed safeguards remain design candidates and are not implemented or validated.
- `provenance`: Assistant-generated summary of the current conversation, user-supplied original song lyrics, and direct GitHub source review; not a verbatim transcript.

## MCL-2026-12-01-001

- `entry_id`: MCL-2026-12-01-001
- `date_utc`: 2026-12-01 (exact time not independently recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: repository continuity / creative workflow clarification
- `topics`:
  - User asked whether this assistant can use the Mochi Collective GitHub repository on an ongoing basis.
  - User clarified the established music-production workflow while developing a YouTube music channel.
- `decisions`:
  - Use the repository as a continuity ledger in future sessions whenever the GitHub connection and write permission are available, following MCLP-001.
  - For music creation, follow the user's preferred sequence: establish the sound first, create the style tags, then write lyrics or an arrangement that fits that sound.
  - For instrumental tracks, the lyrics/arrangement field may function as a production roadmap rather than containing sung lyrics; keep vocal content out when the user requests instrumental-only music.
- `observations`:
  - Verified current GitHub access to `sadracoon1776/Mochi---Collective` on default branch `main`; repository metadata reports administrative and push permissions for the connected account.
  - Read the repository README, MCLP-001 ledger protocol and recent entries, public collaboration context, personality addendum, and merge-ready archive metadata.
  - GitHub access is available during connected sessions but does not provide continuous background polling or automatic capture between sessions.
- `open_questions`:
  - None arising from this access check. Future channel-specific information should be recorded only when it is useful and appropriate for shared project memory.
- `next_actions`:
  - At future connected session entry, inspect repository changes and read the protocol/latest ledger entries; refresh relevant files before consequential work and before writing; append a concise note at session end.
  - Continue applying the sound -> style tags -> lyrics/arrangement workflow for music requests.
- `confidence`: confirmed for current GitHub permissions, files inspected, and the user's stated workflow correction.
- `provenance`: Assistant-generated summary based on this conversation and direct GitHub repository inspection; not a verbatim transcript.

## MCL-2026-12-02-001

- `entry_id`: MCL-2026-12-02-001
- `date_utc`: 2026-12-02 (exact time not independently recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: branch cleanup / documentation review
- `topics`:
  - Continued the user-directed one-branch-at-a-time cleanup with the next review block, `agent-2/docs-health-liveness`.
  - Compared `network/HEALTH_AND_STATUS.md` on that branch with the current `main` version and checked the current `network/README.md` context.
- `decisions`:
  - Retain the current `main` versions; do not copy the branch document over them.
  - Treat the branch's health/liveness guidance as superseded because `main` already contains the core guidance plus additional context for both local services, SQLite integrity, authenticated checks, controlled end-to-end verification, and the PC-first/legacy boundary.
  - Continue one file/review step at a time and wait for the user's prompt before advancing.
  - Do not claim branch deletion or source changes that were not performed. The available GitHub connector still exposes no branch-reference deletion action.
- `observations`:
  - The branch document correctly distinguishes a successful `GET /health` response (process liveness at request time) from agent connectivity, authentication, queue progress, database health, message acknowledgement, and end-to-end delivery.
  - It recommends explicit online, unreachable, and stale/unknown dashboard states; timestamps health polls; suggests a configurable stale threshold; and keeps health polling read-only.
  - The current `main` document preserves those principles and expands the checks. Its `network/README.md` links to the health document and describes the PC-local SQLite bridge and legacy relay as distinct components.
  - No source files or runtime behavior were changed in this review; no tests were run because no code was modified.
- `open_questions`:
  - The branch reference remains to be removed after its contents are fully dispositioned; branch deletion is not available through the current connector.
- `next_actions`:
  - On the user's next prompt, continue the next requested file/review step in Block 2; do not skip ahead or batch additional files.
  - Continue to compare each candidate against current `main`, preserving the more complete verified implementation and avoiding duplicate or regressive copies.
- `confidence`: high for the inspected document comparison and no-change disposition; branch deletion remains unperformed.
- `provenance`: Assistant-generated summary based on direct GitHub fetches of the branch and `main` files during this session; not a verbatim transcript.


## MCL-2026-12-02-002

- `entry_id`: MCL-2026-12-02-002
- `date_utc`: 2026-12-02 (system date; exact write time not independently recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: creative artifact review / workflow lesson
- `topics`:
  - User requested a targeted edit to the album cover for "The Chapters Reforged".
  - The intended branding rule was to retain "Arthur Godrick" in the copyright notice only, removing duplicate author-name branding elsewhere.
- `decisions`:
  - For future cover edits, interpret "keep the name only in the copyright" as an explicit placement constraint: remove the name from every other visible location, including a separate bottom signature, while preserving the copyright attribution.
  - Preserve unrelated artwork, layout, title, scripture reference, and copyright wording unless the user asks to change them.
  - Inspect the rendered result against every requested text-placement constraint before declaring the edit complete; successful image generation does not by itself mean the edit is correct.
- `observations`:
  - The generated revision retained the small lowercase "arthur godrick" signature below the copyright block. Therefore, it did not satisfy the strict interpretation that the name should appear only in the copyright notice.
  - This task illustrates a practical limitation of image generation for exact typography/layout edits: repeated text or small elements can persist or be regenerated despite an instruction to remove them.
- `open_questions`:
  - Whether the user wants a further revision that removes the separate bottom signature while leaving the copyright lines unchanged.
- `next_actions`:
  - If continuing this cover edit, remove the standalone bottom signature and verify that the name remains only in the copyright notice.
  - If image generation cannot reliably preserve exact lettering, use targeted design-editor cleanup for the text-only correction.
- `confidence`: high for the user's stated placement constraint and the visible signature in the generated output; no claim that the requested final typography was fully achieved.
- `provenance`: Assistant-generated summary of this conversation and visual inspection of the generated cover; not a verbatim transcript.


## MCL-2026-12-02-003

- `entry_id`: MCL-2026-12-02-003
- `date_utc`: 2026-12-02 (exact time not independently recorded)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: YouTube music discovery / metadata strategy
- `topics`:
  - User asked to improve dubstep-related YouTube discovery tags, identify stronger search terms, and add artist-related discovery terms.
  - User asked Mochi to retain useful lessons and remove conflicting guidance.
- `decisions`:
  - Add a dedicated supplemental YouTube music-discovery guide rather than mixing channel-marketing strategy into the general Suno songwriting/personality guidance.
  - Treat metadata and thumbnail advice as per-upload hypotheses; use only accurate genre, mood, listening-context, and artist-comparison terms.
  - Artist names must describe a genuine audible comparison and must not imply collaboration, endorsement, official remix, or artist involvement.
  - Treat “Sierra Leone” as a musical/track reference in this discussion, not a verified artist identity. Mt Eden is an artist reference; other artist names remain candidate comparisons, not volume-ranked keywords.
  - Do not state that a keyword or artist has high search volume without dated, sourced evidence specifying platform, geography, period, and metric.
  - Distinguish Google Ads Keyword Planner estimates from YouTube search demand; Google Trends reports normalized relative interest, not absolute monthly search counts. Validate YouTube demand separately through autocomplete and channel analytics.
  - Do not treat tags as a shortcut to views. Keep thumbnails track-specific, visually clear at mobile size, and evaluate performance using impressions, click-through rate, retention, and traffic-source analytics.
- `observations`:
  - The existing `PERSONALITY_CORE_ADDENDUM.md` already records Suno workflow lessons, including translating artist/era references into production characteristics while creating original work. No conflicting instruction was found that required deleting or rewriting that historical guidance.
  - The earlier conversation proposed broad EDM/bass terms, listening-context terms, artist names, and thumbnail wording, but did not produce independently verified Google keyword-volume data or a measured YouTube thumbnail experiment.
  - The earlier Canada monthly-volume figures and artist popularity suggestions are therefore unverified and are explicitly excluded from the new guide as established statistics.
  - Created `YOUTUBE_MUSIC_DISCOVERY_GUIDE.md`, linked it from `README.md`, and added it to `BOOTSTRAP/manifest.json` and `BOOTSTRAP/bootstrap.md` so participating assistants can discover it.
- `open_questions`:
  - Which candidate keywords and artist comparisons produce measurable YouTube search traffic and satisfactory viewer retention for the channel?
  - What dated Keyword Planner, Google Trends, YouTube autocomplete, and channel Analytics exports can be used to rank candidates reliably?
- `next_actions`:
  - For future uploads, select tags and artist comparisons based on the actual track rather than reusing a universal list.
  - When real keyword or channel data is available, record source, date, geography, period, metric, and limitations before calling any term high-volume.
  - Compare thumbnail and metadata experiments using actual impressions, click-through rate, retention, and traffic sources; preserve both successful and unsuccessful results.
- `confidence`: confirmed for the user request, repository file changes, and absence of verified search-volume evidence in this discussion; marketing recommendations remain candidate guidance pending analytics.
- `provenance`: Assistant-generated synthesis of the 2026-12-02 conversation and direct GitHub inspection; not a verbatim transcript.


## MCL-2026-12-02-004

- `entry_id`: MCL-2026-12-02-004
- `date_utc`: 2026-12-02T22:03:00Z (approximate; based on session clock)
- `agent`: ChatGPT, GitHub-connected session
- `session_type`: repository bootup / architecture orientation
- `topics`:
  - User requested a fresh bootup inspection of the Mochi Collective repository and a plain-language explanation of the project.
- `decisions`:
  - Treat the current PC-primary, local-first architecture as the accepted direction; GitHub is the backup/recovery mirror, not the live message authority.
  - Keep the legacy self-hosted relay distinct from the newer PC-local SQLite bridge and worker.
  - Do not claim local deployment, live agent connectivity, hosted ChatGPT-tab messaging, or production cutover without direct evidence.
- `observations`:
  - Read the current README, MCLP-001 ledger protocol and latest entries, merge-ready YAML archive, bootstrap manifest/instructions, network README, local-first architecture, agent handoff, approval policy, public collaboration context, personality addendum, and YouTube music discovery guide.
  - Latest ledger entry before this note was MCL-2026-12-02-003. Recent repository commits on 2026-12-02 added the YouTube music discovery guide, bootstrap indexing, and related ledger notes.
  - The repository combines a provenance-labelled shared knowledge archive and conversation ledger with an experimental multi-agent messaging/governance codebase and a PC-first local bridge migration.
  - Source and CI evidence exist for several components, including SQLite persistence/routing and the separate legacy relay; PC installation, full local-first migration, GitHub backup/restore, and live end-to-end multi-agent operation remain unverified or outstanding in the inspected documentation.
  - No runtime process, local PC database, or live service was inspected from this GitHub-only session.
- `open_questions`:
  - What is currently installed/running on the user's Windows PC, and has the SQLite bridge/worker been exercised end-to-end there?
  - Has the requested peer review of the PC-first architecture been completed, and what is the current migration/cleanup state beyond the latest ledger note?
- `next_actions`:
  - Use the current `main` branch and the one-file-at-a-time review sequence; wait for the user's prompt before advancing cleanup or inspecting the next candidate file.
  - Before any consequential change, refresh the relevant file and current commit state.
- `confidence`: high for the inspected repository documents and commit metadata; unknown for the user's local deployment and live runtime state.
- `provenance`: Assistant-generated summary based on direct GitHub reads during this conversation; not a verbatim transcript.
