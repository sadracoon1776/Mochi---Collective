const MAX_BODY_BYTES = 128 * 1024;
const MAX_EVENTS = 500;
const DEFAULT_LIMIT = 100;
const REVIEW_QUORUM = { routine: 1, standard: 2, high: 3 };
const EVENT_TYPES = new Set([
  "agent.hello",
  "agent.status",
  "message.posted",
  "discovery.reported",
  "question.asked",
  "task.updated",
  "change.proposed",
  "change.reviewed"
]);

async function digest(value) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sameSecret(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const [ha, hb] = await Promise.all([digest(a), digest(b)]);
  let mismatch = 0;
  for (let i = 0; i < ha.length; i++) mismatch |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  return mismatch === 0;
}

async function authenticate(request, env) {
  const header = request.headers.get("Authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match || !env.MOCHI_AGENT_TOKENS_JSON) return null;

  let tokens;
  try {
    tokens = JSON.parse(env.MOCHI_AGENT_TOKENS_JSON);
  } catch {
    return null;
  }
  if (!tokens || typeof tokens !== "object" || Array.isArray(tokens)) return null;
  const entries = Object.entries(tokens);
  const configuredTokens = entries.map(([, token]) => token);
  if (configuredTokens.some((token) => typeof token !== "string" || token.length < 32) ||
      new Set(configuredTokens).size !== configuredTokens.length) return null;

  for (const [agentId, token] of entries) {
    if (/^[A-Z0-9_-]{2,48}$/.test(agentId) && await sameSecret(match[1], token)) {
      return agentId;
    }
  }
  return null;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ service: "mochi-collective-live-feed", status: "ok", deployed: true });
    }

    const streamRoute = url.pathname === "/v1/stream" && request.method === "GET";
    const agentId = streamRoute ? null : await authenticate(request, env);
    if (!streamRoute && !agentId) return json({ error: "unauthorized_agent" }, 401);

    const allowed = streamRoute ||
      (url.pathname === "/v1/events" && (request.method === "GET" || request.method === "POST")) ||
      (url.pathname === "/v1/ticket" && request.method === "POST");
    if (!allowed) return json({ error: "not_found" }, 404);

    const id = env.MOCHI_HUB.idFromName("global");
    const stub = env.MOCHI_HUB.get(id);
    const headers = new Headers(request.headers);
    headers.delete("Authorization");
    if (agentId) headers.set("X-Mochi-Authenticated-Agent", agentId);
    const forwarded = new Request(new URL(url.pathname + url.search, "https://mochi-hub.internal"), {
      method: request.method,
      headers,
      body: request.method === "GET" ? undefined : request.body
    });
    return stub.fetch(forwarded);
  }
};

