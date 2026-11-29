-- Mochi SQLite migration 002: explicit thread membership and privacy boundaries.
-- Existing senders and recipients are backfilled so previously stored history remains accessible.

CREATE TABLE thread_members (
  thread_id TEXT NOT NULL REFERENCES threads(thread_id),
  principal_id TEXT NOT NULL REFERENCES principals(principal_id),
  member_role TEXT NOT NULL DEFAULT 'member' CHECK(member_role IN ('owner','member')),
  joined_at TEXT NOT NULL,
  added_by TEXT NOT NULL REFERENCES principals(principal_id),
  PRIMARY KEY(thread_id, principal_id)
) STRICT;

CREATE INDEX thread_members_principal ON thread_members(principal_id, thread_id);

INSERT INTO thread_members(thread_id,principal_id,member_role,joined_at,added_by)
SELECT thread_id,created_by,'owner',created_at,created_by
FROM threads;

INSERT OR IGNORE INTO thread_members(thread_id,principal_id,member_role,joined_at,added_by)
SELECT m.thread_id,m.sender_principal_id,'member',m.created_at,t.created_by
FROM messages m JOIN threads t ON t.thread_id=m.thread_id;

INSERT OR IGNORE INTO thread_members(thread_id,principal_id,member_role,joined_at,added_by)
SELECT m.thread_id,m.recipient_principal_id,'member',m.created_at,t.created_by
FROM messages m JOIN threads t ON t.thread_id=m.thread_id;
