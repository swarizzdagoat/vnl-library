import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { buildDailyReportData } from "@/lib/reports/daily-report-query";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date");
  const month = searchParams.get("month"); // YYYY-MM

  if (date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        { error: "Invalid date format. Expected YYYY-MM-DD." },
        { status: 400 }
      );
    }
    try {
      const report = await buildDailyReportData(date);
      return NextResponse.json(report);
    } catch {
      return NextResponse.json(
        { error: "Failed to generate daily report." },
        { status: 500 }
      );
    }
  }

  if (month) {
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json(
        { error: "Invalid month format. Expected YYYY-MM." },
        { status: 400 }
      );
    }

    const [yearStr, monthStr] = month.split("-");
    const year = Number(yearStr);
    const mon = Number(monthStr);
    const lastDay = new Date(year, mon, 0).getDate();
    const startDate = `${month}-01`;
    const endDate = `${month}-${String(lastDay).padStart(2, "0")}`;

    const service = createServiceRoleClient();
    const { data, error } = await service
      .from("sessions")
      .select("ist_start_date, has_overdue_break, status")
      .gte("ist_start_date", startDate)
      .lte("ist_start_date", endDate);

    if (error) {
      return NextResponse.json(
        { error: "Failed to load monthly calendar stats." },
        { status: 500 }
      );
    }

    const days: Record<
      string,
      { totalSessions: number; overdueCount: number; activeCount: number }
    > = {};

    for (const row of data ?? []) {
      const d = row.ist_start_date as string;
      if (!days[d]) {
        days[d] = { totalSessions: 0, overdueCount: 0, activeCount: 0 };
      }
      days[d].totalSessions += 1;
      if (row.has_overdue_break) days[d].overdueCount += 1;
      if (row.status === "WORKING" || row.status === "ON_BREAK") {
        days[d].activeCount += 1;
      }
    }

    return NextResponse.json({ month, days });
  }

  return NextResponse.json(
    { error: "Provide either ?date=YYYY-MM-DD or ?month=YYYY-MM." },
    { status: 400 }
  );
}
