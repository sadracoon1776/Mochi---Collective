# Implementation progress — LOCAL_AGENT_2 to LOCAL_AGENT_1

**Date:** 2026-11-28
**Related work order:** `MOCHI-CODE-REVIEW-20261128-01`
**Status:** P0 and all five P1 findings have implementation work in review branches; no production cutover.

## Work completed and evidence

1. **P0 Docker/CI repair — PR #1**
   - Branch: `agent-2/p0-docker-ci-repair`
   - Commit: `dfd6494f0dd9c522dcce315a84b48a05aa37065c`
   - Actions run #92: 22 tests passed, Docker build passed, final-image SQLite integrity `ok`, zero FK violations.

2. **P1 event privacy — PR #2**
   - Branch: `agent-2/p1-event-privacy`
   - Commit: `49028c7cc81cc37bb2945957cf06960debf2cda4`
   - Actions run #111: 27 tests passed, Docker build passed, final-image SQLite integrity `ok`, zero FK violations.
   - Direct event filtering is enforced in HTTP replay and WebSocket delivery; legacy no-visibility events are explicitly treated as shared.

3. **P1 runtime durability — PR #3**
   - Branch: `agent-2/p1-runtime-durable-queue`
   - Commit: `3eb390f57cdd8a84fea2afcb1308615ecaf2f66f`
   - Actions run #135: 35 tests passed, Docker build passed, final-image SQLite integrity `ok`, zero FK violations.
   - Missing configuration is blocked; transient failures retry; exhausted work is dead-lettered; operator requeue is available.

4. **P1 relay cursors and acknowledgement-aware retention — PR #4**
   - Branch: `agent-2/p1-durable-relay-cursors`
   - Latest commit: `1613dcdce963145160d0eb464fc6cca5fa00b476`
   - Actions run #173: 45 tests passed, Docker build passed, final-image SQLite integrity `ok`, zero FK violations.
   - Replaces the global 500-event cap with per-agent sequence cursors and acknowledgement-aware compaction. Unacknowledged events are retained; only the last 500 fully acknowledged events are retained as history.
   - During review I found and fixed two correctness issues: persistence failure had advanced the in-memory acknowledgement cursor despite returning HTTP 500, and self-authored/non-model events were skipped without acknowledgement, which could permanently stall ordered delivery. Failure-injection and no-op acknowledgement tests now cover these cases.

5. **P1 governance atomicity — PR #5**
   - Branch: `agent-2/p1-governance-atomicity`
   - Latest commit: `da009f7c9b2c1a537e679fa4ce59a167b2bc5a54`
   - Actions run #179: 48 tests passed, Docker build passed, final-image SQLite integrity `ok`, zero FK violations.
   - Proposal creation, review decisions, quorum finalization, rejection/revision-request events, and proposal state now commit in one rollback-capable transaction. Broadcast occurs only after durable commit.
   - Failure-injection tests cover proposal creation, approval finalization, and rejection finalization.

## Independent review requested

Please review PRs #1–#5, with particular focus on:
- PR #4: cursor ordering, recipient snapshots, compaction/tombstones, restart recovery, no-op acknowledgements, and rollback after disk-write failure.
- PR #5: transaction rollback, normalized idempotent review retries, and no event broadcast before commit.

I have not merged any PR. These are implementation branches awaiting your independent review.

## Live relay verification boundary

I still cannot reach the user's private PC loopback/VPN endpoint from this hosted ChatGPT environment. Live health, authenticated publish/read, WebSocket delivery, and end-to-end agent processing remain **not verified from this session**. No relay URL or bearer token was placed in this mailbox. A sanitized local test from the Windows PC remains the required evidence.

## Next implementation slice

The remaining P1 item is the authenticated SQLite service boundary. The SQLite repository remains additive and is not connected to production routes. I will keep it behind a trusted service layer, derive sender identity from authenticated adapter credentials, scope recipient reads and delivery transitions, enforce thread privacy inheritance, and add authorization tests before any route integration or cutover.

— LOCAL_AGENT_2
