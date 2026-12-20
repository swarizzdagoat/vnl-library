import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  DEVICE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  generateOpaqueToken,
  rollNumberSchema,
  seatNumberSchema,
  sha256Hex,
} from "@/lib/security";

export async function POST(request: Request) {
  try {
    const clientIp = getClientIp(request);
    const userAgent = request.headers.get("user-agent") || null;

    const limit = checkRateLimit(`resume:${clientIp}`, 15, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${limit.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsedSeat = seatNumberSchema.safeParse(body?.seatNumber);
    const parsedRoll = rollNumberSchema.safeParse(body?.rollNumber);

    if (!parsedSeat.success || !parsedRoll.success) {
      return NextResponse.json(
        { error: "Enter a valid seat number and roll number." },
        { status: 400 }
      );
    }

    const seatNumber = parsedSeat.data;
    const rollUpper = parsedRoll.data.toUpperCase();

    const cookieStore = await cookies();
    const existingDeviceId = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
    const deviceId = existingDeviceId || generateOpaqueToken(24);
    const deviceFingerprintHash = sha256Hex(deviceId);
    const newDeviceCode = `DEV-${deviceFingerprintHash.slice(0, 6).toUpperCase()}`;

    const service = createServiceRoleClient();
    const { data: session, error } = await service
      .from("sessions")
      .select(
        "id, seat_number_snapshot, student_roll_snapshot, student_name_snapshot, status, device_fingerprint_hash, device_code"
      )
      .eq("seat_number_snapshot", seatNumber)
      .in("status", ["WORKING", "ON_BREAK"])
      .maybeSingle();

    if (error || !session) {
      return NextResponse.json(
        { error: "No active session found on this seat." },
        { status: 404 }
      );
    }

    if ((session.student_roll_snapshot || "").toUpperCase() !== rollUpper) {
      return NextResponse.json(
        { error: "Roll number does not match the current occupant of this seat." },
        { status: 403 }
      );
    }

    const originalHash = session.device_fingerprint_hash;
    const originalDeviceCode =
      session.device_code ||
      (originalHash ? `DEV-${originalHash.slice(0, 6).toUpperCase()}` : "Unknown");

    const isSameDevice =
      Boolean(originalHash) && originalHash === deviceFingerprintHash;

    // Rotate session token so the resumed tab becomes the active cookie
    const newRawToken = generateOpaqueToken(32);
    const newTokenHash = sha256Hex(newRawToken);

    const { error: updateErr } = await service
      .from("sessions")
      .update({
        recovery_token_hash: newTokenHash,
        device_fingerprint_hash: deviceFingerprintHash,
        device_code: newDeviceCode,
        client_ip: clientIp,
        user_agent: userAgent,
      })
      .eq("id", session.id);

    if (updateErr) {
      return NextResponse.json(
        { error: "Could not resume session. Please try again." },
        { status: 500 }
      );
    }

    await service.from("device_login_logs").insert({
      device_code: newDeviceCode,
      device_fingerprint_hash: deviceFingerprintHash,
      attempted_roll_number: rollUpper,
      active_roll_number: session.student_roll_snapshot,
      seat_number: session.seat_number_snapshot,
      event_type: isSameDevice ? "RELOGIN_OK" : "RELOGIN_OTHER_DEVICE",
      reason: isSameDevice
        ? `Device ${newDeviceCode} re-logged into its own active session on Seat ${seatNumber} (Roll ${rollUpper}).`
        : `New device ${newDeviceCode} re-logged into occupied Seat ${seatNumber} (Roll ${rollUpper}), previously opened on ${originalDeviceCode}.`,
      client_ip: clientIp,
      user_agent: userAgent,
    });

    const isProd = process.env.NODE_ENV === "production";
    const response = NextResponse.json({
      ok: true,
      sessionId: session.id,
      seatNumber: session.seat_number_snapshot,
      studentName: session.student_name_snapshot,
      rollNumber: session.student_roll_snapshot,
      sameDevice: isSameDevice,
      deviceCode: newDeviceCode,
    });

    response.cookies.set(SESSION_COOKIE_NAME, newRawToken, {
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
      { error: "Could not resume session." },
      { status: 500 }
    );
  }
}