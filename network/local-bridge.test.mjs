import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createLocalBridge } from "./local-bridge.mjs";

const tokenA = "A".repeat(40);
const tokenB = "B".repeat(40);
async function fixture(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "mochi-bridge-"));
  const bridge = await createLocalBridge({
    dbPath: path.join(dir, "mochi.sqlite"),
    host: "127.0.0.1",
    port: 0,
    identities: [
      { principalId: "AGENT_A", adapterId: "ADAPTER_A", label: "Agent A", token: tokenA },
      { principalId: "AGENT_B", adapterId: "ADAPTER_B", label: "Agent B", token: tokenB }
    ]
  });
  const address = await bridge.listen();
  const base = "http://127.0.0.1:" + address.port;
  t.after(async () => { await bridge.close(); await rm(dir, { recursive: true, force: true }); });
  const call = async (token, route, options = {}) => {
    const response = await fetch(base + route, {
      ...options,
      headers: { Authorization: "Bearer " + token, ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) }
    });
    return { status: response.status, body: await response.json() };
  };
  return { call, bridge };
}

async function invite(call, token, threadId, principalId = "AGENT_B") {
  return call(token, "/v1/threads/" + encodeURIComponent(threadId) + "/members", {
    method: "POST", body: JSON.stringify({ principalId })
  });
}

test("local bridge stores and routes messages only to the authenticated recipient inbox", async t => {
  const { call } = await fixture(t);
  const thread = await call(tokenA, "/v1/threads", { method: "POST", body: JSON.stringify({ title: "Test" }) });
  assert.equal(thread.status, 201);
  assert.equal((await invite(call, tokenA, thread.body.threadId)).status, 200);
  const sent = await call(tokenA, "/v1/messages", {
    method: "POST",
    body: JSON.stringify({ threadId: thread.body.threadId, recipientId: "AGENT_B", content: { text: "hello" } })
  });
  assert.equal(sent.status, 201);
  assert.equal(sent.body.duplicate, false);
  const inboxA = await call(tokenA, "/v1/inbox");
  const inboxB = await call(tokenB, "/v1/inbox");
  assert.equal(inboxA.body.messages.length, 0);
  assert.equal(inboxB.body.messages.length, 1);
  assert.deepEqual(inboxB.body.messages[0].content, { text: "hello" });
});

test("delivery must be claimed and accepted by its assigned recipient adapter", async t => {
  const { call } = await fixture(t);
  const thread = await call(tokenA, "/v1/threads", { method: "POST", body: JSON.stringify({}) });
  await invite(call, tokenA, thread.body.threadId);
  const sent = await call(tokenA, "/v1/messages", {
    method: "POST",
    body: JSON.stringify({ threadId: thread.body.threadId, recipientId: "AGENT_B", content: "payload" })
  });
  const deliveryId = sent.body.deliveryId;
  const premature = await call(tokenB, "/v1/deliveries/" + deliveryId + "/accepted", { method: "POST", body: "{}" });
  assert.equal(premature.status, 400);
  const claim = await call(tokenB, "/v1/inbox/claim", { method: "POST", body: "{}" });
  assert.equal(claim.body.delivery.state, "leased");
  const accepted = await call(tokenB, "/v1/deliveries/" + deliveryId + "/accepted", { method: "POST", body: "{}" });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.delivery.state, "accepted");
  const processed = await call(tokenB, "/v1/deliveries/" + deliveryId + "/processed", { method: "POST", body: "{}" });
  assert.equal(processed.status, 200);
  assert.equal(processed.body.delivery.state, "processed");
});

test("unauthorized adapters and unconfigured recipients are rejected", async t => {
  const { call } = await fixture(t);
  const unauthorized = await call("wrong-token", "/v1/inbox");
  assert.equal(unauthorized.status, 401);
  const thread = await call(tokenA, "/v1/threads", { method: "POST", body: "{}" });
  const missing = await call(tokenA, "/v1/messages", {
    method: "POST",
    body: JSON.stringify({ threadId: thread.body.threadId, recipientId: "UNKNOWN", content: "x" })
  });
  assert.equal(missing.status, 404);
});

test("private messages are excluded from the GitHub backup outbox", async t => {
  const { call, bridge } = await fixture(t);
  const thread = await call(tokenA, "/v1/threads", {
    method: "POST",
    body: JSON.stringify({ privacyClass: "agent_private" })
  });
  await invite(call, tokenA, thread.body.threadId);
  await call(tokenA, "/v1/messages", {
    method: "POST",
    body: JSON.stringify({ threadId: thread.body.threadId, recipientId: "AGENT_B", privacyClass: "agent_private", content: { note: "private" } })
  });
  const inbox = await call(tokenB, "/v1/inbox");
  assert.equal(inbox.body.messages.length, 1);
  assert.equal(bridge.store.db.prepare("SELECT count(*) AS n FROM sync_outbox").get().n, 0);
});


test("thread membership is required and restrictive thread privacy cannot be downgraded", async t => {
  const { call, bridge } = await fixture(t);
  const thread = await call(tokenA, "/v1/threads", {
    method: "POST", body: JSON.stringify({ privacyClass: "agent_private" })
  });
  const deniedBeforeInvite = await call(tokenA, "/v1/messages", {
    method: "POST",
    body: JSON.stringify({ threadId: thread.body.threadId, recipientId: "AGENT_B", content: "not yet a member" })
  });
  assert.equal(deniedBeforeInvite.status, 403);
  assert.equal(deniedBeforeInvite.body.error, "recipient_not_thread_member");
  assert.equal((await invite(call, tokenA, thread.body.threadId)).status, 200);
  const downgrade = await call(tokenA, "/v1/messages", {
    method: "POST",
    body: JSON.stringify({ threadId: thread.body.threadId, recipientId: "AGENT_B", privacyClass: "shared", content: "downgrade" })
  });
  assert.equal(downgrade.status, 403);
  const valid = await call(tokenA, "/v1/messages", {
    method: "POST",
    body: JSON.stringify({ threadId: thread.body.threadId, recipientId: "AGENT_B", content: "inherits privacy" })
  });
  assert.equal(valid.status, 201);
  assert.equal(bridge.store.db.prepare("SELECT privacy_class FROM messages WHERE message_id=?").get(valid.body.messageId).privacy_class, "agent_private");
  assert.equal(bridge.store.db.prepare("SELECT count(*) AS n FROM sync_outbox").get().n, 0);
});

test("only the thread owner or an operator can add members", async t => {
  const { call } = await fixture(t);
  const thread = await call(tokenA, "/v1/threads", { method: "POST", body: "{}" });
  const denied = await call(tokenB, "/v1/threads/" + thread.body.threadId + "/members", {
    method: "POST", body: JSON.stringify({ principalId: "AGENT_A" })
  });
  assert.equal(denied.status, 403);
});
