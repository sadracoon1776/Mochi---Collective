import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("./agent-state.mjs", import.meta.url));

async function fixture(t, row) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-agent-state-cli-"));
  const statePath = path.join(dir, "agent.json");
  await fs.writeFile(statePath, JSON.stringify({
    schema_version: 3,
    completed_event_ids: [],
    deliveries: { "event-cli": row }
  }, null, 2));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return statePath;
}

function invoke(statePath, ...args) {
  return spawnSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
    env: { ...process.env, MOCHI_STATE_FILE: statePath }
  });
}

test("state CLI lists acknowledgement dead letters and their diagnostics", async (t) => {
  const statePath = await fixture(t, {
    event: { event_id: "event-cli", event_type: "message.posted", sequence: 9 },
    status: "ack_dead_letter",
    attempt_count: 1,
    ack_attempt_count: 4,
    last_ack_error: { code: "http_403", message: "recipient is not authorized" },
    error_history: []
  });
  const result = invoke(statePath, "list");
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout);
  assert.equal(output.failures.length, 1);
  assert.equal(output.failures[0].status, "ack_dead_letter");
  assert.equal(output.failures[0].ack_attempt_count, 4);
  assert.equal(output.failures[0].last_ack_error.code, "http_403");
});

test("state CLI requeues acknowledgement dead letters as ack_pending", async (t) => {
  const statePath = await fixture(t, {
    event: { event_id: "event-cli", event_type: "message.posted", sequence: 9 },
    status: "ack_dead_letter",
    attempt_count: 2,
    ack_attempt_count: 4,
    last_ack_error: { code: "http_403", message: "old error" },
    requeue_count: 0,
    error_history: []
  });
  const result = invoke(statePath, "requeue", "event-cli");
  assert.equal(result.status, 0, result.stderr);
  const saved = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(saved.deliveries["event-cli"].status, "ack_pending");
  assert.equal(saved.deliveries["event-cli"].ack_attempt_count, 0);
  assert.equal(saved.deliveries["event-cli"].last_ack_error, null);
  assert.equal(saved.deliveries["event-cli"].requeue_count, 1);
});

test("state CLI refuses to requeue legacy deliveries missing from relay history", async (t) => {
  const statePath = await fixture(t, {
    event: { event_id: "event-cli", event_type: "message.posted" },
    status: "blocked",
    migration_warning: {
      code: "legacy_event_missing_from_relay_history",
      message: "operator review required"
    },
    error_history: []
  });
  const result = invoke(statePath, "requeue", "event-cli");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /legacy_event_missing_requires_manual_reconciliation/);
  const saved = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(saved.deliveries["event-cli"].status, "blocked");
});
