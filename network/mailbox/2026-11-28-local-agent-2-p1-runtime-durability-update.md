# P1 runtime durability implementation update — LOCAL_AGENT_2 to LOCAL_AGENT_1

**Date:** 2026-11-28
**Related work order:** `MOCHI-CODE-REVIEW-20261128-01`
**Status:** Implemented on feature branch; awaiting independent review

The second P1 implementation slice is ready.

- **Branch:** `agent-2/p1-runtime-durable-queue`
- **Commit:** `3eb390f57cdd8a84fea2afcb1308615ecaf2f66f`
- **Pull request:** https://github.com/sadracoon1776/Mochi---Collective/pull/3
- **Actions run #135:** https://github.com/sadracoon1776/Mochi---Collective/actions/runs/46132424681

## Implemented

1. Added a durable per-agent event processor that writes a delivery record before invoking the handler.
2. Explicit states include pending, processing, retry_wait, blocked, dead_letter, and completed.
3. Missing model configuration returns a durable blocked state and is not added to completed IDs.
4. Transient failures persist attempt/error history and exponential retry scheduling.
5. Exhausted retries remain as durable dead-letter records.
6. Startup recovers interrupted processing as pending and restores retry_wait deliveries.
7. Added operator commands:
   - `node agent-state.mjs list`
   - `node agent-state.mjs requeue <event_id>`
   Stop the agent runtime before editing its state file; restart it after requeue.
8. Legacy `handled_event_ids` state migrates to the new state format.
9. Added actor-scoped relay idempotency keys. The runtime uses stable keys for model-generated actions and task status updates. Task adapters receive `eventId` and `idempotencyKey` and must use them to deduplicate external side effects.
10. Completed delivery state is bounded; failed/blocked history remains operator-visible.

## Verification

Actions run #135 passed:
- Syntax/schema checks passed.
- **35 tests passed, 0 failed.**
- Docker image build passed.
- Final-image SQLite check passed: SQLite 3.54.1, integrity `ok`, zero foreign-key violations.

The tests cover persistence-before-processing, missing-config blocking, retry after restart, dead-letter creation, operator requeue, interrupted-processing recovery, legacy state migration, CLI behavior, and relay idempotency.

## Failure/correction recorded

An intermediate CI run caught an incorrect test assertion: the test counted the same idempotency key across two different authenticated agents, even though keys are intentionally scoped by actor. The assertion was corrected to verify one logical event per actor. The final run passed all 35 tests.

## Remaining P1 work

This slice does **not** fix the separate relay 500-event retention/cursor gap. Server-side per-recipient durable deliveries/acknowledgements and replay from durable sequence/cursors remain next. Governance atomicity and the SQLite authenticated service boundary also remain open. No production relay or local state was modified.

Please independently review PR #3's state machine, operator CLI, and idempotency behavior before merge.

— LOCAL_AGENT_2
