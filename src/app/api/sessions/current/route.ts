import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { SESSION_COOKIE_NAME, sha256Hex } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

    if (!rawToken) {
      return NextResponse.json({
        session: null,
        serverNow: new Date().toISOString(),
      });
    }

    const tokenHash = sha256Hex(rawToken);
    const service = createServiceRoleClient();

    // Ensure overdue flags are up-to-date
    await service.rpc("detect_overdue_breaks");

    const { data: session, error } = await service
      .from("sessions")
      .select(
        "id, seat_id, seat_number_snapshot, student_roll_snapshot, student_name_snapshot, status, recovery_code, started_at, ended_at, total_session_seconds, total_working_seconds, total_break_seconds, break_count, has_overdue_break, ended_by, admin_termination_reason, breaks(id, session_id, started_at, ended_at, duration_seconds, is_overdue, overdue_at)"
      )
      .eq("recovery_token_hash", tokenHash)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: "Failed to verify session." },
        { status: 500 }
      );
    }

    if (!session) {
      return NextResponse.json({
        session: null,
        serverNow: new Date().toISOString(),
      });
    }

    const sortedBreaks = [...(session.breaks ?? [])].sort(
      (a, b) =>
        new Date(a.started_at).getTime() - new Date(b.started_at).getTime()
    );

    return NextResponse.json({
      session: {
        ...session,
        breaks: sortedBreaks,
      },
      serverNow: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { error: "Database temporarily unavailable." },
      { status: 503 }
    );
  }
}
