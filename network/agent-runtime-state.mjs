import fs from "node:fs/promises";
import path from "node:path";

const MODEL_EVENT_TYPES = new Set([
  "message.posted",
  "discovery.reported",
  "question.asked",
  "task.updated",
  "change.proposed",
  "change.reviewed",
  "change.approved",
  "change.revision_requested"
]);

const VALID_STATUSES = new Set([
  "pending", "processing", "retry_wait", "blocked", "dead_letter",
  "ack_pending", "ack_dead_letter", "completed"
]);

function isoNow() {
  return new Date().toISOString();
}

function truncate(value, max = 1000) {
  return String(value ?? "").slice(0, max);
}

function isBlocked(error) {
  return Boolean(error?.blocked) ||
    [400, 401, 403, 404, 409, 422].includes(Number(error?.status));
}

function sleepDefault(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function sequenceOf(row) {
  const value = row?.event?.sequence;
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

export function shouldInvokeModelForEvent(event, agentId) {
  return Boolean(event && event.actor_id !== agentId && MODEL_EVENT_TYPES.has(event.event_type));
}

export class DurableEventProcessor {
  constructor({
    statePath,
    handleEvent,
    acknowledge = null,
    maxAttempts = 3,
    baseDelayMs = 1000,
    sleep = sleepDefault,
    onError = error => console.error("[mochi-agent-state]", error)
  }) {
    if (!statePath) throw new Error("statePath is required");
    if (typeof handleEvent !== "function") throw new Error("handleEvent is required");
    this.statePath = path.resolve(statePath);
    this.handleEvent = handleEvent;
    this.cursorMode = typeof acknowledge === "function";
    this.acknowledge = acknowledge || (async () => ({ acknowledged: true }));
    this.maxAttempts = Math.max(1, Math.min(20, Number(maxAttempts) || 3));
    this.baseDelayMs = Math.max(0, Math.min(60000, Number(baseDelayMs) || 0));
    this.sleep = sleep;
    this.onError = onError;
    this.completed = new Set();
    this.deliveries = new Map();
    this.queue = [];
    this.processing = false;
    this.stopped = false;
    this.started = false;
    this.paused = false;
    this.sequenceRefreshPending = false;
    this.drainPromise = null;
    this.persistLock = Promise.resolve();
    this.persistCounter = 0;
    this.metadata = {
      last_autonomy_check_at: null,
      proactive_action_timestamps: [],
      legacy_handled_ids_unverified: false,
      legacy_handled_ids_count: 0
    };
  }

  async load() {
    let data = {};
    try {
      data = JSON.parse(await fs.readFile(this.statePath, "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("invalid_agent_state");
    }

    const usingLegacyHandledIds =
      data.completed_event_ids === undefined && data.handled_event_ids !== undefined;
    const completedIds = data.completed_event_ids ?? data.handled_event_ids ?? [];
    if (!Array.isArray(completedIds)) throw new Error("invalid_completed_event_ids");
    for (const id of completedIds) {
      if (typeof id === "string" && id) this.completed.add(id);
    }
    while (this.completed.size > 2000) this.completed.delete(this.completed.values().next().value);

    const proactive = data.proactive_action_timestamps ?? [];
    if (!Array.isArray(proactive)) throw new Error("invalid_proactive_action_timestamps");
    this.metadata = {
      last_autonomy_check_at: typeof data.last_autonomy_check_at === "string" ? data.last_autonomy_check_at : null,
      proactive_action_timestamps: proactive.filter(value => typeof value === "string").slice(-20),
      legacy_handled_ids_unverified: usingLegacyHandledIds || data.legacy_handled_ids_unverified === true,
      legacy_handled_ids_count: usingLegacyHandledIds
        ? completedIds.filter(id => typeof id === "string" && id).length
        : (Number.isInteger(data.legacy_handled_ids_count) ? data.legacy_handled_ids_count : 0)
    };

    const rows = data.deliveries ?? {};
    if (!rows || typeof rows !== "object" || Array.isArray(rows)) {
      throw new Error("invalid_agent_deliveries");
    }
    const schemaVersion = Number.isInteger(data.schema_version) ? data.schema_version : 1;
    for (const [eventId, savedRow] of Object.entries(rows)) {
      if (!savedRow || typeof savedRow !== "object" || Array.isArray(savedRow) ||
          !savedRow.event || savedRow.event.event_id !== eventId) {
        throw new Error("invalid_saved_delivery: " + eventId);
      }
      const row = savedRow;
      if (!VALID_STATUSES.has(row.status)) {
        row.status = "blocked";
        row.last_error = {
          at: isoNow(),
          code: "unknown_saved_delivery_status",
          message: "Saved delivery status was unknown; operator review is required."
        };
      }
      row.attempt_count = Number.isInteger(row.attempt_count) && row.attempt_count >= 0 ? row.attempt_count : 0;
      row.total_attempts = Number.isInteger(row.total_attempts) && row.total_attempts >= 0
        ? row.total_attempts : row.attempt_count;
      row.ack_attempt_count = Number.isInteger(row.ack_attempt_count) && row.ack_attempt_count >= 0
        ? row.ack_attempt_count : 0;
      row.requeue_count = Number.isInteger(row.requeue_count) && row.requeue_count >= 0
        ? row.requeue_count : 0;
      row.error_history = Array.isArray(row.error_history) ? row.error_history.slice(-20) : [];

      if (row.status === "retry_wait" &&
          (typeof row.next_attempt_at !== "string" || !Number.isFinite(Date.parse(row.next_attempt_at)))) {
        throw new Error("invalid_retry_timestamp: " + eventId);
      }
      if (row.status === "ack_pending" && row.next_attempt_at != null &&
          (typeof row.next_attempt_at !== "string" || !Number.isFinite(Date.parse(row.next_attempt_at)))) {
        throw new Error("invalid_ack_retry_timestamp: " + eventId);
      }

      if (row.status === "processing") {
        row.status = "pending";
        row.next_attempt_at = null;
        row.recovered_at = isoNow();
      }

      const hasSequence = Number.isSafeInteger(row.event.sequence) && row.event.sequence > 0;
      if (this.cursorMode && !hasSequence) {
        if (schemaVersion >= 3) {
          throw new Error("missing_event_sequence: " + eventId);
        }
        row.needs_sequence_refresh = true;
      }

      if (row.status === "completed") this.completed.add(eventId);
      this.deliveries.set(eventId, row);
      if (["pending", "retry_wait", "ack_pending"].includes(row.status)) this.queueEvent(eventId);
    }

    this.refreshPauseState();
    await this.persist();
    return {
      restored: this.queue.length,
      completed: this.completed.size,
      paused: this.paused,
      metadata: { ...this.metadata }
    };
  }

  has(eventId) {
    const row = this.deliveries.get(eventId);
    if (row?.needs_sequence_refresh) return false;
    if (this.cursorMode) {
      if (this.completed.has(eventId) || row?.status === "completed") return false;
      return Boolean(row);
    }
    return this.completed.has(eventId) || Boolean(row);
  }

  queueEvent(eventId) {
    if (!this.queue.includes(eventId)) this.queue.push(eventId);
    this.queue.sort((a, b) => {
      const left = sequenceOf(this.deliveries.get(a));
      const right = sequenceOf(this.deliveries.get(b));
      return left - right;
    });
  }

  earliestBlockingRow() {
    let earliest = null;
    for (const row of this.deliveries.values()) {
      if (!["blocked", "dead_letter", "ack_dead_letter"].includes(row.status)) continue;
      if (!earliest || sequenceOf(row) < sequenceOf(earliest)) earliest = row;
    }
    return earliest;
  }

  refreshPauseState() {
    this.sequenceRefreshPending = [...this.deliveries.values()].some(row =>
      row.needs_sequence_refresh && row.status !== "completed"
    );
    if (this.sequenceRefreshPending) {
      this.paused = true;
      return;
    }
    const barrier = this.earliestBlockingRow();
    if (!barrier) {
      this.paused = false;
      return;
    }
    const next = this.deliveries.get(this.queue[0]);
    this.paused = !next || sequenceOf(next) >= sequenceOf(barrier);
  }

  async persist() {
    const serialized = JSON.stringify({
      schema_version: 3,
      ...this.metadata,
      completed_event_ids: [...this.completed].slice(-2000),
      deliveries: Object.fromEntries(this.deliveries)
    }, null, 2);
    const write = this.persistLock.then(async () => {
      await fs.mkdir(path.dirname(this.statePath), { recursive: true });
      const temp = this.statePath + "." + process.pid + "." + (++this.persistCounter) + ".tmp";
      await fs.writeFile(temp, serialized, { mode: 0o600 });
      await fs.chmod(temp, 0o600);
      await fs.rename(temp, this.statePath);
    });
    this.persistLock = write.catch(() => {});
    return write;
  }

  pruneCompleted() {
    const rows = [...this.deliveries.entries()]
      .filter(([, row]) => row.status === "completed")
      .sort((a, b) => Date.parse(a[1].completed_at || a[1].updated_at) -
        Date.parse(b[1].completed_at || b[1].updated_at));
    while (rows.length > 2000) {
      const [eventId] = rows.shift();
      this.deliveries.delete(eventId);
    }
    while (this.completed.size > 2000) this.completed.delete(this.completed.values().next().value);
  }

  async enqueue(event) {
    if (!event || typeof event.event_id !== "string" || !event.event_id) return false;
    if (this.cursorMode && (!Number.isSafeInteger(event.sequence) || event.sequence < 1)) {
      throw new Error("event_sequence_required");
    }

    const eventId = event.event_id;
    let row = this.deliveries.get(eventId);
    const wasCompleted = row ? row.status === "completed" : this.completed.has(eventId);
    const needsRefresh = Boolean(row?.needs_sequence_refresh);

    if (row && !wasCompleted && !needsRefresh) return false;
    if (wasCompleted && !this.cursorMode) return false;

    if (wasCompleted && this.cursorMode) {
      this.completed.delete(eventId);
      if (!row) {
        row = {
          event,
          status: "ack_pending",
          attempt_count: 0,
          total_attempts: 0,
          ack_attempt_count: 0,
          requeue_count: 0,
          error_history: [],
          created_at: isoNow(),
          updated_at: isoNow()
        };
        this.deliveries.set(eventId, row);
      } else {
        row.event = event;
        row.status = "ack_pending";
        row.next_attempt_at = null;
        row.ack_attempt_count = 0;
        row.last_ack_error = null;
        row.needs_sequence_refresh = false;
        row.updated_at = isoNow();
      }
    } else if (needsRefresh) {
      row.event = event;
      row.needs_sequence_refresh = false;
      row.updated_at = isoNow();
    } else {
      row = {
        event,
        status: "pending",
        attempt_count: 0,
        total_attempts: 0,
        ack_attempt_count: 0,
        requeue_count: 0,
        error_history: [],
        created_at: isoNow(),
        updated_at: isoNow()
      };
      this.deliveries.set(eventId, row);
    }

    if (["pending", "retry_wait", "ack_pending"].includes(row.status)) this.queueEvent(eventId);
    this.refreshPauseState();
    await this.persist();
    if (this.started && !this.stopped) void this.drain().catch(this.onError);
    return true;
  }

  async reconcileCursor(cursor) {
    if (!this.cursorMode) return { reconciled: 0, conflicts: 0 };
    if (!Number.isSafeInteger(cursor) || cursor < 0) throw new Error("invalid_server_cursor");
    let reconciled = 0;
    let conflicts = 0;
    for (const [eventId, row] of this.deliveries.entries()) {
      const sequence = sequenceOf(row);
      if (!sequence || sequence > cursor) continue;
      if (["pending", "retry_wait", "ack_pending"].includes(row.status)) {
        row.status = "completed";
        row.acknowledged_at = isoNow();
        row.completed_at = row.completed_at || row.acknowledged_at;
        row.updated_at = row.acknowledged_at;
        row.next_attempt_at = null;
        row.last_ack_error = null;
        row.reconciled_from_relay_cursor = true;
        row.event = {
          event_id: eventId,
          event_type: row.event?.event_type || "unknown",
          sequence
        };
        this.completed.add(eventId);
        this.queue = this.queue.filter(queuedId => queuedId !== eventId);
        reconciled += 1;
      } else if (["blocked", "dead_letter", "ack_dead_letter"].includes(row.status)) {
        row.migration_warning = {
          at: isoNow(),
          code: "local_state_conflicts_with_relay_cursor",
          message: "The relay cursor has passed this event while local state records a failure. It was not automatically reprocessed."
        };
        row.updated_at = isoNow();
        conflicts += 1;
      }
    }
    if (reconciled || conflicts) {
      this.pruneCompleted();
      this.refreshPauseState();
      await this.persist();
    }
    return { reconciled, conflicts };
  }

  async finishSequenceRefresh() {
    const missing = [...this.deliveries.entries()].filter(([, row]) => row.needs_sequence_refresh);
    for (const [eventId, row] of missing) {
      row.needs_sequence_refresh = false;
      if (row.status === "completed") continue;
      const warning = {
        at: isoNow(),
        code: "legacy_event_missing_from_relay_history",
        message: "This pre-cursor local delivery was not present in the relay replay. It was not discarded or replayed; operator review is required."
      };
      row.migration_warning = warning;
      if (["pending", "processing", "retry_wait", "ack_pending"].includes(row.status)) {
        row.status = "blocked";
        row.next_attempt_at = null;
        row.last_error = warning;
      } else {
        row.migration_warning = warning;
      }
      row.updated_at = isoNow();
    }
    this.refreshPauseState();
    await this.persist();
    return { unresolved: missing.length, paused: this.paused };
  }

  async waitForRetry(waitMs) {
    let remaining = Number.isFinite(waitMs) ? Math.max(0, waitMs) : 0;
    while (remaining > 0 && !this.stopped) {
      const interval = Math.min(remaining, 1000);
      await this.sleep(interval);
      remaining -= interval;
    }
    return !this.stopped;
  }

  async completeAfterAck(eventId, row) {
    try {
      await this.acknowledge(row.event);
      row.status = "completed";
      row.acknowledged_at = isoNow();
      row.completed_at = row.completed_at || row.acknowledged_at;
      row.updated_at = row.acknowledged_at;
      row.next_attempt_at = null;
      row.last_ack_error = null;
      this.completed.add(eventId);
      row.event = {
        event_id: eventId,
        event_type: row.event?.event_type || "unknown",
        sequence: row.event?.sequence
      };
      this.pruneCompleted();
      this.refreshPauseState();
      await this.persist();
      return;
    } catch (error) {
      row.ack_attempt_count = (row.ack_attempt_count || 0) + 1;
      row.last_ack_error = {
        at: isoNow(),
        code: truncate(error.code || ("http_" + (error.status || "error")), 80),
        message: truncate(error.message || error, 1000)
      };
      row.updated_at = isoNow();
      if (isBlocked(error)) {
        row.status = "ack_dead_letter";
        row.next_attempt_at = null;
      } else {
        row.status = "ack_pending";
        const delay = Math.max(250, Math.min(60000, this.baseDelayMs * (2 ** Math.max(0, row.ack_attempt_count - 1))));
        row.next_attempt_at = new Date(Date.now() + delay).toISOString();
      }
      await this.persist();
      this.refreshPauseState();
      if (row.status === "ack_pending") {
        const waitMs = Date.parse(row.next_attempt_at) - Date.now();
        await this.waitForRetry(waitMs);
        this.queueEvent(eventId);
        this.refreshPauseState();
      }
    }
  }

  async start() {
    this.started = true;
    this.stopped = false;
    this.refreshPauseState();
    if (this.processing) await this.drain();
    else if (this.queue.length && !this.paused) await this.drain();
  }

  async drain() {
    if (this.processing) return this.drainPromise;
    if (this.stopped) return;
    this.processing = true;
    this.drainPromise = (async () => {
      try {
        while (this.queue.length && !this.stopped) {
          this.refreshPauseState();
          if (this.paused) break;

          const eventId = this.queue.shift();
          const row = this.deliveries.get(eventId);
          if (!row || !["pending", "retry_wait", "ack_pending"].includes(row.status)) continue;

          const barrier = this.earliestBlockingRow();
          if (barrier && sequenceOf(row) > sequenceOf(barrier)) {
            this.queueEvent(eventId);
            this.paused = true;
            break;
          }

          if (row.next_attempt_at) {
            const waitMs = Date.parse(row.next_attempt_at) - Date.now();
            if (waitMs > 0 && !(await this.waitForRetry(waitMs))) {
              this.queueEvent(eventId);
              break;
            }
          }
          if (this.stopped) {
            this.queueEvent(eventId);
            break;
          }

          if (row.status === "ack_pending") {
            await this.completeAfterAck(eventId, row);
            this.refreshPauseState();
            if (this.paused) break;
            continue;
          }

          row.status = "processing";
          row.attempt_count += 1;
          row.total_attempts += 1;
          row.updated_at = isoNow();
          await this.persist();

          try {
            const result = await this.handleEvent(row.event, row.attempt_count);
            if (result?.status === "blocked") {
              row.status = "blocked";
              row.last_error = {
                at: isoNow(),
                code: truncate(result.code || "blocked", 80),
                message: truncate(result.reason || "Processing is blocked pending operator action", 1000)
              };
              row.error_history.push(row.last_error);
              row.error_history = row.error_history.slice(-20);
              row.updated_at = isoNow();
              await this.persist();
              this.refreshPauseState();
              if (this.paused) break;
              continue;
            }
            if (result?.status !== "completed") {
              throw new Error("handler_must_return_completed_or_blocked");
            }
            row.status = "ack_pending";
            row.completed_at = isoNow();
            row.next_attempt_at = null;
            row.updated_at = isoNow();
            await this.persist();
            await this.completeAfterAck(eventId, row);
            this.refreshPauseState();
            if (this.paused) break;
          } catch (error) {
            const record = {
              at: isoNow(),
              code: truncate(error.code || ("http_" + (error.status || "error")), 80),
              message: truncate(error.message || error, 1000)
            };
            row.last_error = record;
            row.error_history.push(record);
            row.error_history = row.error_history.slice(-20);
            row.updated_at = isoNow();
            if (isBlocked(error)) {
              row.status = "blocked";
              row.next_attempt_at = null;
            } else if (row.attempt_count >= this.maxAttempts) {
              row.status = "dead_letter";
              row.next_attempt_at = null;
            } else {
              row.status = "retry_wait";
              const delay = Math.min(300000, this.baseDelayMs * (2 ** Math.max(0, row.attempt_count - 1)));
              row.next_attempt_at = new Date(Date.now() + delay).toISOString();
            }
            await this.persist();
            this.refreshPauseState();
            if (row.status === "retry_wait") {
              const waitMs = Date.parse(row.next_attempt_at) - Date.now();
              await this.waitForRetry(waitMs);
              this.queueEvent(eventId);
              this.refreshPauseState();
              if (this.stopped) break;
              continue;
            }
            if (this.paused) break;
          }
        }
      } catch (error) {
        this.paused = true;
        this.onError(error);
      } finally {
        this.processing = false;
        this.drainPromise = null;
      }
    })();
    return this.drainPromise;
  }

  async requeue(eventId) {
    const row = this.deliveries.get(eventId);
    if (!row) throw new Error("delivery_not_found");
    if (!["blocked", "dead_letter", "ack_dead_letter"].includes(row.status)) {
      throw new Error("event_not_requeueable");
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
    row.updated_at = isoNow();
    this.queueEvent(eventId);
    this.refreshPauseState();
    await this.persist();
    if (this.started && !this.stopped && !this.paused) void this.drain().catch(this.onError);
    return row;
  }

  listFailures() {
    return [...this.deliveries.entries()]
      .filter(([, row]) => ["blocked", "dead_letter", "ack_dead_letter"].includes(row.status))
      .map(([eventId, row]) => ({
        event_id: eventId,
        event_type: row.event?.event_type || "unknown",
        status: row.status,
        attempt_count: row.attempt_count || 0,
        total_attempts: row.total_attempts || row.attempt_count || 0,
        ack_attempt_count: row.ack_attempt_count || 0,
        requeue_count: row.requeue_count || 0,
        last_error: row.last_error || row.last_ack_error || null,
        last_ack_error: row.last_ack_error || null,
        error_history: (row.error_history || []).slice(-20),
        migration_warning: row.migration_warning || null,
        updated_at: row.updated_at || null
      }));
  }

  stop() {
    this.stopped = true;
  }
}
