import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { SESSION_COOKIE_NAME, sha256Hex } from "@/lib/security";

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawToken) {
      return NextResponse.json({ error: "Active session required." }, { status: 401 });
    }

    const service = createServiceRoleClient();
    const { data: activeSession } = await service
      .from("sessions")
      .select("id, student_roll_snapshot")
      .eq("recovery_token_hash", sha256Hex(rawToken))
      .in("status", ["WORKING", "ON_BREAK"])
      .maybeSingle();

    if (!activeSession?.student_roll_snapshot) {
      return NextResponse.json({ error: "Invalid or expired session." }, { status: 401 });
    }

    const body = await request.json();
    const sub = body?.subscription;

    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
      return NextResponse.json({ error: "Invalid push subscription payload." }, { status: 400 });
    }

    const rollNumber = activeSession.student_roll_snapshot.trim().toUpperCase();

    const { error } = await service.from("push_subscriptions").upsert(
      {
        roll_number: rollNumber,
        session_id: activeSession.id,
        endpoint: String(sub.endpoint),
        p256dh: String(sub.keys.p256dh),
        auth: String(sub.keys.auth),
        user_agent: request.headers.get("user-agent") || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "endpoint" }
    );

    if (error) {
      return NextResponse.json({ error: "Could not save notification subscription." }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}