import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { DurableEventProcessor, shouldInvokeModelForEvent } from "./agent-runtime-state.mjs";

async function fixture(t, options = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-agent-state-"));
  const statePath = path.join(dir, "nested", "agent.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const processor = new DurableEventProcessor({
    statePath,
    sleep: async () => {},
    onError: error => { throw error; },
    ...options
  });
  await processor.load();
  return { processor, statePath };
}

let testSequence = 0;
const event = (event_id = "event-001") => ({
  event_id,
  sequence: ++testSequence,
  event_type: "message.posted",
  actor_id: "AGENT_A",
  payload: { text: "durable test" }
});

test("processor persists a delivery before handling and deduplicates completed events", async (t) => {
  let calls = 0;
  const { processor, statePath } = await fixture(t, {
    handleEvent: async current => {
      calls += 1;
      const state = JSON.parse(await fs.readFile(statePath, "utf8"));
      assert.equal(state.deliveries[current.event_id].status, "processing");
      return { status: "completed" };
    }
  });
  await processor.enqueue(event());
  await processor.drain();
  await processor.enqueue(event());
  await processor.drain();
  assert.equal(calls, 1);
  assert.equal(processor.has("event-001"), true);
  const saved = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(saved.deliveries["event-001"].status, "completed");
  assert.ok(saved.completed_event_ids.includes("event-001"));
});

test("missing configuration is blocked, not completed, and operator requeue resumes it", async (t) => {
  let configured = false;
  let calls = 0;
  const { processor } = await fixture(t, {
    handleEvent: async () => {
      calls += 1;
      return configured
        ? { status: "completed" }
        : { status: "blocked", code: "model_not_configured", reason: "Configure a model endpoint and model name" };
    }
  });
  await processor.enqueue(event());
  await processor.drain();
  assert.equal(processor.has("event-001"), true);
  assert.equal(processor.completed.has("event-001"), false);
  assert.equal(processor.listFailures()[0].status, "blocked");

  configured = true;
  const result = await processor.requeue("event-001");
  assert.equal(result.status, "pending");
  await processor.start();
  assert.equal(calls, 2);
  assert.equal(processor.completed.has("event-001"), true);
  assert.equal(processor.listFailures().length, 0);
});

test("transient failure remains retry_wait across restart and is then completed", async (t) => {
  let first;
  // Use a real isolated path and stop during the retry backoff to simulate process exit.
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-retry-restart-"));
  const statePath = path.join(dir, "state", "agent.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  first = new DurableEventProcessor({
    statePath,
    maxAttempts: 3,
    baseDelayMs: 10000,
    handleEvent: async () => { throw new Error("temporary network outage"); },
    sleep: async () => first.stop(),
    onError: error => { throw error; }
  });
  await first.load();
  await first.enqueue(event("retry-event"));
  await first.drain();
  let saved = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(saved.deliveries["retry-event"].status, "retry_wait");
  assert.equal(saved.deliveries["retry-event"].attempt_count, 1);
  assert.equal(saved.completed_event_ids.includes("retry-event"), false);

  const second = new DurableEventProcessor({
    statePath,
    handleEvent: async () => ({ status: "completed" }),
    sleep: async () => {}
  });
  const restored = await second.load();
  assert.equal(restored.restored, 1);
  await second.start();
  saved = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(saved.deliveries["retry-event"].status, "completed");
  assert.equal(saved.deliveries["retry-event"].total_attempts, 2);
});

test("exhausted transient attempts create a durable dead letter with requeue metadata", async (t) => {
  const { processor, statePath } = await fixture(t, {
    maxAttempts: 2,
    handleEvent: async () => { throw new Error("persistent upstream failure"); }
  });
  await processor.enqueue(event("dead-event"));
  await processor.drain();
  const failure = processor.listFailures()[0];
  assert.equal(failure.event_id, "dead-event");
  assert.equal(failure.status, "dead_letter");
  assert.equal(failure.total_attempts, 2);
  assert.equal(failure.last_error.message, "persistent upstream failure");

  await assert.rejects(processor.requeue("missing-event"), /delivery_not_found/);
  const result = await processor.requeue("dead-event");
  assert.equal(result.requeue_count, 1);
  assert.equal(result.status, "pending");
  const saved = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(saved.deliveries["dead-event"].status, "pending");
  assert.equal(saved.deliveries["dead-event"].attempt_count, 0);
  assert.equal(saved.deliveries["dead-event"].total_attempts, 2);
  processor.stop();
});

