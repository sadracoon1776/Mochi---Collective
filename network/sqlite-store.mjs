import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_MIGRATION = fileURLToPath(new URL('./sqlite/001_initial.sql', import.meta.url));
const THREAD_MEMBERS_MIGRATION = fileURLToPath(new URL('./sqlite/002_thread_members.sql', import.meta.url));
const now = () => new Date().toISOString();
const sha256 = value => createHash('sha256').update(value).digest('hex');

function stableJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(',')}}`;
}

function requiredString(value, name) {
  if (typeof value !== 'string' || !value.trim()) throw new TypeError(`${name} must be a non-empty string`);
  return value;
}

export function openMochiStore({ dbPath = './state/mochi.sqlite', migrationPath = DEFAULT_MIGRATION } = {}) {
  if (dbPath !== ':memory:') {
    dbPath = path.resolve(dbPath);
    mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (dbPath !== ':memory:') db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');

  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; }
    catch (error) { try { db.exec('ROLLBACK'); } catch {} throw error; }
  }

  function recordEvent(eventType, { actorId = null, messageId = null, deliveryId = null, correlationId = null, details = {} } = {}) {
    db.prepare(`INSERT INTO operational_events
      (event_id,event_type,actor_principal_id,message_id,delivery_id,correlation_id,details_json,created_at)
      VALUES (?,?,?,?,?,?,?,?)`).run(randomUUID(), eventType, actorId, messageId, deliveryId, correlationId, stableJson(details), now());
  }

  async function initialize() {
    db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
      migration_id TEXT PRIMARY KEY, checksum_sha256 TEXT NOT NULL CHECK(length(checksum_sha256)=64), applied_at TEXT NOT NULL
    ) STRICT`);
    const migrations = [
      ['001_initial', migrationPath],
      ['002_thread_members', THREAD_MEMBERS_MIGRATION]
    ];
    const results = [];
    for (const [migrationId, filePath] of migrations) {
      const sql = await readFile(filePath, 'utf8');
      const checksum = sha256(sql);
      const prior = db.prepare('SELECT checksum_sha256 FROM schema_migrations WHERE migration_id=?').get(migrationId);
      if (prior) {
        if (prior.checksum_sha256 !== checksum) throw new Error('migration_checksum_mismatch: ' + migrationId);
        results.push({ migrationId, alreadyApplied: true, checksum });
        continue;
      }
      transaction(() => {
        db.exec(sql);
        db.prepare('INSERT INTO schema_migrations(migration_id,checksum_sha256,applied_at) VALUES(?,?,?)')
          .run(migrationId, checksum, now());
      });
      results.push({ migrationId, alreadyApplied: false, checksum });
    }
    return { alreadyApplied: results.every(item => item.alreadyApplied), migrations: results };
  }

  function addPrincipal({ id, label, kind = 'agent', createdAt = now() }) {
    requiredString(id, 'id'); requiredString(label, 'label');
    db.prepare('INSERT INTO principals(principal_id,display_label,principal_kind,created_at) VALUES(?,?,?,?)')
      .run(id, label, kind, createdAt);
  }

  function addAdapter({ id, principalId, kind = 'local', createdAt = now() }) {
    requiredString(id, 'id'); requiredString(principalId, 'principalId');
    db.prepare('INSERT INTO adapters(adapter_id,principal_id,adapter_kind,created_at) VALUES(?,?,?,?)')
      .run(id, principalId, kind, createdAt);
  }

  function createThread({ id = randomUUID(), title = null, createdBy, privacyClass = 'shared', createdAt = now() }) {
    requiredString(createdBy, 'createdBy');
    return transaction(() => {
      const creator = db.prepare('SELECT principal_kind,status FROM principals WHERE principal_id=?').get(createdBy);
      if (!creator || creator.status !== 'active') throw new Error('creator_not_active');
      if (!['shared', 'operator_only', 'agent_private'].includes(privacyClass)) throw new Error('invalid_privacy_class');
      if (privacyClass === 'operator_only' && creator.principal_kind !== 'operator') throw new Error('operator_only_thread_requires_operator');
      if (privacyClass === 'agent_private' && creator.principal_kind !== 'agent') throw new Error('agent_private_thread_requires_agent');
      db.prepare(`INSERT INTO threads(thread_id,title,created_by,privacy_class,created_at,updated_at)
        VALUES(?,?,?,?,?,?)`).run(id, title, createdBy, privacyClass, createdAt, createdAt);
      db.prepare(`INSERT INTO thread_members(thread_id,principal_id,member_role,joined_at,added_by)
        VALUES(?,?,?,?,?)`).run(id, createdBy, 'owner', createdAt, createdBy);
      return id;
    });
  }

  function getThread(threadId) {
    return db.prepare('SELECT * FROM threads WHERE thread_id=?').get(requiredString(threadId, 'threadId')) || null;
  }

  function getPrincipal(principalId) {
    return db.prepare('SELECT * FROM principals WHERE principal_id=?').get(requiredString(principalId, 'principalId')) || null;
  }

  function getAdapterPrincipal(adapterId) {
    return db.prepare(`SELECT a.adapter_id,a.principal_id,a.status AS adapter_status,
      p.principal_kind,p.status AS principal_status
      FROM adapters a JOIN principals p ON p.principal_id=a.principal_id WHERE a.adapter_id=?`)
      .get(requiredString(adapterId, 'adapterId')) || null;
  }

  function isThreadMember({ threadId, principalId }) {
    return Boolean(db.prepare('SELECT 1 FROM thread_members WHERE thread_id=? AND principal_id=?')
      .get(requiredString(threadId, 'threadId'), requiredString(principalId, 'principalId')));
  }

  function addThreadMember({ threadId, principalId, addedBy, memberRole = 'member', joinedAt = now() }) {
    requiredString(threadId, 'threadId'); requiredString(principalId, 'principalId'); requiredString(addedBy, 'addedBy');
    if (!['owner', 'member'].includes(memberRole)) throw new TypeError('invalid_member_role');
    const thread = db.prepare('SELECT created_by,privacy_class FROM threads WHERE thread_id=?').get(threadId);
    const actor = db.prepare('SELECT principal_kind,status FROM principals WHERE principal_id=?').get(addedBy);
    const principal = db.prepare('SELECT principal_kind,status FROM principals WHERE principal_id=?').get(principalId);
    if (!thread) throw new Error('thread_not_found');
    if (!actor || actor.status !== 'active' || (thread.created_by !== addedBy && actor.principal_kind !== 'operator')) {
      throw new Error('thread_membership_admin_required');
    }
    if (!principal || principal.status !== 'active') throw new Error('principal_not_found');
    if (thread.privacy_class === 'operator_only' && principal.principal_kind !== 'operator') {
      throw new Error('operator_only_thread_requires_operator');
    }
    if (thread.privacy_class === 'agent_private' && principal.principal_kind !== 'agent') {
      throw new Error('agent_private_thread_requires_agent');
    }
    const result = db.prepare(`INSERT OR IGNORE INTO thread_members(thread_id,principal_id,member_role,joined_at,added_by)
      VALUES(?,?,?,?,?)`).run(threadId, principalId, memberRole, joinedAt, addedBy);
    return { threadId, principalId, duplicate: result.changes === 0 };
  }

  function enqueueMessage(input) {
    const messageId = requiredString(input.messageId ?? randomUUID(), 'messageId');
    const threadId = requiredString(input.threadId, 'threadId');
    const senderId = requiredString(input.senderId, 'senderId');
    const recipientId = requiredString(input.recipientId, 'recipientId');
    const adapterId = requiredString(input.adapterId, 'adapterId');
    if (input.content === undefined) throw new TypeError('content is required');
    const contentJson = stableJson(input.content);
    const contentHash = sha256(contentJson);
    const createdAt = input.createdAt ?? now();
    const requestedPrivacyClass = input.privacyClass;
    return transaction(() => {
      const thread = db.prepare('SELECT privacy_class FROM threads WHERE thread_id=?').get(threadId);
      if (!thread) throw new Error('thread_not_found');
      const privacyClass = requestedPrivacyClass ?? thread.privacy_class;
      if (!['shared', 'operator_only', 'agent_private'].includes(privacyClass)) throw new Error('invalid_privacy_class');
      if (!db.prepare('SELECT 1 FROM thread_members WHERE thread_id=? AND principal_id=?').get(threadId, senderId)) {
        throw new Error('sender_not_thread_member');
      }
      if (!db.prepare('SELECT 1 FROM thread_members WHERE thread_id=? AND principal_id=?').get(threadId, recipientId)) {
        throw new Error('recipient_not_thread_member');
      }
      if (thread.privacy_class !== 'shared' && privacyClass !== thread.privacy_class) {
        throw new Error('message_privacy_cannot_be_less_restrictive_than_thread');
      }
      const sender = db.prepare('SELECT principal_kind,status FROM principals WHERE principal_id=?').get(senderId);
      const recipient = db.prepare('SELECT principal_kind,status FROM principals WHERE principal_id=?').get(recipientId);
      if (!sender || sender.status !== 'active' || !recipient || recipient.status !== 'active') {
        throw new Error('sender_or_recipient_inactive');
      }
      if (privacyClass === 'operator_only' && (sender.principal_kind !== 'operator' || recipient.principal_kind !== 'operator')) {
        throw new Error('operator_only_thread_requires_operator');
      }
      if (privacyClass === 'agent_private' && (sender.principal_kind !== 'agent' || recipient.principal_kind !== 'agent')) {
        throw new Error('agent_private_thread_requires_agent');
      }
      const existing = db.prepare('SELECT content_sha256,thread_id,sender_principal_id,recipient_principal_id,privacy_class FROM messages WHERE message_id=?').get(messageId);
      if (existing) {
        if (existing.content_sha256 !== contentHash || existing.thread_id !== threadId ||
            existing.sender_principal_id !== senderId || existing.recipient_principal_id !== recipientId || existing.privacy_class !== privacyClass) {
          throw new Error('message_id_conflict: existing message differs from retry');
        }
        const delivery = db.prepare('SELECT delivery_id,state FROM deliveries WHERE message_id=? AND recipient_principal_id=? AND adapter_id=?')
          .get(messageId, recipientId, adapterId);
        if (!delivery) throw new Error('message_id_conflict: retry uses a different delivery adapter');
        return { messageId, deliveryId: delivery.delivery_id, duplicate: true };
      }
      const adapter = db.prepare('SELECT principal_id,status FROM adapters WHERE adapter_id=?').get(adapterId);
      if (!adapter || adapter.status === 'disabled' || adapter.principal_id !== recipientId) {
        throw new Error('recipient_adapter_mismatch_or_disabled');
      }
      db.prepare(`INSERT INTO messages(message_id,thread_id,correlation_id,sender_principal_id,recipient_principal_id,
        message_type,schema_version,content_json,content_sha256,source_adapter_id,source_ref,privacy_class,created_at,received_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
          messageId, threadId, input.correlationId ?? null, senderId, recipientId,
          input.messageType ?? 'message', input.schemaVersion ?? 1, contentJson, contentHash,
          input.sourceAdapterId ?? null, input.sourceRef ?? null, privacyClass, createdAt, input.receivedAt ?? createdAt
        );
      const deliveryId = randomUUID();
      db.prepare(`INSERT INTO deliveries(delivery_id,message_id,recipient_principal_id,adapter_id,state,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?)`).run(deliveryId, messageId, recipientId, adapterId, 'queued', createdAt, createdAt);
      recordEvent('message.queued', { actorId: senderId, messageId, deliveryId, correlationId: input.correlationId ?? null });
      if (privacyClass === 'shared') {
        db.prepare(`INSERT INTO sync_outbox(sync_job_id,object_kind,object_id,idempotency_key,privacy_class,object_sha256,created_at,updated_at)
          VALUES(?,?,?,?,?,?,?,?)`).run(randomUUID(), 'message', messageId, `message:${messageId}`, 'shared', contentHash, createdAt, createdAt);
      }
      return { messageId, deliveryId, duplicate: false };
    });
  }

  function listInbox({ recipientId, adapterId, states = ['queued','retry_wait','leased'], limit = 50 }) {
    requiredString(recipientId, 'recipientId');
    const allowed = new Set(['queued','leased','accepted','processed','retry_wait','dead_letter','cancelled']);
    if (!Array.isArray(states) || !states.length || states.some(s => !allowed.has(s))) throw new TypeError('invalid states');
    const marks = states.map(() => '?').join(',');
    const params = [recipientId, ...(adapterId ? [adapterId] : []), ...states, Math.max(1, Math.min(200, Number(limit) || 50))];
    return db.prepare(`SELECT m.message_id,m.thread_id,m.sender_principal_id,m.recipient_principal_id,m.message_type,
      m.content_json,m.content_sha256,m.privacy_class,m.created_at,d.delivery_id,d.adapter_id,d.state,d.attempt_count
      FROM deliveries d JOIN messages m ON m.message_id=d.message_id
      WHERE d.recipient_principal_id=? ${adapterId ? 'AND d.adapter_id=?' : ''} AND d.state IN (${marks})
      ORDER BY d.created_at,d.delivery_id LIMIT ?`).all(...params).map(row => ({ ...row, content: JSON.parse(row.content_json) }));
  }

  function claimNextDelivery({ recipientId, adapterId, workerId, leaseSeconds = 30 }) {
    requiredString(recipientId, 'recipientId'); requiredString(adapterId, 'adapterId'); requiredString(workerId, 'workerId');
    const timestamp = now();
    const expiry = new Date(Date.now() + Math.max(5, Math.min(3600, leaseSeconds)) * 1000).toISOString();
    return transaction(() => {
      const row = db.prepare(`SELECT delivery_id,message_id FROM deliveries
        WHERE recipient_principal_id=? AND adapter_id=? AND (
          state IN ('queued','retry_wait') AND (next_attempt_at IS NULL OR next_attempt_at<=?) OR
          state='leased' AND lease_expires_at<=?
        ) ORDER BY created_at,delivery_id LIMIT 1`).get(recipientId, adapterId, timestamp, timestamp);
      if (!row) return null;
      db.prepare(`UPDATE deliveries SET state='leased',attempt_count=attempt_count+1,lease_owner=?,lease_expires_at=?,
        next_attempt_at=NULL,updated_at=? WHERE delivery_id=?`).run(workerId, expiry, timestamp, row.delivery_id);
      recordEvent('delivery.leased', { messageId: row.message_id, deliveryId: row.delivery_id, details: { workerId, leaseExpiresAt: expiry } });
      return db.prepare('SELECT * FROM deliveries WHERE delivery_id=?').get(row.delivery_id);
    });
  }

  function transitionDelivery({ deliveryId, to, workerId = null, errorCode = null, errorSummary = null, retryAt = null }) {
    requiredString(deliveryId, 'deliveryId');
    const transitions = {
      accepted: new Set(['leased']), processed: new Set(['accepted']), retry_wait: new Set(['leased']),
      dead_letter: new Set(['leased','retry_wait']), cancelled: new Set(['queued','retry_wait'])
    };
    if (!transitions[to]) throw new TypeError(`unsupported transition: ${to}`);
    return transaction(() => {
      const current = db.prepare('SELECT * FROM deliveries WHERE delivery_id=?').get(deliveryId);
      if (!current) throw new Error('delivery_not_found');
      if (!transitions[to].has(current.state)) throw new Error(`invalid_delivery_transition: ${current.state}->${to}`);
      if (['accepted','retry_wait','dead_letter'].includes(to) && !workerId) throw new Error('worker_id_required');
      if (['accepted','retry_wait','dead_letter'].includes(to) && current.lease_owner !== workerId) throw new Error('lease_owner_mismatch');
      const timestamp = now();
      db.prepare(`UPDATE deliveries SET state=?,accepted_at=CASE WHEN ?='accepted' THEN ? ELSE accepted_at END,
        processed_at=CASE WHEN ?='processed' THEN ? ELSE processed_at END,
        next_attempt_at=?,lease_owner=NULL,lease_expires_at=NULL,last_error_code=?,last_error_summary=?,updated_at=?
        WHERE delivery_id=?`).run(to, to, timestamp, to, timestamp, to === 'retry_wait' ? retryAt : null,
        errorCode, errorSummary, timestamp, deliveryId);
      recordEvent(`delivery.${to}`, { messageId: current.message_id, deliveryId, details: { errorCode, errorSummary } });
      return db.prepare('SELECT * FROM deliveries WHERE delivery_id=?').get(deliveryId);
    });
  }

  return { db, initialize, addPrincipal, addAdapter, createThread, getThread, getPrincipal, getAdapterPrincipal, isThreadMember, addThreadMember, enqueueMessage, listInbox, claimNextDelivery, transitionDelivery,
    close() { db.close(); } };
}
