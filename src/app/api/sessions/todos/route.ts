import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { SESSION_COOKIE_NAME, sha256Hex, uuidSchema } from "@/lib/security";
import { getISTDateString } from "@/lib/time";

export const dynamic = "force-dynamic";

async function getVerifiedSessionRoll() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const service = createServiceRoleClient();
  const { data: session } = await service
    .from("sessions")
    .select("id, student_roll_snapshot")
    .eq("recovery_token_hash", sha256Hex(rawToken))
    .in("status", ["WORKING", "ON_BREAK"])
    .maybeSingle();

  if (!session?.student_roll_snapshot) return null;
  return {
    service,
    rollNumber: session.student_roll_snapshot.toUpperCase(),
    istDate: getISTDateString(new Date()),
  };
}

export async function GET() {
  const ctx = await getVerifiedSessionRoll();
  if (!ctx) {
    return NextResponse.json({ error: "Active session required." }, { status: 401 });
  }

  const { data, error } = await ctx.service
    .from("student_todos")
    .select("id, title, is_done, created_at")
    .eq("roll_number", ctx.rollNumber)
    .eq("ist_date", ctx.istDate)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: "Could not load to-do list." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, istDate: ctx.istDate, todos: data ?? [] });
}

export async function POST(request: Request) {
  const ctx = await getVerifiedSessionRoll();
  if (!ctx) {
    return NextResponse.json({ error: "Active session required." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const title = String(body?.title || "").replace(/\s+/g, " ").trim();
    if (title.length < 1 || title.length > 120) {
      return NextResponse.json(
        { error: "Task must be between 1 and 120 characters." },
        { status: 400 }
      );
    }

    const { data, error } = await ctx.service
      .from("student_todos")
      .insert({
        roll_number: ctx.rollNumber,
        ist_date: ctx.istDate,
        title,
        is_done: false,
      })
      .select("id, title, is_done, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: "Could not save task." }, { status: 500 });
    }

    return NextResponse.json({ ok: true, todo: data });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const ctx = await getVerifiedSessionRoll();
  if (!ctx) {
    return NextResponse.json({ error: "Active session required." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsedId = uuidSchema.safeParse(body?.id);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid task ID." }, { status: 400 });
    }
    const isDone = Boolean(body?.isDone);

    const { data, error } = await ctx.service
      .from("student_todos")
      .update({ is_done: isDone })
      .eq("id", parsedId.data)
      .eq("roll_number", ctx.rollNumber)
      .select("id, title, is_done, created_at")
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ error: "Task not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, todo: data });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const ctx = await getVerifiedSessionRoll();
  if (!ctx) {
    return NextResponse.json({ error: "Active session required." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const parsedId = uuidSchema.safeParse(searchParams.get("id"));
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid task ID." }, { status: 400 });
  }

  await ctx.service
    .from("student_todos")
    .delete()
    .eq("id", parsedId.data)
    .eq("roll_number", ctx.rollNumber);

  return NextResponse.json({ ok: true });
}