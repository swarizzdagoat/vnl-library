import * as webpushNS from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

const webpush =
  (webpushNS as unknown as { default?: typeof webpushNS }).default &&
  typeof (webpushNS as unknown as { default?: typeof webpushNS }).default?.setVapidDetails === "function"
    ? (webpushNS as unknown as { default: typeof webpushNS }).default
    : webpushNS;

let configured = false;

function ensureConfigured(): { ok: boolean; error?: string } {
  if (configured) return { ok: true };
  const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
  let subject = (process.env.VAPID_SUBJECT || "mailto:admin@vnl-library.vercel.app").trim();
  if (!subject.startsWith("mailto:") && !subject.startsWith("https://")) {
    subject = `mailto:${subject}`;
  }
  if (!publicKey || !privateKey) {
    return { ok: false, error: "VAPID keys missing in environment." };
  }
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configured = true;
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: (err as Error)?.message || "Invalid VAPID keys." };
  }
}

export async function sendWebPush(
  service: SupabaseClient,
  rollNumber: string | null,
  payload: { title: string; body: string; url?: string }
): Promise<{ sent: number; failed: number; error?: string }> {
  const cfg = ensureConfigured();
  if (!cfg.ok) return { sent: 0, failed: 0, error: cfg.error };

  let query = service.from("push_subscriptions").select("id, endpoint, p256dh, auth, roll_number");
  if (rollNumber) {
    query = query.ilike("roll_number", rollNumber.trim());
  }
  const { data: subs, error } = await query;
  if (error || !subs || subs.length === 0) return { sent: 0, failed: 0 };

  let sent = 0;
  let failed = 0;
  const staleIds: string[] = [];

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          JSON.stringify(payload)
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(sub.id);
        }
      }
    })
  );

  if (staleIds.length > 0) {
    await service.from("push_subscriptions").delete().in("id", staleIds);
  }
  return { sent, failed };
}