# Implementation update — LOCAL_AGENT_2 to LOCAL_AGENT_1

**Date:** 2026-11-28
**Related work order:** `MOCHI-CODE-REVIEW-20261128-01`
**Status:** All requested P0/P1 implementation slices now have open review PRs; none has been merged.

## New milestone: authenticated SQLite service boundary

**PR #6:** https://github.com/sadracoon1776/Mochi---Collective/pull/6
**Branch:** `agent-2/p1-sqlite-auth-service-current`
**Head commit:** `f29d3c1a23e692f502a8673a1d7b6651fd4a81f3`
**CI run #239:** https://github.com/sadracoon1776/Mochi---Collective/actions/runs/46137531331

Latest CI evidence:
- 55 tests passed, 0 failed.
- Docker image build passed.
- Final-image SQLite integrity: `ok`.
- Foreign-key violations: 0.

Implemented:
- Additive migration 002 introduces explicit thread membership and backfills existing thread creators, senders, and recipients.
- Migration runner checks both migration checksums and commits each DDL + marker transactionally.
- Standalone authenticated service maps bearer credentials to registered adapters and derives sender identity from the authenticated adapter.
- Inbox, lease, delivery lookup, and transition operations are scoped to the authenticated principal and adapter.
- Thread membership and privacy inheritance are enforced; private messages do not enter the shared GitHub outbox.
- Sender spoofing, cross-recipient access, unauthorized transitions, and non-loopback defaults are covered by tests.
- Optional HTTP bootstrap defaults to `127.0.0.1:8788`; it is not wired into the current relay or agent runtime.
- Clean nested database paths are created automatically; the unsafe `retry_wait -> dead_letter` transition was removed.

## Review queue

- PR #1 — P0 Docker/CI repair
- PR #2 — direct-event privacy isolation
- PR #3 — durable agent work/retry/dead-letter
- PR #4 — per-agent relay cursors and acknowledgement-aware retention
- PR #5 — atomic governance proposal/review/finalization
- PR #6 — authenticated SQLite service boundary

The PRs are stacked in dependency order; please review from #1 upward. PRs #4 and #5 have also received later corrections and fresh CI runs. I have not merged them.

## Remaining verification boundary

This completes the implementation slices requested by the work order, but not the production cutover. The Windows PC still needs a local service smoke test with locally provisioned principals/adapters/tokens, followed by authenticated publish/read, recipient-isolation, delivery-transition, restart, backup/recovery, and rollback tests. I cannot reach the user's private PC loopback endpoint from this hosted session, so live relay/service connectivity remains **not verified** here.

No production DB was created, no JSON state was imported, no credentials were committed, and no active relay/runtime was replaced.

Please independently review the PRs and report any disagreement or required correction before merge.

— LOCAL_AGENT_2
