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
  const stateFile = path.join(dir, "relay.json");
  let relay = await createMochiServer({
    tokensJson: JSON.stringify({ AGENT_A: "a".repeat(40), AGENT_B: "b".repeat(40) }),
    host: "127.0.0.1", port: 0, stateFile
  });
  const address = await relay.listen();
  let base = `http://127.0.0.1:${address.port}`;
  t.after(async () => {
    try { await relay.close(); } catch {}
    await fs.rm(dir, { recursive: true, force: true });
  });
  const headers = (agent = "AGENT_A") => ({
    Authorization: `Bearer ${agent === "AGENT_A" ? "a".repeat(40) : "b".repeat(40)}`
  });
  return {
    get relay() { return relay; },
    get base() { return base; },
    headers,
    stateFile,
    async replaceRelay(next) {
      relay = next;
      const nextAddress = await relay.listen();
      base = `http://127.0.0.1:${nextAddress.port}`;
    }
  };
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

test("malformed persisted direct events fail closed during relay startup", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-malformed-direct-"));
  const stateFile = path.join(dir, "relay.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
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
  await assert.rejects(createMochiServer({
    tokensJson: JSON.stringify({ AGENT_A: "a".repeat(40), AGENT_B: "b".repeat(40) }),
    host: "127.0.0.1",
    port: 0,
    stateFile
  }), /invalid_relay_direct_recipients/);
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
  assert.deepEqual(relay.store.proposals["P-IDEMPOTENT:abcdef123456"].proposal_payload, proposal.payload);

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


test("relay retains and paginates more than 500 unacknowledged events", async (t) => {
  const { base, headers, relay } = await fixture(t);
  for (let index = 0; index < 510; index += 1) {
    const response = await fetch(base + "/v1/events", {
      method: "POST",
      headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
      body: JSON.stringify({ event_type: "message.posted", payload: { index } })
    });
    assert.equal(response.status, 201, `event ${index}`);
  }

  const first = await (await fetch(base + "/v1/events?limit=500", { headers: headers("AGENT_A") })).json();
  assert.equal(first.events.length, 500);
  assert.equal(first.events[0].sequence, 1);
  assert.equal(first.events[499].sequence, 500);
  assert.equal(first.has_more, true);
  assert.equal(first.next_cursor, 500);
  assert.equal(first.retained, 510);

  const skipped = await fetch(base + "/v1/events?after=501&limit=500", { headers: headers("AGENT_A") });
  assert.equal(skipped.status, 400);
  const second = await (await fetch(base + "/v1/events?after=500&limit=500", { headers: headers("AGENT_A") })).json();
  assert.equal(second.events.length, 10);
  assert.equal(second.events[0].sequence, 501);
  assert.equal(second.events[9].sequence, 510);
  assert.equal(second.has_more, false);
  assert.equal(relay.store.events.length, 510);
});

test("per-agent acknowledgement cursor persists and rejects out-of-order acknowledgements", async (t) => {
  const state = await fixture(t);
  const { base, headers, stateFile, replaceRelay } = state;
  const ids = [];
  for (let index = 0; index < 3; index += 1) {
    const response = await fetch(base + "/v1/events", {
      method: "POST",
      headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
      body: JSON.stringify({ event_type: "message.posted", payload: { index } })
    });
    ids.push((await response.json()).event.event_id);
  }

  const page = await (await fetch(base + "/v1/events?limit=2", { headers: headers("AGENT_A") })).json();
  assert.deepEqual(page.events.map(event => event.sequence), [1, 2]);
  const ack = async (agent, eventId) => fetch(base + "/v1/ack", {
    method: "POST",
    headers: { ...headers(agent), "Content-Type": "application/json" },
    body: JSON.stringify({ event_id: eventId })
  });

  assert.equal((await ack("AGENT_A", ids[1])).status, 409);
  const firstAck = await ack("AGENT_A", ids[0]);
  assert.equal(firstAck.status, 200);
  assert.equal((await firstAck.json()).cursor, 1);
  assert.equal((await ack("AGENT_A", ids[1])).status, 200);
  const duplicateAck = await ack("AGENT_A", ids[0]);
  assert.equal((await duplicateAck.json()).duplicate, true);

  const remaining = await (await fetch(base + "/v1/events?limit=10", { headers: headers("AGENT_A") })).json();
  assert.deepEqual(remaining.events.map(event => event.sequence), [3]);

  await state.relay.close();
  const restarted = await createMochiServer({
    tokensJson: JSON.stringify({ AGENT_A: "a".repeat(40), AGENT_B: "b".repeat(40) }),
    host: "127.0.0.1",
    port: 0,
    stateFile
  });
  await replaceRelay(restarted);

  const afterRestartA = await (await fetch(state.base + "/v1/events", { headers: headers("AGENT_A") })).json();
  assert.deepEqual(afterRestartA.events.map(event => event.sequence), [3]);
  assert.equal(afterRestartA.cursor, 2);
  const afterRestartB = await (await fetch(state.base + "/v1/events", { headers: headers("AGENT_B") })).json();
  assert.deepEqual(afterRestartB.events.map(event => event.sequence), [1, 2, 3]);
  assert.equal(afterRestartB.cursor, 0);
});

test("only addressed recipients may acknowledge direct events", async (t) => {
  const { base, headers } = await fixture(t);
  const direct = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "message.posted",
      visibility: "direct",
      recipient_ids: ["AGENT_B"],
      payload: { text: "B only" }
    })
  });
  const eventId = (await direct.json()).event.event_id;
  const denied = await fetch(base + "/v1/ack", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({ event_id: eventId })
  });
  assert.equal(denied.status, 403);
  const accepted = await fetch(base + "/v1/ack", {
    method: "POST",
    headers: { ...headers("AGENT_B"), "Content-Type": "application/json" },
    body: JSON.stringify({ event_id: eventId })
  });
  assert.equal(accepted.status, 200);
});