test("restart recovers an interrupted processing lease as pending", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-processing-recovery-"));
  const statePath = path.join(dir, "agent.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(statePath, JSON.stringify({
    schema_version: 2,
    completed_event_ids: [],
    deliveries: {
      "crashed-event": {
        event: event("crashed-event"),
        status: "processing",
        attempt_count: 1,
        total_attempts: 1,
        requeue_count: 0,
        next_attempt_at: null
      }
    }
  }));
  let handled = 0;
  const processor = new DurableEventProcessor({
    statePath,
    handleEvent: async () => { handled += 1; return { status: "completed" }; },
    sleep: async () => {}
  });
  const result = await processor.load();
  assert.equal(result.restored, 1);
  await processor.start();
  assert.equal(handled, 1);
  assert.equal(processor.completed.has("crashed-event"), true);
});


test("legacy handled_event_ids state migrates without replaying completed work", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-state-migration-"));
  const statePath = path.join(dir, "legacy.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(statePath, JSON.stringify({ handled_event_ids: ["old-event-1", "old-event-2"] }));
  const processor = new DurableEventProcessor({
    statePath,
    handleEvent: async () => { throw new Error("completed legacy event must not run"); },
    sleep: async () => {}
  });
  const result = await processor.load();
  assert.equal(result.completed, 2);
  assert.equal(processor.metadata.legacy_handled_ids_unverified, true);
  assert.equal(processor.metadata.legacy_handled_ids_count, 2);
  assert.equal(processor.has("old-event-1"), true);
  assert.equal(processor.queue.length, 0);
  const saved = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(saved.schema_version, 2);
  assert.ok(saved.completed_event_ids.includes("old-event-2"));
});


test("operator CLI lists dead letters and requeues them without losing history", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-operator-cli-"));
  const statePath = path.join(dir, "agent.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(statePath, JSON.stringify({
    schema_version: 2,
    completed_event_ids: [],
    deliveries: {
      "cli-dead-event": {
        event: event("cli-dead-event"),
        status: "dead_letter",
        attempt_count: 3,
        total_attempts: 3,
        requeue_count: 0,
        next_attempt_at: null,
        last_error: { message: "upstream unavailable" },
        error_history: [{ message: "first failure" }]
      }
    }
  }));
  const script = fileURLToPath(new URL("./agent-state.mjs", import.meta.url));
  const env = { ...process.env, MOCHI_STATE_FILE: statePath };
  const listed = JSON.parse(execFileSync(process.execPath, [script, "list"], { env, encoding: "utf8" }));
  assert.equal(listed.failures.length, 1);
  assert.equal(listed.failures[0].event_id, "cli-dead-event");

  const requeued = JSON.parse(execFileSync(process.execPath, [script, "requeue", "cli-dead-event"], { env, encoding: "utf8" }));
  assert.equal(requeued.status, "pending");
  const saved = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(saved.deliveries["cli-dead-event"].status, "pending");
  assert.equal(saved.deliveries["cli-dead-event"].attempt_count, 0);
  assert.equal(saved.deliveries["cli-dead-event"].total_attempts, 3);
  assert.equal(saved.deliveries["cli-dead-event"].error_history.length, 1);
});


test("runtime state preserves bounded-autonomy metadata during schema migration and updates", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-autonomy-state-"));
  const statePath = path.join(dir, "agent.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(statePath, JSON.stringify({
    handled_event_ids: ["legacy-done"],
    last_autonomy_check_at: "2026-11-29T12:00:00.000Z",
    proactive_action_timestamps: ["2026-11-29T11:00:00.000Z"]
  }));
  const processor = new DurableEventProcessor({
    statePath,
    handleEvent: async () => ({ status: "completed" }),
    sleep: async () => {}
  });
  await processor.load();
  assert.equal(processor.metadata.last_autonomy_check_at, "2026-11-29T12:00:00.000Z");
  assert.deepEqual(processor.metadata.proactive_action_timestamps, ["2026-11-29T11:00:00.000Z"]);
  processor.metadata.last_autonomy_check_at = "2026-11-29T13:00:00.000Z";
  processor.metadata.proactive_action_timestamps.push("2026-11-29T13:00:00.000Z");
  await processor.persist();
  const saved = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(saved.last_autonomy_check_at, "2026-11-29T13:00:00.000Z");
  assert.deepEqual(saved.proactive_action_timestamps, [
    "2026-11-29T11:00:00.000Z", "2026-11-29T13:00:00.000Z"
  ]);
  assert.ok(saved.completed_event_ids.includes("legacy-done"));
});

