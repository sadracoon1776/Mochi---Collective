import http from 'node:http';
import crypto from 'node:crypto';

const MAX_BODY_BYTES = 128 * 1024;
const PRIVACY_CLASSES = new Set(['shared', 'operator_only', 'agent_private']);
const MESSAGE_TYPES = new Set(['message', 'task', 'reply', 'receipt', 'system']);
const TRANSITIONS = new Set(['accepted', 'processed', 'retry_wait', 'dead_letter']);

function fail(status, code) {
  const error = new Error(code);
  error.status = status;
  return error;
}

function requiredString(value, name) {
  if (typeof value !== 'string' || !value.trim()) throw fail(400, name + '_required');
  return value;
}

function requestObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw fail(400, 'invalid_request_body');
  return value;
}

function normalizeTokens(tokens) {
  if (typeof tokens === 'string') {
    try { tokens = JSON.parse(tokens); }
    catch { throw new TypeError('adapter tokens must be valid JSON'); }
  }
  if (!tokens) {
    const raw = process.env.MOCHI_SQLITE_ADAPTER_TOKENS_JSON;
    if (!raw) throw new Error('MOCHI_SQLITE_ADAPTER_TOKENS_JSON is required');
    try { tokens = JSON.parse(raw); }
    catch { throw new Error('MOCHI_SQLITE_ADAPTER_TOKENS_JSON must be valid JSON'); }
  }
  if (Array.isArray(tokens) || typeof tokens !== 'object') throw new TypeError('adapter tokens must be an object or Map');
  const entries = tokens instanceof Map ? [...tokens.entries()] : Object.entries(tokens);
  const values = entries.map(([, token]) => token);
  if (!entries.length || entries.some(([id, token]) =>
    typeof id !== 'string' || !id.trim() || typeof token !== 'string' || token.length < 32) ||
    new Set(values).size !== values.length) {
    throw new TypeError('each adapter needs a unique token of at least 32 characters');
  }
  return new Map(entries);
}

