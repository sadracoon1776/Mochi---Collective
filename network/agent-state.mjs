#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";

const agentId = process.env.MOCHI_AGENT_ID;
const statePath = path.resolve(process.env.MOCHI_STATE_FILE ||
  (agentId ? `./.mochi-state-${agentId}.json` : ""));
if (!process.env.MOCHI_STATE_FILE && !agentId) {
  throw new Error("Set MOCHI_STATE_FILE or MOCHI_AGENT_ID to select the agent state file");
}

async function readState() {
  try {
    return JSON.parse(await fs.readFile(statePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return { schema_version: 3, completed_event_ids: [], deliveries: {} };
    throw error;
  }
}

async function writeState(state) {
  await fs.mkdir(path.dirname(statePath), { recursive: true });
  const temp = statePath + ".tmp";
  await fs.writeFile(temp, JSON.stringify(state, null, 2), { mode: 0o600 });
  await fs.chmod(temp, 0o600);
  await fs.rename(temp, statePath);
}

const [command, eventId] = process.argv.slice(2);
const state = await readState();
state.deliveries ||= {};

if (command === "list") {
  const failures = Object.entries(state.deliveries)
    .filter(([, row]) => ["blocked", "dead_letter", "ack_dead_letter"].includes(row?.status))
    .map(([id, row]) => ({
      event_id: id,
      event_type: row.event?.event_type || "unknown",
      status: row.status,
      attempt_count: row.attempt_count || 0,
      total_attempts: row.total_attempts || row.attempt_count || 0,
      ack_attempt_count: row.ack_attempt_count || 0,
      requeue_count: row.requeue_count || 0,
      last_error: row.last_error || row.last_ack_error || null,
      last_ack_error: row.last_ack_error || null,
      migration_warning: row.migration_warning || null,
      error_history: Array.isArray(row.error_history) ? row.error_history.slice(-20) : [],
      updated_at: row.updated_at || null
    }));
  console.log(JSON.stringify({
    state_file: statePath,
    legacy_handled_ids_unverified: state.legacy_handled_ids_unverified === true,
    legacy_handled_ids_count: Number.isInteger(state.legacy_handled_ids_count) ? state.legacy_handled_ids_count : 0,
    failures
  }, null, 2));
} else if (command === "requeue" && eventId) {
  const row = state.deliveries[eventId];
  if (!row) throw new Error("delivery_not_found");
  if (row.migration_warning?.code === "legacy_event_missing_from_relay_history") {
    throw new Error("legacy_event_missing_requires_manual_reconciliation");
  }
  if (row.migration_warning?.code === "legacy_event_missing_from_relay_history") {
    throw new Error("legacy_event_missing_requires_manual_reconciliation");
  }
  if (!["blocked", "dead_letter", "ack_dead_letter"].includes(row.status)) {
    throw new Error(`delivery_not_requeueable: ${row.status}`);
  }
  if (row.status === "ack_dead_letter") {
    row.status = "ack_pending";
    row.ack_attempt_count = 0;
    row.last_ack_error = null;
  } else {
    row.status = "pending";
    row.attempt_count = 0;
    row.last_error = null;
  }
  row.requeue_count = (row.requeue_count || 0) + 1;
  row.next_attempt_at = null;
  row.requeued_at = new Date().toISOString();
  row.updated_at = row.requeued_at;
  await writeState(state);
  console.log(JSON.stringify({ event_id: eventId, status: row.status, requeue_count: row.requeue_count }, null, 2));
} else {
  console.error("Usage: node agent-state.mjs list | requeue <event_id>");
  process.exitCode = 2;
}