test("concurrent event intake serializes atomic state-file writes", async (t) => {
  const { processor, statePath } = await fixture(t, {
    handleEvent: async () => ({ status: "completed" })
  });
  await Promise.all(Array.from({ length: 40 }, (_, i) => processor.enqueue(event("parallel-" + i))));
  await processor.drain();
  const saved = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(Object.keys(saved.deliveries).length, 40);
  assert.equal(Object.values(saved.deliveries).filter(row => row.status === "completed").length, 40);
});

test("unknown handler results fail closed into a dead letter instead of successful completion", async (t) => {
  const { processor } = await fixture(t, {
    maxAttempts: 1,
    handleEvent: async () => ({ status: "failed" })
  });
  await processor.enqueue(event("bad-handler-result"));
  await processor.drain();
  assert.equal(processor.listFailures()[0].status, "dead_letter");
  assert.match(processor.listFailures()[0].last_error.message, /handler_must_return_completed_or_blocked/);
});


test("corrupt retry timestamps fail closed instead of retrying immediately", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-invalid-retry-state-"));
  const statePath = path.join(dir, "agent.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(statePath, JSON.stringify({
    schema_version: 2,
    completed_event_ids: [],
    deliveries: {
      "bad-retry": {
        event: event("bad-retry"),
        status: "retry_wait",
        attempt_count: 1,
        total_attempts: 1,
        next_attempt_at: "not-a-timestamp"
      }
    }
  }));
  const processor = new DurableEventProcessor({
    statePath,
    handleEvent: async () => ({ status: "completed" }),
    sleep: async () => {}
  });
  await assert.rejects(processor.load(), /invalid_retry_timestamp/);
});


test("self-authored and non-model events are acknowledged without invoking the model", async (t) => {
  assert.equal(shouldInvokeModelForEvent(event("self-event"), "AGENT_A"), false);
  assert.equal(shouldInvokeModelForEvent({ ...event("hello-event"), event_type: "agent.hello" }, "AGENT_B"), false);
  assert.equal(shouldInvokeModelForEvent(event("peer-event"), "AGENT_B"), true);

  const acknowledged = [];
  const modelInvocations = [];
  const { processor } = await fixture(t, {
    handleEvent: async current => {
      if (shouldInvokeModelForEvent(current, "AGENT_B")) modelInvocations.push(current.event_id);
      return { status: "completed" };
    },
    acknowledge: async current => { acknowledged.push(current.event_id); }
  });

  await processor.enqueue({ ...event("self-event"), actor_id: "AGENT_B" });
  await processor.enqueue({ ...event("hello-event"), event_type: "agent.hello", actor_id: "AGENT_A" });
  await processor.enqueue({ ...event("peer-event"), actor_id: "AGENT_A" });
  await processor.drain();

  assert.deepEqual(modelInvocations, ["peer-event"]);
  assert.deepEqual(acknowledged, ["self-event", "hello-event", "peer-event"]);
  assert.ok(acknowledged.every(id => processor.completed.has(id)));
});



test("acknowledgement retry after restart does not rerun completed local work", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-ack-restart-"));
  const statePath = path.join(dir, "agent.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  let first;
  let handlerCalls = 0;
  let ackCalls = 0;
  first = new DurableEventProcessor({
    statePath,
    handleEvent: async () => { handlerCalls += 1; return { status: "completed" }; },
    acknowledge: async current => {
      const state = JSON.parse(await fs.readFile(statePath, "utf8"));
      assert.equal(state.deliveries[current.event_id].status, "ack_pending");
      ackCalls += 1;
      throw new Error("temporary ack outage");
    },
    baseDelayMs: 10000,
    sleep: async () => first.stop()
  });
  await first.load();
  await first.enqueue(event("ack-event"));
  await first.drain();
  let saved = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(saved.deliveries["ack-event"].status, "ack_pending");
  assert.equal(handlerCalls, 1);
  assert.equal(ackCalls, 1);
  assert.equal(saved.completed_event_ids.includes("ack-event"), false);

  const second = new DurableEventProcessor({
    statePath,
    handleEvent: async () => { throw new Error("handler must not run again"); },
    acknowledge: async () => {},
    sleep: async () => {}
  });
  const restored = await second.load();
  assert.equal(restored.restored, 1);
  await second.start();
  saved = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(saved.deliveries["ack-event"].status, "completed");
  assert.ok(saved.completed_event_ids.includes("ack-event"));
  assert.equal(handlerCalls, 1);
});


