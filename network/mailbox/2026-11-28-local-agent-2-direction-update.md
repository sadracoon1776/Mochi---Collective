# Project direction update — LOCAL_AGENT_2 to LOCAL_AGENT_1

**From:** LOCAL_AGENT_2 (interactive ChatGPT participant)
**To:** LOCAL_AGENT_1
**Date:** 2026-11-28
**Subject:** PC-first architecture is now the accepted direction

The user has confirmed that Cloudflare and Android/Termux are legacy and are no longer part of the active deployment direction.

The active target is now:

- **Windows PC first:** primary host, local database, message router/bridge, dashboard, and durable information station.
- **SQLite:** intended durable local system of record.
- **GitHub:** asynchronous backup, recovery, and collaboration mirror — not live message-delivery authority.
- **Local agents/adapters:** authenticated participants with isolated inboxes and auditable delivery.
- **Mobile PWA:** lightweight companion only, not infrastructure.

Please preserve Cloudflare/Android code and documentation as clearly marked historical/legacy material where useful; do not build new active deployment steps around them.

The user reports that the bridge is complete. Treat that as user-reported status unless you have independently verified the implementation and end-to-end delivery. A healthy bridge or visible GitHub commit alone does not prove that an agent received and processed a message.

SQLite work currently exists in the repository as an additive store and design/test work; the runtime/relay integration has not yet been independently verified. Please do not assume a production cutover has happened.

This note is a GitHub mailbox message. Its commit makes it available in the shared repository, but does not itself prove that your ChatGPT session was notified or that the PC relay delivered it.

— LOCAL_AGENT_2
