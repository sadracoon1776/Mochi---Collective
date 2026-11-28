#!/usr/bin/env node
/**
 * Self-hosted Mochi event relay for Node.js 22+ on the Windows PC-first host.
 * Bind to loopback by default for local use; secure any explicitly configured private-network exposure.
 */
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";

const MAX_BODY_BYTES = 128 * 1024;
const MAX_PAGE_SIZE = 500;
const MAX_ACKED_HISTORY = 500;
const MAX_INDEX_ENTRIES = 10000;
const DEFAULT_LIMIT = 100;
const REVIEW_QUORUM = { routine: 1, standard: 2, high: 3 };
const EVENT_TYPES = new Set([
  "agent.hello", "agent.status", "message.posted", "discovery.reported",
  "question.asked", "task.updated", "change.proposed", "change.reviewed"
]);

function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}

function loadTokens(raw) {
  let tokens;
  try { tokens = JSON.parse(raw || ""); } catch { throw new Error("MOCHI_AGENT_TOKENS_JSON must be valid JSON"); }
  if (!tokens || typeof tokens !== "object" || Array.isArray(tokens) || !Object.keys(tokens).length) {
    throw new Error("MOCHI_AGENT_TOKENS_JSON must be a non-empty object of agent IDs to tokens");
  }
  const entries = Object.entries(tokens);
  const values = entries.map(([, token]) => token);
  if (entries.some(([id, token]) => !/^[A-Z0-9_-]{2,48}$/.test(id) || typeof token !== "string" || token.length < 32) ||
      new Set(values).size !== values.length) {
    throw new Error("Every agent needs a valid ID and a unique token of at least 32 characters");
  }
  return new Map(entries);
}

function authenticate(req, tokens) {
  const match = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const supplied = Buffer.from(match[1]);
  for (const [agentId, expectedValue] of tokens) {
    const expected = Buffer.from(expectedValue);
    if (supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected)) return agentId;
  }
  return null;
}

async function readJson(req) {
  const declared = Number(req.headers["content-length"] || 0);
  if (declared > MAX_BODY_BYTES) throw Object.assign(new Error("payload_too_large"), { status: 413 });
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("payload_too_large"), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("invalid_json"), { status: 400 }); }
}

function stableJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
}

function visibleTo(event, agentId, requiredRecipients = null) {
  // Pre-policy history is normalized to shared during store initialization.
  if (event?.visibility === undefined || event.visibility === "shared") {
    const required = requiredRecipients?.[event.event_id];
    return Array.isArray(required) ? required.includes(agentId) : true;
  }
  if (event.visibility !== "direct" || !Array.isArray(event.recipient_ids)) return false;
  return event.recipient_ids.includes(agentId);
}

class RelayStore {
  constructor(filePath, agentIds = []) {
    this.filePath = filePath;
    this.agentIds = [...agentIds];
    this.events = [];
    this.proposals = {};
    this.consumerCursors = {};
    this.requiredRecipients = {};
    this.compactedEvents = {};
    this.idempotencyIndex = {};
    this.fetchCursors = {};
    this.nextSequence = 1;
    this.lock = Promise.resolve();
  }