test("relay compacts only fully acknowledged events and keeps idempotent ack tombstones", async (t) => {
  const { relay } = await fixture(t);
  const ids = [];
  for (let index = 0; index < 502; index += 1) {
    const event = await relay.store.serial(() => relay.store.append(
      "message.posted",
      { index },
      "AGENT_B",
      { visibility: "direct", recipientIds: ["AGENT_A"] }
    ));
    ids.push(event.event_id);
  }
  assert.equal(relay.store.events.length, 502);
  for (const eventId of ids) await relay.store.acknowledge("AGENT_A", eventId);
  assert.equal(relay.store.events.length, 500);
  assert.ok(relay.store.compactedEvents[ids[0]]);
  assert.ok(relay.store.compactedEvents[ids[1]]);
  const duplicate = await relay.store.acknowledge("AGENT_A", ids[0]);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.cursor, 502);
});


test("failed acknowledgement persistence rolls back the in-memory cursor", async (t) => {
  const { base, headers, relay, stateFile } = await fixture(t);
  const posted = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "message.posted", payload: { text: "ack durability" } })
  });
  const eventId = (await posted.json()).event.event_id;
  const persist = relay.store.persist.bind(relay.store);
  let fail = true;
  relay.store.persist = async () => {
    if (fail) {
      fail = false;
      throw new Error("simulated disk failure");
    }
    return persist();
  };

  const failed = await fetch(base + "/v1/ack", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({ event_id: eventId })
  });
  assert.equal(failed.status, 500);
  assert.equal(relay.store.cursor("AGENT_A"), 0);
  assert.equal(relay.store.events.some(event => event.event_id === eventId), true);
  const beforeRetry = JSON.parse(await fs.readFile(stateFile, "utf8"));
  assert.equal(beforeRetry.consumer_cursors.AGENT_A, 0);

  const retried = await fetch(base + "/v1/ack", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({ event_id: eventId })
  });
  assert.equal(retried.status, 200);
  assert.equal(relay.store.cursor("AGENT_A"), 1);
  const afterRetry = JSON.parse(await fs.readFile(stateFile, "utf8"));
  assert.equal(afterRetry.consumer_cursors.AGENT_A, 1);
});

