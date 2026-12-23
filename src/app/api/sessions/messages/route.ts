import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { SESSION_COOKIE_NAME, sha256Hex } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const service = createServiceRoleClient();
  const sinceIso = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();

  let verifiedRoll = "";
  if (rawToken) {
    const { data: activeSession } = await service
      .from("sessions")
      .select("student_roll_snapshot")
      .eq("recovery_token_hash", sha256Hex(rawToken))
      .in("status", ["WORKING", "ON_BREAK"])
      .maybeSingle();

    if (activeSession?.student_roll_snapshot) {
      verifiedRoll = activeSession.student_roll_snapshot.trim().toUpperCase();
    }
  }

  const { data: broadcasts, error: broadcastErr } = await service
    .from("student_messages")
    .select("id, title, body, is_broadcast, created_at")
    .eq("is_broadcast", true)
    .gte("created_at", sinceIso)
    .order("created_at", { ascending: false })
    .limit(5);

  if (broadcastErr) {
    return NextResponse.json({ messages: [] });
  }

  let combined = [...(broadcasts ?? [])];

  if (verifiedRoll) {
    const { data: personal } = await service
      .from("student_messages")
      .select("id, title, body, is_broadcast, created_at")
      .eq("is_broadcast", false)
      .ilike("roll_number", verifiedRoll)
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false })
      .limit(5);

    if (personal && personal.length > 0) {
      combined = [...combined, ...personal];
    }
  }

  const deduped = Array.from(new Map(combined.map((m) => [m.id, m])).values())
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);

  return NextResponse.json({ messages: deduped });
}