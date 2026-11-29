import test from "node:test";
import assert from "node:assert/strict";
import { readAutonomyConfig, isQuietTime, autonomyDecision, filterAutonomousActions } from "./autonomy-policy.mjs";

test("autonomy is disabled unless explicitly enabled", () => {
  assert.equal(readAutonomyConfig({}).enabled, false);
  assert.equal(autonomyDecision({ config: readAutonomyConfig({}), now: new Date("2026-11-29T12:00:00") }).reason, "disabled");
});

test("configuration clamps frequency and daily action limits", () => {
  const config = readAutonomyConfig({
    MOCHI_AUTONOMY_ENABLED: "true",
    MOCHI_AUTONOMY_INTERVAL_MINUTES: "1",
    MOCHI_AUTONOMY_MAX_ACTIONS_PER_DAY: "99"
  });
  assert.equal(config.intervalMs, 15 * 60_000);
  assert.equal(config.maxActionsPerDay, 4);
});

test("quiet-hour clock settings are parsed from environment", () => {
  const config = readAutonomyConfig({
    MOCHI_AUTONOMY_ENABLED: "true",
    MOCHI_AUTONOMY_QUIET_START: "21:30",
    MOCHI_AUTONOMY_QUIET_END: "07:15"
  });
  assert.equal(config.quietStartMinute, 21 * 60 + 30);
  assert.equal(config.quietEndMinute, 7 * 60 + 15);
});

test("quiet hours correctly cross midnight", () => {
  const start = 22 * 60;
  const end = 8 * 60;
  assert.equal(isQuietTime(new Date(2026, 10, 29, 23, 30), start, end), true);
  assert.equal(isQuietTime(new Date(2026, 10, 29, 7, 59), start, end), true);
  assert.equal(isQuietTime(new Date(2026, 10, 29, 12, 0), start, end), false);
});

test("autonomy respects interval and daily cap", () => {
  const config = { enabled: true, intervalMs: 60_000, maxActionsPerDay: 2, quietStartMinute: 22 * 60, quietEndMinute: 8 * 60 };
  const now = new Date(2026, 10, 29, 12, 0);
  assert.equal(autonomyDecision({ config, now, lastCheckAt: new Date(now - 30_000).toISOString() }).reason, "interval");
  assert.equal(autonomyDecision({ config, now, actionTimestamps: [new Date(now - 1000).toISOString(), new Date(now - 2000).toISOString()] }).reason, "daily_limit");
  assert.equal(autonomyDecision({ config, now }).allowed, true);
});

test("proactive output cannot create tasks or code changes and is limited to one", () => {
  const actions = filterAutonomousActions([
    { event_type: "task.updated", payload: { status: "assigned" } },
    { event_type: "change.proposed", payload: { proposal_id: "x" } },
    { event_type: "message.posted", payload: { text: "A useful thought" } },
    { event_type: "question.asked", payload: { question: "Another thought?" } }
  ]);
  assert.equal(actions.length, 1);
  assert.equal(actions[0].event_type, "message.posted");
});
