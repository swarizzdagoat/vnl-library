import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { seatNumberSchema, uuidSchema } from "@/lib/security";

export async function POST(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json();
  const parsedSeat = seatNumberSchema.safeParse(body?.seatNumber);
  if (!parsedSeat.success) {
    return NextResponse.json(
      { error: parsedSeat.error.issues[0]?.message || "Invalid seat number." },
      { status: 400 }
    );
  }

  const service = createServiceRoleClient();
  const { data: maxOrderRow } = await service
    .from("seats")
    .select("display_order")
    .order("display_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextOrder = (maxOrderRow?.display_order ?? 0) + 1;

  const { data: created, error } = await service
    .from("seats")
    .insert({
      seat_number: parsedSeat.data,
      display_order: nextOrder,
    })
    .select("*")
    .single();

  if (error) {
    const isDuplicate = error.code === "23505";
    return NextResponse.json(
      {
        error: isDuplicate
          ? `Seat ${parsedSeat.data} already exists.`
          : "Failed to add seat.",
      },
      { status: isDuplicate ? 409 : 500 }
    );
  }

  await service.from("admin_actions").insert({
    admin_user_id: auth.admin.id,
    admin_email_snapshot: auth.admin.email,
    action_type: "ADD_SEAT",
    seat_id: created.id,
    seat_number_snapshot: created.seat_number,
    reason: `Added new seat ${created.seat_number}`,
  });

  return NextResponse.json({ ok: true, seat: created });
}

export async function PATCH(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json();
  const parsedId = uuidSchema.safeParse(body?.seatId);
  const parsedSeat = seatNumberSchema.safeParse(body?.seatNumber);

  if (!parsedId.success || !parsedSeat.success) {
    return NextResponse.json(
      { error: "Valid seat ID and seat number are required." },
      { status: 400 }
    );
  }

  const service = createServiceRoleClient();
  const { data: existing } = await service
    .from("seats")
    .select("*")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Seat not found." }, { status: 404 });
  }

  const { data: updated, error } = await service
    .from("seats")
    .update({ seat_number: parsedSeat.data })
    .eq("id", parsedId.data)
    .select("*")
    .single();

  if (error) {
    const isDuplicate = error.code === "23505";
    return NextResponse.json(
      {
        error: isDuplicate
          ? `Seat ${parsedSeat.data} already exists.`
          : "Failed to update seat.",
      },
      { status: isDuplicate ? 409 : 500 }
    );
  }

  // Keep active session snapshot in sync if currently occupied
  if (existing.current_session_id) {
    await service
      .from("sessions")
      .update({ seat_number_snapshot: parsedSeat.data })
      .eq("id", existing.current_session_id);
  }

  await service.from("admin_actions").insert({
    admin_user_id: auth.admin.id,
    admin_email_snapshot: auth.admin.email,
    action_type: "EDIT_SEAT",
    seat_id: updated.id,
    seat_number_snapshot: updated.seat_number,
    reason: `Renamed seat ${existing.seat_number} to ${updated.seat_number}`,
    metadata: { old_seat_number: existing.seat_number },
  });

  return NextResponse.json({ ok: true, seat: updated });
}

export async function DELETE(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json();
  const parsedId = uuidSchema.safeParse(body?.seatId);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid seat ID." }, { status: 400 });
  }

  const service = createServiceRoleClient();
  const { data: existing } = await service
    .from("seats")
    .select("*")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Seat not found." }, { status: 404 });
  }

  // Edge Case 9: Block deletion if seat is currently occupied
  if (existing.status !== "EMPTY" || existing.current_session_id !== null) {
    return NextResponse.json(
      {
        error: `Seat ${existing.seat_number} is currently occupied (${existing.current_occupant_name || existing.status}). End or release the active session before deleting this seat.`,
      },
      { status: 409 }
    );
  }

  const { error } = await service
    .from("seats")
    .delete()
    .eq("id", parsedId.data);

  if (error) {
    return NextResponse.json(
      { error: "Failed to delete seat." },
      { status: 500 }
    );
  }

  await service.from("admin_actions").insert({
    admin_user_id: auth.admin.id,
    admin_email_snapshot: auth.admin.email,
    action_type: "DELETE_SEAT",
    seat_id: null,
    seat_number_snapshot: existing.seat_number,
    reason: `Deleted empty seat ${existing.seat_number}`,
  });

  return NextResponse.json({ ok: true });
}
