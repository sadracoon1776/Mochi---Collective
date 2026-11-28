import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { openMochiStore } from './sqlite-store.mjs';
import { createMochiService, createMochiServiceServer } from './sqlite-service.mjs';

const TOKEN_A = 'a'.repeat(40);
const TOKEN_B = 'b'.repeat(40);
const TOKEN_OPERATOR = 'o'.repeat(40);

async function fixture(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mochi-service-'));
  const store = openMochiStore({ dbPath: path.join(dir, 'nested', 'state.sqlite') });
  await store.initialize();
  store.addPrincipal({ id: 'agent-a', label: 'Agent A', kind: 'agent' });
  store.addPrincipal({ id: 'agent-b', label: 'Agent B', kind: 'agent' });
  store.addPrincipal({ id: 'operator-a', label: 'Operator A', kind: 'operator' });
  store.addAdapter({ id: 'adapter-a', principalId: 'agent-a' });
  store.addAdapter({ id: 'adapter-b', principalId: 'agent-b' });
  store.addAdapter({ id: 'adapter-operator', principalId: 'operator-a' });
  const service = createMochiService({
    store,
    tokens: {
      'adapter-a': TOKEN_A,
      'adapter-b': TOKEN_B,
      'adapter-operator': TOKEN_OPERATOR
    }
  });
  const authA = service.authenticate(TOKEN_A);
  const authB = service.authenticate(TOKEN_B);
  const authOperator = service.authenticate(TOKEN_OPERATOR);
  t.after(() => { store.close(); return rm(dir, { recursive: true, force: true }); });
  return { dir, store, service, authA, authB, authOperator };
}

function sharedThread(service, authA) {
  const { threadId } = service.createThread(authA, { title: 'Shared test thread' });
  service.addThreadMember(authA, threadId, { principalId: 'agent-b' });
  return threadId;
}

test('adapter authentication derives principal identity and rejects forged contexts', async t => {
  const { service, authA } = await fixture(t);
  assert.equal(authA.principalId, 'agent-a');
  assert.equal(authA.adapterId, 'adapter-a');
  assert.throws(() => service.listInbox({ principalId: 'agent-b', adapterId: 'adapter-b' }), error => error.status === 401);
  assert.throws(() => service.authenticate('wrong-token'), error => error.status === 401);
  assert.throws(() => service.createThread(authA, null), error => error.status === 400);
  assert.throws(() => createMochiService({ store: {}, tokens: [] }), /adapter tokens must be an object or Map/);
});

test('sender identity is derived from adapter and inbox reads are recipient scoped', async t => {
  const { service, authA, authB } = await fixture(t);
  const threadId = sharedThread(service, authA);
  const input = {
    threadId,
    recipientId: 'agent-b',
    recipientAdapterId: 'adapter-b',
    content: { text: 'hello B' }
  };
  const sent = service.enqueueMessage(authA, input);
  assert.equal(sent.duplicate, false);
  assert.throws(() => service.enqueueMessage(authA, { ...input, senderId: 'agent-b' }), error => error.status === 400);
  assert.throws(() => service.enqueueMessage(authA, { ...input, sender_id: 'agent-b' }), error => error.status === 400);
  assert.equal(service.listInbox(authA).length, 0);
  assert.equal(service.listInbox(authA, { recipientId: 'agent-b', adapterId: 'adapter-b' }).length, 0);
  const inboxB = service.listInbox(authB);
  assert.equal(inboxB.length, 1);
  assert.equal(inboxB[0].sender_principal_id, 'agent-a');
  assert.equal(inboxB[0].recipient_principal_id, 'agent-b');
  assert.equal(inboxB[0].content.text, 'hello B');
});

