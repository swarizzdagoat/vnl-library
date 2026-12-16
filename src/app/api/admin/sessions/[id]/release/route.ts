import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { adminReasonSchema, uuidSchema } from "@/lib/security";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid session ID." }, { status: 400 });
  }

  const body = await request.json();
  const parsedReason = adminReasonSchema.safeParse(body?.reason);
  if (!parsedReason.success) {
    return NextResponse.json(
      { error: parsedReason.error.issues[0]?.message || "Reason is required." },
      { status: 400 }
    );
  }

  const service = createServiceRoleClient();
  const { data, error } = await service.rpc("end_session_atomic", {
    p_session_id: parsedId.data,
    p_recovery_token_hash: null,
    p_ended_by: "ADMIN",
    p_admin_user_id: auth.admin.id,
    p_admin_email: auth.admin.email,
    p_reason: parsedReason.data,
  });

  if (error) {
    return NextResponse.json(
      { error: "Failed to release seat." },
      { status: 500 }
    );
  }

  const result = data as { ok: boolean; message?: string };
  if (!result.ok) {
    return NextResponse.json(
      { error: result.message || "Could not release seat." },
      { status: 400 }
    );
  }

  return NextResponse.json(result);
}
