import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { formatTimeIST } from "@/lib/time";

export const dynamic = "force-dynamic";

interface OverdueRow {
  notification_id: string;
  session_id: string;
  seat_number: string;
  student_name: string;
  started_at: string;
  overdue_at: string;
}

async function sendOverdueEmail(rows: OverdueRow[]) {
  const apiKey = process.env.RESEND_API_KEY;
  const toEmail = process.env.ADMIN_ALERT_EMAIL;
  if (!apiKey || !toEmail || rows.length === 0) return [];

  const sentIds: string[] = [];
  const libraryName =
    process.env.NEXT_PUBLIC_LIBRARY_NAME || "Hostel Central Library";

  const listHtml = rows
    .map(
      (r) =>
        `<li><strong>Seat ${r.seat_number}</strong> — ${r.student_name} (Break started ${formatTimeIST(r.started_at)} IST, exceeded 45m at ${formatTimeIST(r.overdue_at)} IST)</li>`
    )
    .join("");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Library Alerts <onboarding@resend.dev>",
      to: [toEmail],
      subject: `[${libraryName}] Overdue Break Alert (${rows.length})`,
      html: `<p>The following student(s) exceeded the 45-minute break limit:</p><ul>${listHtml}</ul><p>Please check the Admin Dashboard.</p>`,
    }),
  });

  if (res.ok) {
    sentIds.push(...rows.map((r) => r.notification_id));
  }
  return sentIds;
}

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const expected = process.env.CRON_SECRET;

  if (expected && authHeader !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const service = createServiceRoleClient();
    const { data, error } = await service.rpc("detect_overdue_breaks");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const newlyOverdue = (data ?? []) as OverdueRow[];
    const emailedIds = await sendOverdueEmail(newlyOverdue);

    if (emailedIds.length > 0) {
      await service
        .from("notifications")
        .update({ email_sent: true })
        .in("id", emailedIds);
    }

    return NextResponse.json({
      ok: true,
      newlyOverdueCount: newlyOverdue.length,
      emailedCount: emailedIds.length,
      checkedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { error: "Cron execution failed." },
      { status: 500 }
    );
  }
}