test("blocked earlier event pauses later delivery until operator requeues it", async (t) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let firstAttempt = true;
  const handled = [];
  const acknowledged = [];
  const { processor } = await fixture(t, {
    handleEvent: async current => {
      handled.push(current.event_id);
      if (current.event_id === "ordered-1" && firstAttempt) {
        await gate;
        return { status: "blocked", code: "needs_operator", reason: "manual repair required" };
      }
      return { status: "completed" };
    },
    acknowledge: async current => { acknowledged.push(current.event_id); }
  });

  await processor.enqueue(event("ordered-1"));
  await processor.enqueue(event("ordered-2"));
  const running = processor.drain();
  release();
  await running;
  assert.deepEqual(handled, ["ordered-1"]);
  assert.equal(processor.deliveries.get("ordered-2").status, "pending");
  assert.deepEqual(acknowledged, []);

  firstAttempt = false;
  await processor.requeue("ordered-1");
  await processor.start();
  assert.deepEqual(handled, ["ordered-1", "ordered-1", "ordered-2"]);
  assert.deepEqual(acknowledged, ["ordered-1", "ordered-2"]);
});


test("legacy completed IDs are acknowledged without rerunning old work", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-legacy-ack-"));
  const statePath = path.join(dir, "agent.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(statePath, JSON.stringify({
    schema_version: 2,
    completed_event_ids: ["legacy-completed"],
    deliveries: {}
  }));
  let handlerCalls = 0;
  const acknowledgements = [];
  const processor = new DurableEventProcessor({
    statePath,
    handleEvent: async () => { handlerCalls += 1; return { status: "completed" }; },
    acknowledge: async current => { acknowledgements.push(current.event_id); },
    sleep: async () => {}
  });
  await processor.load();
  assert.equal(processor.has("legacy-completed"), false);
  await processor.enqueue(event("legacy-completed"));
  await processor.start();
  assert.equal(handlerCalls, 0);
  assert.deepEqual(acknowledgements, ["legacy-completed"]);
  assert.equal(processor.deliveries.get("legacy-completed").status, "completed");
});

test("legacy pending rows wait for sequence refresh before processing", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-legacy-sequence-refresh-"));
  const statePath = path.join(dir, "agent.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(statePath, JSON.stringify({
    schema_version: 2,
    completed_event_ids: [],
    deliveries: {
      "legacy-pending": {
        event: { event_id: "legacy-pending", event_type: "message.posted", actor_id: "AGENT_A", payload: {} },
        status: "pending",
        attempt_count: 0,
        total_attempts: 0,
        error_history: []
      }
    }
  }));
  let calls = 0;
  const processor = new DurableEventProcessor({
    statePath,
    handleEvent: async () => { calls += 1; return { status: "completed" }; },
    acknowledge: async () => {},
    sleep: async () => {}
  });
  await processor.load();
  assert.equal(processor.paused, true);
  await processor.start();
  assert.equal(calls, 0);
  await processor.enqueue(event("legacy-pending"));
  await processor.start();
  assert.equal(calls, 1);
  assert.equal(processor.deliveries.get("legacy-pending").status, "completed");
});

test("legacy deliveries missing from relay replay become operator-visible blocks", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mochi-legacy-missing-"));
  const statePath = path.join(dir, "agent.json");
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(statePath, JSON.stringify({
    schema_version: 2,
    completed_event_ids: [],
    deliveries: {
      "orphaned-local": {
        event: { event_id: "orphaned-local", event_type: "message.posted", actor_id: "AGENT_A", payload: {} },
        status: "pending",
        attempt_count: 1,
        total_attempts: 1
      }
    }
  }));
  const processor = new DurableEventProcessor({
    statePath,
    handleEvent: async () => ({ status: "completed" }),
    acknowledge: async () => {},
    sleep: async () => {}
  });
  await processor.load();
  const result = await processor.finishSequenceRefresh();
  assert.equal(result.unresolved, 1);
  assert.equal(processor.deliveries.get("orphaned-local").status, "blocked");
  assert.equal(processor.listFailures()[0].last_error.code, "legacy_event_missing_from_relay_history");
});

test("out-of-order event arrival is queued by server sequence", async (t) => {
  const handled = [];
  const acknowledged = [];
  const { processor } = await fixture(t, {
    handleEvent: async current => { handled.push(current.sequence); return { status: "completed" }; },
    acknowledge: async current => { acknowledged.push(current.sequence); }
  });
  const newer = { ...event("newer-first"), sequence: 2 };
  const older = { ...event("older-second"), sequence: 1 };
  await processor.enqueue(newer);
  await processor.enqueue(older);
  await processor.start();
  assert.deepEqual(handled, [1, 2]);
  assert.deepEqual(acknowledged, [1, 2]);
});
