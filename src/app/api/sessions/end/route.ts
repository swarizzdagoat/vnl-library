import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { SESSION_COOKIE_NAME, sha256Hex, uuidSchema } from "@/lib/security";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`session-end:${ip}`, 15, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a moment." },
        { status: 429 }
      );
    }

    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawToken) {
      return NextResponse.json(
        { error: "No active session cookie found." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsedSessionId = uuidSchema.safeParse(body?.sessionId);
    if (!parsedSessionId.success) {
      return NextResponse.json({ error: "Invalid session ID." }, { status: 400 });
    }

    const service = createServiceRoleClient();
    const { data, error } = await service.rpc("end_session_atomic", {
      p_session_id: parsedSessionId.data,
      p_recovery_token_hash: sha256Hex(rawToken),
      p_ended_by: "STUDENT",
    });

    if (error) {
      return NextResponse.json(
        { error: "Could not end session." },
        { status: 500 }
      );
    }

    const result = data as { ok: boolean; error?: string; message?: string };
    if (!result.ok) {
      return NextResponse.json(
        { error: result.message || "Failed to end session." },
        { status: result.error === "UNAUTHORIZED" ? 403 : 400 }
      );
    }

    const response = NextResponse.json({
      ...result,
      serverNow: new Date().toISOString(),
    });

    // Clear active session cookie so student can start a fresh session later
    response.cookies.delete(SESSION_COOKIE_NAME);
    const endedRoll = (result as { roll_number?: string }).roll_number;
    if (endedRoll) {
      response.cookies.set("last_exit_roll", endedRoll.toUpperCase(), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 15,
      });
    }
    return response;
  } catch {
    return NextResponse.json(
      { error: "Unable to end session." },
      { status: 500 }
    );
  }
}
