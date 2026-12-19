import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { rollNumberSchema, studentNameSchema, uuidSchema } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();

  const service = createServiceRoleClient();
  let query = service
    .from("students")
    .select("id, roll_number, full_name, room_number, education, phone, is_active")
    .order("roll_number", { ascending: true })
    .limit(50);

  if (q) {
    const safe = q.replace(/[%_,()]/g, "");
    if (safe) {
      query = query.or(`roll_number.ilike.%${safe}%,full_name.ilike.%${safe}%`);
    }
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: "Failed to load students." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, students: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsedRoll = rollNumberSchema.safeParse(body?.rollNumber);
    const parsedName = studentNameSchema.safeParse(body?.fullName);

    if (!parsedRoll.success) {
      return NextResponse.json(
        { error: parsedRoll.error.issues[0]?.message || "Invalid roll number." },
        { status: 400 }
      );
    }
    if (!parsedName.success) {
      return NextResponse.json(
        { error: parsedName.error.issues[0]?.message || "Invalid full name." },
        { status: 400 }
      );
    }

    const rollNumber = parsedRoll.data.toUpperCase();
    const fullName = parsedName.data.replace(/\s+/g, " ").trim();
    const roomNumber = body?.roomNumber ? String(body.roomNumber).trim().slice(0, 40) : null;
    const education = body?.education ? String(body.education).trim().slice(0, 120) : null;
    const phone = body?.phone ? String(body.phone).trim().slice(0, 30) : null;

    const service = createServiceRoleClient();
    const { data, error } = await service
      .from("students")
      .upsert(
        {
          roll_number: rollNumber,
          full_name: fullName,
          normalized_name: fullName.toLowerCase(),
          room_number: roomNumber || null,
          education: education || null,
          phone: phone || null,
          is_active: true,
        },
        { onConflict: "roll_number" }
      )
      .select("id, roll_number, full_name, room_number, education, phone, is_active")
      .single();

    if (error) {
      return NextResponse.json(
        { error: `Could not save student: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, student: data });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const parsedId = uuidSchema.safeParse(searchParams.get("id"));
  const purgeSessions = searchParams.get("purgeSessions") === "true";

  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid student ID." }, { status: 400 });
  }

  const studentId = parsedId.data;
  const service = createServiceRoleClient();

  // Never delete a student who is currently checked in
  const { data: activeSession } = await service
    .from("sessions")
    .select("id, seat_number_snapshot")
    .eq("student_id", studentId)
    .in("status", ["WORKING", "ON_BREAK"])
    .maybeSingle();

  if (activeSession) {
    return NextResponse.json(
      {
        error: `Student is currently checked in at Seat ${activeSession.seat_number_snapshot}. Exit their session first.`,
      },
      { status: 409 }
    );
  }

  if (purgeSessions) {
    const { error: delSessErr } = await service
      .from("sessions")
      .delete()
      .eq("student_id", studentId);

    if (delSessErr) {
      return NextResponse.json(
        { error: `Failed to delete past sessions: ${delSessErr.message}` },
        { status: 500 }
      );
    }
  }

  const { error: delErr } = await service
    .from("students")
    .delete()
    .eq("id", studentId);

  if (!delErr) {
    return NextResponse.json({
      ok: true,
      mode: "deleted",
      message: purgeSessions
        ? "Student and all past session logs permanently removed."
        : "Student removed from roster.",
    });
  }

  // If historical sessions exist and purgeSessions wasn't selected, deactivate cleanly
  if (delErr.code === "23503") {
    const { error: deactErr } = await service
      .from("students")
      .update({ is_active: false })
      .eq("id", studentId);

    if (deactErr) {
      return NextResponse.json({ error: "Could not deactivate student." }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      mode: "deactivated",
      message:
        "Student has past session history, so they were deactivated instead. Check 'Also delete past session logs' to wipe completely.",
    });
  }

  return NextResponse.json(
    { error: `Could not remove student: ${delErr.message}` },
    { status: 500 }
  );
}