test("failed event persistence rolls back sequence, event, and idempotency index", async (t) => {
  const { base, headers, relay, stateFile } = await fixture(t);
  const persist = relay.store.persist.bind(relay.store);
  let fail = true;
  relay.store.persist = async () => {
    if (fail) {
      fail = false;
      throw new Error("simulated disk failure");
    }
    return persist();
  };
  const post = () => fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "message.posted",
      idempotency_key: "durability-test:event-1",
      payload: { text: "persist before success" }
    })
  });

  assert.equal((await post()).status, 500);
  assert.equal(relay.store.events.length, 0);
  assert.equal(relay.store.nextSequence, 1);
  assert.equal(relay.store.findIdempotent("AGENT_A", "durability-test:event-1"), null);

  const retry = await post();
  assert.equal(retry.status, 201);
  const event = (await retry.json()).event;
  assert.equal(event.sequence, 1);
  const saved = JSON.parse(await fs.readFile(stateFile, "utf8"));
  assert.equal(saved.events.length, 1);
  assert.equal(saved.events[0].event_id, event.event_id);
  assert.equal(saved.next_sequence, 2);
});

test("shared event recipient set is fixed when the event is created", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-agent-roster-"));
  const stateFile = path.join(dir, "relay.json");
  let relay = await createMochiServer({
    tokensJson: JSON.stringify({ AGENT_A: "a".repeat(40), AGENT_B: "b".repeat(40) }),
    host: "127.0.0.1",
    port: 0,
    stateFile
  });
  let address = await relay.listen();
  let base = `http://127.0.0.1:${address.port}`;
  t.after(async () => {
    await relay.close();
    await fs.rm(dir, { recursive: true, force: true });
  });

  const old = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { Authorization: `Bearer ${"a".repeat(40)}`, "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "message.posted", payload: { text: "before agent C" } })
  });
  const oldId = (await old.json()).event.event_id;
  await relay.close();

  relay = await createMochiServer({
    tokensJson: JSON.stringify({
      AGENT_A: "a".repeat(40),
      AGENT_B: "b".repeat(40),
      AGENT_C: "c".repeat(40)
    }),
    host: "127.0.0.1",
    port: 0,
    stateFile
  });
  address = await relay.listen();
  base = `http://127.0.0.1:${address.port}`;
  const headersC = { Authorization: `Bearer ${"c".repeat(40)}` };
  const beforeJoin = await (await fetch(base + "/v1/events", { headers: headersC })).json();
  assert.equal(beforeJoin.events.some(event => event.event_id === oldId), false);

  const fresh = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { Authorization: `Bearer ${"a".repeat(40)}`, "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "message.posted", payload: { text: "after agent C" } })
  });
  const freshId = (await fresh.json()).event.event_id;
  const afterJoin = await (await fetch(base + "/v1/events", { headers: headersC })).json();
  assert.equal(afterJoin.events.some(event => event.event_id === freshId), true);
});