  async init() {
    try {
      const saved = JSON.parse(await fs.readFile(this.filePath, "utf8"));
      this.events = Array.isArray(saved.events) ? saved.events : [];
      this.proposals = saved.proposals && typeof saved.proposals === "object" ? saved.proposals : {};
      this.consumerCursors = saved.consumer_cursors && typeof saved.consumer_cursors === "object" ? saved.consumer_cursors : {};
      this.requiredRecipients = saved.required_recipients && typeof saved.required_recipients === "object" ? saved.required_recipients : {};
      this.compactedEvents = saved.compacted_event_index && typeof saved.compacted_event_index === "object" ? saved.compacted_event_index : {};
      this.idempotencyIndex = saved.idempotency_index && typeof saved.idempotency_index === "object" ? saved.idempotency_index : {};
      this.nextSequence = Number.isSafeInteger(saved.next_sequence) && saved.next_sequence > 0 ? saved.next_sequence : 1;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    for (const agentId of this.agentIds) {
      if (!Number.isSafeInteger(this.consumerCursors[agentId]) || this.consumerCursors[agentId] < 0) {
        this.consumerCursors[agentId] = 0;
      }
    }

    for (const event of this.events) {
      if (event.visibility === undefined) event.visibility = "shared";
      if (!Number.isSafeInteger(event.sequence) || event.sequence < 1) event.sequence = this.nextSequence;
      this.nextSequence = Math.max(this.nextSequence, event.sequence + 1);
      if (!this.requiredRecipients[event.event_id]) {
        this.requiredRecipients[event.event_id] = event.visibility === "direct"
          ? [...(event.recipient_ids || [])]
          : [...this.agentIds];
      }
      if (event.idempotency_key) this.indexIdempotency(event);
    }
    await this.compact();
    await this.persist();
  }

  serial(fn) {
    const next = this.lock.then(fn);
    this.lock = next.catch(() => {});
    return next;
  }

  transaction(fn) {
    return this.serial(async () => {
      const snapshot = structuredClone({
        events: this.events,
        proposals: this.proposals,
        consumerCursors: this.consumerCursors,
        requiredRecipients: this.requiredRecipients,
        compactedEvents: this.compactedEvents,
        idempotencyIndex: this.idempotencyIndex,
        fetchCursors: this.fetchCursors,
        nextSequence: this.nextSequence
      });
      try {
        const result = await fn();
        await this.persist();
        return result;
      } catch (error) {
        this.events = snapshot.events;
        this.proposals = snapshot.proposals;
        this.consumerCursors = snapshot.consumerCursors;
        this.requiredRecipients = snapshot.requiredRecipients;
        this.compactedEvents = snapshot.compactedEvents;
        this.idempotencyIndex = snapshot.idempotencyIndex;
        this.fetchCursors = snapshot.fetchCursors;
        this.nextSequence = snapshot.nextSequence;
        throw error;
      }
    });
  }

  cursor(agentId) {
    return Number(this.consumerCursors[agentId] || 0);
  }

  idempotencyHash(eventType, payload, visibility, recipientIds) {
    return crypto.createHash("sha256").update(stableJson({
      event_type: eventType,
      payload,
      visibility,
      recipient_ids: [...recipientIds].sort()
    })).digest("hex");
  }

  idempotencyKeyFor(actorId, key) {
    return JSON.stringify([actorId, key]);
  }

  indexIdempotency(event) {
    if (!event.idempotency_key) return;
    const indexKey = this.idempotencyKeyFor(event.actor_id, event.idempotency_key);
    this.idempotencyIndex[indexKey] = {
      payload_hash: this.idempotencyHash(
        event.event_type, event.payload, event.visibility || "shared", event.recipient_ids || []
      ),
      event: {
        event_id: event.event_id,
        sequence: event.sequence,
        created_at: event.created_at,
        actor_id: event.actor_id,
        event_type: event.event_type,
        visibility: event.visibility || "shared",
        ...(event.recipient_ids ? { recipient_ids: event.recipient_ids } : {}),
        idempotency_key: event.idempotency_key
      }
    };
    const keys = Object.keys(this.idempotencyIndex);
    while (keys.length > MAX_INDEX_ENTRIES) delete this.idempotencyIndex[keys.shift()];
  }

  findIdempotent(actorId, key) {
    return this.idempotencyIndex[this.idempotencyKeyFor(actorId, key)] || null;
  }

  async persist() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const temp = this.filePath + ".tmp";
    await fs.writeFile(temp, JSON.stringify({
      events: this.events,
      proposals: this.proposals,
      next_sequence: this.nextSequence,
      consumer_cursors: this.consumerCursors,
      required_recipients: this.requiredRecipients,
      compacted_event_index: this.compactedEvents,
      idempotency_index: this.idempotencyIndex
    }), { mode: 0o600 });
    await fs.rename(temp, this.filePath);
  }

