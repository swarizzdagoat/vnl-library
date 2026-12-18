"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellRing, ChevronDown, ChevronUp, Clock, X } from "lucide-react";

type Notice = {
  id: string;
  title: string;
  body: string;
  is_broadcast: boolean;
  created_at: string;
};

type ActiveSessionLite = {
  id: string;
  status: string;
  student_roll_snapshot?: string;
  seat_number_snapshot?: string;
  current_break_started_at?: string | null;
  breaks?: Array<{ started_at: string; ended_at: string | null }>;
};

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

export function StudentAlertsBar() {
  const [session, setSession] = useState<ActiveSessionLite | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [pushSaved, setPushSaved] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const syncedRef = useRef<string | null>(null);

  const syncSubscription = useCallback(async (s: ActiveSessionLite) => {
    const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
    if (
      !s.student_roll_snapshot ||
      !publicKey ||
      typeof window === "undefined" ||
      !("Notification" in window) ||
      Notification.permission !== "granted" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      return false;
    }

    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rollNumber: s.student_roll_snapshot,
          sessionId: s.id,
          subscription: sub.toJSON(),
        }),
      });
      if (res.ok) {
        syncedRef.current = s.id;
        setPushSaved(true);
        setPushStatusMsg(null);
        return true;
      }
      const err = await res.json().catch(() => ({}));
      setPushStatusMsg(err?.error || "Could not save alert subscription.");
      return false;
    } catch (e: unknown) {
      setPushStatusMsg((e as Error)?.message || "Push setup failed on this browser.");
      return false;
    }
  }, []);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch("/api/sessions/current", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const s: ActiveSessionLite | null = data?.session ?? null;
      setSession(s);

      if (s?.id && syncedRef.current !== s.id) {
        await syncSubscription(s);
      }

      const roll = s?.student_roll_snapshot || "";
      const msgRes = await fetch(
        `/api/sessions/messages${roll ? `?roll=${encodeURIComponent(roll)}` : ""}`,
        { cache: "no-store" }
      );
      if (msgRes.ok) {
        const msgData = await msgRes.json();
        setNotices(msgData?.messages ?? []);
      }
    } catch {
      // silent background check
    }
  }, [syncSubscription]);

  useEffect(() => {
    loadState();
    const poll = setInterval(loadState, 20000);
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [loadState]);

  const handleEnablePush = async () => {
    if (!session) return;
    setSubscribing(true);
    setPushStatusMsg(null);
    try {
      if ("Notification" in window && Notification.permission !== "granted") {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          setPushStatusMsg("Notifications are blocked in browser settings.");
          return;
        }
      }
      await syncSubscription(session);
    } finally {
      setSubscribing(false);
    }
  };

  // Compute 45 min break + 15 min grace countdown
  const openBreak = session?.breaks?.find((b) => !b.ended_at);
  const breakStartMs =
    session?.status === "ON_BREAK"
      ? openBreak
        ? new Date(openBreak.started_at).getTime()
        : session.current_break_started_at
          ? new Date(session.current_break_started_at).getTime()
          : null
      : null;

  const breakElapsedSec = breakStartMs ? Math.max(0, Math.floor((nowMs - breakStartMs) / 1000)) : 0;
  const inGrace = breakElapsedSec > 45 * 60 && breakElapsedSec < 60 * 60;
  const graceRemainingSec = Math.max(0, 60 * 60 - breakElapsedSec);
  const mm = String(Math.floor(graceRemainingSec / 60)).padStart(2, "0");
  const ss = String(graceRemainingSec % 60).padStart(2, "0");

  const visibleNotices = notices.filter((n) => !dismissedIds.includes(n.id));
  const latestNotice = visibleNotices[0];
  const showEnableBtn =
    Boolean(session?.student_roll_snapshot) &&
    !pushSaved &&
    typeof window !== "undefined" &&
    "Notification" in window &&
    "PushManager" in window &&
    Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);

  if (!inGrace && visibleNotices.length === 0 && !showEnableBtn && !pushStatusMsg) return null;

  return (
    <div className="mx-auto w-full max-w-md space-y-2 px-4 pt-3">
      {inGrace && (
        <div className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800 shadow-sm">
          <Clock className="h-4 w-4 shrink-0 text-red-600" />
          <span>
            Grace period: <strong>{mm}:{ss}</strong> left before auto-exit. Return to your desk now.
          </span>
        </div>
      )}

      {visibleNotices.length > 0 && latestNotice && (
        <section className="overflow-hidden rounded-xl border border-orange-200 bg-orange-50/90 shadow-sm">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs text-orange-950 transition hover:bg-orange-100/60"
          >
            <BellRing className="h-4 w-4 shrink-0 text-orange-600" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-bold">Notices</span>
                <span className="rounded-full bg-orange-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  {visibleNotices.length}
                </span>
              </div>
              {!expanded && (
                <p className="mt-0.5 truncate text-[11px] text-orange-900/80">
                  <strong>{latestNotice.title}:</strong> {latestNotice.body}
                </p>
              )}
            </div>
            {expanded ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-orange-700" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-orange-700" />
            )}
          </button>

          {expanded && (
            <div className="border-t border-orange-200/80 bg-white/70">
              <div className="flex items-center justify-between px-3.5 py-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-orange-800/70">
                  Recent Notices
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDismissedIds((prev) => [...new Set([...prev, ...visibleNotices.map((n) => n.id)])]);
                    setExpanded(false);
                  }}
                  className="text-[11px] font-semibold text-orange-700 hover:underline"
                >
                  Clear all
                </button>
              </div>
              <div className="max-h-48 divide-y divide-orange-100 overflow-y-auto px-3.5 pb-2">
                {visibleNotices.map((n) => (
                  <div key={n.id} className="flex items-start gap-2 py-2 text-xs text-slate-800">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900">{n.title}</p>
                      <p className="mt-0.5 text-slate-600">{n.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDismissedIds((prev) => [...prev, n.id])}
                      className="rounded p-0.5 text-slate-400 hover:bg-orange-100 hover:text-orange-700"
                      aria-label="Dismiss notice"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {pushStatusMsg && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800">
          {pushStatusMsg}
        </p>
      )}

      {showEnableBtn && (
        <button
          type="button"
          onClick={handleEnablePush}
          disabled={subscribing}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
        >
          <Bell className="h-3.5 w-3.5 text-orange-600" />
          {subscribing ? "Syncing Alerts..." : "Enable Push Notifications for Notices & Break Alerts"}
        </button>
      )}
    </div>
  );
}