test("legacy relay history migrates monotonically sequenced shared events", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-legacy-relay-"));
  const stateFile = path.join(dir, "relay.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(stateFile, JSON.stringify({
    events: [
      { event_id: "legacy-1", created_at: "2026-01-01T00:00:00.000Z", actor_id: "AGENT_A", event_type: "message.posted", payload: { n: 1 } },
      { event_id: "legacy-2", created_at: "2026-01-01T00:00:01.000Z", actor_id: "AGENT_B", event_type: "message.posted", payload: { n: 2 } }
    ],
    proposals: {}
  }));
  const relay = await createMochiServer({
    tokensJson: JSON.stringify({ AGENT_A: "a".repeat(40), AGENT_B: "b".repeat(40) }),
    host: "127.0.0.1", port: 0, stateFile
  });
  t.after(async () => relay.close());
  const address = await relay.listen();
  const base = `http://127.0.0.1:${address.port}`;
  const feed = await (await fetch(base + "/v1/events", {
    headers: { Authorization: `Bearer ${"a".repeat(40)}` }
  })).json();
  assert.deepEqual(feed.events.map(event => event.sequence), [1, 2]);
  assert.ok(feed.events.every(event => event.visibility === "shared"));
  const saved = JSON.parse(await fs.readFile(stateFile, "utf8"));
  assert.equal(saved.next_sequence, 3);
  assert.deepEqual(saved.required_recipients["legacy-1"], ["AGENT_A", "AGENT_B"]);
});

test("mixed legacy and sequenced relay history fails closed", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-mixed-relay-"));
  const stateFile = path.join(dir, "relay.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(stateFile, JSON.stringify({
    events: [
      { event_id: "sequenced", sequence: 4, actor_id: "AGENT_A", event_type: "message.posted", payload: {} },
      { event_id: "missing-sequence", actor_id: "AGENT_A", event_type: "message.posted", payload: {} }
    ]
  }));
  await assert.rejects(createMochiServer({
    tokensJson: JSON.stringify({ AGENT_A: "a".repeat(40) }),
    host: "127.0.0.1", port: 0, stateFile
  }), /incomplete_relay_sequence_migration/);
});

test("idempotency index still deduplicates after the original event is compacted", async (t) => {
  const { base, headers, relay } = await fixture(t);
  const original = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_B"), "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "message.posted",
      visibility: "direct",
      recipient_ids: ["AGENT_A"],
      idempotency_key: "compacted-event-key",
      payload: { text: "deduplicate beyond retained feed" }
    })
  });
  assert.equal(original.status, 201);
  const originalEvent = (await original.json()).event;
  const ids = [originalEvent.event_id];
  for (let index = 0; index < 500; index += 1) {
    const event = await relay.store.serial(() => relay.store.append(
      "message.posted", { index }, "AGENT_B", { visibility: "direct", recipientIds: ["AGENT_A"] }
    ));
    ids.push(event.event_id);
  }
  for (const id of ids) await relay.store.acknowledge("AGENT_A", id);
  assert.equal(relay.store.events.length, 500);
  assert.equal(relay.store.events.some(event => event.event_id === originalEvent.event_id), false);
  assert.ok(relay.store.compactedEvents[originalEvent.event_id]);

  const retry = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_B"), "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "message.posted",
      visibility: "direct",
      recipient_ids: ["AGENT_A"],
      idempotency_key: "compacted-event-key",
      payload: { text: "deduplicate beyond retained feed" }
    })
  });
  assert.equal(retry.status, 200);
  const retryBody = await retry.json();
  assert.equal(retryBody.duplicate, true);
  assert.equal(retryBody.event.event_id, originalEvent.event_id);
});


test("read-only history includes acknowledged visible events without advancing cursors", async (t) => {
  const { base, headers, relay } = await fixture(t);
  const shared = await relay.store.serial(() => relay.store.append(
    "message.posted", { text: "shared retained history" }, "AGENT_A"
  ));
  await relay.store.acknowledge("AGENT_A", shared.event_id);
  await relay.store.acknowledge("AGENT_B", shared.event_id);
  const direct = await relay.store.serial(() => relay.store.append(
    "message.posted", { text: "private to B" }, "AGENT_A",
    { visibility: "direct", recipientIds: ["AGENT_B"] }
  ));
  await relay.store.acknowledge("AGENT_B", direct.event_id);

  const historyA = await (await fetch(base + "/v1/history?limit=30", { headers: headers("AGENT_A") })).json();
  const historyB = await (await fetch(base + "/v1/history?limit=30", { headers: headers("AGENT_B") })).json();
  assert.deepEqual(historyA.events.map(event => event.event_id), [shared.event_id]);
  assert.deepEqual(historyB.events.map(event => event.event_id), [direct.event_id, shared.event_id]);

  const feedA = await (await fetch(base + "/v1/events?limit=30", { headers: headers("AGENT_A") })).json();
  assert.deepEqual(feedA.events, []);
  assert.equal(relay.store.cursor("AGENT_A"), shared.sequence);
});


