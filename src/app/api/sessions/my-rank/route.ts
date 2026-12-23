import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { SESSION_COOKIE_NAME, sha256Hex } from "@/lib/security";
import { getISTDateString } from "@/lib/time";
import { computeStreakDays, computeStudyBadges } from "@/lib/study-badges";

export const dynamic = "force-dynamic";

function getMondayOfWeek(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay();
  dt.setUTCDate(dt.getUTCDate() + (day === 0 ? -6 : 1 - day));
  return dt.toISOString().slice(0, 10);
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export async function GET() {
  const cookieStore = await cookies();
  let roll = (cookieStore.get("last_exit_roll")?.value || "").trim().toUpperCase();
  const service = createServiceRoleClient();

  if (!roll) {
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (rawToken) {
      const { data: active } = await service
        .from("sessions")
        .select("student_roll_snapshot")
        .eq("recovery_token_hash", sha256Hex(rawToken))
        .in("status", ["WORKING", "ON_BREAK"])
        .maybeSingle();
      if (active?.student_roll_snapshot) {
        roll = active.student_roll_snapshot.toUpperCase();
      }
    }
  }

  if (!roll) {
    return NextResponse.json({ ok: false, error: "No recent session found." }, { status: 404 });
  }

  const todayIST = getISTDateString(new Date());
  const weekStart = getMondayOfWeek(todayIST);
  const weekEnd = addDays(weekStart, 6);
  const streakLookbackStart = addDays(todayIST, -35);

  const [{ data: sessions, error }, { data: myStreakRows }] = await Promise.all([
    service
      .from("sessions")
      .select("student_roll_snapshot, student_name_snapshot, ist_start_date, started_at, ended_at, status, total_working_seconds, total_break_seconds")
      .gte("ist_start_date", weekStart)
      .lte("ist_start_date", weekEnd),
    service
      .from("sessions")
      .select("ist_start_date")
      .ilike("student_roll_snapshot", roll)
      .gte("ist_start_date", streakLookbackStart)
      .lte("ist_start_date", todayIST),
  ]);

  if (error || !sessions) {
    return NextResponse.json({ ok: false, error: "Could not compute rank." }, { status: 500 });
  }

  const nowMs = Date.now();
  const totals = new Map<string, number>();
  let todayWorkingSeconds = 0;
  let studentName = "";
  const myWeekDays = new Set<string>();
  const myWeekSessions: Array<{ ist_start_date: string; started_at: string; ended_at: string | null; total_working_seconds: number }> = [];

  for (const s of sessions) {
    const r = (s.student_roll_snapshot || "").toUpperCase();
    if (!r) continue;
    const isActive = s.status === "WORKING" || s.status === "ON_BREAK";
    const workSec = isActive
      ? Math.max(0, Math.floor((nowMs - new Date(s.started_at).getTime()) / 1000) - (s.total_break_seconds || 0))
      : s.total_working_seconds || 0;

    totals.set(r, (totals.get(r) || 0) + workSec);
    if (r === roll) {
      if (s.student_name_snapshot) studentName = s.student_name_snapshot;
      if (s.ist_start_date === todayIST) todayWorkingSeconds += workSec;
      if (s.ist_start_date) myWeekDays.add(s.ist_start_date);
      myWeekSessions.push({
        ist_start_date: s.ist_start_date,
        started_at: s.started_at,
        ended_at: s.ended_at,
        total_working_seconds: workSec,
      });
    }
  }

  const sorted = Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
  const rankIdx = sorted.findIndex(([r]) => r === roll);
  const myRank = rankIdx >= 0 ? rankIdx + 1 : sorted.length + 1;
  const myWeekSeconds = totals.get(roll) || 0;
  const totalParticipants = sorted.length;
  const gapToNextSeconds = rankIdx > 0 ? Math.max(0, sorted[rankIdx - 1][1] - myWeekSeconds) : 0;

  const streakSet = new Set((myStreakRows ?? []).map((row) => row.ist_start_date).filter(Boolean));
  const streakDays = computeStreakDays(streakSet, todayIST);
  const badges = computeStudyBadges({
    streakDays,
    weekWorkingSeconds: myWeekSeconds,
    daysAttendedInWeek: myWeekDays.size,
    rank: myRank,
    weekSessions: myWeekSessions,
  });

  return NextResponse.json({
    ok: true,
    studentName,
    rollNumber: roll,
    todayWorkingSeconds,
    weekWorkingSeconds: myWeekSeconds,
    rank: myRank,
    totalStudents: totalParticipants,
    gapToNextSeconds,
    streakDays,
    badges,
  });
}