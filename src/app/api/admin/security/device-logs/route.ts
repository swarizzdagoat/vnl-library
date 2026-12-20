import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const blockedOnly = searchParams.get("blocked") === "true";

  const service = createServiceRoleClient();
  let query = service
    .from("device_login_logs")
    .select(
      "id, device_code, attempted_roll_number, active_roll_number, seat_number, event_type, reason, client_ip, user_agent, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(60);

  if (blockedOnly) {
    query = query.neq("event_type", "LOGIN_OK");
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: "Failed to load device security logs." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    wifiLockEnabled: Boolean((process.env.ALLOWED_LIBRARY_IPS || "").trim()),
    logs: data ?? [],
  });
}