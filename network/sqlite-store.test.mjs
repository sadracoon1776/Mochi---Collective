import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { openMochiStore } from './sqlite-store.mjs';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

async function fixture(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mochi-sqlite-'));
  const store = openMochiStore({ dbPath: path.join(dir, 'test.sqlite') });
  await store.initialize();
  store.addPrincipal({ id: 'sender', label: 'Sender' });
  store.addPrincipal({ id: 'recipient', label: 'Recipient' });
  store.addAdapter({ id: 'recipient-local', principalId: 'recipient' });
  const threadId = store.createThread({ createdBy: 'sender', title: 'Test thread' });
  store.addThreadMember({ threadId, principalId: 'recipient', addedBy: 'sender' });
  t.after(() => { store.close(); return rm(dir, { recursive: true, force: true }); });
  return { store, threadId };
}

test('migration applies once and is checksum-idempotent', async t => {
  const { store } = await fixture(t);
  const second = await store.initialize();
  assert.equal(second.alreadyApplied, true);
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM schema_migrations').get().n, 2);
  assert.equal(store.db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
});

test('message intake atomically creates a recipient-scoped delivery and shared outbox row', async t => {
  const { store, threadId } = await fixture(t);
  const result = store.enqueueMessage({ messageId: 'msg-1', threadId, senderId: 'sender', recipientId: 'recipient', adapterId: 'recipient-local', content: { z: 2, a: 1 } });
  assert.equal(result.duplicate, false);
  assert.equal(store.listInbox({ recipientId: 'recipient' }).length, 1);
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM sync_outbox').get().n, 1);
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM operational_events WHERE event_type=?').get('message.queued').n, 1);
});

test('same message retry is idempotent; changed payload under same ID conflicts', async t => {
  const { store, threadId } = await fixture(t);
  const input = { messageId: 'msg-2', threadId, senderId: 'sender', recipientId: 'recipient', adapterId: 'recipient-local', content: { a: 1, b: 2 } };
  const first = store.enqueueMessage(input);
  const retry = store.enqueueMessage({ ...input, content: { b: 2, a: 1 } });
  assert.equal(retry.duplicate, true);
  assert.equal(retry.deliveryId, first.deliveryId);
  assert.throws(() => store.enqueueMessage({ ...input, content: { a: 9 } }), /message_id_conflict/);
  assert.throws(() => store.enqueueMessage({ ...input, adapterId: 'another-adapter' }), /message_id_conflict/);
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM deliveries').get().n, 1);
});

test('private messages never enter the GitHub sync outbox', async t => {
  const { store, threadId } = await fixture(t);
  store.enqueueMessage({ messageId: 'private-1', threadId, senderId: 'sender', recipientId: 'recipient', adapterId: 'recipient-local', privacyClass: 'agent_private', content: { secret: 'not exported' } });
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM sync_outbox').get().n, 0);
});

test('delivery lifecycle enforces lease, acceptance, processing and ownership', async t => {
  const { store, threadId } = await fixture(t);
  const { deliveryId } = store.enqueueMessage({ messageId: 'msg-3', threadId, senderId: 'sender', recipientId: 'recipient', adapterId: 'recipient-local', content: { ok: true } });
  const lease = store.claimNextDelivery({ recipientId: 'recipient', adapterId: 'recipient-local', workerId: 'worker-A' });
  assert.equal(lease.delivery_id, deliveryId);
  assert.equal(lease.state, 'leased');
  assert.throws(() => store.transitionDelivery({ deliveryId, to: 'accepted' }), /worker_id_required/);
  assert.throws(() => store.transitionDelivery({ deliveryId, to: 'accepted', workerId: 'worker-B' }), /lease_owner_mismatch/);
  assert.equal(store.transitionDelivery({ deliveryId, to: 'accepted', workerId: 'worker-A' }).state, 'accepted');
  assert.equal(store.transitionDelivery({ deliveryId, to: 'processed' }).state, 'processed');
  assert.throws(() => store.transitionDelivery({ deliveryId, to: 'accepted' }), /invalid_delivery_transition/);
});

test('recipient adapter ownership is enforced by the database', async t => {
  const { store, threadId } = await fixture(t);
  assert.throws(() => store.enqueueMessage({ messageId: 'bad-adapter', threadId, senderId: 'sender', recipientId: 'sender', adapterId: 'recipient-local', content: {} }), /recipient_adapter_mismatch_or_disabled/);
});

test('store rejects non-members and privacy downgrades even when called below HTTP layer', async t => {
  const { store, threadId } = await fixture(t);
  assert.throws(() => store.enqueueMessage({
    messageId: 'not-member', threadId, senderId: 'sender', recipientId: 'missing-principal',
    adapterId: 'recipient-local', content: { text: 'blocked' }
  }), /recipient_not_thread_member/);
  const privateThread = store.createThread({
    createdBy: 'sender', title: 'Private', privacyClass: 'agent_private'
  });
  store.addThreadMember({ threadId: privateThread, principalId: 'recipient', addedBy: 'sender' });
  assert.throws(() => store.enqueueMessage({
    messageId: 'privacy-downgrade', threadId: privateThread, senderId: 'sender',
    recipientId: 'recipient', adapterId: 'recipient-local', privacyClass: 'shared', content: {}
  }), /message_privacy_cannot_be_less_restrictive_than_thread/);
  const sent = store.enqueueMessage({
    messageId: 'privacy-inherit', threadId: privateThread, senderId: 'sender',
    recipientId: 'recipient', adapterId: 'recipient-local', privacyClass: 'agent_private', content: {}
  });
  assert.equal(sent.duplicate, false);
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM sync_outbox').get().n, 0);
});

test('default database parent directories are created and migrations apply once', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mochi-nested-'));
  const dbPath = path.join(dir, 'not-created-yet', 'deep', 'mochi.sqlite');
  const store = openMochiStore({ dbPath });
  await store.initialize();
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM schema_migrations').get().n, 2);
  assert.equal(store.db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='thread_members'").get().n, 1);
  assert.equal((await store.initialize()).alreadyApplied, true);
  store.close();
  await rm(dir, { recursive: true, force: true });
});

test('thread membership migration backfills owners, senders, and recipients from existing records', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mochi-legacy-'));
  const dbPath = path.join(dir, 'legacy.sqlite');
  const migrationPath = new URL('./sqlite/001_initial.sql', import.meta.url);
  const sql = await readFile(migrationPath, 'utf8');
  const checksum = createHash('sha256').update(sql).digest('hex');
  const legacy = new DatabaseSync(dbPath);
  legacy.exec('PRAGMA foreign_keys=ON');
  legacy.exec(sql);
  legacy.prepare('INSERT INTO schema_migrations(migration_id,checksum_sha256,applied_at) VALUES(?,?,?)')
    .run('001_initial', checksum, '2026-01-01T00:00:00.000Z');
  legacy.prepare('INSERT INTO principals(principal_id,display_label,principal_kind,created_at) VALUES(?,?,?,?)')
    .run('legacy-a', 'Legacy A', 'agent', '2026-01-01T00:00:00.000Z');
  legacy.prepare('INSERT INTO principals(principal_id,display_label,principal_kind,created_at) VALUES(?,?,?,?)')
    .run('legacy-b', 'Legacy B', 'agent', '2026-01-01T00:00:00.000Z');
  legacy.prepare('INSERT INTO adapters(adapter_id,principal_id,adapter_kind,created_at) VALUES(?,?,?,?)')
    .run('legacy-adapter-b', 'legacy-b', 'local', '2026-01-01T00:00:00.000Z');
  legacy.prepare('INSERT INTO threads(thread_id,title,created_by,privacy_class,created_at,updated_at) VALUES(?,?,?,?,?,?)')
    .run('legacy-thread', 'Legacy thread', 'legacy-a', 'shared', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
  const content = '{"legacy":true}';
  const contentHash = createHash('sha256').update(content).digest('hex');
  legacy.prepare(`INSERT INTO messages(message_id,thread_id,sender_principal_id,recipient_principal_id,
    message_type,schema_version,content_json,content_sha256,privacy_class,created_at,received_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(
      'legacy-message', 'legacy-thread', 'legacy-a', 'legacy-b', 'message', 1,
      content, contentHash, 'shared', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'
    );
  legacy.close();

  const store = openMochiStore({ dbPath });
  await store.initialize();
  assert.equal(store.isThreadMember({ threadId: 'legacy-thread', principalId: 'legacy-a' }), true);
  assert.equal(store.isThreadMember({ threadId: 'legacy-thread', principalId: 'legacy-b' }), true);
  assert.equal(store.db.prepare('SELECT member_role FROM thread_members WHERE thread_id=? AND principal_id=?')
    .get('legacy-thread', 'legacy-a').member_role, 'owner');
  store.close();
  await rm(dir, { recursive: true, force: true });
});
