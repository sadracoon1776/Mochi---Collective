import fs from "node:fs/promises";
import path from "node:path";

const isoNow = () => new Date().toISOString();
const truncate = (value, max = 1000) => String(value ?? "").slice(0, max);
const sleepDefault = ms => new Promise(resolve => setTimeout(resolve, ms));

function errorRecord(error) {
  return {
    at: isoNow(),
    name: truncate(error?.name || "Error", 80),
    message: truncate(error?.message || error, 1000),
    status: Number.isInteger(error?.status) ? error.status : null
  };
}

function isBlocked(error) {
  return error?.blocked === true ||
    [400, 401, 403, 404, 409, 422].includes(error?.status);
}

export class DurableEventProcessor {
  constructor({
    statePath,
    handleEvent,
    maxAttempts = 3,
    baseDelayMs = 1000,
    sleep = sleepDefault,
    onError = error => console.error("Durable event processor:", error)
  }) {
    if (!statePath) throw new TypeError("statePath is required");
    if (typeof handleEvent !== "function") throw new TypeError("handleEvent must be a function");
    this.statePath = path.resolve(statePath);
    this.handleEvent = handleEvent;
    this.maxAttempts = Math.max(1, Math.min(20, Number(maxAttempts) || 3));
    this.baseDelayMs = Math.max(0, Math.min(60000, Number(baseDelayMs) || 0));
    this.sleep = sleep;
    this.onError = onError;
    this.completed = new Set();
    this.deliveries = new Map();
    this.queue = [];
    this.processing = false;
    this.stopped = false;
    this.persistLock = Promise.resolve();
    this.metadata = { last_autonomy_check_at: null, proactive_action_timestamps: [], legacy_handled_ids_unverified: false, legacy_handled_ids_count: 0 };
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

    const usingLegacyHandledIds = data.completed_event_ids === undefined && data.handled_event_ids !== undefined;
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
    if (!rows || typeof rows !== "object" || Array.isArray(rows)) throw new Error("invalid_agent_deliveries");
    const validStatuses = new Set(["pending", "processing", "retry_wait", "blocked", "dead_letter", "completed"]);
    for (const [eventId, row] of Object.entries(rows)) {
      if (!row || typeof row !== "object" || Array.isArray(row) ||
          !row.event || row.event.event_id !== eventId || !validStatuses.has(row.status)) {
        throw new Error("invalid_saved_delivery: " + eventId);
      }
      row.attempt_count = Number.isInteger(row.attempt_count) && row.attempt_count >= 0 ? row.attempt_count : 0;
      row.total_attempts = Number.isInteger(row.total_attempts) && row.total_attempts >= 0 ? row.total_attempts : row.attempt_count;
      row.requeue_count = Number.isInteger(row.requeue_count) && row.requeue_count >= 0 ? row.requeue_count : 0;
      row.error_history = Array.isArray(row.error_history) ? row.error_history.slice(-20) : [];
      if (row.status === "retry_wait" &&
          (typeof row.next_attempt_at !== "string" || !Number.isFinite(Date.parse(row.next_attempt_at)))) {
        throw new Error("invalid_retry_timestamp: " + eventId);
      }
      if (row.status === "completed") {
        this.completed.add(eventId);
        continue;
      }
      if (row.status === "processing") {
        row.status = "pending";
        row.next_attempt_at = null;
        row.recovered_at = isoNow();
      }
      this.deliveries.set(eventId, row);
      if (["pending", "retry_wait"].includes(row.status)) this.queue.push(eventId);
    }
    while (this.completed.size > 2000) this.completed.delete(this.completed.values().next().value);
    await this.persist();
    return {
      restored: this.queue.length,
      completed: this.completed.size,
      metadata: { ...this.metadata }
    };
  }

  has(eventId) {
    if (this.completed.has(eventId)) return true;
    const row = this.deliveries.get(eventId);
    return Boolean(row && ["completed", "blocked", "dead_letter"].includes(row.status));
  }

