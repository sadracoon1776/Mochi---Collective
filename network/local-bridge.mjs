#!/usr/bin/env node
/**
 * PC-local Mochi message bridge.
 * Uses the SQLite store as the local source of truth; binds to loopback by default.
 * No GitHub dependency and no hosted-ChatGPT tab integration.
 */
import http from "node:http";
import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { openMochiStore } from "./sqlite-store.mjs";

const MAX_BODY = 64 * 1024;
const PRIVACY = new Set(["shared", "operator_only", "agent_private"]);
const MESSAGE_TYPES = new Set(["message", "task", "reply", "receipt", "system"]);

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}
async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error("payload_too_large"), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("invalid_json"), { status: 400 }); }
}
function normalizeIdentities(input) {
  if (!Array.isArray(input) || input.length < 1) throw new Error("identities must be a non-empty array");
  const byToken = new Map();
  const byPrincipal = new Map();
  const adapters = new Set();
  for (const item of input) {
    if (!item || typeof item !== "object" ||
        typeof item.principalId !== "string" || !/^[A-Z0-9_-]{2,48}$/.test(item.principalId) ||
        typeof item.adapterId !== "string" || !/^[A-Z0-9_-]{2,64}$/.test(item.adapterId) ||
        typeof item.token !== "string" || item.token.length < 32 ||
        typeof item.label !== "string" || !item.label.trim()) {
      throw new Error("each identity requires principalId, adapterId, label, and a token of at least 32 characters");
    }
    if (byToken.has(item.token) || adapters.has(item.adapterId)) throw new Error("identity tokens and adapter IDs must be unique");
    const identity = { ...item, kind: item.kind || "agent" };
    byToken.set(item.token, identity);
    adapters.add(item.adapterId);
    byPrincipal.set(item.principalId, identity);
  }
  return { byToken, byPrincipal };
}
function authenticate(req, byToken) {
  const match = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const supplied = Buffer.from(match[1]);
  for (const [token, identity] of byToken) {
    const expected = Buffer.from(token);
    if (supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected)) return identity;
  }
  return null;
}

