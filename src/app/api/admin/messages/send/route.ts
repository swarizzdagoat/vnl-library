import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { sendWebPush } from "@/lib/web-push";

export async function POST(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const title = String(body?.title || "").trim();
    const messageBody = String(body?.body || "").trim();
    const isBroadcast = Boolean(body?.isBroadcast);
    const rollNumber = isBroadcast ? null : String(body?.rollNumber || "").trim().toUpperCase();
    const sessionId = isBroadcast ? null : body?.sessionId ? String(body.sessionId) : null;
    const seatNumber = isBroadcast ? null : body?.seatNumber ? String(body.seatNumber) : null;

    if (title.length < 2 || messageBody.length < 2) {
      return NextResponse.json({ error: "Please enter both a title and message." }, { status: 400 });
    }
    if (!isBroadcast && !rollNumber) {
      return NextResponse.json({ error: "Select a student or choose Broadcast." }, { status: 400 });
    }

    const service = createServiceRoleClient();
    const { data: inserted, error } = await service
      .from("student_messages")
      .insert({
        roll_number: rollNumber,
        session_id: sessionId,
        seat_number_snapshot: seatNumber,
        title,
        body: messageBody,
        sent_by_admin_id: auth.admin.id,
        sent_by_email: auth.admin.email,
        is_broadcast: isBroadcast,
      })
      .select("id")
      .single();

    if (error) {
      console.error("student_messages insert error:", error); return NextResponse.json({ error: `Failed to save notice: ${error.message}` }, { status: 500 });
    }

    const pushResult = await sendWebPush(service, rollNumber, {
      title,
      body: messageBody,
      url: seatNumber ? `/seat/${encodeURIComponent(seatNumber)}` : "/",
    });

    await service.from("admin_actions").insert({
      admin_user_id: auth.admin.id,
      admin_email_snapshot: auth.admin.email,
      action_type: "SEND_MESSAGE",
      session_id: sessionId,
      seat_number_snapshot: seatNumber,
      reason: isBroadcast
        ? `Broadcast notice: "${title}"`
        : `Sent notice to ${rollNumber}: "${title}"`,
      metadata: {
        is_broadcast: isBroadcast,
        roll_number: rollNumber,
        push_sent: pushResult.sent,
      },
    });

    return NextResponse.json({
      ok: true,
      messageId: inserted.id,
      pushSent: pushResult.sent,
      pushFailed: pushResult.failed, pushError: pushResult.error ?? null,
    });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}