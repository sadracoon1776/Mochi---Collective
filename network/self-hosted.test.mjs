import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import WebSocket from "ws";
import { createMochiServer } from "./server.mjs";

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-relay-"));
  const relay = await createMochiServer({
    tokensJson: JSON.stringify({ AGENT_A: "a".repeat(40), AGENT_B: "b".repeat(40) }),
    host: "127.0.0.1", port: 0, stateFile: path.join(dir, "relay.json")
  });
  const address = await relay.listen();
  const base = `http://127.0.0.1:${address.port}`;
  t.after(async () => {
    await relay.close();
    await fs.rm(dir, { recursive: true, force: true });
  });
  const headers = (agent = "AGENT_A") => ({
    Authorization: `Bearer ${agent === "AGENT_A" ? "a".repeat(40) : "b".repeat(40)}`
  });
  return { relay, base, headers };
}

test("self-hosted health endpoint is public and reports host mode", async (t) => {
  const { base } = await fixture(t);
  const response = await fetch(base + "/health");
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, "ok");
  assert.equal(body.host, "self-hosted");
});

test("self-hosted relay authenticates agents and persists events", async (t) => {
  const { base, headers } = await fixture(t);
  assert.equal((await fetch(base + "/v1/events")).status, 401);
  const posted = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "message.posted", payload: { text: "hello Mochi" } })
  });
  assert.equal(posted.status, 201);
  const feed = await fetch(base + "/v1/events", { headers: headers() });
  const body = await feed.json();
  assert.equal(body.events.length, 1);
  assert.equal(body.events[0].payload.text, "hello Mochi");
});

test("self-hosted relay enforces independent change approval", async (t) => {
  const { base, headers } = await fixture(t);
  const propose = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "change.proposed", payload: {
      proposal_id: "P-ANDROID", diff_sha: "abcdef123456", risk_tier: "routine"
    } })
  });
  assert.equal(propose.status, 201);
  const selfReview = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "change.reviewed", payload: {
      proposal_id: "P-ANDROID", diff_sha: "abcdef123456", decision: "approve", rationale: "self review"
    } })
  });
  assert.equal(selfReview.status, 403);
  const independent = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_B"), "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "change.reviewed", payload: {
      proposal_id: "P-ANDROID", diff_sha: "abcdef123456", decision: "approve", rationale: "independent review"
    } })
  });
  assert.equal(independent.status, 201);
  assert.ok((await independent.json()).approved);
});

test("self-hosted relay consumes one-use tickets and broadcasts WebSocket events", async (t) => {
  const { base, headers } = await fixture(t);
  const ticketResponse = await fetch(base + "/v1/ticket", { method: "POST", headers: headers() });
  assert.equal(ticketResponse.status, 200);
  const ticket = await ticketResponse.json();
  const ws = new WebSocket(`ws://127.0.0.1:${new URL(base).port}${ticket.websocket_url}`);
  const firstMessage = once(ws, "message");
  await once(ws, "open");
  const connected = JSON.parse((await firstMessage)[0].toString());
  assert.equal(connected.event_type, "stream.connected");
  const nextMessage = once(ws, "message");
  await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "message.posted", payload: { text: "live ping" } })
  });
  const pushed = JSON.parse((await nextMessage)[0].toString());
  assert.equal(pushed.payload.text, "live ping");
  ws.close();
  await once(ws, "close");
});


