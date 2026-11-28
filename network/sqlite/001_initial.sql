-- Mochi SQLite migration 001: local-first operational foundation
-- SQLite 3.37+ (STRICT tables). Apply with foreign_keys=ON and WAL mode.
-- This migration is additive and intentionally does not import legacy JSON.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  migration_id TEXT PRIMARY KEY,
  checksum_sha256 TEXT NOT NULL CHECK(length(checksum_sha256) = 64),
  applied_at TEXT NOT NULL
) STRICT;

CREATE TABLE principals (
  principal_id TEXT PRIMARY KEY,
  display_label TEXT NOT NULL,
  principal_kind TEXT NOT NULL CHECK(principal_kind IN ('agent','operator','system')),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','disabled')),
  created_at TEXT NOT NULL
) STRICT;

CREATE TABLE adapters (
  adapter_id TEXT PRIMARY KEY,
  principal_id TEXT NOT NULL REFERENCES principals(principal_id),
  adapter_kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'configured' CHECK(status IN ('configured','connected','degraded','disabled')),
  last_authenticated_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(adapter_id, principal_id)
) STRICT;

CREATE TABLE threads (
  thread_id TEXT PRIMARY KEY,
  title TEXT,
  created_by TEXT NOT NULL REFERENCES principals(principal_id),
  privacy_class TEXT NOT NULL DEFAULT 'shared'
    CHECK(privacy_class IN ('shared','operator_only','agent_private')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE TABLE messages (
  message_id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES threads(thread_id),
  correlation_id TEXT,
  sender_principal_id TEXT NOT NULL REFERENCES principals(principal_id),
  recipient_principal_id TEXT NOT NULL REFERENCES principals(principal_id),
  message_type TEXT NOT NULL CHECK(message_type IN ('message','task','reply','receipt','system')),
  schema_version INTEGER NOT NULL CHECK(schema_version > 0),
  content_json TEXT NOT NULL CHECK(json_valid(content_json)),
  content_sha256 TEXT NOT NULL CHECK(length(content_sha256) = 64),
  source_adapter_id TEXT REFERENCES adapters(adapter_id),
  source_ref TEXT,
  privacy_class TEXT NOT NULL DEFAULT 'shared'
    CHECK(privacy_class IN ('shared','operator_only','agent_private')),
  created_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  supersedes_message_id TEXT REFERENCES messages(message_id)
) STRICT;

CREATE INDEX messages_thread_created ON messages(thread_id, created_at, message_id);
CREATE INDEX messages_recipient_created ON messages(recipient_principal_id, created_at);
CREATE INDEX messages_correlation ON messages(correlation_id) WHERE correlation_id IS NOT NULL;

CREATE TABLE deliveries (
  delivery_id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES messages(message_id),
  recipient_principal_id TEXT NOT NULL REFERENCES principals(principal_id),
  adapter_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN (
    'queued','leased','accepted','processed','retry_wait','dead_letter','cancelled'
  )),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count >= 0),
  next_attempt_at TEXT,
  lease_owner TEXT,
  lease_expires_at TEXT,
  accepted_at TEXT,
  processed_at TEXT,
  last_error_code TEXT,
  last_error_summary TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(message_id, recipient_principal_id, adapter_id),
  FOREIGN KEY(adapter_id, recipient_principal_id)
    REFERENCES adapters(adapter_id, principal_id)
) STRICT;

CREATE INDEX deliveries_inbox_state ON deliveries(recipient_principal_id, state, created_at);
CREATE INDEX deliveries_retry ON deliveries(state, next_attempt_at) WHERE state IN ('retry_wait','queued');

CREATE TABLE operational_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  actor_principal_id TEXT REFERENCES principals(principal_id),
  message_id TEXT REFERENCES messages(message_id),
  delivery_id TEXT REFERENCES deliveries(delivery_id),
  correlation_id TEXT,
  details_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(details_json)),
  created_at TEXT NOT NULL
) STRICT;

CREATE INDEX operational_events_created ON operational_events(created_at, event_id);
CREATE INDEX operational_events_correlation ON operational_events(correlation_id) WHERE correlation_id IS NOT NULL;

CREATE TABLE sync_outbox (
  sync_job_id TEXT PRIMARY KEY,
  object_kind TEXT NOT NULL CHECK(object_kind IN ('message','thread','artifact','knowledge_record','snapshot_manifest')),
  object_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  privacy_class TEXT NOT NULL CHECK(privacy_class = 'shared'),
  state TEXT NOT NULL DEFAULT 'pending'
    CHECK(state IN ('pending','leased','committed','verified','retry_wait','dead_letter','excluded')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count >= 0),
  next_attempt_at TEXT,
  lease_owner TEXT,
  lease_expires_at TEXT,
  remote_commit_sha TEXT,
  object_sha256 TEXT CHECK(object_sha256 IS NULL OR length(object_sha256) = 64),
  last_error_code TEXT,
  last_error_summary TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE INDEX sync_outbox_ready ON sync_outbox(state, next_attempt_at)
  WHERE state IN ('pending','retry_wait');

CREATE TABLE backup_receipts (
  receipt_id TEXT PRIMARY KEY,
  sync_job_id TEXT NOT NULL UNIQUE REFERENCES sync_outbox(sync_job_id),
  remote_repository TEXT NOT NULL,
  remote_commit_sha TEXT NOT NULL,
  manifest_path TEXT NOT NULL,
  manifest_sha256 TEXT NOT NULL CHECK(length(manifest_sha256) = 64),
  verified_at TEXT NOT NULL,
  verification_result TEXT NOT NULL CHECK(verification_result IN ('verified','failed'))
) STRICT;

CREATE TABLE artifacts (
  artifact_id TEXT PRIMARY KEY,
  relative_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_length INTEGER NOT NULL CHECK(byte_length >= 0),
  content_sha256 TEXT NOT NULL CHECK(length(content_sha256) = 64),
  privacy_class TEXT NOT NULL CHECK(privacy_class IN ('shared','operator_only','agent_private')),
  created_by TEXT NOT NULL REFERENCES principals(principal_id),
  created_at TEXT NOT NULL,
  UNIQUE(relative_path),
  UNIQUE(content_sha256, privacy_class)
) STRICT;

-- Immutable source records: corrections are new linked rows, not edits.
CREATE TRIGGER messages_no_update
BEFORE UPDATE ON messages BEGIN
  SELECT RAISE(ABORT, 'messages are immutable; append a correction');
END;

CREATE TRIGGER messages_no_delete
BEFORE DELETE ON messages BEGIN
  SELECT RAISE(ABORT, 'messages are immutable; use an audited retention workflow');
END;

CREATE TRIGGER operational_events_no_update
BEFORE UPDATE ON operational_events BEGIN
  SELECT RAISE(ABORT, 'operational events are append-only');
END;

CREATE TRIGGER operational_events_no_delete
BEFORE DELETE ON operational_events BEGIN
  SELECT RAISE(ABORT, 'operational events are append-only');
END;

-- The application inserts this marker only after verifying the migration file hash.
-- Migration runner must wrap DDL + marker insert in one transaction.
