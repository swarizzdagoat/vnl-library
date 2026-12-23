import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const DURATION_MS: Record<string, number> = {
  "1h": 60 * 60 * 1000,
  "6h": 6 * 60 * 60 * 1000,
  "1d": 24 * 60 * 60 * 1000,
  "3d": 3 * 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

export async function GET() {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("student_bans")
    .select("id, roll_number, student_name, reason, banned_until, banned_by, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Failed to load bans." }, { status: 500 });
  }

  const nowMs = Date.now();
  const bans = (data ?? []).map((b) => ({
    ...b,
    isActive: !b.banned_until || new Date(b.banned_until).getTime() > nowMs,
  }));

  return NextResponse.json({ ok: true, bans });
}

export async function POST(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const rollNumber = String(body?.rollNumber || "").trim().toUpperCase();
    const duration = String(body?.duration || "1d");
    const customUntil = body?.customUntil ? String(body.customUntil) : null;
    const reason =
      String(body?.reason || "").trim() ||
      "Temporarily suspended by administrator.";

    if (!rollNumber) {
      return NextResponse.json(
        { error: "Please enter a valid roll number." },
        { status: 400 }
      );
    }

    let bannedUntil: string | null = null;
    if (duration === "permanent") {
      bannedUntil = null;
    } else if (duration === "custom") {
      if (!customUntil) {
        return NextResponse.json(
          { error: "Please select a ban end date and time." },
          { status: 400 }
        );
      }
      const dt = new Date(customUntil);
      if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
        return NextResponse.json(
          { error: "Ban end date must be in the future." },
          { status: 400 }
        );
      }
      bannedUntil = dt.toISOString();
    } else if (DURATION_MS[duration]) {
      bannedUntil = new Date(Date.now() + DURATION_MS[duration]).toISOString();
    } else {
      return NextResponse.json(
        { error: "Invalid ban duration." },
        { status: 400 }
      );
    }

    const service = createServiceRoleClient();
    const { data: student } = await service
      .from("students")
      .select("full_name")
      .ilike("roll_number", rollNumber)
      .maybeSingle();

    const { data, error } = await service
      .from("student_bans")
      .upsert(
        {
          roll_number: rollNumber,
          student_name: student?.full_name ?? null,
          reason,
          banned_until: bannedUntil,
          banned_by: auth.admin.email || auth.admin.full_name || "Admin",
          created_at: new Date().toISOString(),
        },
        { onConflict: "roll_number" }
      )
      .select("id, roll_number, student_name, reason, banned_until, banned_by, created_at")
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Could not save ban." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, ban: { ...data, isActive: true } });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const roll = searchParams.get("roll")?.trim().toUpperCase();

    if (!id && !roll) {
      return NextResponse.json(
        { error: "Ban ID or roll number is required." },
        { status: 400 }
      );
    }

    const service = createServiceRoleClient();
    const query = id
      ? service.from("student_bans").delete().eq("id", id)
      : service.from("student_bans").delete().eq("roll_number", roll!);

    const { error } = await query;
    if (error) {
      return NextResponse.json(
        { error: "Could not remove ban." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}