import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { uuidSchema } from "@/lib/security";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      { error: "Invalid notification ID." },
      { status: 400 }
    );
  }

  const service = createServiceRoleClient();
  const { error } = await service
    .from("notifications")
    .update({
      is_read: true,
      acknowledged_by: auth.admin.id,
      acknowledged_at: new Date().toISOString(),
    })
    .eq("id", parsedId.data);

  if (error) {
    return NextResponse.json(
      { error: "Failed to acknowledge notification." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
