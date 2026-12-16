import { createServiceRoleClient } from "@/lib/supabase/admin";
import {
  computeSessionDurations,
  getISTDateString,
  getISTDayUtcBounds,
} from "@/lib/time";
import type {
  AdminActionRecord,
  BreakRecord,
  DailyReportPayload,
  SessionRecord,
} from "@/types/database";

/**
 * Fetches complete daily report data for a given IST date (YYYY-MM-DD).
 *
 * Midnight-crossing rule:
 * 1. Primary Attribution: Sessions are attributed to the IST calendar date on which
 *    they started (`ist_start_date = date`).
 * 2. Carried-Over Visibility: Sessions that started on an earlier date (`ist_start_date < date`)
 *    and were still active during `date` (either ended during `date` or are still active
 *    if `date <= todayIST`) are returned separately in `carriedOverSessions` so activity
 *    crossing midnight is visible without double-counting unique daily starts.
 * 3. Active Sessions: Any session still WORKING or ON_BREAK at report generation time
 *    has its live durations computed up to `now` (or end of `date` if viewing a past date).
 */
export async function buildDailyReportData(
  istDate: string
): Promise<DailyReportPayload> {
  const service = createServiceRoleClient();
  const { startUtc, endUtc } = getISTDayUtcBounds(istDate);
  const todayIST = getISTDateString(new Date());
  const nowMs = Date.now();
  const referenceEndMs =
    istDate < todayIST ? new Date(endUtc).getTime() : nowMs;

  // Run overdue detection first so report reflects accurate overdue flags
  await service.rpc("detect_overdue_breaks");

  const [
    { count: totalSeatsCount },
    { data: primarySessionsRaw, error: primaryErr },
    { data: carriedOverRaw, error: carriedErr },
    { data: adminActionsRaw, error: actionsErr },
  ] = await Promise.all([
    service.from("seats").select("id", { count: "exact", head: true }),
    service
      .from("sessions")
      .select("*, breaks(*)")
      .eq("ist_start_date", istDate)
      .order("started_at", { ascending: true }),
    service
      .from("sessions")
      .select("*, breaks(*)")
      .lt("ist_start_date", istDate)
      .or(`ended_at.gte.${startUtc},ended_at.is.null`)
      .order("started_at", { ascending: true }),
    service
      .from("admin_actions")
      .select("*")
      .gte("created_at", startUtc)
      .lt("created_at", endUtc)
      .order("created_at", { ascending: true }),
  ]);

  if (primaryErr) throw new Error(primaryErr.message);
  if (carriedErr) throw new Error(carriedErr.message);
  if (actionsErr) throw new Error(actionsErr.message);

  const normalizeSession = (raw: SessionRecord & { breaks?: BreakRecord[] }) => {
    const sortedBreaks = [...(raw.breaks ?? [])].sort(
      (a, b) =>
        new Date(a.started_at).getTime() - new Date(b.started_at).getTime()
    );

    if (raw.status === "WORKING" || raw.status === "ON_BREAK") {
      const activeBreak = sortedBreaks.find((b) => !b.ended_at);
      const calc = computeSessionDurations({
        startedAt: raw.started_at,
        endedAt: null,
        status: raw.status,
        completedBreakSeconds: raw.total_break_seconds,
        activeBreakStartedAt: activeBreak?.started_at ?? null,
        nowMs: referenceEndMs,
      });

      return {
        ...raw,
        breaks: sortedBreaks,
        total_session_seconds: calc.totalSessionSeconds,
        total_working_seconds: calc.workingSeconds,
        total_break_seconds: calc.totalBreakSeconds,
      };
    }

    return {
      ...raw,
      breaks: sortedBreaks,
    };
  };

  const sessions = ((primarySessionsRaw ?? []) as SessionRecord[]).map(
    normalizeSession
  );

  // Filter carried-over sessions: only include if they actually overlapped [startUtc, endUtc)
  // (e.g. if ended_at is null and istDate > todayIST, exclude future dates)
  const carriedOverSessions = (
    (carriedOverRaw ?? []) as SessionRecord[]
  )
    .filter((s) => {
      if (istDate > todayIST && s.ended_at === null) return false;
      return true;
    })
    .map(normalizeSession);

  const totalSeats = totalSeatsCount ?? 0;
  const activeSessionsCount = sessions.filter(
    (s) => s.status === "WORKING" || s.status === "ON_BREAK"
  ).length;
  const completedSessionsCount = sessions.filter(
    (s) => s.status === "COMPLETED"
  ).length;
  const adminTerminatedCount = sessions.filter(
    (s) => s.status === "ADMIN_TERMINATED"
  ).length;

  const totalWorkingSeconds = sessions.reduce(
    (sum, s) => sum + s.total_working_seconds,
    0
  );
  const totalBreakSeconds = sessions.reduce(
    (sum, s) => sum + s.total_break_seconds,
    0
  );
  const overdueBreakCount = sessions.reduce((sum, s) => {
    const overdueInSession = (s.breaks ?? []).filter((b) => b.is_overdue).length;
    return sum + overdueInSession;
  }, 0);

  const distinctSeatsUsed = new Set(
    sessions.map((s) => s.seat_number_snapshot)
  ).size;
  const seatUtilizationPercent =
    totalSeats > 0
      ? Math.round((distinctSeatsUsed / totalSeats) * 1000) / 10
      : 0;

  return {
    date: istDate,
    libraryName: process.env.NEXT_PUBLIC_LIBRARY_NAME || "Hostel Central Library",
    generatedAt: new Date().toISOString(),
    summary: {
      totalSeats,
      totalStudents: sessions.length,
      activeSessionsCount,
      completedSessionsCount,
      adminTerminatedCount,
      totalWorkingSeconds,
      totalBreakSeconds,
      overdueBreakCount,
      seatUtilizationPercent,
    },
    sessions,
    carriedOverSessions,
    adminActions: (adminActionsRaw ?? []) as AdminActionRecord[],
  };
}
