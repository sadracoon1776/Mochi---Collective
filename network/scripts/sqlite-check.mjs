import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { openMochiStore } from '../sqlite-store.mjs';

const dbPath = process.env.MOCHI_SQLITE_CHECK_DB || path.resolve('.tmp/mochi-schema-check.sqlite');
await mkdir(path.dirname(dbPath), { recursive: true });
const store = openMochiStore({ dbPath });
try {
  const result = await store.initialize();
  const integrity = store.db.prepare('PRAGMA integrity_check').get().integrity_check;
  const foreignKeys = store.db.prepare('PRAGMA foreign_key_check').all();
  if (integrity !== 'ok' || foreignKeys.length) throw new Error(`SQLite validation failed: integrity=${integrity}, foreignKeyViolations=${foreignKeys.length}`);
  console.log(JSON.stringify({ status: 'ok', dbPath, migrationAlreadyApplied: result.alreadyApplied, sqliteVersion: store.db.prepare('SELECT sqlite_version() AS version').get().version, integrity, foreignKeyViolations: 0 }, null, 2));
} finally { store.close(); }
