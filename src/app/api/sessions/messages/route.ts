import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const roll = (searchParams.get("roll") || "").trim().toUpperCase();

  const service = createServiceRoleClient();
  const sinceIso = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();

  let query = service
    .from("student_messages")
    .select("id, title, body, is_broadcast, created_at")
    .gte("created_at", sinceIso)
    .order("created_at", { ascending: false })
    .limit(5);

  if (roll) {
    query = query.or(`is_broadcast.eq.true,roll_number.ilike.${roll}`);
  } else {
    query = query.eq("is_broadcast", true);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ messages: [] });
  }
  return NextResponse.json({ messages: data ?? [] });
}