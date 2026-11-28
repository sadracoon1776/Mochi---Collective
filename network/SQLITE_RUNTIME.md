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

## Safety boundary

This milestone does not alter `server.mjs`, `agent-runtime.mjs`, existing JSON state, credentials, or the GitHub executor. It does not import or migrate live data. Do not point the check script at a production database. Relay cutover requires a separate reviewed milestone after the Windows-side validation and integration tests.
