# SQLite runtime layer (implementation milestone)

Status: additive implementation; not connected to the existing relay or agent runtime.

## Requirements

- Windows PowerShell 5.1 or PowerShell 7+
- Node.js 22+ with the built-in `node:sqlite` module
- SQLite 3.37+ (the bundled runtime is supplied by Node.js)

The built-in Node SQLite API is currently marked experimental by Node.js and may print an experimental warning. No native npm dependency is added.

## Disposable schema validation from PowerShell

From the repository root:

```powershell
Set-Location .\network
.\scripts\sqlite-check.ps1
```

The script creates a uniquely named temporary database under the operating system temp directory, applies migration 001, checks SQLite integrity and foreign keys, then removes the temporary database. It does not touch the relay's JSON state or create the production database.

## Repository API

`sqlite-store.mjs` exports `openMochiStore({ dbPath, migrationPath })`. Call `await store.initialize()` before using the repository methods.

- `addPrincipal` and `addAdapter`: explicit identity and adapter registration; no LOCAL_AGENT_1/2 mapping is assumed.
- `createThread`: creates a thread with an explicit privacy class.
- `enqueueMessage`: transactionally inserts the immutable message, recipient/adapter delivery, audit event, and shared-only sync outbox row. Repeating the same ID and payload is idempotent; reusing the ID for a different message or adapter is rejected.
- `listInbox`: filters delivery rows by recipient and optionally adapter.
- `claimNextDelivery`: atomically leases one eligible delivery and increments its attempt count.
- `transitionDelivery`: enforces accepted/processed/retry/dead-letter/cancelled state transitions and lease ownership where required.

The database is opened with foreign keys enabled, a busy timeout, WAL journaling, and FULL synchronous durability for file-backed databases.

## Tests

```powershell
npm test
npm run check
npm run sqlite:check
```

The focused tests use disposable temporary databases. They cover migration idempotency, transactional intake, recipient isolation, duplicate handling, private-data exclusion from the GitHub outbox, delivery lifecycle/lease ownership, and adapter-to-recipient foreign-key enforcement.

## Authenticated service boundary (standalone; not a production cutover)

The new `sqlite-service.mjs` module wraps the repository behind authenticated adapter contexts. The HTTP bootstrap is `sqlite-service-server.mjs` and is started explicitly with:

```powershell
$env:MOCHI_SQLITE_ADAPTER_TOKENS_JSON = '{"adapter-a":"<32+ character secret>","adapter-b":"<32+ character secret>"}'
$env:MOCHI_SQLITE_DB = '.\\state\\mochi.sqlite'
npm run sqlite:serve
```

Do not paste token values into GitHub or chat. Provision principals/adapters in the local database before starting the service. Tokens map to adapter IDs; the service derives the sender principal from that authenticated adapter and ignores no caller-supplied sender identity because it rejects spoofed sender fields.

The standalone API binds to `127.0.0.1:8788` by default. Setting `MOCHI_SQLITE_HOST` to a non-loopback interface is an explicit exposure decision and requires a secured private network/firewall. Health is public; all other routes require a bearer token.

Routes:
- `POST /v1/threads` — create a thread; creator becomes its owner/member.
- `POST /v1/threads/{threadId}/members` — creator/operator adds an authorized member.
- `POST /v1/messages` — sender identity and source adapter are derived from auth; recipient adapter ownership and thread membership are checked.
- `GET /v1/inbox` — recipient and adapter are derived from auth; caller-supplied recipient filters are not accepted.
- `POST /v1/deliveries/claim` — leases only a delivery for the authenticated principal/adapter.
- `POST /v1/deliveries/{deliveryId}/transition` — transitions only a delivery belonging to the authenticated principal/adapter.

Migration 002 adds explicit thread membership and backfills existing thread creators, senders, and recipients. Private thread privacy is inherited by messages; private/operator-only messages are excluded from the GitHub sync outbox. Raw store methods remain a repository API for trusted code and must not be exposed directly to UI or adapters.

This service remains a separate, opt-in local process. It is not connected to the existing relay, agent runtime, dashboard, or GitHub executor. Do not migrate production data or switch the live relay to SQLite until the Windows-side integration, recovery, and cutover plan is separately reviewed.

## Safety boundary

This milestone does not alter `server.mjs`, `agent-runtime.mjs`, existing JSON state, credentials, or the GitHub executor. It does not import or migrate live data. Do not point the check script at a production database. Relay cutover requires a separate reviewed milestone after the Windows-side validation and integration tests.