function tokenMatches(supplied, expected) {
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function assertPrivacyRole(principalKind, privacyClass) {
  if (privacyClass === 'operator_only' && principalKind !== 'operator') {
    throw fail(403, 'operator_only_thread_requires_operator');
  }
  if (privacyClass === 'agent_private' && principalKind !== 'agent') {
    throw fail(403, 'agent_private_thread_requires_agent');
  }
}

export function createMochiService({ store, tokens }) {
  if (!store) throw new TypeError('store is required');
  const adapterTokens = normalizeTokens(tokens);
  const authenticatedContexts = new WeakSet();

  function authenticate(token) {
    if (typeof token !== 'string' || !token) throw fail(401, 'unauthorized_adapter');
    let adapterId = null;
    for (const [candidateId, expected] of adapterTokens) {
      if (tokenMatches(token, expected)) adapterId = candidateId;
    }
    if (!adapterId) throw fail(401, 'unauthorized_adapter');
    const identity = store.getAdapterPrincipal(adapterId);
    if (!identity || identity.adapter_status === 'disabled' || identity.principal_status !== 'active') {
      throw fail(403, 'adapter_or_principal_disabled');
    }
    const context = Object.freeze({
      adapterId: identity.adapter_id,
      principalId: identity.principal_id,
      principalKind: identity.principal_kind
    });
    authenticatedContexts.add(context);
    return context;
  }

  function requireAuth(context) {
    if (!context || !authenticatedContexts.has(context)) throw fail(401, 'unauthorized_adapter');
    return context;
  }

  function createThread(context, input = {}) {
    const auth = requireAuth(context);
    input = requestObject(input);
    const privacyClass = input.privacyClass ?? 'shared';
    if (!PRIVACY_CLASSES.has(privacyClass)) throw fail(400, 'invalid_privacy_class');
    assertPrivacyRole(auth.principalKind, privacyClass);
    if (input.title !== undefined && input.title !== null &&
        (typeof input.title !== 'string' || input.title.length > 500)) throw fail(400, 'invalid_thread_title');
    const threadId = store.createThread({
      id: input.threadId === undefined ? undefined : requiredString(input.threadId, 'thread_id'),
      title: input.title ?? null,
      createdBy: auth.principalId,
      privacyClass
    });
    return { threadId, privacyClass };
  }

  function addThreadMember(context, threadId, input = {}) {
    const auth = requireAuth(context);
    input = requestObject(input);
    const thread = store.getThread(requiredString(threadId, 'thread_id'));
    if (!thread) throw fail(404, 'thread_not_found');
    if (thread.created_by !== auth.principalId && auth.principalKind !== 'operator') {
      throw fail(403, 'thread_membership_admin_required');
    }
    const principalId = requiredString(input.principalId, 'principal_id');
    const principal = store.getPrincipal(principalId);
    if (!principal || principal.status !== 'active') throw fail(404, 'principal_not_found');
    assertPrivacyRole(principal.principal_kind, thread.privacy_class);
    if (store.isThreadMember({ threadId, principalId })) return { threadId, principalId, duplicate: true };
    store.addThreadMember({ threadId, principalId, addedBy: auth.principalId });
    return { threadId, principalId, duplicate: false };
  }

  function enqueueMessage(context, input = {}) {
    const auth = requireAuth(context);
    input = requestObject(input);
    for (const key of ['senderId', 'senderPrincipalId', 'sender_id', 'sender_principal_id', 'actorId', 'actor_id', 'sourceAdapterId', 'source_adapter_id']) {
      if (Object.hasOwn(input, key)) throw fail(400, 'sender_identity_is_server_derived');
    }
    const threadId = requiredString(input.threadId, 'thread_id');
    const recipientId = requiredString(input.recipientId, 'recipient_id');
    const recipientAdapterId = requiredString(input.recipientAdapterId, 'recipient_adapter_id');
    const thread = store.getThread(threadId);
    if (!thread) throw fail(404, 'thread_not_found');
    if (!store.isThreadMember({ threadId, principalId: auth.principalId })) {
      throw fail(403, 'sender_not_thread_member');
    }
    if (!store.isThreadMember({ threadId, principalId: recipientId })) {
      throw fail(403, 'recipient_not_thread_member');
    }
    const recipient = store.getPrincipal(recipientId);
    const recipientAdapter = store.getAdapterPrincipal(recipientAdapterId);
    if (!recipient || recipient.status !== 'active' || !recipientAdapter ||
        recipientAdapter.principal_id !== recipientId || recipientAdapter.adapter_status === 'disabled') {
      throw fail(403, 'recipient_adapter_not_authorized');
    }
    const privacyClass = input.privacyClass ?? thread.privacy_class;
    if (!PRIVACY_CLASSES.has(privacyClass)) throw fail(400, 'invalid_privacy_class');
    if (thread.privacy_class !== 'shared' && privacyClass !== thread.privacy_class) {
      throw fail(403, 'message_privacy_cannot_be_less_restrictive_than_thread');
    }
    assertPrivacyRole(auth.principalKind, privacyClass);
    assertPrivacyRole(recipient.principal_kind, privacyClass);
    const messageType = input.messageType ?? 'message';
    if (!MESSAGE_TYPES.has(messageType)) throw fail(400, 'invalid_message_type');
    if (input.content === undefined) throw fail(400, 'message_content_required');
    return store.enqueueMessage({
      messageId: input.messageId,
      threadId,
      senderId: auth.principalId,
      recipientId,
      adapterId: recipientAdapterId,
      sourceAdapterId: auth.adapterId,
      correlationId: input.correlationId ?? null,
      messageType,
      schemaVersion: input.schemaVersion ?? 1,
      content: input.content,
      privacyClass,
      sourceRef: input.sourceRef ?? null,
      createdAt: input.createdAt,
      receivedAt: new Date().toISOString()
    });
  }

  function listInbox(context, options = {}) {
    const auth = requireAuth(context);
    options = requestObject(options);
    return store.listInbox({
      recipientId: auth.principalId,
      adapterId: auth.adapterId,
      states: options.states ?? ['queued', 'retry_wait', 'leased'],
      limit: options.limit ?? 50
    });
  }

  function claimNextDelivery(context, options = {}) {
    const auth = requireAuth(context);
    options = requestObject(options);
    const lease = store.claimNextDelivery({
      recipientId: auth.principalId,
      adapterId: auth.adapterId,
      workerId: auth.adapterId,
      leaseSeconds: options.leaseSeconds ?? 30
    });
    if (!lease) return null;
    const message = store.getDeliveryMessage({
      deliveryId: lease.delivery_id,
      recipientId: auth.principalId,
      adapterId: auth.adapterId
    });
    if (!message) throw fail(404, 'delivery_not_found');
    return message;
  }

  function transitionDelivery(context, input = {}) {
    const auth = requireAuth(context);
    input = requestObject(input);
    const deliveryId = requiredString(input.deliveryId, 'delivery_id');
    const to = input.to;
    if (!TRANSITIONS.has(to)) throw fail(400, 'invalid_delivery_transition');
    const scopedDelivery = store.getDeliveryMessage({ deliveryId, recipientId: auth.principalId, adapterId: auth.adapterId });
    if (!scopedDelivery) throw fail(404, 'delivery_not_found');
    return store.transitionDelivery({
      deliveryId,
      recipientId: auth.principalId,
      adapterId: auth.adapterId,
      to,
      workerId: auth.adapterId,
      errorCode: input.errorCode ?? null,
      errorSummary: input.errorSummary ?? null,
      retryAt: input.retryAt ?? null
    });
  }

  return Object.freeze({
    authenticate,
    createThread,
    addThreadMember,
    enqueueMessage,
    listInbox,
    claimNextDelivery,
    transitionDelivery
  });
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw fail(413, 'payload_too_large');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw fail(400, 'invalid_json'); }
}

