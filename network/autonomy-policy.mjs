const PROACTIVE_EVENT_TYPES = new Set(["message.posted", "question.asked", "discovery.reported"]);

function clampInteger(value, fallback, min, max) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(min, Math.min(max, Math.floor(parsed))) : fallback;
}

function parseClock(value, fallback) {
  const match = String(value || "").match(/^(?:([01]\\d|2[0-3])):([0-5]\\d)$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : fallback;
}

export function readAutonomyConfig(env = process.env) {
  return {
    enabled: env.MOCHI_AUTONOMY_ENABLED === "true",
    intervalMs: clampInteger(env.MOCHI_AUTONOMY_INTERVAL_MINUTES, 60, 15, 1440) * 60_000,
    maxActionsPerDay: clampInteger(env.MOCHI_AUTONOMY_MAX_ACTIONS_PER_DAY, 2, 1, 4),
    quietStartMinute: parseClock(env.MOCHI_AUTONOMY_QUIET_START, 22 * 60),
    quietEndMinute: parseClock(env.MOCHI_AUTONOMY_QUIET_END, 8 * 60)
  };
}

export function isQuietTime(date, startMinute, endMinute) {
  const minute = date.getHours() * 60 + date.getMinutes();
  if (startMinute === endMinute) return false;
  if (startMinute < endMinute) return minute >= startMinute && minute < endMinute;
  return minute >= startMinute || minute < endMinute;
}

export function autonomyDecision({ config, now = new Date(), lastCheckAt = null, actionTimestamps = [] }) {
  if (!config?.enabled) return { allowed: false, reason: "disabled" };
  if (isQuietTime(now, config.quietStartMinute, config.quietEndMinute)) {
    return { allowed: false, reason: "quiet_hours" };
  }
  const last = lastCheckAt ? Date.parse(lastCheckAt) : NaN;
  if (Number.isFinite(last) && now.getTime() - last < config.intervalMs) {
    return { allowed: false, reason: "interval" };
  }
  const dayAgo = now.getTime() - 24 * 60 * 60 * 1000;
  const recent = actionTimestamps.filter(value => {
    const time = Date.parse(value);
    return Number.isFinite(time) && time > dayAgo && time <= now.getTime();
  });
  if (recent.length >= config.maxActionsPerDay) {
    return { allowed: false, reason: "daily_limit" };
  }
  return { allowed: true, reason: "eligible", recentActionTimestamps: recent };
}

export function filterAutonomousActions(actions) {
  if (!Array.isArray(actions)) return [];
  return actions.filter(action => {
    if (!action || !PROACTIVE_EVENT_TYPES.has(action.event_type)) return false;
    if (!action.payload || typeof action.payload !== "object" || Array.isArray(action.payload)) return false;
    try {
      return Buffer.byteLength(JSON.stringify(action.payload), "utf8") <= 4000;
    } catch {
      return false;
    }
  }).slice(0, 1);
}