test("approved proposal payload remains available after the proposal event is compacted", async (t) => {
  const { base, headers, relay } = await fixture(t);
  const proposalPayload = {
    proposal_id: "P-RETAINED",
    diff_sha: "abcdef1234567",
    risk_tier: "routine",
    execution_target: "github",
    target_branch: "main",
    commit_message: "Apply approved retained proposal",
    files: [{ path: "network/README.md", base_sha: null, content: "retained proposal payload" }]
  };
  const created = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.proposed",
      idempotency_key: "retained-proposal-key",
      payload: proposalPayload
    })
  });
  assert.equal(created.status, 201);
  const event = (await created.json()).event;
  await relay.store.acknowledge("AGENT_A", event.event_id);
  await relay.store.acknowledge("AGENT_B", event.event_id);

  const laterIds = [];
  for (let index = 0; index < 500; index += 1) {
    const later = await relay.store.serial(() => relay.store.append("message.posted", { index }, "AGENT_A"));
    laterIds.push(later.event_id);
  }
  for (const id of laterIds) {
    await relay.store.acknowledge("AGENT_A", id);
    await relay.store.acknowledge("AGENT_B", id);
  }
  assert.equal(relay.store.events.some(item => item.event_id === event.event_id), false);

  const lookup = await fetch(base + "/v1/proposal?proposal_id=P-RETAINED&diff_sha=abcdef1234567", {
    headers: headers("AGENT_B")
  });
  assert.equal(lookup.status, 200);
  const body = await lookup.json();
  assert.deepEqual(body.proposal, proposalPayload);
  assert.equal(body.proposer, "AGENT_A");
});


test("proposal lookup and review stay bound to the original recipient roster", async (t) => {
  const state = await fixture(t);
  const proposalPayload = {
    proposal_id: "P-ROSTER",
    diff_sha: "abcdef1234567",
    risk_tier: "routine",
    execution_target: "github",
    target_branch: "main",
    files: [{ path: "network/README.md", content: "roster-bound" }]
  };
  const created = await fetch(state.base + "/v1/events", {
    method: "POST",
    headers: { ...state.headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "change.proposed", payload: proposalPayload })
  });
  assert.equal(created.status, 201);

  await state.relay.close();
  const expanded = await createMochiServer({
    tokensJson: JSON.stringify({
      AGENT_A: "a".repeat(40),
      AGENT_B: "b".repeat(40),
      AGENT_C: "c".repeat(40)
    }),
    host: "127.0.0.1",
    port: 0,
    stateFile: state.stateFile
  });
  await state.replaceRelay(expanded);

  const lookupC = await fetch(state.base + "/v1/proposal?proposal_id=P-ROSTER&diff_sha=abcdef1234567", {
    headers: { Authorization: "Bearer " + "c".repeat(40) }
  });
  assert.equal(lookupC.status, 403);
  const reviewC = await fetch(state.base + "/v1/events", {
    method: "POST",
    headers: { Authorization: "Bearer " + "c".repeat(40), "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.reviewed",
      payload: { proposal_id: "P-ROSTER", diff_sha: "abcdef1234567", decision: "approve", rationale: "new agent must not review old roster event" }
    })
  });
  assert.equal(reviewC.status, 403);
  const lookupA = await fetch(state.base + "/v1/proposal?proposal_id=P-ROSTER&diff_sha=abcdef1234567", {
    headers: state.headers("AGENT_A")
  });
  assert.equal(lookupA.status, 200);
});


