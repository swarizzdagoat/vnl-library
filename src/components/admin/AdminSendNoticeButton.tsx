"use client";

import React, { useState } from "react";
import { BellRing, Check, Send, X } from "lucide-react";
import type { SessionRecord } from "@/types/database";

const PRESET_NOTICES = [
  {
    id: "silence",
    title: "Maintain Silence!",
    body: "Please maintain strict silence inside the library. Keep your mobile phones on silent mode and avoid any discussions.",
  },
  {
    id: "break-exceeded",
    title: "Break Time Exceeded!",
    body: "Your 45-minute break is over and you have not returned to your seat yet. Please resume within 10 minutes, otherwise your seat will be released.",
  },
  {
    id: "final-warning",
    title: "Final Warning – Belongings Will Be Confiscated!",
    body: "You have not returned to your seat after your break. If you do not return or contact the office within the next 10 minutes, all your belongings on the table will be confiscated and your seat will be released.",
  },
  {
    id: "forgot-scan-out",
    title: "Forgot to Scan OUT!",
    body: "You left the library without scanning OUT during your last visit. Please ensure you always scan OUT when leaving, as repeated misses may lead to seat cancellation.",
  },
  {
    id: "clean-desk",
    title: "Keep Your Desk Clean!",
    body: "Please take all your belongings with you when leaving and do not leave bottles, papers, or trash on the table. Help us keep the library clean.",
  },
] as const;

export function AdminSendNoticeButton({
  activeSessions,
  onSent,
}: {
  activeSessions: SessionRecord[];
  onSent: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"ALL" | "ONE">("ALL");
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [selectedPresetId, setSelectedPresetId] = useState<string>(PRESET_NOTICES[0].id);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const selectedNotice =
    PRESET_NOTICES.find((p) => p.id === selectedPresetId) ?? PRESET_NOTICES[0];

  const openModal = () => {
    setError(null);
    setSuccess(null);
    setSelectedPresetId(PRESET_NOTICES[0].id);
    setSelectedSessionId(activeSessions[0]?.id ?? "");
    setMode("ALL");
    setOpen(true);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const target =
      mode === "ONE"
        ? activeSessions.find((s) => s.id === selectedSessionId)
        : undefined;

    if (mode === "ONE" && !target) {
      setError("Please select an active student.");
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/admin/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isBroadcast: mode === "ALL",
          rollNumber: target?.student_roll_snapshot ?? null,
          sessionId: target?.id ?? null,
          seatNumber: target?.seat_number_snapshot ?? null,
          title: selectedNotice.title,
          body: selectedNotice.body,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not send notice.");
        return;
      }
      setSuccess(
        `Notice sent! Push delivered to ${data.pushSent ?? 0} device(s)${
          data.pushFailed ? `, ${data.pushFailed} failed` : ""
        }${data.pushError ? ` (${data.pushError})` : ""}.`
      );
      await onSent();
      setTimeout(() => setOpen(false), 1400);
    } catch {
      setError("Network error while sending notice.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-orange-700"
      >
        <BellRing className="h-3.5 w-3.5" />
        Send Notice
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px]">
          <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Send Notice / Notification
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pick a preset notice to send via push alert &amp; live banner.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSend} className="flex-1 space-y-4 overflow-y-auto p-5">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </div>
              )}
              {success && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                  {success}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode("ALL")}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    mode === "ALL"
                      ? "border-orange-600 bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                  }`}
                >
                  All Active Students
                </button>
                <button
                  type="button"
                  onClick={() => setMode("ONE")}
                  disabled={activeSessions.length === 0}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-40 ${
                    mode === "ONE"
                      ? "border-orange-600 bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                  }`}
                >
                  One Student
                </button>
              </div>

              {mode === "ONE" && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Student
                  </label>
                  <select
                    value={selectedSessionId}
                    onChange={(e) => setSelectedSessionId(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {activeSessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        Seat {s.seat_number_snapshot} — {s.student_name_snapshot} ({s.student_roll_snapshot})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Choose Notice
                </label>
                <div className="space-y-2">
                  {PRESET_NOTICES.map((notice) => {
                    const isSelected = notice.id === selectedPresetId;
                    return (
                      <button
                        key={notice.id}
                        type="button"
                        onClick={() => setSelectedPresetId(notice.id)}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          isSelected
                            ? "border-orange-600 bg-orange-50/90 dark:border-orange-500 dark:bg-orange-950/35"
                            : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-xs font-bold ${
                              isSelected
                                ? "text-orange-800 dark:text-orange-300"
                                : "text-slate-900 dark:text-slate-100"
                            }`}
                          >
                            {notice.title}
                          </p>
                          {isSelected && (
                            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-orange-600 text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                          {notice.body}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={sending}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? "Sending..." : "Send Selected Notice"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}