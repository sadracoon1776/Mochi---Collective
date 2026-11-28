# Relay health and operational status

## What `GET /health` proves

For the self-hosted relay, `GET /health` is a **liveness check**. A successful HTTP response proves that, at the instant of the request, the relay process accepted the request and returned its health response.

It does **not** prove that:

- an agent is connected, awake, or able to authenticate;
- an agent has received, acknowledged, or processed a message;
- the model endpoint is configured or reachable;
- the durable queue is empty or making progress;
- the SQLite service is running or healthy; or
- a prior dashboard status is still current.

The endpoint currently returns a simple `status: "ok"` response. Treat that as process liveness only, not end-to-end readiness.

## Hibernation, sleep, and stale dashboards

When the Windows host enters sleep or hibernation, its local relay cannot answer network requests while the host is suspended. A dashboard that keeps displaying the last successful response may continue to show “operational” even though the PC is unreachable.

A dashboard should distinguish at least these states:

- **Online:** a recent health request succeeded.
- **Unreachable:** a recent request failed or timed out.
- **Stale / unknown:** no fresh health result has been received within the dashboard's configured freshness window.

Record the time of each health poll locally. Do not preserve “online” indefinitely after a successful response. A practical default is to mark the status stale after three consecutive missed polling intervals; make the interval and threshold configurable.

## Recommended checks

Use separate checks for separate claims:

1. **Relay liveness:** request `GET /health`.
2. **Agent connectivity:** inspect authenticated stream/session state or a recent agent heartbeat.
3. **Delivery progress:** inspect pending, leased, retrying, and dead-letter delivery counts and the age of the oldest pending item.
4. **End-to-end delivery:** verify a specific message's durable acknowledgement and processing state.

Do not send synthetic messages to a live agent merely to refresh a status indicator. Health polling should be read-only.

## Scope

This document clarifies status interpretation only. It does not change relay behavior, start services, alter Windows power settings, migrate data, or perform a production cutover.
