import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rollNumber = String(body?.rollNumber || "").trim().toUpperCase();
    const sessionId = body?.sessionId ? String(body.sessionId) : null;
    const sub = body?.subscription;

    if (!rollNumber || !sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
      return NextResponse.json({ error: "Invalid push subscription payload." }, { status: 400 });
    }

    const service = createServiceRoleClient();
    const { error } = await service.from("push_subscriptions").upsert(
      {
        roll_number: rollNumber,
        session_id: sessionId,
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