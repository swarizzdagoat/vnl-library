import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const service = createServiceRoleClient();
    const { data, error } = await service
      .from("seats")
      .select(
        "id, seat_number, display_order, status, current_session_started_at, current_break_started_at"
      )
      .order("display_order", { ascending: true })
      .order("seat_number", { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: "Failed to load seats." },
        { status: 500 }
      );
    }

    const sanitizedSeats = (data ?? []).map((seat) => ({
      ...seat,
      current_occupant_name: null,
      current_occupant_roll: null,
    }));

    return NextResponse.json({
      seats: sanitizedSeats,
      serverNow: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { error: "Database temporarily unavailable." },
      { status: 503 }
    );
  }
}