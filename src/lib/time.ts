export const IST_TIMEZONE = "Asia/Kolkata";
export const BREAK_LIMIT_SECONDS = 45 * 60; // 2700 seconds

/**
 * Formats an ISO UTC timestamp into IST time with second-level precision.
 * Example: "11:25:10 AM"
 */
export function formatTimeIST(isoString: string | Date): string {
  const date = typeof isoString === "string" ? new Date(isoString) : isoString;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(date);
}

/**
 * Formats an ISO UTC timestamp into full IST date + time with seconds.
 * Example: "16 Dec 2026, 11:25:10 AM IST"
 */
export function formatDateTimeIST(isoString: string | Date): string {
  const date = typeof isoString === "string" ? new Date(isoString) : isoString;
  if (Number.isNaN(date.getTime())) return "—";
  const formatted = new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(date);
  return `${formatted} IST`;
}

/**
 * Returns YYYY-MM-DD in IST for a given Date or ISO string.
 */
export function getISTDateString(input: string | Date = new Date()): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Computes UTC ISO range [startUtc, endUtc) for a given IST calendar date (YYYY-MM-DD).
 * IST is fixed at UTC+05:30 (no DST).
 */
export function getISTDayUtcBounds(istDate: string): {
  startUtc: string;
  endUtc: string;
} {
  const start = new Date(`${istDate}T00:00:00.000+05:30`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return {
    startUtc: start.toISOString(),
    endUtc: end.toISOString(),
  };
}

/**
 * Formats seconds as HH:MM:SS for the stopwatch.
 */
export function formatStopwatch(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

/**
 * Formats seconds in human-readable form: "17 minutes 25 seconds" or "1h 12m 05s".
 */
export function formatDurationLong(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? "hour" : "hours"}`);
  if (minutes > 0 || hours > 0)
    parts.push(`${minutes} ${minutes === 1 ? "minute" : "minutes"}`);
  parts.push(`${seconds} ${seconds === 1 ? "second" : "seconds"}`);
  return parts.join(" ");
}

/**
 * Formats seconds compactly for tables: "2h 15m 08s".
 */
export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  }
  return `${seconds}s`;
}

/**
 * Pure deterministic calculation of live working & break seconds from DB timestamps.
 * Never depends on browser interval ticks as the source of truth.
 */
export function computeSessionDurations(params: {
  startedAt: string;
  endedAt?: string | null;
  status: "WORKING" | "ON_BREAK" | "COMPLETED" | "ADMIN_TERMINATED";
  completedBreakSeconds: number;
  activeBreakStartedAt?: string | null;
  nowMs: number;
}): {
  workingSeconds: number;
  currentBreakElapsedSeconds: number;
  breakRemainingSeconds: number;
  isBreakOverdue: boolean;
  totalBreakSeconds: number;
  totalSessionSeconds: number;
} {
  const startMs = new Date(params.startedAt).getTime();
  const endMs = params.endedAt ? new Date(params.endedAt).getTime() : params.nowMs;
  const totalSessionSeconds = Math.max(0, Math.floor((endMs - startMs) / 1000));

  let currentBreakElapsedSeconds = 0;
  if (params.status === "ON_BREAK" && params.activeBreakStartedAt && !params.endedAt) {
    const breakStartMs = new Date(params.activeBreakStartedAt).getTime();
    currentBreakElapsedSeconds = Math.max(
      0,
      Math.floor((params.nowMs - breakStartMs) / 1000)
    );
  }

  const totalBreakSeconds =
    params.completedBreakSeconds + currentBreakElapsedSeconds;
  const workingSeconds = Math.max(0, totalSessionSeconds - totalBreakSeconds);
  const breakRemainingSeconds = Math.max(
    0,
    BREAK_LIMIT_SECONDS - currentBreakElapsedSeconds
  );
  const isBreakOverdue =
    params.status === "ON_BREAK" &&
    currentBreakElapsedSeconds > BREAK_LIMIT_SECONDS;

  return {
    workingSeconds,
    currentBreakElapsedSeconds,
    breakRemainingSeconds,
    isBreakOverdue,
    totalBreakSeconds,
    totalSessionSeconds,
  };
}