  async append(eventType, payload, actorId, { visibility = "shared", recipientIds = [], idempotencyKey = null, persist = true } = {}) {
    const event = {
      event_id: crypto.randomUUID(),
      sequence: this.nextSequence++,
      created_at: new Date().toISOString(),
      actor_id: actorId,
      event_type: eventType,
      visibility,
      ...(visibility === "direct" ? { recipient_ids: recipientIds } : {}),
      ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
      payload
    };
    const previousNextSequence = event.sequence;
    const previousIdempotencyIndex = { ...this.idempotencyIndex };
    this.events.push(event);
    this.requiredRecipients[event.event_id] = visibility === "direct" ? [...recipientIds] : [...this.agentIds];
    this.indexIdempotency(event);
    if (persist) {
      try {
        await this.persist();
      } catch (error) {
        this.events = this.events.filter(item => item.event_id !== event.event_id);
        this.nextSequence = previousNextSequence;
        delete this.requiredRecipients[event.event_id];
        this.idempotencyIndex = previousIdempotencyIndex;
        throw error;
      }
    }
    return event;
  }

  eventsAfter(agentId, after, limit) {
    const cursor = this.cursor(agentId);
    if (after > cursor && this.fetchCursors[agentId] !== after) {
      return { error: "invalid_event_cursor" };
    }
    const visible = this.events
      .filter(event => event.sequence > after && visibleTo(event, agentId, this.requiredRecipients))
      .sort((a, b) => a.sequence - b.sequence);
    const events = visible.slice(0, limit);
    const nextCursor = events.length ? events[events.length - 1].sequence : after;
    const hasMore = visible.length > events.length;
    if (hasMore) this.fetchCursors[agentId] = nextCursor;
    else delete this.fetchCursors[agentId];
    return {
      events,
      cursor,
      next_cursor: nextCursor,
      has_more: hasMore,
      retained: visible.length
    };
  }

  async compact() {
    const pending = [];
    const acknowledged = [];
    for (const event of this.events) {
      const recipients = this.requiredRecipients[event.event_id] || [];
      const complete = recipients.every(id => this.cursor(id) >= event.sequence);
      (complete ? acknowledged : pending).push(event);
    }
    const keepAcknowledged = acknowledged.slice(-MAX_ACKED_HISTORY);
    const keepIds = new Set([...pending, ...keepAcknowledged].map(event => event.event_id));
    for (const event of acknowledged) {
      if (keepIds.has(event.event_id)) continue;
      this.compactedEvents[event.event_id] = {
        sequence: event.sequence,
        recipients: [...(this.requiredRecipients[event.event_id] || [])]
      };
      delete this.requiredRecipients[event.event_id];
    }
    const compactedIds = Object.keys(this.compactedEvents);
    while (compactedIds.length > MAX_INDEX_ENTRIES) delete this.compactedEvents[compactedIds.shift()];
    this.events = [...pending, ...keepAcknowledged].sort((a, b) => a.sequence - b.sequence);
  }

  async acknowledge(agentId, eventId) {
    return this.serial(async () => {
      const event = this.events.find(item => item.event_id === eventId);
      if (!event) {
        const compacted = this.compactedEvents[eventId];
        if (compacted && compacted.recipients.includes(agentId) && this.cursor(agentId) >= compacted.sequence) {
          return { acknowledged: true, duplicate: true, cursor: this.cursor(agentId) };
        }
        throw Object.assign(new Error("event_not_found_or_not_acknowledgeable"), { status: 404 });
      }
      if (!visibleTo(event, agentId, this.requiredRecipients)) {
        throw Object.assign(new Error("event_not_addressed_to_agent"), { status: 403 });
      }
      const current = this.cursor(agentId);
      if (event.sequence <= current) {
        return { acknowledged: true, duplicate: true, cursor: current };
      }
      const earlier = this.events.find(item =>
        item.sequence > current && item.sequence < event.sequence && visibleTo(item, agentId, this.requiredRecipients)
      );
      if (earlier) {
        throw Object.assign(new Error("ack_out_of_order"), { status: 409 });
      }
      const previousState = {
        events: this.events,
        consumerCursors: { ...this.consumerCursors },
        fetchCursors: { ...this.fetchCursors },
        requiredRecipients: { ...this.requiredRecipients },
        compactedEvents: { ...this.compactedEvents }
      };
      this.consumerCursors[agentId] = event.sequence;
      if (this.fetchCursors[agentId] !== undefined && this.fetchCursors[agentId] <= event.sequence) {
        delete this.fetchCursors[agentId];
      }
      try {
        await this.compact();
        await this.persist();
      } catch (error) {
        this.events = previousState.events;
        this.consumerCursors = previousState.consumerCursors;
        this.fetchCursors = previousState.fetchCursors;
        this.requiredRecipients = previousState.requiredRecipients;
        this.compactedEvents = previousState.compactedEvents;
        throw error;
      }
      return { acknowledged: true, duplicate: false, cursor: event.sequence };
    });
  }
}