function respond(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(json),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(json);
}

export function createMochiServiceServer({
  service,
  host = process.env.MOCHI_SQLITE_HOST || '127.0.0.1',
  port = Number(process.env.MOCHI_SQLITE_PORT || 8788)
} = {}) {
  if (!service) throw new TypeError('service is required');
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (req.method === 'GET' && url.pathname === '/health') {
      return respond(res, 200, { service: 'mochi-sqlite-service', status: 'ok', host: 'self-hosted' });
    }
    try {
      const authorization = (req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
      const context = service.authenticate(authorization?.[1] || '');
      if (req.method === 'POST' && url.pathname === '/v1/threads') {
        return respond(res, 201, service.createThread(context, await readJson(req)));
      }
      const memberMatch = url.pathname.match(/^\/v1\/threads\/([^/]+)\/members$/);
      if (req.method === 'POST' && memberMatch) {
        return respond(res, 200, service.addThreadMember(context, decodeURIComponent(memberMatch[1]), await readJson(req)));
      }
      if (req.method === 'POST' && url.pathname === '/v1/messages') {
        return respond(res, 201, service.enqueueMessage(context, await readJson(req)));
      }
      if (req.method === 'GET' && url.pathname === '/v1/inbox') {
        const states = url.searchParams.get('states');
        const limit = Number(url.searchParams.get('limit') || 50);
        return respond(res, 200, service.listInbox(context, {
          ...(states ? { states: states.split(',') } : {}),
          limit
        }));
      }
      if (req.method === 'POST' && url.pathname === '/v1/deliveries/claim') {
        return respond(res, 200, { delivery: service.claimNextDelivery(context, await readJson(req)) });
      }
      const transitionMatch = url.pathname.match(/^\/v1\/deliveries\/([^/]+)\/transition$/);
      if (req.method === 'POST' && transitionMatch) {
        return respond(res, 200, service.transitionDelivery(context, {
          ...await readJson(req),
          deliveryId: decodeURIComponent(transitionMatch[1])
        }));
      }
      return respond(res, 404, { error: 'not_found' });
    } catch (error) {
      return respond(res, error.status || 500, {
        error: error.status ? error.message : 'sqlite_service_internal_error'
      });
    }
  });

  return {
    server,
    async listen() {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => { server.off('error', reject); resolve(); });
      });
      return server.address();
    },
    async close() {
      if (!server.listening) return;
      await new Promise(resolve => server.close(resolve));
    }
  };
}
