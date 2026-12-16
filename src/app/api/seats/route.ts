import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const service = createServiceRoleClient();
    const { data, error } = await service
      .from("seats")
      .select(
        "id, seat_number, display_order, status, current_occupant_name, current_occupant_roll, current_session_started_at, current_break_started_at"
      )
      .order("display_order", { ascending: true })
      .order("seat_number", { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: "Failed to load seats." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      seats: data ?? [],
      serverNow: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { error: "Database temporarily unavailable." },
      { status: 503 }
    );
  }
}
