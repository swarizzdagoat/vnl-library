import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getISTDateString } from "@/lib/time";
import { computeStreakDays, computeStudyBadges } from "@/lib/study-badges";

export const dynamic = "force-dynamic";

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function getMondayOfWeek(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMon);
  return dt.toISOString().slice(0, 10);
}

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export async function GET(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const todayIST = getISTDateString(new Date());
  const requestedStart = (searchParams.get("weekStart") || "").trim();
  const weekStart = /^\d{4}-\d{2}-\d{2}$/.test(requestedStart)
    ? getMondayOfWeek(requestedStart)
    : getMondayOfWeek(todayIST);
  const weekEnd = addDays(weekStart, 6);
  const streakLookbackStart = addDays(todayIST, -35);

  const weekDates = Array.from({ length: 7 }, (_, i) => ({
    date: addDays(weekStart, i),
    label: DAY_LABELS[i],
  }));

  const service = createServiceRoleClient();
  const [{ data: sessions, error }, { data: streakRows }] = await Promise.all([
    service
      .from("sessions")
      .select(
        "id, student_id, seat_number_snapshot, student_roll_snapshot, student_name_snapshot, started_at, ended_at, ist_start_date, status, total_working_seconds, total_break_seconds, break_count, has_overdue_break, ended_by, students(phone, room_number, education)"
      )
      .gte("ist_start_date", weekStart)
      .lte("ist_start_date", weekEnd)
      .order("started_at", { ascending: true }),
    service
      .from("sessions")
      .select("student_roll_snapshot, ist_start_date")
      .gte("ist_start_date", streakLookbackStart)
      .lte("ist_start_date", todayIST),
  ]);

  if (error) {
    return NextResponse.json(
      { error: "Failed to load leaderboard data." },
      { status: 500 }
    );
  }

  const streakDatesByRoll = new Map<string, Set<string>>();
  for (const sr of streakRows ?? []) {
    const r = (sr.student_roll_snapshot || "").toUpperCase();
    if (!r || !sr.ist_start_date) continue;
    let set = streakDatesByRoll.get(r);
    if (!set) {
      set = new Set<string>();
      streakDatesByRoll.set(r, set);
    }
    set.add(sr.ist_start_date);
  }

  const nowMs = Date.now();
  type EntryBuilder = {
    studentId: string;
    rollNumber: string;
    fullName: string;
    phone: string | null;
    roomNumber: string | null;
    education: string | null;
    totalWorkingSeconds: number;
    totalBreakSeconds: number;
    totalSessions: number;
    overdueCount: number;
    daysSet: Set<string>;
    dailyMap: Record<string, { workingSeconds: number; breakSeconds: number; sessionsCount: number }>;
    rawBadgeSessions: Array<{ ist_start_date: string; started_at: string; ended_at: string | null; total_working_seconds: number }>;
    sessions: Array<{
      id: string;
      date: string;
      seatNumber: string;
      startedAt: string;
      endedAt: string | null;
      status: string;
      workingSeconds: number;
      breakSeconds: number;
      hasOverdueBreak: boolean;
      endedBy: string;
    }>;
  };

  const map = new Map<string, EntryBuilder>();

  for (const s of sessions ?? []) {
    const roll = (s.student_roll_snapshot || "UNKNOWN").toUpperCase();
    const stuObj = Array.isArray(s.students) ? s.students[0] : s.students;

    let entry = map.get(roll);
    if (!entry) {
      const dailyMap: EntryBuilder["dailyMap"] = {};
      for (const wd of weekDates) {
        dailyMap[wd.date] = { workingSeconds: 0, breakSeconds: 0, sessionsCount: 0 };
      }
      entry = {
        studentId: s.student_id,
        rollNumber: s.student_roll_snapshot,
        fullName: s.student_name_snapshot,
        phone: stuObj?.phone ?? null,
        roomNumber: stuObj?.room_number ?? null,
        education: stuObj?.education ?? null,
        totalWorkingSeconds: 0,
        totalBreakSeconds: 0,
        totalSessions: 0,
        overdueCount: 0,
        daysSet: new Set<string>(),
        dailyMap,
        rawBadgeSessions: [],
        sessions: [],
      };
      map.set(roll, entry);
    }

    const isActive = s.status === "WORKING" || s.status === "ON_BREAK";
    const workingSec = isActive
      ? Math.max(0, Math.floor((nowMs - new Date(s.started_at).getTime()) / 1000) - (s.total_break_seconds || 0))
      : s.total_working_seconds || 0;
    const breakSec = s.total_break_seconds || 0;

    entry.totalWorkingSeconds += workingSec;
    entry.totalBreakSeconds += breakSec;
    entry.totalSessions += 1;
    if (s.has_overdue_break) entry.overdueCount += 1;
    entry.daysSet.add(s.ist_start_date);

    entry.rawBadgeSessions.push({
      ist_start_date: s.ist_start_date,
      started_at: s.started_at,
      ended_at: s.ended_at,
      total_working_seconds: workingSec,
    });

    if (entry.dailyMap[s.ist_start_date]) {
      entry.dailyMap[s.ist_start_date].workingSeconds += workingSec;
      entry.dailyMap[s.ist_start_date].breakSeconds += breakSec;
      entry.dailyMap[s.ist_start_date].sessionsCount += 1;
    }

    entry.sessions.push({
      id: s.id,
      date: s.ist_start_date,
      seatNumber: s.seat_number_snapshot,
      startedAt: s.started_at,
      endedAt: s.ended_at,
      status: s.status,
      workingSeconds: workingSec,
      breakSeconds: breakSec,
      hasOverdueBreak: Boolean(s.has_overdue_break),
      endedBy: s.ended_by || "STUDENT",
    });
  }

  const rankings = Array.from(map.values())
    .sort((a, b) => b.totalWorkingSeconds - a.totalWorkingSeconds)
    .map((e, idx) => {
      const rank = idx + 1;
      const streakDays = computeStreakDays(
        streakDatesByRoll.get(e.rollNumber.toUpperCase()) ?? new Set<string>(),
        todayIST
      );
      const badges = computeStudyBadges({
        streakDays,
        weekWorkingSeconds: e.totalWorkingSeconds,
        daysAttendedInWeek: e.daysSet.size,
        rank,
        weekSessions: e.rawBadgeSessions,
      });

      return {
        rank,
        studentId: e.studentId,
        rollNumber: e.rollNumber,
        fullName: e.fullName,
        phone: e.phone,
        roomNumber: e.roomNumber,
        education: e.education,
        totalWorkingSeconds: e.totalWorkingSeconds,
        totalBreakSeconds: e.totalBreakSeconds,
        totalSessions: e.totalSessions,
        daysAttended: e.daysSet.size,
        streakDays,
        badges,
        overdueCount: e.overdueCount,
        daily: weekDates.map((wd) => ({
          date: wd.date,
          label: wd.label,
          workingSeconds: e.dailyMap[wd.date].workingSeconds,
          breakSeconds: e.dailyMap[wd.date].breakSeconds,
          sessionsCount: e.dailyMap[wd.date].sessionsCount,
        })),
        sessions: e.sessions,
      };
    });

  const totalLibraryWorkingSeconds = rankings.reduce((acc, r) => acc + r.totalWorkingSeconds, 0);

  return NextResponse.json({
    ok: true,
    weekStart,
    weekEnd,
    currentWeekStart: getMondayOfWeek(todayIST),
    totalStudents: rankings.length,
    totalLibraryWorkingSeconds,
    rankings,
  });
}