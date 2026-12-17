import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  SESSION_COOKIE_NAME,
  generateOpaqueToken,
  rollNumberSchema,
  sha256Hex,
} from "@/lib/security";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`resume:${ip}`, 15, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many attempts. Try again in ${limit.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const seatNumber = String(body?.seatNumber || "").trim();
    const parsedRoll = rollNumberSchema.safeParse(body?.rollNumber);
    if (!seatNumber || !parsedRoll.success) {
      return NextResponse.json(
        { error: "Please enter a valid roll number." },
        { status: 400 }
      );
    }

    const cleanRoll = parsedRoll.data.toUpperCase();
    const service = createServiceRoleClient();

    const { data: session } = await service
      .from("sessions")
      .select("id, seat_number_snapshot, student_roll_snapshot, status")
      .ilike("seat_number_snapshot", seatNumber)
      .in("status", ["WORKING", "ON_BREAK"])
      .maybeSingle();

    if (!session) {
      return NextResponse.json(
        { error: `Seat ${seatNumber} does not have an active session.` },
        { status: 404 }
      );
    }

    if ((session.student_roll_snapshot || "").toUpperCase() !== cleanRoll) {
      return NextResponse.json(
        { error: `Roll number ${cleanRoll} is not registered at Seat ${seatNumber}.` },
        { status: 403 }
      );
    }

    const newRawToken = generateOpaqueToken(32);
    const newHash = sha256Hex(newRawToken);

    const { error: updErr } = await service
      .from("sessions")
      .update({ recovery_token_hash: newHash })
      .eq("id", session.id);

    if (updErr) {
      return NextResponse.json(
        { error: "Could not restore your session. Please try again." },
        { status: 500 }
      );
    }

    const isProd = process.env.NODE_ENV === "production";
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE_NAME, newRawToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Unable to resume session right now." },
      { status: 500 }
    );
  }
}