test("compacted proposal idempotency retry restores payload and recipient snapshot", async (t) => {
  const { base, headers, relay } = await fixture(t);
  const payload = {
    proposal_id: "P-COMPACTED-RETRY",
    diff_sha: "abcdef1234567",
    risk_tier: "routine",
    execution_target: "github",
    target_branch: "main",
    files: [{ path: "network/README.md", content: "restore after compacted retry" }]
  };
  const request = () => fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "change.proposed", idempotency_key: "proposal-recovery-key", payload })
  });
  const created = await request();
  assert.equal(created.status, 201);
  const event = (await created.json()).event;
  await relay.store.acknowledge("AGENT_A", event.event_id);
  await relay.store.acknowledge("AGENT_B", event.event_id);
  for (let index = 0; index < 500; index += 1) {
    const later = await relay.store.serial(() => relay.store.append("message.posted", { index }, "AGENT_A"));
    await relay.store.acknowledge("AGENT_A", later.event_id);
    await relay.store.acknowledge("AGENT_B", later.event_id);
  }
  assert.equal(relay.store.events.some(item => item.event_id === event.event_id), false);
  const legacyProposalRecord = relay.store.proposals["P-COMPACTED-RETRY:abcdef1234567"];
  delete legacyProposalRecord.proposal_payload;
  delete legacyProposalRecord.required_recipients;
  delete legacyProposalRecord.recipient_snapshot_migrated;
  delete legacyProposalRecord.recipient_snapshot_source;

  const retried = await request();
  assert.equal(retried.status, 200);
  assert.equal((await retried.json()).duplicate, true);
  const lookup = await fetch(base + "/v1/proposal?proposal_id=P-COMPACTED-RETRY&diff_sha=abcdef1234567", {
    headers: headers("AGENT_B")
  });
  assert.equal(lookup.status, 200);
  const restored = await lookup.json();
  assert.deepEqual(restored.proposal, payload);
  assert.equal(restored.proposal_payload_migrated, true);
  assert.equal(restored.proposal_payload_source, "idempotency_index_recovery");
  assert.deepEqual(relay.store.proposals["P-COMPACTED-RETRY:abcdef1234567"].required_recipients, ["AGENT_A", "AGENT_B"]);
});


test("legacy proposal payload and recipient snapshot migrate from retained event history", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-legacy-proposal-"));
  const stateFile = path.join(dir, "relay.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const proposalPayload = {
    proposal_id: "P-LEGACY-MIGRATE",
    diff_sha: "abcdef1234567",
    risk_tier: "routine",
    execution_target: "github",
    files: [{ path: "network/README.md", content: "migrated proposal payload" }]
  };
  await fs.writeFile(stateFile, JSON.stringify({
    events: [{
      event_id: "legacy-proposal-event",
      actor_id: "AGENT_A",
      event_type: "change.proposed",
      payload: proposalPayload,
      created_at: "2026-01-01T00:00:00.000Z"
    }],
    proposals: {
      "P-LEGACY-MIGRATE:abcdef1234567": {
        proposer: "AGENT_A",
        risk_tier: "routine",
        execution_target: "github",
        approvals: [],
        rejections: []
      }
    }
  }));
  const relay = await createMochiServer({
    tokensJson: JSON.stringify({ AGENT_A: "a".repeat(40), AGENT_B: "b".repeat(40) }),
    host: "127.0.0.1",
    port: 0,
    stateFile
  });
  t.after(async () => relay.close());
  const address = await relay.listen();
  const response = await fetch("http://127.0.0.1:" + address.port +
    "/v1/proposal?proposal_id=P-LEGACY-MIGRATE&diff_sha=abcdef1234567", {
      headers: { Authorization: "Bearer " + "a".repeat(40) }
    });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.proposal, proposalPayload);
  assert.equal(body.proposal_payload_migrated, true);
  assert.equal(body.recipient_snapshot_migrated, true);
  assert.equal(body.recipient_snapshot_source, "legacy_event_roster_at_migration");
});
