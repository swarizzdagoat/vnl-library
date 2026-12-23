import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getActiveBan } from "@/lib/student-bans";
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

function isAllowedLibraryIp(clientIp: string): boolean {
  const raw = (process.env.ALLOWED_LIBRARY_IPS || "").trim();
  if (!raw) return true; // Lock stays off until ALLOWED_LIBRARY_IPS is set in Vercel
  const allowed = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.length === 0) return true;
  return allowed.includes(clientIp.trim());
}

async function isAllowedLibraryIpLive(
  service: ReturnType<typeof createServiceRoleClient>,
  clientIp: string
): Promise<boolean> {
  const { data } = await service
    .from("app_settings")
    .select("enabled, value")
    .eq("key", "wifi_lock")
    .maybeSingle();

  let enabled = false;
  let raw = "";

  if (data) {
    enabled = Boolean(data.enabled);
    raw = (data.value || "").trim();
  } else {
    raw = (process.env.ALLOWED_LIBRARY_IPS || "").trim();
    enabled = Boolean(raw);
  }

  if (!enabled || !raw) return true;
  const allowed = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.length === 0) return true;

  const ip = clientIp.trim();
  return allowed.some((entry) => (entry.endsWith(".") ? ip.startsWith(entry) : ip === entry));
}

export async function POST(request: Request) {
  try {
    const clientIp = getClientIp(request);
    const userAgent = request.headers.get("user-agent") || null;

    const limit = checkRateLimit(`occupy:${clientIp}`, 15, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${limit.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsedSeatId = uuidSchema.safeParse(body?.seatId);
    const parsedRoll = rollNumberSchema.safeParse(body?.rollNumber);

    if (!parsedSeatId.success) {
      return NextResponse.json({ error: "Invalid seat selected." }, { status: 400 });
    }
    if (!parsedRoll.success) {
      return NextResponse.json(
        { error: parsedRoll.error.issues[0]?.message || "Invalid roll number." },
        { status: 400 }
      );
    }

    const attemptedRoll = parsedRoll.data.toUpperCase();
    const cookieStore = await cookies();
    const existingDeviceId = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
    const deviceId = existingDeviceId || generateOpaqueToken(24);
    const deviceFingerprintHash = sha256Hex(deviceId);
    const deviceCode = `DEV-${deviceFingerprintHash.slice(0, 6).toUpperCase()}`;

    const service = createServiceRoleClient();

    // 0. Enforce active admin ban
    const banStatus = await getActiveBan(service, attemptedRoll);
    if (banStatus.banned) {
      return NextResponse.json(
        { error: banStatus.message, code: "STUDENT_BANNED" },
        { status: 403 }
      );
    }

    // Look up seat label for clearer logs
    const { data: seatInfo } = await service
      .from("seats")
      .select("seat_number")
      .eq("id", parsedSeatId.data)
      .maybeSingle();
    const seatLabel = seatInfo?.seat_number || null;

    // 1. Optional Library Wi-Fi IP enforcement
    if (!(await isAllowedLibraryIpLive(service, clientIp))) {
      await service.from("device_login_logs").insert({
        device_code: deviceCode,
        device_fingerprint_hash: deviceFingerprintHash,
        attempted_roll_number: attemptedRoll,
        seat_number: seatLabel,
        event_type: "BLOCKED_NON_LIBRARY_WIFI",
        reason: `Blocked check-in from IP ${clientIp} (not on Library Wi-Fi).`,
        client_ip: clientIp,
        user_agent: userAgent,
      });

      const res = NextResponse.json(
        {
          error: "Please connect to the Library Wi-Fi to check in.",
          code: "NON_LIBRARY_WIFI",
        },
        { status: 403 }
      );
      res.cookies.set(DEVICE_COOKIE_NAME, deviceId, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
      return res;
    }

    // 2. Explicit 1-device = 1-active-login check (logs attempts under another roll no.)
    const { data: existingDeviceSession } = await service
      .from("sessions")
      .select("id, seat_number_snapshot, student_roll_snapshot")
      .eq("device_fingerprint_hash", deviceFingerprintHash)
      .in("status", ["WORKING", "ON_BREAK"])
      .maybeSingle();

    if (existingDeviceSession) {
      await service.from("device_login_logs").insert({
        device_code: deviceCode,
        device_fingerprint_hash: deviceFingerprintHash,
        attempted_roll_number: attemptedRoll,
        active_roll_number: existingDeviceSession.student_roll_snapshot,
        seat_number: seatLabel,
        event_type: "BLOCKED_DEVICE_ALREADY_ACTIVE",
        reason:
          existingDeviceSession.student_roll_snapshot.toUpperCase() !== attemptedRoll
            ? `Device ${deviceCode} tried to log in as ${attemptedRoll} while active as ${existingDeviceSession.student_roll_snapshot} (Seat ${existingDeviceSession.seat_number_snapshot}).`
            : `Device ${deviceCode} already has an active session on Seat ${existingDeviceSession.seat_number_snapshot}.`,
        client_ip: clientIp,
        user_agent: userAgent,
      });

      return NextResponse.json(
        {
          error: `This device (${deviceCode}) already has an active session for Roll ${existingDeviceSession.student_roll_snapshot} on Seat ${existingDeviceSession.seat_number_snapshot}.`,
          code: "DEVICE_ALREADY_ACTIVE",
        },
        { status: 409 }
      );
    }

    // 3. Explicit 1-roll = 1-desk check (logs conflict cleanly)
    const { data: existingRollSession } = await service
      .from("sessions")
      .select("id, seat_number_snapshot, student_roll_snapshot")
      .ilike("student_roll_snapshot", attemptedRoll)
      .in("status", ["WORKING", "ON_BREAK"])
      .maybeSingle();

    if (existingRollSession) {
      await service.from("device_login_logs").insert({
        device_code: deviceCode,
        device_fingerprint_hash: deviceFingerprintHash,
        attempted_roll_number: attemptedRoll,
        active_roll_number: existingRollSession.student_roll_snapshot,
        seat_number: seatLabel,
        event_type: "BLOCKED_ROLL_ALREADY_ACTIVE",
        reason: `Device ${deviceCode} tried to check in ${attemptedRoll} at Seat ${seatLabel || "?"}, already active at Seat ${existingRollSession.seat_number_snapshot}.`,
        client_ip: clientIp,
        user_agent: userAgent,
      });

      return NextResponse.json(
        {
          error: `Roll number ${attemptedRoll} is already checked in on Seat ${existingRollSession.seat_number_snapshot}.`,
          code: "ALREADY_ACTIVE_SESSION",
        },
        { status: 409 }
      );
    }

    const rawSessionToken = generateOpaqueToken(32);
    const recoveryTokenHash = sha256Hex(rawSessionToken);
    const recoveryCode = generateRecoveryCode();

    const { data, error } = await service.rpc("occupy_seat_atomic", {
      p_seat_id: parsedSeatId.data,
      p_roll_number: attemptedRoll,
      p_recovery_token_hash: recoveryTokenHash,
      p_recovery_code: recoveryCode,
      p_device_fingerprint_hash: deviceFingerprintHash,
    });

    if (error) {
      return NextResponse.json(
        { error: "Unable to occupy seat right now. Please try again." },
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
        { error: result.message || "Could not occupy seat.", code: result.error },
        { status }
      );
    }

    // Store device_code, client_ip, and user_agent on the new session
    if (result.session_id) {
      await service
        .from("sessions")
        .update({
          device_code: deviceCode,
          client_ip: clientIp,
          user_agent: userAgent,
        })
        .eq("id", result.session_id);
    }

    await service.from("device_login_logs").insert({
      device_code: deviceCode,
      device_fingerprint_hash: deviceFingerprintHash,
      attempted_roll_number: result.roll_number || attemptedRoll,
      seat_number: result.seat_number || seatLabel,
      event_type: "LOGIN_OK",
      reason: `Checked in ${result.student_name || attemptedRoll} at Seat ${result.seat_number || seatLabel || "?"}.`,
      client_ip: clientIp,
      user_agent: userAgent,
    });

    const isProd = process.env.NODE_ENV === "production";
    const response = NextResponse.json({
      ok: true,
      sessionId: result.session_id,
      seatNumber: result.seat_number,
      studentName: result.student_name,
      rollNumber: result.roll_number,
      deviceCode,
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
      { status: 500 }
    );
  }
}