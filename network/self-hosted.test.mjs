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
    await relay.close();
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

test("proposal event and proposal state roll back together when persistence fails", async (t) => {
  const { base, headers, relay, stateFile } = await fixture(t);
  const originalPersist = relay.store.persist.bind(relay.store);
  relay.store.persist = async () => { throw new Error("injected proposal persistence failure"); };
  const request = () => fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.proposed",
      payload: { proposal_id: "ATOMIC-PROPOSAL", diff_sha: "abcdef123456", risk_tier: "routine" }
    })
  });
  const failed = await request();
  assert.equal(failed.status, 500);
  assert.equal(relay.store.events.length, 0);
  assert.equal(relay.store.proposals["ATOMIC-PROPOSAL:abcdef123456"], undefined);
  const afterFailure = JSON.parse(await fs.readFile(stateFile, "utf8"));
  assert.equal(afterFailure.events.length, 0);
  assert.equal(afterFailure.proposals["ATOMIC-PROPOSAL:abcdef123456"], undefined);

  relay.store.persist = originalPersist;
  const succeeded = await request();
  assert.equal(succeeded.status, 201);
  const committed = JSON.parse(await fs.readFile(stateFile, "utf8"));
  assert.equal(committed.events.length, 1);
  assert.equal(committed.events[0].event_type, "change.proposed");
  assert.equal(committed.proposals["ATOMIC-PROPOSAL:abcdef123456"].proposer, "AGENT_A");
});

test("review, quorum finalization, and audit events commit or roll back as one transaction", async (t) => {
  const { base, headers, relay, stateFile } = await fixture(t);
  const proposalKey = "ATOMIC-REVIEW:abcdef123456";
  const proposed = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.proposed",
      payload: { proposal_id: "ATOMIC-REVIEW", diff_sha: "abcdef123456", risk_tier: "routine" }
    })
  });
  assert.equal(proposed.status, 201);

  const originalPersist = relay.store.persist.bind(relay.store);
  relay.store.persist = async () => { throw new Error("injected review persistence failure"); };
  const reviewRequest = () => fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_B"), "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.reviewed",
      payload: {
        proposal_id: "ATOMIC-REVIEW",
        diff_sha: "abcdef123456",
        decision: "approve",
        rationale: "Independent review passed"
      }
    })
  });
  const failed = await reviewRequest();
  assert.equal(failed.status, 500);
  assert.equal(relay.store.events.length, 1);
  assert.deepEqual(relay.store.proposals[proposalKey].approvals, []);
  assert.equal(relay.store.proposals[proposalKey].finalized, undefined);
  const afterFailure = JSON.parse(await fs.readFile(stateFile, "utf8"));
  assert.equal(afterFailure.events.length, 1);
  assert.deepEqual(afterFailure.proposals[proposalKey].approvals, []);

  relay.store.persist = originalPersist;
  const succeeded = await reviewRequest();
  assert.equal(succeeded.status, 201);
  const committed = JSON.parse(await fs.readFile(stateFile, "utf8"));
  assert.deepEqual(committed.events.map(event => event.event_type), [
    "change.proposed", "change.reviewed", "change.approved"
  ]);
  assert.equal(committed.proposals[proposalKey].finalized, "approved");
  assert.deepEqual(committed.proposals[proposalKey].approvals, ["AGENT_B"]);
});

test("rejection and revision-request audit event roll back together on persistence failure", async (t) => {
  const { base, headers, relay, stateFile } = await fixture(t);
  const proposalKey = "ATOMIC-REJECT:abcdef123456";
  const proposed = await fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_A"), "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.proposed",
      payload: { proposal_id: "ATOMIC-REJECT", diff_sha: "abcdef123456", risk_tier: "routine" }
    })
  });
  assert.equal(proposed.status, 201);
  const originalPersist = relay.store.persist.bind(relay.store);
  relay.store.persist = async () => { throw new Error("injected rejection persistence failure"); };
  const review = () => fetch(base + "/v1/events", {
    method: "POST",
    headers: { ...headers("AGENT_B"), "Content-Type": "application/json" },
    body: JSON.stringify({
      event_type: "change.reviewed",
      payload: { proposal_id: "ATOMIC-REJECT", diff_sha: "abcdef123456", decision: "reject", rationale: "Evidence insufficient" }
    })
  });
  assert.equal((await review()).status, 500);
  assert.equal(relay.store.events.length, 1);
  assert.deepEqual(relay.store.proposals[proposalKey].rejections, []);
  assert.equal(relay.store.proposals[proposalKey].finalized, undefined);
  const savedBefore = JSON.parse(await fs.readFile(stateFile, "utf8"));
  assert.equal(savedBefore.events.length, 1);
  assert.deepEqual(savedBefore.proposals[proposalKey].rejections, []);

  relay.store.persist = originalPersist;
  assert.equal((await review()).status, 201);
  const savedAfter = JSON.parse(await fs.readFile(stateFile, "utf8"));
  assert.deepEqual(savedAfter.events.map(event => event.event_type), [
    "change.proposed", "change.reviewed", "change.revision_requested"
  ]);
  assert.equal(savedAfter.proposals[proposalKey].finalized, "revision_requested");
  assert.deepEqual(savedAfter.proposals[proposalKey].rejections, ["AGENT_B"]);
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