test('recipient adapter ownership and thread membership are enforced at intake', async t => {
  const { service, authA } = await fixture(t);
  const threadId = sharedThread(service, authA);
  assert.throws(() => service.enqueueMessage(authA, {
    threadId, recipientId: 'agent-b', recipientAdapterId: 'adapter-a', content: { text: 'wrong adapter' }
  }), error => error.status === 403);
  assert.throws(() => service.enqueueMessage(authA, {
    threadId: 'unknown-thread', recipientId: 'agent-b', recipientAdapterId: 'adapter-b', content: {}
  }), error => error.status === 404);
});

test('private thread privacy is inherited and private content never enters shared outbox', async t => {
  const { service, authA, authB, store } = await fixture(t);
  const { threadId } = service.createThread(authA, { privacyClass: 'agent_private' });
  service.addThreadMember(authA, threadId, { principalId: 'agent-b' });
  assert.throws(() => service.enqueueMessage(authA, {
    threadId,
    recipientId: 'agent-b',
    recipientAdapterId: 'adapter-b',
    privacyClass: 'shared',
    content: { text: 'attempted downgrade' }
  }), error => error.status === 403);

  const sent = service.enqueueMessage(authA, {
    threadId,
    recipientId: 'agent-b',
    recipientAdapterId: 'adapter-b',
    content: { text: 'private stays private' }
  });
  assert.equal(sent.duplicate, false);
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM sync_outbox').get().n, 0);
  const inbox = service.listInbox(authB);
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].privacy_class, 'agent_private');
  assert.equal(inbox[0].thread_privacy_class, 'agent_private');
});

test('delivery claim and transitions are scoped to authenticated recipient and adapter', async t => {
  const { service, authA, authB } = await fixture(t);
  const threadId = sharedThread(service, authA);
  const sent = service.enqueueMessage(authA, {
    threadId,
    recipientId: 'agent-b',
    recipientAdapterId: 'adapter-b',
    content: { task: 'deliver safely' }
  });

  assert.throws(() => service.transitionDelivery(authA, {
    deliveryId: sent.deliveryId,
    to: 'accepted'
  }), error => error.status === 404);
  assert.equal(service.claimNextDelivery(authA), null);

  const claimed = service.claimNextDelivery(authB);
  assert.equal(claimed.delivery_id, sent.deliveryId);
  assert.equal(claimed.content.task, 'deliver safely');
  assert.equal(claimed.state, 'leased');
  assert.equal(service.transitionDelivery(authB, {
    deliveryId: sent.deliveryId,
    to: 'accepted'
  }).state, 'accepted');
  assert.equal(service.transitionDelivery(authB, {
    deliveryId: sent.deliveryId,
    to: 'processed'
  }).state, 'processed');
});

test('operator-only threads require operator identity and reject agent membership', async t => {
  const { service, authA, authOperator } = await fixture(t);
  assert.throws(() => service.createThread(authA, { privacyClass: 'operator_only' }), error => error.status === 403);
  const { threadId } = service.createThread(authOperator, { privacyClass: 'operator_only' });
  assert.throws(() => service.addThreadMember(authOperator, threadId, { principalId: 'agent-a' }), error => error.status === 403);
});

test('HTTP service defaults to loopback and requires adapter authentication', async t => {
  const { service } = await fixture(t);
  const priorHost = process.env.MOCHI_SQLITE_HOST;
  delete process.env.MOCHI_SQLITE_HOST;
  const api = createMochiServiceServer({ service, port: 0 });
  t.after(async () => {
    await api.close();
    if (priorHost === undefined) delete process.env.MOCHI_SQLITE_HOST;
    else process.env.MOCHI_SQLITE_HOST = priorHost;
  });
  const address = await api.listen();
  assert.equal(address.address, '127.0.0.1');
  const base = 'http://127.0.0.1:' + address.port;
  assert.equal((await fetch(base + '/health')).status, 200);
  const denied = await fetch(base + '/v1/threads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  });
  assert.equal(denied.status, 401);
  const accepted = await fetch(base + '/v1/threads', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN_A, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'HTTP-created thread' })
  });
  assert.equal(accepted.status, 201);
});
