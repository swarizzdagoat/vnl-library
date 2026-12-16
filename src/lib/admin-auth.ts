import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import type { AdminUserRecord } from "@/types/database";

export async function requireActiveAdmin(): Promise<
  | { ok: true; admin: AdminUserRecord }
  | { ok: false; status: number; error: string }
> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, status: 401, error: "Authentication required." };
  }

  // Try with user's authenticated session first (allowed by RLS policy), then service role
  const { data: rlsRow } = await supabase
    .from("admin_users")
    .select("id, email, full_name, role, is_active")
    .eq("id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (rlsRow) {
    return { ok: true, admin: rlsRow as AdminUserRecord };
  }

  const service = createServiceRoleClient();
  const { data: adminRow, error: adminError } = await service
    .from("admin_users")
    .select("id, email, full_name, role, is_active")
    .eq("id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (adminError || !adminRow) {
    return {
      ok: false,
      status: 403,
      error: adminError
        ? `Admin lookup error: ${adminError.message}`
        : `No active admin_users row for user ID ${user.id}`,
    };
  }

  return { ok: true, admin: adminRow as AdminUserRecord };
}
