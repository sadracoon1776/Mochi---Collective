import test from "node:test";
import assert from "node:assert/strict";
import worker, { MochiHub } from "./worker.js";

function makeState() {
  const values = new Map();
  return {
    storage: {
      async get(key) { return values.get(key); },
      async put(key, value) { values.set(key, structuredClone(value)); },
      async delete(key) { values.delete(key); }
    },
    getWebSockets() { return []; },
    acceptWebSocket() {}
  };
}

test("health endpoint responds without agent credentials", async () => {
  const response = await worker.fetch(new Request("https://mochi.test/health"), {});
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "ok");
});

test("event API rejects missing credentials", async () => {
  const response = await worker.fetch(new Request("https://mochi.test/v1/events"), {
    MOCHI_AGENT_TOKENS_JSON: JSON.stringify({ AGENT_A: "a".repeat(40) }),
    MOCHI_HUB: { idFromName() { return "global"; }, get() { throw new Error("must not reach hub"); } }
  });
  assert.equal(response.status, 401);
});

test("duplicate agent tokens fail closed", async () => {
  const token = "a".repeat(40);
  const response = await worker.fetch(new Request("https://mochi.test/v1/events", {
    headers: { Authorization: `Bearer ${token}` }
  }), {
    MOCHI_AGENT_TOKENS_JSON: JSON.stringify({ AGENT_A: token, AGENT_B: token }),
    MOCHI_HUB: { idFromName() { return "global"; }, get() { throw new Error("must not reach hub"); } }
  });
  assert.equal(response.status, 401);
});

test("routine change is approved only after an independent reviewer votes", async () => {
  const hub = new MochiHub(makeState(), {});
  const propose = await hub.fetch(new Request("https://hub.test/v1/events", {
    method: "POST",
    headers: { "X-Mochi-Authenticated-Agent": "AGENT_A", "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.proposed",
      payload: { proposal_id: "P-1", diff_sha: "abcdef123456", risk_tier: "routine", summary: "small change" }
    })
  }));
  assert.equal(propose.status, 201);

  const selfReview = await hub.fetch(new Request("https://hub.test/v1/events", {
    method: "POST",
    headers: { "X-Mochi-Authenticated-Agent": "AGENT_A", "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.reviewed",
      payload: { proposal_id: "P-1", diff_sha: "abcdef123456", decision: "approve", rationale: "looks fine" }
    })
  }));
  assert.equal(selfReview.status, 403);

  const independentReview = await hub.fetch(new Request("https://hub.test/v1/events", {
    method: "POST",
    headers: { "X-Mochi-Authenticated-Agent": "AGENT_B", "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.reviewed",
      payload: { proposal_id: "P-1", diff_sha: "abcdef123456", decision: "approve", rationale: "reviewed independently" }
    })
  }));
  assert.equal(independentReview.status, 201);
  assert.ok((await independentReview.json()).approved);
});

test("high-risk proposal requires evidence and a security review", async () => {
  const hub = new MochiHub(makeState(), {});
  const response = await hub.fetch(new Request("https://hub.test/v1/events", {
    method: "POST",
    headers: { "X-Mochi-Authenticated-Agent": "AGENT_A", "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.proposed",
      payload: { proposal_id: "P-HIGH", diff_sha: "1234567890", risk_tier: "high" }
    })
  }));
  assert.equal(response.status, 400);
});
