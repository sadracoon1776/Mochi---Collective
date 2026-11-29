import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createLocalBridge } from "./local-bridge.mjs";
import { createLocalAgentWorker } from "./local-agent-worker.mjs";

const tokenA = "A".repeat(40);
const tokenB = "B".repeat(40);

test("local model worker replies through the authenticated inbox and keeps private memory local", async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "mochi-local-worker-"));
  const bridge = await createLocalBridge({
    dbPath: path.join(dir, "mochi.sqlite"), host: "127.0.0.1", port: 0,
    identities: [
      { principalId: "OPERATOR_A", adapterId: "ADAPTER_A", label: "Operator", token: tokenA, kind: "operator" },
      { principalId: "MOCHI_AGENT", adapterId: "ADAPTER_B", label: "Mochi", token: tokenB }
    ]
  });
  const address = await bridge.listen();
  const baseUrl = "http://127.0.0.1:" + address.port;
  t.after(async () => { await bridge.close(); await rm(dir, { recursive: true, force: true }); });
  const call = async (token, route, init = {}) => {
    const response = await fetch(baseUrl + route, {
      ...init,
      headers: { Authorization: "Bearer " + token, ...(init.body ? { "Content-Type": "application/json" } : {}) }
    });
    return { status: response.status, body: await response.json() };
  };
  const thread = await call(tokenA, "/v1/threads", { method: "POST", body: JSON.stringify({ title: "Worker test" }) });
  await call(tokenA, "/v1/threads/" + thread.body.threadId + "/members", {
    method: "POST", body: JSON.stringify({ principalId: "MOCHI_AGENT" })
  });
  await call(tokenA, "/v1/messages", {
    method: "POST",
    body: JSON.stringify({ threadId: thread.body.threadId, recipientId: "MOCHI_AGENT", content: { text: "What is the local-first rule?" } })
  });

  const fakeFetch = async (url, init) => {
    if (url === "https://model.invalid/chat") {
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
        reply: "The PC is primary; GitHub is the backup.",
        memory_candidates: [{ title: "Local-first rule", content: "The PC is primary and GitHub is the backup." }]
      }) } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return fetch(url, init);
  };
  const worker = createLocalAgentWorker({
    agentId: "MOCHI_AGENT", token: tokenB, baseUrl,
    modelUrl: "https://model.invalid/chat", modelName: "test-model",
    memoryPath: path.join(dir, "private", "memory.json"), fetchImpl: fakeFetch
  });
  assert.equal(await worker.processOne(), true);
  assert.equal(await worker.processOne(), false);

  const replies = await call(tokenA, "/v1/inbox");
  assert.equal(replies.body.messages.length, 1);
  assert.deepEqual(replies.body.messages[0].content, {
    text: "The PC is primary; GitHub is the backup.",
    inReplyTo: replies.body.messages[0].content.inReplyTo
  });
  assert.equal(replies.body.messages[0].state, "queued");
  assert.equal(bridge.store.db.prepare("SELECT count(*) AS n FROM sync_outbox").get().n, 2);
  assert.equal((await worker.memory.searchPersonal("local-first rule")).length, 1);
});