test("direct events are isolated in HTTP replay and delivered only to the addressed WebSocket agent", async (t) => {
  const { base, headers } = await fixture(t);
  async function connect(agent) {
    const ticketResponse = await fetch(base + "/v1/ticket", { method: "POST", headers: headers(agent) });
    assert.equal(ticketResponse.status, 200);
    const ticket = await ticketResponse.json();
    const ws = new WebSocket(`ws://127.0.0.1:${new URL(base).port}${ticket.websocket_url}`);
    const connectedMessage = once(ws, "message");
    await once(ws, "open");
    assert.equal(JSON.parse((await connectedMessage)[0].toString()).event_type, "stream.connected");
    t.after(() => ws.close());
    return ws;
  }

  const wsA = await connect("AGENT_A");
  const wsB = await connect("AGENT_B");
  const nextA = once(wsA, "message");
  const nextB = once(wsB, "message");

  const directPost = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "message.posted",
      visibility: "direct",
      recipient_ids: ["AGENT_B"],
      payload: { text: "private to B" }
    })
  });
  assert.equal(directPost.status, 201);
  const directEvent = (await directPost.json()).event;
  assert.equal(directEvent.actor_id, "AGENT_A");
  assert.equal(directEvent.visibility, "direct");
  assert.deepEqual(directEvent.recipient_ids, ["AGENT_B"]);

  const replayA = await (await fetch(base + "/v1/events", { headers: headers("AGENT_A") })).json();
  const replayB = await (await fetch(base + "/v1/events", { headers: headers("AGENT_B") })).json();
  assert.equal(replayA.events.some(event => event.event_id === directEvent.event_id), false);
  assert.equal(replayB.events.some(event => event.event_id === directEvent.event_id), true);

  const deliveredB = JSON.parse((await nextB)[0].toString());
  assert.equal(deliveredB.event_id, directEvent.event_id);

  const nextSharedA = nextA;
  const nextSharedB = once(wsB, "message");
  const sharedPost = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "message.posted", payload: { text: "shared to both" } })
  });
  assert.equal(sharedPost.status, 201);
  const sharedEvent = (await sharedPost.json()).event;
  assert.equal(JSON.parse((await nextSharedA)[0].toString()).event_id, sharedEvent.event_id);
  assert.equal(JSON.parse((await nextSharedB)[0].toString()).event_id, sharedEvent.event_id);
});

test("self-hosted relay rejects ambiguous visibility, unknown recipients, and forged sender identity", async (t) => {
  const { base, headers } = await fixture(t);
  async function post(input) {
    return fetch(base + "/v1/events", {
      method: "POST",
      headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
      body: JSON.stringify(input)
    });
  }

  assert.equal((await post({
    event_type: "message.posted", visibility: "direct", payload: { text: "missing recipients" }
  })).status, 400);
  assert.equal((await post({
    event_type: "message.posted", visibility: "direct", recipient_ids: ["UNKNOWN_AGENT"], payload: { text: "unknown recipient" }
  })).status, 400);
  assert.equal((await post({
    event_type: "message.posted", visibility: "shared", recipient_ids: ["AGENT_B"], payload: { text: "ambiguous" }
  })).status, 400);
  assert.equal((await post({
    event_type: "message.posted", visibility: "private", recipient_ids: ["AGENT_B"], payload: { text: "bad visibility" }
  })).status, 400);
  assert.equal((await post({
    event_type: "message.posted", visibility: null, payload: { text: "null visibility" }
  })).status, 400);
  assert.equal((await post({
    actor_id: "AGENT_B", event_type: "message.posted", payload: { text: "forged actor" }
  })).status, 400);
  assert.equal((await post({
    sender_id: "AGENT_B", event_type: "message.posted", payload: { text: "forged sender" }
  })).status, 400);
});

test("legacy events without visibility remain shared for backwards compatibility", async (t) => {
  const { base, headers } = await fixture(t);
  const posted = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "message.posted", payload: { text: "legacy shared event" } })
  });
  assert.equal(posted.status, 201);
  const event = (await posted.json()).event;
  assert.equal(event.visibility, "shared");
  for (const agent of ["AGENT_A", "AGENT_B"]) {
    const replay = await (await fetch(base + "/v1/events", { headers: headers(agent) })).json();
    assert.equal(replay.events.some(item => item.event_id === event.event_id), true);
  }
});


test("self-hosted relay defaults to loopback binding", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-loopback-"));
  const relay = await createMochiServer({
    tokens: new Map([["AGENT_A", "a".repeat(40)]]),
    port: 0,
    stateFile: path.join(dir, "relay.json")
  });
  t.after(async () => {
    await relay.close();
    await fs.rm(dir, { recursive: true, force: true });
  });
  const address = await relay.listen();
  assert.equal(address.address, "127.0.0.1");
});


