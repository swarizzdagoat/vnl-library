import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { seatNumberSchema } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const parsedSeat = seatNumberSchema.safeParse(searchParams.get("seat"));
  const startDate = (searchParams.get("start") || "").trim();
  const endDate = (searchParams.get("end") || "").trim();

  if (!parsedSeat.success) {
    return NextResponse.json(
      { error: "Please enter a valid seat number." },
      { status: 400 }
    );
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return NextResponse.json(
      { error: "Please choose valid Start and End dates." },
      { status: 400 }
    );
  }
  if (startDate > endDate) {
    return NextResponse.json(
      { error: "Start date must be on or before End date." },
      { status: 400 }
    );
  }

  const cleanSeat = parsedSeat.data;
  const service = createServiceRoleClient();

  const { data: sessions, error: sessErr } = await service
    .from("sessions")
    .select(
      "id, seat_number_snapshot, student_name_snapshot, student_roll_snapshot, started_at, ended_at, ist_start_date, status, total_session_seconds, total_working_seconds, total_break_seconds, break_count, has_overdue_break, ended_by"
    )
    .eq("seat_number_snapshot", cleanSeat)
    .gte("ist_start_date", startDate)
    .lte("ist_start_date", endDate)
    .order("started_at", { ascending: true });

  if (sessErr) {
    return NextResponse.json(
      { error: "Failed to load seat history." },
      { status: 500 }
    );
  }

  const rows = sessions ?? [];
  const nowMs = Date.now();
  const uniqueDays = new Set<string>();
  const uniqueStudents = new Set<string>();
  let totalWorkingSeconds = 0;
  let totalBreakSeconds = 0;
  let overdueCount = 0;

  const normalizedSessions = rows.map((s) => {
    uniqueDays.add(s.ist_start_date);
    if (s.student_roll_snapshot) uniqueStudents.add(s.student_roll_snapshot.toUpperCase());
    const isActive = s.status === "WORKING" || s.status === "ON_BREAK";
    const workingSec = isActive
      ? Math.max(0, Math.floor((nowMs - new Date(s.started_at).getTime()) / 1000) - (s.total_break_seconds || 0))
      : s.total_working_seconds || 0;
    const breakSec = s.total_break_seconds || 0;

    totalWorkingSeconds += workingSec;
    totalBreakSeconds += breakSec;
    if (s.has_overdue_break) overdueCount += 1;

    return {
      id: s.id,
      date: s.ist_start_date,
      seatNumber: s.seat_number_snapshot,
      studentName: s.student_name_snapshot,
      rollNumber: s.student_roll_snapshot,
      startedAt: s.started_at,
      endedAt: s.ended_at,
      status: s.status,
      workingSeconds: workingSec,
      breakSeconds: breakSec,
      breakCount: s.break_count || 0,
      hasOverdueBreak: Boolean(s.has_overdue_break),
      endedBy: s.ended_by || "STUDENT",
    };
  });

  return NextResponse.json({
    ok: true,
    libraryName: process.env.NEXT_PUBLIC_LIBRARY_NAME || "VNL Library",
    seatNumber: cleanSeat,
    startDate,
    endDate,
    generatedAt: new Date().toISOString(),
    summary: {
      daysUsed: uniqueDays.size,
      totalSessions: normalizedSessions.length,
      uniqueStudents: uniqueStudents.size,
      totalWorkingSeconds,
      totalBreakSeconds,
      overdueCount,
    },
    sessions: normalizedSessions,
  });
}