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
  t.after(() => { try { ws.close(); } catch {} });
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
});