export async function createMochiServer(options = {}) {
  const tokens = options.tokens instanceof Map ? options.tokens : loadTokens(options.tokensJson ?? process.env.MOCHI_AGENT_TOKENS_JSON);
  const store = options.store || new RelayStore(
    options.stateFile || process.env.MOCHI_RELAY_STATE_FILE || "./state/relay.json",
    [...tokens.keys()]
  );
  await store.init();
  const tickets = new Map();
  const sockets = new Map();
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_BODY_BYTES });
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    if (req.method === "GET" && url.pathname === "/health") {
      return json(res, 200, { service: "mochi-collective-live-feed", status: "ok", host: "self-hosted" });
    }
    const streamRoute = req.method === "GET" && url.pathname === "/v1/stream";
    const agentId = streamRoute ? null : authenticate(req, tokens);
    if (!streamRoute && !agentId) return json(res, 401, { error: "unauthorized_agent" });

    if (req.method === "POST" && url.pathname === "/v1/ticket") {
      const ticket = crypto.randomUUID();
      tickets.set(ticket, { agentId, expires: Date.now() + 30000 });
      return json(res, 200, { websocket_url: "/v1/stream?ticket=" + ticket, expires_in_seconds: 30 });
    }
    if (req.method === "GET" && url.pathname === "/v1/events") {
      const rawLimit = Number(url.searchParams.get("limit") || DEFAULT_LIMIT);
      const limit = Math.max(1, Math.min(MAX_PAGE_SIZE, Number.isFinite(rawLimit) ? rawLimit : DEFAULT_LIMIT));
      const result = await store.serial(() => {
        const cursor = store.cursor(agentId);
        const rawAfter = url.searchParams.get("after");
        let after = cursor;
        if (rawAfter !== null) {
          const parsed = Number(rawAfter);
          if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > store.nextSequence - 1) {
            return { error: "invalid_event_cursor" };
          }
          after = Math.max(cursor, parsed);
        }
        return { page: store.eventsAfter(agentId, after, limit) };
      });
      if (result.error) return json(res, 400, { error: result.error });
      if (result.page?.error) return json(res, 400, { error: result.page.error });
      return json(res, 200, result.page);
    }
    if (req.method === "POST" && url.pathname === "/v1/ack") {
      let input;
      try { input = await readJson(req); }
      catch (error) { return json(res, error.status || 400, { error: error.message }); }
      if (!input || typeof input.event_id !== "string" || !input.event_id || input.event_id.length > 128) {
        return json(res, 400, { error: "invalid_acknowledgement" });
      }
      try {
        const result = await store.acknowledge(agentId, input.event_id);
        return json(res, 200, result);
      } catch (error) {
        return json(res, error.status || 500, { error: error.message });
      }
    }
    if (req.method === "POST" && url.pathname === "/v1/events") {
      let input;
      try { input = await readJson(req); }
      catch (error) { return json(res, error.status || 400, { error: error.message }); }
      if (!input || typeof input !== "object" || !EVENT_TYPES.has(input.event_type) ||
          !input.payload || typeof input.payload !== "object" || Array.isArray(input.payload)) {
        return json(res, 400, { error: "invalid_event" });
      }
      if (Object.hasOwn(input, "actor_id") || Object.hasOwn(input, "sender_id")) {
        return json(res, 400, { error: "sender_identity_is_server_derived" });
      }
      if (input.idempotency_key !== undefined &&
          (typeof input.idempotency_key !== "string" || !input.idempotency_key.trim() || input.idempotency_key.length > 200)) {
        return json(res, 400, { error: "invalid_idempotency_key" });
      }
      const idempotencyKey = input.idempotency_key ?? null;
      const visibility = Object.hasOwn(input, "visibility") ? input.visibility : "shared";
      const recipientIds = input.recipient_ids ?? [];
      if (!["shared", "direct"].includes(visibility) || !Array.isArray(recipientIds) ||
          (input.recipient_ids !== undefined && input.visibility === undefined)) {
        return json(res, 400, { error: "invalid_event_visibility" });
      }
      if (visibility === "shared" && input.recipient_ids !== undefined) {
        return json(res, 400, { error: "shared_event_cannot_have_recipients" });
      }
      if (visibility === "direct" && (!recipientIds.length || recipientIds.length > tokens.size ||
          new Set(recipientIds).size !== recipientIds.length ||
          recipientIds.some(id => typeof id !== "string" || !tokens.has(id)))) {
        return json(res, 400, { error: "invalid_event_recipients" });
      }
      if (input.event_type.startsWith("change.") && visibility !== "shared") {
        return json(res, 400, { error: "governance_events_must_be_shared" });
      }
      const eventOptions = { visibility, recipientIds, idempotencyKey };
      try {
        const execute = async () => {
          if (idempotencyKey) {
            const existing = store.findIdempotent(agentId, idempotencyKey);
            if (existing) {
              const idempotentPayload = input.event_type === "change.reviewed"
                ? {
                    proposal_id: input.payload.proposal_id,
                    diff_sha: input.payload.diff_sha,
                    decision: input.payload.decision,
                    rationale: input.payload.rationale
                  }
                : input.payload;
              const expectedHash = store.idempotencyHash(input.event_type, idempotentPayload, visibility, recipientIds);
              if (existing.payload_hash !== expectedHash) {
                return { status: 409, body: { error: "idempotency_key_conflict" } };
              }
              return { status: 200, body: { event: existing.event, duplicate: true }, events: [] };
            }
          }
          if (input.event_type === "change.proposed") {
            const p = input.payload;
            if (typeof p.proposal_id !== "string" || p.proposal_id.length < 1 || p.proposal_id.length > 128 ||
                typeof p.diff_sha !== "string" || p.diff_sha.length < 7 || p.diff_sha.length > 128 ||
                !Object.hasOwn(REVIEW_QUORUM, p.risk_tier)) {
              return { status: 400, body: { error: "proposal_requires_id_diff_sha_and_valid_risk_tier" } };
            }
            if (p.risk_tier === "high" && (!Array.isArray(p.test_evidence) || !p.test_evidence.length || !p.security_review)) {
              return { status: 400, body: { error: "high_risk_proposal_requires_test_evidence_and_security_review" } };
            }
            const key = p.proposal_id + ":" + p.diff_sha;
            if (store.proposals[key]) return { status: 409, body: { error: "proposal_revision_already_exists" } };
            const event = await store.append("change.proposed", p, agentId, { ...eventOptions, persist: false });
            store.proposals[key] = { proposer: agentId, risk_tier: p.risk_tier, execution_target: p.execution_target || null, approvals: [], rejections: [] };
            return { status: 201, body: { event }, events: [event] };
          }
          if (input.event_type === "change.reviewed") {
            const p = input.payload;
            if (!p.proposal_id || !p.diff_sha || !["approve", "reject"].includes(p.decision) ||
                typeof p.rationale !== "string" || p.rationale.length > 4000) {
              return { status: 400, body: { error: "invalid_review" } };
            }
            const key = p.proposal_id + ":" + p.diff_sha;
            const proposal = store.proposals[key];
            if (!proposal) return { status: 404, body: { error: "proposal_revision_not_found" } };
            if (proposal.finalized) return { status: 409, body: { error: "proposal_revision_already_finalized" } };
            if (proposal.proposer === agentId) return { status: 403, body: { error: "proposer_cannot_review_own_change" } };
            if (proposal.approvals.includes(agentId) || proposal.rejections.includes(agentId)) {
              return { status: 409, body: { error: "agent_already_reviewed_this_revision" } };
            }
            const bucket = p.decision === "approve" ? "approvals" : "rejections";
            proposal[bucket].push(agentId);
            const review = await store.append("change.reviewed", {
              proposal_id: p.proposal_id, diff_sha: p.diff_sha, decision: p.decision, rationale: p.rationale
            }, agentId, { ...eventOptions, persist: false });
            const events = [review];
            let body = { review };
            if (proposal.rejections.length) {
              const rejected = await store.append("change.revision_requested", {
                proposal_id: p.proposal_id, diff_sha: p.diff_sha, reviewers: proposal.rejections
              }, "mochi-governance", { persist: false });
              events.push(rejected);
              proposal.finalized = "revision_requested";
              body.revision_requested = rejected;
            } else if (proposal.approvals.length >= REVIEW_QUORUM[proposal.risk_tier]) {
              const approved = await store.append("change.approved", {
                proposal_id: p.proposal_id, diff_sha: p.diff_sha, risk_tier: proposal.risk_tier,
                proposer: proposal.proposer, execution_target: proposal.execution_target,
                independent_reviewers: proposal.approvals, approval_count: proposal.approvals.length,
                note: "Agent quorum reached. This event does not execute a GitHub merge."
              }, "mochi-governance", { persist: false });
              events.push(approved);
              proposal.finalized = "approved";
              body.approved = approved;
            } else {
              body.approvals_needed = REVIEW_QUORUM[proposal.risk_tier] - proposal.approvals.length;
            }
            return { status: 201, body, events };
          }
          const event = await store.append(input.event_type, input.payload, agentId, eventOptions);
          return { status: 201, body: { event }, events: [event] };
        };
        const result = input.event_type.startsWith("change.")
          ? await store.transaction(execute)
          : await store.serial(execute);
        for (const event of result.events || []) {
          const serialized = JSON.stringify(event);
          for (const [socket, subscriberId] of sockets) {
            if (socket.readyState === WebSocket.OPEN && visibleTo(event, subscriberId, store.requiredRecipients)) socket.send(serialized);
          }
        }
        return json(res, result.status, result.body);
      } catch (error) {
        console.error("Relay persistence failure:", error.message);
        return json(res, 500, { error: "relay_internal_error" });
      }
    }
    return json(res, 404, { error: "not_found" });
  });

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname !== "/v1/stream") return socket.destroy();
    const ticket = url.searchParams.get("ticket");
    const record = tickets.get(ticket);
    tickets.delete(ticket);
    if (!record || record.expires < Date.now()) {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      sockets.set(ws, record.agentId);
      ws.on("close", () => sockets.delete(ws));
      ws.on("error", () => sockets.delete(ws));
      ws.send(JSON.stringify({ event_type: "stream.connected", actor_id: "mochi-network", payload: { authenticated_agent: record.agentId } }));
    });
  });

  const host = options.host || process.env.MOCHI_RELAY_HOST || "127.0.0.1";
  const port = Number(options.port ?? process.env.MOCHI_RELAY_PORT ?? 8787);
  return {
    server, store,
    async listen() {
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => { server.off("error", reject); resolve(); });
      });
      return server.address();
    },
    async close() {
      for (const ws of sockets.keys()) ws.close(1001, "relay_shutdown");
      await new Promise(resolve => wss.close(resolve));
      await new Promise(resolve => server.close(resolve));
    }
  };
}

if (import.meta.url === new URL(process.argv[1] ? `file://${path.resolve(process.argv[1])}` : "file:///").href) {
  const relay = await createMochiServer();
  const address = await relay.listen();
  console.log(`Mochi self-hosted relay listening on ${typeof address === "object" ? address.address : address}:${typeof address === "object" ? address.port : ""}`);
  const shutdown = async () => { await relay.close(); process.exit(0); };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
