import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = createServiceRoleClient();

  // Trigger server-side overdue check on dashboard load
  await service.rpc("detect_overdue_breaks");

  const [
    { data: seats, error: seatsErr },
    { data: activeSessions, error: sessErr },
    { data: notifications, error: notifErr },
    { data: recentActions, error: actErr },
  ] = await Promise.all([
    service
      .from("seats")
      .select("*")
      .order("display_order", { ascending: true })
      .order("seat_number", { ascending: true }),
    service
      .from("sessions")
      .select("*, breaks(*)")
      .in("status", ["WORKING", "ON_BREAK"]),
    service
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
    service
      .from("admin_actions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (seatsErr || sessErr || notifErr || actErr) {
    return NextResponse.json(
      { error: "Failed to load admin dashboard data." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    admin: auth.admin,
    seats: seats ?? [],
    activeSessions: activeSessions ?? [],
    notifications: notifications ?? [],
    recentActions: recentActions ?? [],
    serverNow: new Date().toISOString(),
  });
}
