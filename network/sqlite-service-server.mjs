import { openMochiStore } from './sqlite-store.mjs';
import { createMochiService, createMochiServiceServer } from './sqlite-service.mjs';

const dbPath = process.env.MOCHI_SQLITE_DB || './state/mochi.sqlite';
const store = openMochiStore({ dbPath });

try {
  const migration = await store.initialize();
  const service = createMochiService({ store });
  const api = createMochiServiceServer({ service });
  const address = await api.listen();
  console.log(JSON.stringify({
    service: 'mochi-sqlite-service',
    status: 'listening',
    host: address.address,
    port: address.port,
    dbPath,
    migrationsApplied: migration.applied || []
  }));
  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await api.close();
    store.close();
  };
  process.once('SIGINT', () => { void shutdown(); });
  process.once('SIGTERM', () => { void shutdown(); });
} catch (error) {
  store.close();
  throw error;
}
