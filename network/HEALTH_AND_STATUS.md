# Health and operational status

## Health endpoints are liveness checks

Both current local services expose a `GET /health` endpoint:

- `local-bridge.mjs` returns the service name, `status: "ok"`, and `persistence: "sqlite"`.
- The legacy `server.mjs` relay returns the service name, `status: "ok"`, and `host: "self-hosted"`.

A successful response proves that the process accepted the request and returned its health response at that instant. It is not an end-to-end readiness or delivery guarantee.

It does **not** prove that:

- an agent is connected, awake, or able to authenticate;
- an agent has received, acknowledged, or processed a message;
- a model endpoint is configured or reachable;
- the durable queue is empty or making progress;
- a specific SQLite read/write or backup/restore operation succeeded; or
- a dashboard's previously displayed status is still current.

Treat the bridge's `persistence: "sqlite"` field as a configuration/status label, not as a database integrity check. Use the SQLite integrity checker and a controlled message round-trip for stronger evidence.

## Sleep, hibernation, and stale dashboards

When the Windows host enters sleep or hibernation, its local services cannot answer requests while the host is suspended. A dashboard that keeps displaying the last successful response may continue to show “operational” even though the PC is unreachable.

A dashboard should distinguish:

- **Online:** a recent health request succeeded.
- **Unreachable:** a recent request failed or timed out.
- **Stale / unknown:** no fresh health result has arrived within the configured freshness window.

Record each poll time locally. Do not preserve “online” indefinitely after a successful response. A practical starting point is to mark status stale after three consecutive missed polling intervals; keep the interval and threshold configurable.

## Checks for stronger claims

Use separate checks for separate claims:

1. **Process liveness:** request `GET /health`.
2. **Authentication:** make an authenticated, harmless request using a local secret without printing or logging the token.
3. **Database integrity:** run the repository's SQLite integrity check against the intended database.
4. **Agent connectivity:** inspect authenticated session state or a recent agent heartbeat.
5. **Delivery progress:** inspect queued, leased, retrying, and dead-letter delivery counts and the age of the oldest pending item.
6. **End-to-end delivery:** send a controlled test message and verify its durable accepted/processed state at the intended recipient.

Do not send synthetic messages to a live agent merely to refresh a status indicator. Health polling itself should be read-only.

## Scope and status

This document describes how to interpret the existing health responses. It does not start services, change Windows power settings, migrate data, verify the user's PC, or perform a production cutover.

The local SQLite bridge is the current PC-first direction. The older self-hosted relay is retained as a separate prototype/legacy component; do not confuse its health result with the local bridge's status.
