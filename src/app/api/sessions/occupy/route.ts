import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  DEVICE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  generateOpaqueToken,
  generateRecoveryCode,
  rollNumberSchema,
  sha256Hex,
  uuidSchema,
} from "@/lib/security";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`occupy:${ip}`, 15, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many requests. Try again in ${limit.retryAfterSeconds}s.`,
        },
        { status: 429 },
      );
    }

    const body = await request.json();
    const parsedSeatId = uuidSchema.safeParse(body?.seatId);
    const parsedRoll = rollNumberSchema.safeParse(body?.rollNumber);

    if (!parsedSeatId.success) {
      return NextResponse.json(
        { error: "Invalid seat selected." },
        { status: 400 },
      );
    }
    if (!parsedRoll.success) {
      return NextResponse.json(
        {
          error: parsedRoll.error.issues[0]?.message || "Invalid roll number.",
        },
        { status: 400 },
      );
    }

    const normalizedRoll = parsedRoll.data.toUpperCase();
    const service = createServiceRoleClient();

    // Explicit Flaw 1 guard: reject if this roll number already has an active desk
    const { data: existingRollSession } = await service
      .from("sessions")
      .select("seat_number_snapshot")
      .ilike("student_roll_snapshot", normalizedRoll)
      .in("status", ["WORKING", "ON_BREAK"])
      .maybeSingle();

    if (existingRollSession) {
      return NextResponse.json(
        {
          error: `Roll number ${normalizedRoll} is already checked In at Seat ${existingRollSession.seat_number_snapshot}. Please exit that desk first.`,
          code: "ALREADY_ACTIVE_SESSION",
        },
        { status: 409 },
      );
    }

    const cookieStore = await cookies();
    const existingDeviceId = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
    const deviceId = existingDeviceId || generateOpaqueToken(24);
    const deviceFingerprintHash = sha256Hex(deviceId);

    const rawSessionToken = generateOpaqueToken(32);
    const recoveryTokenHash = sha256Hex(rawSessionToken);
    const recoveryCode = generateRecoveryCode();

    const { data, error } = await service.rpc("occupy_seat_atomic", {
      p_seat_id: parsedSeatId.data,
      p_roll_number: normalizedRoll,
      p_recovery_token_hash: recoveryTokenHash,
      p_recovery_code: recoveryCode,
      p_device_fingerprint_hash: deviceFingerprintHash,
    });

    if (error) {
      return NextResponse.json(
        { error: "Unable to check In right now. Please try again." },
        { status: 500 },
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
        { error: result.message || "Could not check In.", code: result.error },
        { status },
      );
    }

    const isProd = process.env.NODE_ENV === "production";
    const response = NextResponse.json({
      ok: true,
      sessionId: result.session_id,
      seatNumber: result.seat_number,
      studentName: result.student_name,
      rollNumber: result.roll_number,
      startedAt: result.started_at,
      serverNow: new Date().toISOString(),
    });

    response.cookies.set(SESSION_COOKIE_NAME, rawSessionToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    response.cookies.set(DEVICE_COOKIE_NAME, deviceId, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: "Invalid request or database unavailable." },
      { status: 500 },
    );
  }
}
