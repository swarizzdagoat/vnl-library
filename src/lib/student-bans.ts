import type { createServiceRoleClient } from "@/lib/supabase/admin";
import { formatDateTimeIST } from "@/lib/time";

export interface ActiveBanRecord {
  id: string;
  roll_number: string;
  student_name: string | null;
  reason: string;
  banned_until: string | null;
  banned_by: string | null;
  created_at: string;
}

export async function getActiveBan(
  service: ReturnType<typeof createServiceRoleClient>,
  rollNumber: string
): Promise<{ banned: false } | { banned: true; ban: ActiveBanRecord; message: string }> {
  const cleanRoll = rollNumber.trim().toUpperCase();
  if (!cleanRoll) return { banned: false };

  const { data } = await service
    .from("student_bans")
    .select("id, roll_number, student_name, reason, banned_until, banned_by, created_at")
    .eq("roll_number", cleanRoll)
    .maybeSingle();

  if (!data) return { banned: false };

  if (data.banned_until && new Date(data.banned_until).getTime() <= Date.now()) {
    return { banned: false };
  }

  const untilText = data.banned_until
    ? `until ${formatDateTimeIST(data.banned_until)}`
    : "permanently until lifted by admin";

  return {
    banned: true,
    ban: data as ActiveBanRecord,
    message: `Roll ${cleanRoll} is banned from checking in ${untilText}. Reason: ${data.reason}`,
  };
}