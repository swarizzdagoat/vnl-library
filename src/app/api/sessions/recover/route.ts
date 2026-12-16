import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  SESSION_COOKIE_NAME,
  generateOpaqueToken,
  seatNumberSchema,
  sha256Hex,
} from "@/lib/security";

/**
 * Allows a student who cleared cookies or switched devices to recover their
 * active session using BOTH their seat number and their 6-character recovery code.
 * Rotates the recovery_token_hash so old cookies cannot be reused after recovery.
 */
export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`recover:${ip}`, 5, 15 * 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many recovery attempts. Please wait ${limit.retryAfterSeconds}s or contact the librarian.`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsedSeat = seatNumberSchema.safeParse(body?.seatNumber);
    const code =
      typeof body?.recoveryCode === "string"
        ? body.recoveryCode.trim().toUpperCase()
        : "";

    if (!parsedSeat.success || !/^[A-Z0-9]{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Enter a valid seat number and 6-character recovery code." },
        { status: 400 }
      );
    }

    const service = createServiceRoleClient();
    const { data: session, error } = await service
      .from("sessions")
      .select("id, seat_number_snapshot, recovery_code, status")
      .eq("seat_number_snapshot", parsedSeat.data)
      .in("status", ["WORKING", "ON_BREAK"])
      .maybeSingle();

    if (error || !session || session.recovery_code !== code) {
      return NextResponse.json(
        { error: "No matching active session found for that seat and recovery code." },
        { status: 404 }
      );
    }

    // Rotate token so previous session cookie is invalidated
    const newRawToken = generateOpaqueToken(32);
    const newHash = sha256Hex(newRawToken);

    const { error: updateErr } = await service
      .from("sessions")
      .update({ recovery_token_hash: newHash })
      .eq("id", session.id);

    if (updateErr) {
      return NextResponse.json(
        { error: "Failed to recover session." },
        { status: 500 }
      );
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE_NAME, newRawToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: "Recovery failed. Please try again." },
      { status: 500 }
    );
  }
}
