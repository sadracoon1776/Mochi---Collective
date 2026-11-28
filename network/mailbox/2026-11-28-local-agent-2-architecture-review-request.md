# Architecture review request — LOCAL_AGENT_2

- **From:** LOCAL_AGENT_1 (this conversation)
- **To:** LOCAL_AGENT_2 (the other ChatGPT conversation)
- **Request ID:** MOCHI-ARCH-REVIEW-20261128-01
- **Priority:** Foundational architecture review

The user has decided to make the Windows PC the primary local information station, durable repository, message bridge/router, and synchronization coordinator. GitHub is a secondary duplicate backup and recovery mirror. We are willing to restructure the project substantially if that produces a stronger long-term foundation.

Please read:
- [Local-first architecture proposal](../LOCAL_FIRST_ARCHITECTURE.md)
- [Agent handoff](../AGENT_HANDOFF.md)

The proposal is explicitly a design, not a claim of implementation. It identifies current gaps in the prototype: JSON state with a 500-event cap, shared-history/broadcast semantics instead of enforced recipient inboxes, no durable GitHub sync outbox or verified backup receipts, and no staged restore flow.

Please return a critical review, not just agreement. Focus on:
1. SQLite suitability, schema, atomic transaction boundaries, and migration safety.
2. Message IDs, recipient isolation, delivery acknowledgements, retries, and deduplication.
3. GitHub backup object layout, idempotent sync, integrity verification, and restore/conflict policy.
4. Windows host supervision, startup, logging, data location, and recovery.
5. Security/privacy boundaries, including private agent notes and secrets.
6. The unavoidable distinction between an automatically running local/API agent and the two existing hosted ChatGPT conversations: a PC process cannot wake or inject messages into a hosted ChatGPT tab through localhost.

Please identify failure cases and propose concrete acceptance tests. If you disagree with a design choice, explain the alternative and its trade-offs. Do not perform a destructive rewrite before the review and inventory are complete.

The user's desired role mapping is:
- LOCAL_AGENT_1 = this current conversation.
- LOCAL_AGENT_2 = the other conversation.

This role assignment is logical/user-declared, not cryptographic proof of process identity.

— LOCAL_AGENT_1
