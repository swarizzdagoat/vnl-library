import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getISTDateString } from "@/lib/time";

export const dynamic = "force-dynamic";

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function getISTHour(isoStr: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(new Date(isoStr));
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  return h === 24 ? 0 : h;
}

function formatHourLabel(h: number): string {
  if (h === 0) return "12a";
  if (h < 12) return `${h}a`;
  if (h === 12) return "12p";
  return `${h - 12}p`;
}

function formatHourRange(h: number): string {
  const start = `${String(h).padStart(2, "0")}:00`;
  const end = `${String((h + 1) % 24).padStart(2, "0")}:00`;
  return `${start}–${end}`;
}

export async function GET(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const rangeParam = (searchParams.get("range") || "week").toLowerCase();
  const range = rangeParam === "day" || rangeParam === "month" ? rangeParam : "week";

  const todayIST = getISTDateString(new Date());
  const daysBack = range === "day" ? 0 : range === "week" ? 6 : 29;
  const startDate = addDays(todayIST, -daysBack);
  const endDate = todayIST;

  const service = createServiceRoleClient();
  const [{ data: sessions, error }, { count: totalSeatsCount }] = await Promise.all([
    service
      .from("sessions")
      .select(
        "id, seat_number_snapshot, student_roll_snapshot, started_at, ended_at, ist_start_date, status, total_working_seconds, total_break_seconds"
      )
      .gte("ist_start_date", startDate)
      .lte("ist_start_date", endDate),
    service.from("seats").select("id", { count: "exact", head: true }),
  ]);

  if (error) {
    return NextResponse.json({ error: "Failed to load analytics." }, { status: 500 });
  }

  const nowMs = Date.now();
  const hourlyCounts = Array.from({ length: 24 }, () => 0);
  const dailyMap = new Map<string, { sessions: number; workingSeconds: number }>();
  const seatMap = new Map<string, { sessions: number; workingSeconds: number }>();
  const uniqueStudents = new Set<string>();
  let totalWorkingSeconds = 0;

  for (let i = daysBack; i >= 0; i--) {
    dailyMap.set(addDays(todayIST, -i), { sessions: 0, workingSeconds: 0 });
  }

  for (const s of sessions ?? []) {
    if (s.student_roll_snapshot) uniqueStudents.add(s.student_roll_snapshot.toUpperCase());

    const isActive = s.status === "WORKING" || s.status === "ON_BREAK";
    const startMs = new Date(s.started_at).getTime();
    const endMs = isActive ? nowMs : s.ended_at ? new Date(s.ended_at).getTime() : startMs;
    const workSec = isActive
      ? Math.max(0, Math.floor((nowMs - startMs) / 1000) - (s.total_break_seconds || 0))
      : s.total_working_seconds || 0;

    totalWorkingSeconds += workSec;

    // Count session across IST hours it spanned (capped to 18h for sanity)
    const startHour = getISTHour(s.started_at);
    const spanHours = Math.min(18, Math.max(1, Math.ceil((endMs - startMs) / 3_600_000)));
    for (let offset = 0; offset < spanHours; offset++) {
      hourlyCounts[(startHour + offset) % 24] += 1;
    }

    const dayEntry = dailyMap.get(s.ist_start_date);
    if (dayEntry) {
      dayEntry.sessions += 1;
      dayEntry.workingSeconds += workSec;
    }

    const seat = s.seat_number_snapshot || "?";
    const seatEntry = seatMap.get(seat) || { sessions: 0, workingSeconds: 0 };
    seatEntry.sessions += 1;
    seatEntry.workingSeconds += workSec;
    seatMap.set(seat, seatEntry);
  }

  let peakHour = 0;
  let peakCount = 0;
  for (let h = 0; h < 24; h++) {
    if (hourlyCounts[h] > peakCount) {
      peakCount = hourlyCounts[h];
      peakHour = h;
    }
  }

  const totalSessions = (sessions ?? []).length;
  const topSeats = Array.from(seatMap.entries())
    .map(([seatNumber, val]) => ({
      seatNumber,
      sessions: val.sessions,
      workingSeconds: val.workingSeconds,
    }))
    .sort((a, b) => b.workingSeconds - a.workingSeconds)
    .slice(0, 8);

  return NextResponse.json({
    ok: true,
    range,
    startDate,
    endDate,
    summary: {
      totalSeats: totalSeatsCount ?? 0,
      totalSessions,
      uniqueStudents: uniqueStudents.size,
      totalWorkingSeconds,
      avgSessionSeconds: totalSessions > 0 ? Math.round(totalWorkingSeconds / totalSessions) : 0,
      peakHourLabel: peakCount > 0 ? formatHourRange(peakHour) : "—",
      peakHourCount: peakCount,
      busiestSeat: topSeats[0]?.seatNumber ?? "—",
    },
    hourly: hourlyCounts.map((count, hour) => ({
      hour,
      label: formatHourLabel(hour),
      fullLabel: formatHourRange(hour),
      count,
      isPeak: peakCount > 0 && hour === peakHour,
    })),
    daily: Array.from(dailyMap.entries()).map(([date, val]) => ({
      date,
      label: new Date(`${date}T00:00:00+05:30`).toLocaleDateString("en-IN", {
        day: "numeric",
        month: range === "month" ? "numeric" : "short",
      }),
      sessions: val.sessions,
      workingSeconds: val.workingSeconds,
    })),
    topSeats,
  });
}