export async function createLocalBridge(options = {}) {
  const identities = normalizeIdentities(options.identities || JSON.parse(process.env.MOCHI_LOCAL_IDENTITIES_JSON || "[]"));
  const store = options.store || openMochiStore({
    dbPath: options.dbPath || process.env.MOCHI_LOCAL_DB || "./data/mochi.sqlite"
  });
  await store.initialize();

  // Bootstrap only configured identities. Existing IDs must match; never silently relabel.
  for (const identity of identities.byToken.values()) {
    const principal = store.db.prepare("SELECT display_label,principal_kind,status FROM principals WHERE principal_id=?").get(identity.principalId);
    if (!principal) store.addPrincipal({ id: identity.principalId, label: identity.label, kind: identity.kind });
    else if (principal.display_label !== identity.label || principal.principal_kind !== identity.kind) {
      throw new Error("configured_principal_mismatch: " + identity.principalId);
    } else if (principal.status !== "active") {
      throw new Error("configured_principal_disabled: " + identity.principalId);
    }
    const adapter = store.db.prepare("SELECT principal_id,status FROM adapters WHERE adapter_id=?").get(identity.adapterId);
    if (!adapter) store.addAdapter({ id: identity.adapterId, principalId: identity.principalId, kind: "local_http" });
    else if (adapter.principal_id !== identity.principalId) throw new Error("configured_adapter_mismatch: " + identity.adapterId);
    else if (adapter.status === "disabled") throw new Error("configured_adapter_disabled: " + identity.adapterId);
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    if (req.method === "GET" && url.pathname === "/health") {
      return json(res, 200, { service: "mochi-local-bridge", status: "ok", persistence: "sqlite" });
    }
    const identity = authenticate(req, identities.byToken);
    if (!identity) return json(res, 401, { error: "unauthorized_adapter" });

    try {
      if (req.method === "POST" && url.pathname === "/v1/threads") {
        const input = await readJson(req);
        const privacyClass = input.privacyClass || "shared";
        if (!PRIVACY.has(privacyClass)) return json(res, 400, { error: "invalid_privacy_class" });
        if (privacyClass === "operator_only" && identity.kind !== "operator") {
          return json(res, 403, { error: "operator_only_thread_requires_operator" });
        }
        if (privacyClass === "agent_private" && identity.kind !== "agent") {
          return json(res, 403, { error: "agent_private_thread_requires_agent" });
        }
        const threadId = store.createThread({
          createdBy: identity.principalId,
          title: typeof input.title === "string" ? input.title.slice(0, 200) : null,
          privacyClass
        });
        return json(res, 201, { threadId, privacyClass });
      }

      const memberMatch = url.pathname.match(/^\/v1\/threads\/([^/]+)\/members$/);
      if (req.method === "POST" && memberMatch) {
        const threadId = decodeURIComponent(memberMatch[1]);
        const input = await readJson(req);
        const thread = store.getThread(threadId);
        if (!thread) return json(res, 404, { error: "thread_not_found" });
        if (thread.created_by !== identity.principalId && identity.kind !== "operator") {
          return json(res, 403, { error: "thread_membership_admin_required" });
        }
        if (typeof input.principalId !== "string" || !identities.byPrincipal.has(input.principalId)) {
          return json(res, 404, { error: "principal_not_found" });
        }
        const member = store.getPrincipal(input.principalId);
        if (!member || member.status !== "active") return json(res, 404, { error: "principal_not_found" });
        if (thread.privacy_class === "operator_only" && member.principal_kind !== "operator") {
          return json(res, 403, { error: "operator_only_thread_requires_operator" });
        }
        if (thread.privacy_class === "agent_private" && member.principal_kind !== "agent") {
          return json(res, 403, { error: "agent_private_thread_requires_agent" });
        }
        return json(res, 200, store.addThreadMember({
          threadId,
          principalId: input.principalId,
          addedBy: identity.principalId
        }));
      }

      if (req.method === "POST" && url.pathname === "/v1/messages") {
        const input = await readJson(req);
        if (typeof input.recipientId !== "string" || !identities.byPrincipal.has(input.recipientId)) {
          return json(res, 404, { error: "recipient_not_configured" });
        }
        if (!MESSAGE_TYPES.has(input.messageType || "message")) return json(res, 400, { error: "invalid_message_type" });
        if (input.privacyClass !== undefined && !PRIVACY.has(input.privacyClass)) return json(res, 400, { error: "invalid_privacy_class" });
        if (input.content === undefined || typeof input.threadId !== "string") {
          return json(res, 400, { error: "threadId_and_content_required" });
        }
        const thread = store.getThread(input.threadId);
        if (!thread) return json(res, 404, { error: "thread_not_found" });
        if (!store.isThreadMember({ threadId: input.threadId, principalId: identity.principalId })) {
          return json(res, 403, { error: "sender_not_thread_member" });
        }
        if (!store.isThreadMember({ threadId: input.threadId, principalId: input.recipientId })) {
          return json(res, 403, { error: "recipient_not_thread_member" });
        }
        const recipient = identities.byPrincipal.get(input.recipientId);
        if (thread.privacy_class !== "shared" && input.privacyClass !== undefined && input.privacyClass !== thread.privacy_class) {
          return json(res, 403, { error: "message_privacy_cannot_be_less_restrictive_than_thread" });
        }
        const effectivePrivacy = input.privacyClass || thread.privacy_class;
        if (effectivePrivacy === "operator_only" && (identity.kind !== "operator" || recipient.kind !== "operator")) {
          return json(res, 403, { error: "operator_only_thread_requires_operator" });
        }
        if (effectivePrivacy === "agent_private" && (identity.kind !== "agent" || recipient.kind !== "agent")) {
          return json(res, 403, { error: "agent_private_thread_requires_agent" });
        }
        const result = store.enqueueMessage({
          messageId: input.messageId,
          threadId: input.threadId,
          senderId: identity.principalId,
          recipientId: recipient.principalId,
          adapterId: recipient.adapterId,
          sourceAdapterId: identity.adapterId,
          sourceRef: typeof input.sourceRef === "string" ? input.sourceRef.slice(0, 500) : null,
          correlationId: typeof input.correlationId === "string" ? input.correlationId : null,
          messageType: input.messageType || "message",
          privacyClass: effectivePrivacy,
          content: input.content
        });
        return json(res, 201, result);
      }

      if (req.method === "GET" && url.pathname === "/v1/inbox") {
        const limit = Math.max(1, Math.min(200, Number(url.searchParams.get("limit")) || 50));
        const messages = store.listInbox({
          recipientId: identity.principalId,
          adapterId: identity.adapterId,
          limit
        });
        return json(res, 200, { messages });
      }

      if (req.method === "POST" && url.pathname === "/v1/inbox/claim") {
        const lease = store.claimNextDelivery({
          recipientId: identity.principalId,
          adapterId: identity.adapterId,
          workerId: identity.adapterId,
          leaseSeconds: 30
        });
        if (!lease) return json(res, 200, { delivery: null });
        const message = store.db.prepare("SELECT message_id,thread_id,sender_principal_id,recipient_principal_id,message_type,content_json,content_sha256,privacy_class,created_at FROM messages WHERE message_id=?").get(lease.message_id);
        return json(res, 200, { delivery: lease, message: { ...message, content: JSON.parse(message.content_json) } });
      }

      const deliveryMatch = url.pathname.match(/^\/v1\/deliveries\/([0-9a-f-]{36})\/(accepted|processed|retry)$/);
      if (req.method === "POST" && deliveryMatch) {
        const [, deliveryId, action] = deliveryMatch;
        const row = store.db.prepare("SELECT recipient_principal_id,adapter_id FROM deliveries WHERE delivery_id=?").get(deliveryId);
        if (!row) return json(res, 404, { error: "delivery_not_found" });
        if (row.recipient_principal_id !== identity.principalId || row.adapter_id !== identity.adapterId) {
          return json(res, 403, { error: "delivery_not_owned_by_adapter" });
        }
        const input = action === "retry" ? await readJson(req) : {};
        const to = action === "retry" ? "retry_wait" : action;
        const result = store.transitionDelivery({
          deliveryId,
          to,
          workerId: action === "processed" ? null : identity.adapterId,
          errorCode: typeof input.errorCode === "string" ? input.errorCode.slice(0, 100) : null,
          errorSummary: typeof input.errorSummary === "string" ? input.errorSummary.slice(0, 500) : null,
          retryAt: action === "retry" && typeof input.retryAt === "string" ? input.retryAt : null
        });
        return json(res, 200, { delivery: result });
      }
      return json(res, 404, { error: "not_found" });
    } catch (error) {
      return json(res, error.status || 400, { error: error.message });
    }
  });

  const host = options.host || process.env.MOCHI_LOCAL_HOST || "127.0.0.1";
  const port = Number(options.port ?? process.env.MOCHI_LOCAL_PORT ?? 8790);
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
      await new Promise(resolve => server.close(resolve));
      if (!options.store) store.close();
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const bridge = await createLocalBridge();
  const address = await bridge.listen();
  console.log("Mochi local bridge listening on " + address.address + ":" + address.port);
  const shutdown = async () => { await bridge.close(); process.exit(0); };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
