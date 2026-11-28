import fs from "node:fs/promises";
import path from "node:path";

const isoNow = () => new Date().toISOString();
const truncate = (value, max = 1000) => String(value ?? "").slice(0, max);
const sleepDefault = ms => new Promise(resolve => setTimeout(resolve, ms));

const MODEL_EVENT_TYPES = new Set([
  "message.posted", "discovery.reported", "question.asked", "task.updated",
  "change.proposed", "change.reviewed", "change.approved", "change.revision_requested"
]);

// Every visible event must be completed or explicitly blocked so the relay cursor can advance.
// Self-authored and non-reasoning events are acknowledged as no-op completions.
export function shouldInvokeModelForEvent(event, agentId) {
  return Boolean(event && event.actor_id !== agentId && MODEL_EVENT_TYPES.has(event.event_type));
}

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
    acknowledge = async () => {},
    maxAttempts = 3,
    baseDelayMs = 1000,
    sleep = sleepDefault,
    onError = error => console.error("Durable event processor:", error)
  }) {
    if (!statePath) throw new TypeError("statePath is required");
    if (typeof handleEvent !== "function") throw new TypeError("handleEvent must be a function");
    if (typeof acknowledge !== "function") throw new TypeError("acknowledge must be a function");
    this.statePath = path.resolve(statePath);
    this.handleEvent = handleEvent;
    this.acknowledge = acknowledge;
    this.maxAttempts = Math.max(1, Math.min(20, Number(maxAttempts) || 3));
    this.baseDelayMs = Math.max(0, Math.min(60000, Number(baseDelayMs) || 0));
    this.sleep = sleep;
    this.onError = onError;
    this.completed = new Set();
    this.deliveries = new Map();
    this.queue = [];
    this.processing = false;
    this.stopped = false;
    this.paused = false;
    this.persistLock = Promise.resolve();
    this.persistCounter = 0;
  }

  async load() {
    let data = {};
    try {
      data = JSON.parse(await fs.readFile(this.statePath, "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    for (const id of (data.completed_event_ids || data.handled_event_ids || [])) {
      if (typeof id === "string" && id) this.completed.add(id);
    }

    const rows = data.deliveries && typeof data.deliveries === "object" ? data.deliveries : {};
    for (const [eventId, row] of Object.entries(rows)) {
      if (!row || !row.event || row.event.event_id !== eventId) continue;
      if (row.status === "completed") {
        this.completed.add(eventId);
        continue;
      }
      if (row.status === "processing") {
        row.status = "pending";
        row.next_attempt_at = null;
        row.recovered_at = isoNow();
      }
      if (!["pending", "retry_wait", "blocked", "dead_letter", "ack_pending", "ack_dead_letter"].includes(row.status)) {
        row.status = "blocked";
        row.last_error = { code: "unknown_delivery_state", message: "Unknown persisted delivery state; operator review required" };
      }
      this.deliveries.set(eventId, row);
      if (["pending", "retry_wait", "ack_pending"].includes(row.status)) this.queue.push(eventId);
    }
    await this.persist();
    return { restored: this.queue.length, completed: this.completed.size };
  }

  has(eventId) {
    if (this.completed.has(eventId)) return true;
    const row = this.deliveries.get(eventId);
    return Boolean(row && [
      "pending", "processing", "retry_wait", "blocked", "dead_letter",
      "ack_pending", "ack_dead_letter", "completed"
    ].includes(row.status));
  }

  async persist() {
    const operation = this.persistLock.then(async () => {
      await fs.mkdir(path.dirname(this.statePath), { recursive: true });
      const body = {
        schema_version: 2,
        completed_event_ids: [...this.completed].slice(-2000),
        deliveries: Object.fromEntries(this.deliveries)
      };
      const temp = `${this.statePath}.${process.pid}.${++this.persistCounter}.tmp`;
      await fs.writeFile(temp, JSON.stringify(body, null, 2), { mode: 0o600 });
      await fs.rename(temp, this.statePath);
    });
    this.persistLock = operation.catch(() => {});
    return operation;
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
        ack_attempt_count: 0,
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

  async completeAfterAck(eventId, row) {
    try {
      await this.acknowledge(row.event);
      row.status = "completed";
      row.acknowledged_at = isoNow();
      row.next_attempt_at = null;
      this.completed.add(eventId);
      while (this.completed.size > 2000) this.completed.delete(this.completed.values().next().value);
      row.event = { event_id: eventId, event_type: row.event?.event_type || "unknown" };
      this.pruneCompleted();
    } catch (error) {
      row.ack_attempt_count = (row.ack_attempt_count || 0) + 1;
      row.last_ack_error = errorRecord(error);
      if (isBlocked(error)) {
        row.status = "ack_dead_letter";
        row.next_attempt_at = null;
      } else {
        row.status = "ack_pending";
        const delay = Math.min(60000, this.baseDelayMs * (2 ** Math.max(0, row.ack_attempt_count - 1)));
        row.next_attempt_at = new Date(Date.now() + delay).toISOString();
      }
    }
    row.updated_at = isoNow();
    await this.persist();

    if (row.status === "ack_pending") {
      const waitMs = Math.max(0, Date.parse(row.next_attempt_at) - Date.now());
      if (waitMs) await this.sleep(waitMs);
      if (this.stopped) this.queue.unshift(eventId);
      else this.queue.unshift(eventId);
    }
  }

  async drain() {
    if (this.processing) return this.drainPromise;
    if (this.stopped) return;
    this.processing = true;
    this.drainPromise = (async () => {
      try {
        while (this.queue.length && !this.stopped && !this.paused) {
          const eventId = this.queue.shift();
          const row = this.deliveries.get(eventId);
          if (!row || !["pending", "retry_wait", "ack_pending"].includes(row.status)) continue;

          if (row.next_attempt_at) {
            const waitMs = Math.max(0, Date.parse(row.next_attempt_at) - Date.now());
            if (waitMs > 0) {
              await this.sleep(waitMs);
              if (this.stopped) {
                this.queue.unshift(eventId);
                break;
              }
            }
          }

          if (row.status === "ack_pending") {
            await this.completeAfterAck(eventId, row);
            if (row.status === "ack_dead_letter") {
              this.paused = true;
              break;
            }
            continue;
          }

          row.status = "processing";
          row.attempt_count += 1;
          row.total_attempts += 1;
          row.started_at = isoNow();
          row.updated_at = row.started_at;
          await this.persist();

          let result;
          try {
            result = await this.handleEvent(row.event);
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
              const delay = this.baseDelayMs * (2 ** Math.max(0, row.attempt_count - 1));
              row.next_attempt_at = new Date(Date.now() + delay).toISOString();
            }
            row.updated_at = isoNow();
            await this.persist();

            if (row.status === "retry_wait") {
              const waitMs = Math.max(0, Date.parse(row.next_attempt_at) - Date.now());
              if (waitMs) await this.sleep(waitMs);
              if (this.stopped) {
                this.queue.unshift(eventId);
                break;
              }
              this.queue.unshift(eventId);
            } else {
              this.paused = true;
              break;
            }
            continue;
          }

          if (result?.status === "blocked") {
            row.status = "blocked";
            row.last_error = {
              at: isoNow(),
              code: truncate(result.code || "blocked", 80),
              message: truncate(result.reason || "Processing is blocked pending operator action", 1000)
            };
            row.next_attempt_at = null;
            row.updated_at = isoNow();
            await this.persist();
            this.paused = true;
            break;
          }

          // Local processing is durably recorded before the relay is acknowledged.
          row.status = "ack_pending";
          row.completed_at = isoNow();
          row.ack_attempt_count = 0;
          row.next_attempt_at = null;
          row.updated_at = isoNow();
          await this.persist();
          try {
            await this.completeAfterAck(eventId, row);
            if (row.status === "ack_dead_letter") {
              this.paused = true;
              break;
            }
          } catch (error) {
            this.onError(error);
            // The persisted ack_pending state is recovered without rerunning the handler.
            break;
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
      throw new Error(`delivery_not_requeueable: ${row.status}`);
    }
    const ackOnly = row.status === "ack_dead_letter";
    row.status = ackOnly ? "ack_pending" : "pending";
    row.attempt_count = ackOnly ? row.attempt_count : 0;
    row.ack_attempt_count = 0;
    row.requeue_count = (row.requeue_count || 0) + 1;
    row.next_attempt_at = null;
    row.last_error = null;
    row.last_ack_error = null;
    row.requeued_at = isoNow();
    row.updated_at = row.requeued_at;
    if (!this.queue.includes(eventId)) this.queue.unshift(eventId);
    this.paused = false;
    await this.persist();
    return { event_id: eventId, status: row.status, requeue_count: row.requeue_count };
  }

  listFailures() {
    return [...this.deliveries.entries()]
      .filter(([, row]) => ["blocked", "dead_letter", "ack_dead_letter"].includes(row.status))
      .map(([event_id, row]) => ({
        event_id,
        event_type: row.event?.event_type || "unknown",
        status: row.status,
        attempt_count: row.attempt_count,
        total_attempts: row.total_attempts,
        ack_attempt_count: row.ack_attempt_count || 0,
        requeue_count: row.requeue_count,
        last_error: row.last_error || row.last_ack_error,
        updated_at: row.updated_at
      }));
  }

  stop() {
    this.stopped = true;
  }
}
