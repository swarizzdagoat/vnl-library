import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import {
  generateOpaqueToken,
  generateRecoveryCode,
  rollNumberSchema,
  sha256Hex,
  uuidSchema,
} from "@/lib/security";

export async function POST(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsedSeatId = uuidSchema.safeParse(body?.seatId);
    const parsedRoll = rollNumberSchema.safeParse(body?.rollNumber);

    if (!parsedSeatId.success) {
      return NextResponse.json({ error: "Please select a valid empty seat." }, { status: 400 });
    }
    if (!parsedRoll.success) {
      return NextResponse.json(
        { error: parsedRoll.error.issues[0]?.message || "Invalid roll number." },
        { status: 400 }
      );
    }

    const rollUpper = parsedRoll.data.toUpperCase();
    const rawSessionToken = generateOpaqueToken(32);
    const recoveryTokenHash = sha256Hex(rawSessionToken);
    const recoveryCode = generateRecoveryCode();

    const service = createServiceRoleClient();
    const { data, error } = await service.rpc("occupy_seat_atomic", {
      p_seat_id: parsedSeatId.data,
      p_roll_number: rollUpper,
      p_recovery_token_hash: recoveryTokenHash,
      p_recovery_code: recoveryCode,
      p_device_fingerprint_hash: null,
    });

    if (error) {
      return NextResponse.json(
        { error: "Unable to assign seat right now. Please try again." },
        { status: 500 }
      );
    }

    const result = data as {
      ok: boolean;
      error?: string;
      message?: string;
      session_id?: string;
      seat_number?: string;
      student_name?: string;
      roll_number?: string;
      started_at?: string;
    };

    if (!result.ok) {
      const status =
        result.error === "SEAT_OCCUPIED" ||
        result.error === "CONFLICT" ||
        result.error === "ALREADY_ACTIVE_SESSION"
          ? 409
          : result.error === "ROLL_NOT_FOUND"
            ? 404
            : 400;
      return NextResponse.json(
        { error: result.message || "Could not assign seat.", code: result.error },
        { status }
      );
    }

    await service.from("admin_actions").insert({
      admin_user_id: auth.admin.id,
      admin_email_snapshot: auth.admin.email,
      action_type: "ASSIGN_SEAT",
      seat_id: parsedSeatId.data,
      seat_number_snapshot: result.seat_number ?? null,
      session_id: result.session_id ?? null,
      reason: `Admin assigned ${result.student_name} (${result.roll_number}) to Seat ${result.seat_number}`,
      metadata: {
        student_name: result.student_name,
        roll_number: result.roll_number,
      },
    });

    return NextResponse.json({
      ok: true,
      sessionId: result.session_id,
      seatNumber: result.seat_number,
      studentName: result.student_name,
      rollNumber: result.roll_number,
      startedAt: result.started_at,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid request or database unavailable." },
      { status: 500 }
    );
  }
}