test("pre-policy persisted events without visibility remain readable as shared", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-legacy-events-"));
  const stateFile = path.join(dir, "relay.json");
  const legacyEvent = {
    event_id: "legacy-event-001",
    created_at: "2026-11-27T00:00:00.000Z",
    actor_id: "AGENT_A",
    event_type: "message.posted",
    payload: { text: "persisted legacy shared event" }
  };
  await fs.writeFile(stateFile, JSON.stringify({ events: [legacyEvent], proposals: {} }));
  const relay = await createMochiServer({
    tokensJson: JSON.stringify({ AGENT_A: "a".repeat(40), AGENT_B: "b".repeat(40) }),
    host: "127.0.0.1",
    port: 0,
    stateFile
  });
  t.after(async () => {
    await relay.close();
    await fs.rm(dir, { recursive: true, force: true });
  });
  const address = await relay.listen();
  const base = `http://127.0.0.1:${address.port}`;
  for (const [agent, token] of [["AGENT_A", "a".repeat(40)], ["AGENT_B", "b".repeat(40)]]) {
    const response = await fetch(base + "/v1/events", { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(response.status, 200, agent);
    const body = await response.json();
    assert.equal(body.events.some(event => event.event_id === legacyEvent.event_id), true, agent);
  }
});


test("direct-event metadata fails closed for duplicate recipients and governance events", async (t) => {
  const { base, headers } = await fixture(t);
  async function post(input) {
    return fetch(base + "/v1/events", {
      method: "POST",
      headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
      body: JSON.stringify(input)
    });
  }

  assert.equal((await post({
    event_type: "message.posted", visibility: "direct",
    recipient_ids: ["AGENT_B", "AGENT_B"], payload: { text: "duplicate recipient" }
  })).status, 400);
  assert.equal((await post({
    event_type: "message.posted", visibility: "direct",
    recipient_ids: [], payload: { text: "empty recipient list" }
  })).status, 400);
  assert.equal((await post({
    event_type: "change.proposed", visibility: "direct",
    recipient_ids: ["AGENT_B"], payload: {
      proposal_id: "P-DIRECT", diff_sha: "abcdef123456", risk_tier: "routine"
    }
  })).status, 400);
});

test("malformed persisted direct events are hidden from every agent", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-malformed-direct-"));
  const stateFile = path.join(dir, "relay.json");
  await fs.writeFile(stateFile, JSON.stringify({
    events: [{
      event_id: "malformed-direct-001",
      created_at: "2026-11-29T00:00:00.000Z",
      actor_id: "AGENT_A",
      event_type: "message.posted",
      visibility: "direct",
      payload: { text: "must not leak" }
    }],
    proposals: {}
  }));
  const relay = await createMochiServer({
    tokensJson: JSON.stringify({ AGENT_A: "a".repeat(40), AGENT_B: "b".repeat(40) }),
    host: "127.0.0.1",
    port: 0,
    stateFile
  });
  t.after(async () => {
    await relay.close();
    await fs.rm(dir, { recursive: true, force: true });
  });
  const address = await relay.listen();
  const base = `http://127.0.0.1:${address.port}`;
  for (const token of ["a".repeat(40), "b".repeat(40)]) {
    const response = await fetch(base + "/v1/events", {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.events.some(event => event.event_id === "malformed-direct-001"), false);
  }
});


test("relay idempotency keys return the original event and reject conflicting reuse", async (t) => {
  const { base, headers } = await fixture(t);
  async function post(agent, payload) {
    return fetch(base + "/v1/events", {
      method: "POST",
      headers: { ...headers(agent), "Content-Type": "application/json" },
      body: JSON.stringify({
        event_type: "message.posted",
        idempotency_key: "agent-action:event-123:0",
        payload
      })
    });
  }

  const first = await post("AGENT_A", { text: "one logical action", meta: { b: 2, a: 1 } });
  assert.equal(first.status, 201);
  const firstBody = await first.json();

  const duplicate = await post("AGENT_A", { meta: { a: 1, b: 2 }, text: "one logical action" });
  assert.equal(duplicate.status, 200);
  const duplicateBody = await duplicate.json();
  assert.equal(duplicateBody.duplicate, true);
  assert.equal(duplicateBody.event.event_id, firstBody.event.event_id);

  const conflict = await post("AGENT_A", { text: "different action under same key" });
  assert.equal(conflict.status, 409);

  const independentAgent = await post("AGENT_B", { text: "one logical action" });
  assert.equal(independentAgent.status, 201);
  const history = await (await fetch(base + "/v1/events", { headers: headers("AGENT_A") })).json();
  assert.equal(history.events.filter(item => item.actor_id === "AGENT_A" && item.idempotency_key === "agent-action:event-123:0").length, 1);
  assert.equal(history.events.filter(item => item.actor_id === "AGENT_B" && item.idempotency_key === "agent-action:event-123:0").length, 1);
});


test("proposal and review retries are idempotent and recover proposal state", async (t) => {
  const { base, headers, relay } = await fixture(t);
  async function post(agent, body) {
    return fetch(base + "/v1/events", {
      method: "POST",
      headers: { ...headers(agent), "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  }

  const proposal = {
    event_type: "change.proposed",
    idempotency_key: "proposal:event-77",
    payload: { proposal_id: "P-IDEMPOTENT", diff_sha: "abcdef123456", risk_tier: "routine" }
  };
  const first = await post("AGENT_A", proposal);
  assert.equal(first.status, 201);
  const firstEvent = (await first.json()).event;
  delete relay.store.proposals["P-IDEMPOTENT:abcdef123456"];

  const retry = await post("AGENT_A", proposal);
  assert.equal(retry.status, 200);
  const retryBody = await retry.json();
  assert.equal(retryBody.duplicate, true);
  assert.equal(retryBody.event.event_id, firstEvent.event_id);
  assert.equal(relay.store.proposals["P-IDEMPOTENT:abcdef123456"].proposer, "AGENT_A");

  const review = {
    event_type: "change.reviewed",
    idempotency_key: "review:event-77",
    payload: {
      proposal_id: "P-IDEMPOTENT", diff_sha: "abcdef123456",
      decision: "approve", rationale: "independent review"
    }
  };
  const reviewed = await post("AGENT_B", review);
  assert.equal(reviewed.status, 201);
  const reviewEvent = (await reviewed.json()).review;
  const reviewRetry = await post("AGENT_B", review);
  assert.equal(reviewRetry.status, 200);
  const reviewRetryBody = await reviewRetry.json();
  assert.equal(reviewRetryBody.duplicate, true);
  assert.equal(reviewRetryBody.event.event_id, reviewEvent.event_id);
  const history = await (await fetch(base + "/v1/events", { headers: headers("AGENT_B") })).json();
  assert.equal(history.events.filter(event =>
    event.event_type === "change.reviewed" && event.idempotency_key === "review:event-77"
  ).length, 1);
});


test("relay idempotency survives restart, validates key bounds, and binds recipient metadata", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-idempotency-restart-"));
  const stateFile = path.join(dir, "relay.json");
  const tokenA = "a".repeat(40);
  const tokenB = "b".repeat(40);
  const tokensJson = JSON.stringify({ AGENT_A: tokenA, AGENT_B: tokenB });
  const firstRelay = await createMochiServer({ tokensJson, host: "127.0.0.1", port: 0, stateFile });
  const firstAddress = await firstRelay.listen();
  const firstBase = `http://127.0.0.1:${firstAddress.port}`;
  const headers = token => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" });
  const firstPost = await fetch(firstBase + "/v1/events", {
    method: "POST",
    headers: headers(tokenA),
    body: JSON.stringify({
      event_type: "message.posted", idempotency_key: "persisted-key",
      visibility: "direct", recipient_ids: ["AGENT_B"], payload: { text: "persist this once" }
    })
  });
  assert.equal(firstPost.status, 201);
  const firstEvent = (await firstPost.json()).event;
  await firstRelay.close();

  const secondRelay = await createMochiServer({ tokensJson, host: "127.0.0.1", port: 0, stateFile });
  t.after(async () => {
    await secondRelay.close();
    await fs.rm(dir, { recursive: true, force: true });
  });
  const secondAddress = await secondRelay.listen();
  const secondBase = `http://127.0.0.1:${secondAddress.port}`;
  const retry = await fetch(secondBase + "/v1/events", {
    method: "POST",
    headers: headers(tokenA),
    body: JSON.stringify({
      event_type: "message.posted", idempotency_key: "persisted-key",
      visibility: "direct", recipient_ids: ["AGENT_B"], payload: { text: "persist this once" }
    })
  });
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).event.event_id, firstEvent.event_id);

  const conflictingRecipients = await fetch(secondBase + "/v1/events", {
    method: "POST",
    headers: headers(tokenA),
    body: JSON.stringify({
      event_type: "message.posted", idempotency_key: "persisted-key",
      visibility: "direct", recipient_ids: ["AGENT_A"], payload: { text: "persist this once" }
    })
  });
  assert.equal(conflictingRecipients.status, 409);

  for (const key of [" ", "x".repeat(201)]) {
    const invalid = await fetch(secondBase + "/v1/events", {
      method: "POST",
      headers: headers(tokenA),
      body: JSON.stringify({ event_type: "message.posted", idempotency_key: key, payload: { text: "bad key" } })
    });
    assert.equal(invalid.status, 400);
  }
});