  async persist() {
    const serialized = JSON.stringify({
      schema_version: 2,
      ...this.metadata,
      completed_event_ids: [...this.completed].slice(-2000),
      deliveries: Object.fromEntries(this.deliveries)
    }, null, 2);
    const write = this.persistLock.then(async () => {
      await fs.mkdir(path.dirname(this.statePath), { recursive: true });
      const temp = this.statePath + ".tmp";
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
  }

  async enqueue(event) {
    if (!event || typeof event.event_id !== "string" || !event.event_id || this.has(event.event_id)) return false;
    let row = this.deliveries.get(event.event_id);
    if (!row) {
      row = {
        event,
        status: "pending",
        attempt_count: 0,
        total_attempts: 0,
        requeue_count: 0,
        next_attempt_at: null,
        last_error: null,
        error_history: [],
        created_at: isoNow(),
        updated_at: isoNow()
      };
      this.deliveries.set(event.event_id, row);
    }
    if (["pending", "retry_wait"].includes(row.status) && !this.queue.includes(event.event_id)) {
      this.queue.push(event.event_id);
    }
    await this.persist();
    void this.drain().catch(this.onError);
    return true;
  }

  async start() {
    if (this.queue.length) await this.drain();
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

  async drain() {
    if (this.processing) return this.drainPromise;
    if (this.stopped) return;
    this.processing = true;
    this.drainPromise = (async () => {
      try {
        while (this.queue.length && !this.stopped) {
        const eventId = this.queue.shift();
        const row = this.deliveries.get(eventId);
        if (!row || !["pending", "retry_wait"].includes(row.status)) continue;

        if (row.next_attempt_at) {
          const waitMs = Date.parse(row.next_attempt_at) - Date.now();
          if (waitMs > 0 && !(await this.waitForRetry(waitMs))) {
            this.queue.unshift(eventId);
            break;
          }
        }

        row.status = "processing";
        row.attempt_count += 1;
        row.total_attempts += 1;
        row.started_at = isoNow();
        row.updated_at = row.started_at;
        await this.persist();

        try {
          const result = await this.handleEvent(row.event);
          if (result?.status === "blocked") {
            row.status = "blocked";
            row.last_error = {
              at: isoNow(),
              code: truncate(result.code || "blocked", 80),
              message: truncate(result.reason || "Processing is blocked pending operator action", 1000)
            };
          } else if (result?.status === "completed") {
            row.status = "completed";
            row.completed_at = isoNow();
            this.completed.add(eventId);
            while (this.completed.size > 2000) this.completed.delete(this.completed.values().next().value);
            row.event = { event_id: eventId, event_type: row.event?.event_type || "unknown" };
            this.pruneCompleted();
          } else {
            throw new Error("handler_must_return_completed_or_blocked");
          }
          row.next_attempt_at = null;
        } catch (error) {
          const record = errorRecord(error);
          row.error_history.push(record);
          if (row.error_history.length > 20) row.error_history.shift();
          row.last_error = record;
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
        }
        row.updated_at = isoNow();
        await this.persist();

        if (row.status === "retry_wait") {
          const waitMs = Date.parse(row.next_attempt_at) - Date.now();
          if (waitMs > 0 && !(await this.waitForRetry(waitMs))) {
            this.queue.unshift(eventId);
            break;
          }
          if (this.stopped) {
            this.queue.unshift(eventId);
            break;
          }
          this.queue.push(eventId);
        }
        }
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
    if (!["blocked", "dead_letter"].includes(row.status)) {
      throw new Error(`delivery_not_requeueable: ${row.status}`);
    }
    row.status = "pending";
    row.attempt_count = 0;
    row.requeue_count = (row.requeue_count || 0) + 1;
    row.next_attempt_at = null;
    row.last_error = null;
    row.requeued_at = isoNow();
    row.updated_at = row.requeued_at;
    if (!this.queue.includes(eventId)) this.queue.push(eventId);
    await this.persist();
    return { event_id: eventId, status: row.status, requeue_count: row.requeue_count };
  }

  listFailures() {
    return [...this.deliveries.entries()]
      .filter(([, row]) => ["blocked", "dead_letter"].includes(row.status))
      .map(([event_id, row]) => ({
        event_id,
        event_type: row.event?.event_type || "unknown",
        status: row.status,
        attempt_count: row.attempt_count,
        total_attempts: row.total_attempts,
        requeue_count: row.requeue_count,
        last_error: row.last_error,
        updated_at: row.updated_at,
        error_history: (row.error_history || []).slice(-20)
      }));
  }

  stop() {
    this.stopped = true;
  }
}