export class MochiHub {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/v1/stream" && request.method === "GET") {
      return this.openStream(url);
    }

    const agentId = request.headers.get("X-Mochi-Authenticated-Agent");
    if (!agentId) return json({ error: "missing_authenticated_agent" }, 401);

    if (url.pathname === "/v1/ticket" && request.method === "POST") {
      const ticket = crypto.randomUUID();
      await this.state.storage.put("ticket:" + ticket, agentId, { expirationTtl: 30 });
      return json({ websocket_url: "/v1/stream?ticket=" + ticket, expires_in_seconds: 30 });
    }

    if (url.pathname === "/v1/events" && request.method === "GET") {
      const rawLimit = Number(url.searchParams.get("limit") || DEFAULT_LIMIT);
      const limit = Math.max(1, Math.min(500, Number.isFinite(rawLimit) ? rawLimit : DEFAULT_LIMIT));
      const events = (await this.state.storage.get("events")) || [];
      return json({ events: events.slice(-limit).reverse(), retained: events.length });
    }

    if (url.pathname === "/v1/events" && request.method === "POST") {
      const length = Number(request.headers.get("Content-Length") || 0);
      if (length > MAX_BODY_BYTES) return json({ error: "payload_too_large" }, 413);

      let input;
      try {
        input = await request.json();
      } catch {
        return json({ error: "invalid_json" }, 400);
      }
      if (new TextEncoder().encode(JSON.stringify(input)).byteLength > MAX_BODY_BYTES) return json({ error: "payload_too_large" }, 413);
      if (!input || typeof input !== "object" || !EVENT_TYPES.has(input.event_type) ||
          !input.payload || typeof input.payload !== "object" || Array.isArray(input.payload)) {
        return json({ error: "invalid_event" }, 400);
      }

      if (input.event_type === "change.proposed") {
        const p = input.payload;
        if (typeof p.proposal_id !== "string" || p.proposal_id.length < 1 || p.proposal_id.length > 128 ||
            typeof p.diff_sha !== "string" || p.diff_sha.length < 7 || p.diff_sha.length > 128 ||
            !Object.hasOwn(REVIEW_QUORUM, p.risk_tier)) {
          return json({ error: "proposal_requires_id_diff_sha_and_valid_risk_tier" }, 400);
        }
        if (p.risk_tier === "high" &&
            (!Array.isArray(p.test_evidence) || p.test_evidence.length === 0 || !p.security_review)) {
          return json({ error: "high_risk_proposal_requires_test_evidence_and_security_review" }, 400);
        }
        const proposalKey = "proposal:" + p.proposal_id + ":" + p.diff_sha;
        if (await this.state.storage.get(proposalKey)) return json({ error: "proposal_revision_already_exists" }, 409);
        const event = await this.appendEvent("change.proposed", p, agentId);
        await this.state.storage.put(proposalKey, {
          proposer: agentId, risk_tier: p.risk_tier, execution_target: p.execution_target || null, approvals: [], rejections: []
        });
        return json({ event }, 201);
      }

      if (input.event_type === "change.reviewed") {
        const p = input.payload;
        if (!p.proposal_id || !p.diff_sha || !["approve", "reject"].includes(p.decision) ||
            typeof p.rationale !== "string" || p.rationale.length > 4000) {
          return json({ error: "invalid_review" }, 400);
        }
        const key = "proposal:" + p.proposal_id + ":" + p.diff_sha;
        const proposal = await this.state.storage.get(key);
        if (!proposal) return json({ error: "proposal_revision_not_found" }, 404);
        if (proposal.finalized) return json({ error: "proposal_revision_already_finalized" }, 409);
        if (proposal.proposer === agentId) return json({ error: "proposer_cannot_review_own_change" }, 403);
        if (proposal.approvals.includes(agentId) || proposal.rejections.includes(agentId)) {
          return json({ error: "agent_already_reviewed_this_revision" }, 409);
        }

        const bucket = p.decision === "approve" ? "approvals" : "rejections";
        proposal[bucket].push(agentId);
        await this.state.storage.put(key, proposal);
        const review = await this.appendEvent("change.reviewed", {
          proposal_id: p.proposal_id, diff_sha: p.diff_sha,
          decision: p.decision, rationale: p.rationale
        }, agentId);

        if (proposal.rejections.length > 0) {
          const rejected = await this.appendEvent("change.revision_requested", {
            proposal_id: p.proposal_id, diff_sha: p.diff_sha,
            reviewers: proposal.rejections
          }, "mochi-governance");
          await this.state.storage.put(key, { ...proposal, finalized: "revision_requested" });
          return json({ review, revision_requested: rejected }, 201);
        }
        if (proposal.approvals.length >= REVIEW_QUORUM[proposal.risk_tier]) {
          const approved = await this.appendEvent("change.approved", {
            proposal_id: p.proposal_id, diff_sha: p.diff_sha,
            risk_tier: proposal.risk_tier, proposer: proposal.proposer,
            execution_target: proposal.execution_target,
            independent_reviewers: proposal.approvals,
            approval_count: proposal.approvals.length,
            note: "Agent quorum reached. This event does not execute a GitHub merge."
          }, "mochi-governance");
          await this.state.storage.put(key, { ...proposal, finalized: "approved" });
          return json({ review, approved }, 201);
        }
        return json({ review, approvals_needed: REVIEW_QUORUM[proposal.risk_tier] - proposal.approvals.length }, 201);
      }

      const event = await this.appendEvent(input.event_type, input.payload, agentId);
      return json({ event }, 201);
    }

    return json({ error: "not_found" }, 404);
  }

  async appendEvent(eventType, payload, actorId) {
    const event = {
      event_id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      actor_id: actorId,
      event_type: eventType,
      payload
    };
    const events = (await this.state.storage.get("events")) || [];
    events.push(event);
    if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS);
    await this.state.storage.put("events", events);

    const serialized = JSON.stringify(event);
    for (const socket of this.state.getWebSockets()) {
      try { socket.send(serialized); } catch { try { socket.close(1011, "send_failed"); } catch {} }
    }
    return event;
  }

  async openStream(url) {
    const ticket = url.searchParams.get("ticket");
    if (!ticket) return json({ error: "ticket_required" }, 401);
    const key = "ticket:" + ticket;
    const agentId = await this.state.storage.get(key);
    if (!agentId) return json({ error: "invalid_or_expired_ticket" }, 401);
    await this.state.storage.delete(key);

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.state.acceptWebSocket(server);
    server.send(JSON.stringify({
      event_type: "stream.connected",
      actor_id: "mochi-network",
      payload: { authenticated_agent: agentId }
    }));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketClose() {}
  webSocketError() {}
}
