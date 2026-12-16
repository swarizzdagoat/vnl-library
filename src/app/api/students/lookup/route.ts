import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { rollNumberSchema } from "@/lib/security";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`lookup:${ip}`, 30, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many attempts. Try again in ${limit.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsedRoll = rollNumberSchema.safeParse(body?.rollNumber);
    if (!parsedRoll.success) {
      return NextResponse.json(
        { error: parsedRoll.error.issues[0]?.message || "Invalid roll number." },
        { status: 400 }
      );
    }

    const cleanRoll = parsedRoll.data.toUpperCase();
    const service = createServiceRoleClient();
    const { data: student, error } = await service
      .from("students")
      .select("id, roll_number, full_name")
      .ilike("roll_number", cleanRoll)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: "Unable to verify roll number." },
        { status: 500 }
      );
    }

    if (!student) {
      return NextResponse.json(
        { error: `Roll number "${cleanRoll}" not found in the student roster.` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      rollNumber: student.roll_number,
      fullName: student.full_name,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400 }
    );
  }
}
