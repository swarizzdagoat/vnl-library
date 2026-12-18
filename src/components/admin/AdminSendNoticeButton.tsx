"use client";

import React, { useState } from "react";
import { BellRing, Send, X } from "lucide-react";
import type { SessionRecord } from "@/types/database";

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
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const openModal = () => {
    setError(null);
    setSuccess(null);
    setTitle("");
    setBody("");
    setSelectedSessionId(activeSessions[0]?.id ?? "");
    setMode(activeSessions.length > 0 ? "ALL" : "ALL");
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
          title,
          body,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not send notice.");
        return;
      }
      setSuccess(
        `Notice sent! Push delivered to ${data.pushSent ?? 0} device(s)${data.pushFailed ? `, ${data.pushFailed} failed` : ""}${data.pushError ? ` (${data.pushError})` : ""}.`
      );
      setTitle("");
      setBody("");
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
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Send Notice / Notification
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sends a phone push alert and live in-app banner.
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

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}
            {success && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                {success}
              </div>
            )}

            <form onSubmit={handleSend} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode("ALL")}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    mode === "ALL"
                      ? "border-orange-600 bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300"
                      : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400"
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
                      : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400"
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
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Library Closing Reminder"
                  className="mt-1.5 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Message
                </label>
                <textarea
                  required
                  rows={3}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Type your notice here..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <button
                type="submit"
                disabled={sending}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? "Sending..." : "Send Notice"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}