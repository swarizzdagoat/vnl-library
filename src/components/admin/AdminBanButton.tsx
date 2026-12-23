"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Ban, CheckCircle2, ShieldAlert, Trash2, X } from "lucide-react";
import { formatDateTimeIST } from "@/lib/time";

type BanRow = {
  id: string;
  roll_number: string;
  student_name: string | null;
  reason: string;
  banned_until: string | null;
  banned_by: string | null;
  created_at: string;
  isActive: boolean;
};

const PRESETS = [
  { key: "1h", label: "1h" },
  { key: "6h", label: "6h" },
  { key: "1d", label: "1d" },
  { key: "3d", label: "3d" },
  { key: "7d", label: "7d" },
  { key: "30d", label: "30d" },
  { key: "permanent", label: "Permanent" },
  { key: "custom", label: "Custom" },
];

export function AdminBanButton() {
  const [open, setOpen] = useState(false);
  const [bans, setBans] = useState<BanRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [rollNumber, setRollNumber] = useState("");
  const [duration, setDuration] = useState("1d");
  const [customUntil, setCustomUntil] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadBans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/students/bans", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json?.ok) {
        setBans((json.bans ?? []) as BanRow[]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) loadBans();
  }, [open, loadBans]);

  const handleBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rollNumber.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/students/bans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rollNumber: rollNumber.trim(),
          duration,
          customUntil: duration === "custom" ? customUntil : null,
          reason: reason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        setFeedback({ type: "err", text: json?.error || "Could not ban roll number." });
        return;
      }
      setRollNumber("");
      setReason("");
      setCustomUntil("");
      setFeedback({ type: "ok", text: `Banned ${json.ban.roll_number} successfully.` });
      await loadBans();
    } catch {
      setFeedback({ type: "err", text: "Network error while saving ban." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnban = async (id: string, roll: string) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/students/bans?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        setFeedback({ type: "err", text: json?.error || "Could not remove ban." });
        return;
      }
      setFeedback({ type: "ok", text: `Ban removed for ${roll}.` });
      await loadBans();
    } catch {
      setFeedback({ type: "err", text: "Network error while removing ban." });
    }
  };

  const activeBans = bans.filter((b) => b.isActive);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFeedback(null);
          setOpen(true);
        }}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 shadow-sm transition hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950/80"
      >
        <Ban className="h-3.5 w-3.5" />
        Ban
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                  <Ban className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Ban Roll Number
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Block check-in, resume, and recovery anywhere in the library.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5">
              {feedback && (
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                    feedback.type === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                      : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                  }`}
                >
                  {feedback.type === "ok" ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  )}
                  {feedback.text}
                </div>
              )}

              <form onSubmit={handleBan} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Roll Number
                  </label>
                  <input
                    type="text"
                    required
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    placeholder="e.g. 26057"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 outline-none focus:border-rose-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Duration
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {PRESETS.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => setDuration(p.key)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                          duration === p.key
                            ? "border-rose-600 bg-rose-600 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {duration === "custom" && (
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Ban Until
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={customUntil}
                      onChange={(e) => setCustomUntil(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Reason (shown to student)
                  </label>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Repeated loud discussions / forgot to scan out"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-400 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || !rollNumber.trim()}
                  className="w-full rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-50"
                >
                  {submitting ? "Applying Ban..." : "Ban Roll Number"}
                </button>
              </form>

              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Active Bans ({activeBans.length})
                </p>

                {loading ? (
                  <p className="py-4 text-center text-xs text-slate-500">Loading bans...</p>
                ) : activeBans.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-4 text-center text-xs text-slate-500 dark:border-slate-800">
                    No students are currently banned.
                  </p>
                ) : (
                  activeBans.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-rose-200/80 bg-rose-50/50 p-3 dark:border-rose-900/50 dark:bg-rose-950/25"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-extrabold text-rose-700 dark:text-rose-300">
                            {b.roll_number}
                          </span>
                          {b.student_name && (
                            <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {b.student_name}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {b.reason}
                        </p>
                        <p className="mt-1 text-[10px] font-semibold text-rose-700/80 dark:text-rose-300/80">
                          {b.banned_until
                            ? `Until ${formatDateTimeIST(b.banned_until)}`
                            : "Permanent (until removed)"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUnban(b.id, b.roll_number)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}