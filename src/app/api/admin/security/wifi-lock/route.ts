import { NextResponse } from "next/server";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const service = createServiceRoleClient();
  const { data } = await service
    .from("app_settings")
    .select("key, enabled, value, updated_at, updated_by")
    .eq("key", "wifi_lock")
    .maybeSingle();

  const currentIp = getClientIp(request);

  return NextResponse.json({
    ok: true,
    enabled: Boolean(data?.enabled),
    allowedIps: data?.value ?? process.env.ALLOWED_LIBRARY_IPS ?? "",
    updatedAt: data?.updated_at ?? null,
    updatedBy: data?.updated_by ?? null,
    currentIp,
  });
}

export async function PUT(request: Request) {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const enabled = Boolean(body?.enabled);
    const rawIps = typeof body?.allowedIps === "string" ? body.allowedIps : "";

    const cleanedIps = rawIps
      .split(",")
      .map((s: string) => s.trim())
      .filter(Boolean)
      .join(", ");

    if (enabled && !cleanedIps) {
      return NextResponse.json(
        { error: "Add at least one IP or IP prefix before turning Wi-Fi Lock ON." },
        { status: 400 }
      );
    }

    const service = createServiceRoleClient();
    const { data, error } = await service
      .from("app_settings")
      .upsert(
        {
          key: "wifi_lock",
          enabled,
          value: cleanedIps,
          updated_at: new Date().toISOString(),
          updated_by: auth.admin.email || auth.admin.full_name || "Admin",
        },
        { onConflict: "key" }
      )
      .select("key, enabled, value, updated_at, updated_by")
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Failed to update Wi-Fi lock settings." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      enabled: Boolean(data.enabled),
      allowedIps: data.value,
      updatedAt: data.updated_at,
      updatedBy: data.updated_by,
    });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}