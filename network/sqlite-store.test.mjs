import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { openMochiStore } from './sqlite-store.mjs';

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
  const scope = { deliveryId, recipientId: 'recipient', adapterId: 'recipient-local' };
  assert.throws(() => store.transitionDelivery({ ...scope, to: 'accepted', workerId: 'worker-B' }), /lease_owner_mismatch/);
  assert.throws(() => store.transitionDelivery({ ...scope, to: 'accepted' }), /worker_id_required/);
  assert.equal(store.transitionDelivery({ ...scope, to: 'accepted', workerId: 'worker-A' }).state, 'accepted');
  assert.throws(() => store.transitionDelivery({ ...scope, to: 'processed', workerId: 'worker-A' }), /adapter_identity_mismatch/);
  assert.equal(store.transitionDelivery({ ...scope, to: 'processed', workerId: 'recipient-local' }).state, 'processed');
  assert.throws(() => store.transitionDelivery({ ...scope, to: 'accepted', workerId: 'worker-A' }), /invalid_delivery_transition/);
});

test('recipient adapter ownership is enforced by the database', async t => {
  const { store, threadId } = await fixture(t);
  assert.throws(() => store.enqueueMessage({ messageId: 'bad-adapter', threadId, senderId: 'sender', recipientId: 'sender', adapterId: 'recipient-local', content: {} }), /FOREIGN KEY constraint failed/);
});
