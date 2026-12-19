"use client";

import React, { useState } from "react";
import { Download, ExternalLink, FileSpreadsheet, Search } from "lucide-react";
import {
  generateStudentMonthlyPdf,
  type StudentMonthlyLogPayload,
} from "@/lib/pdf/student-monthly-pdf";
import {
  formatDurationCompact,
  formatTimeIST,
  getISTDateString,
} from "@/lib/time";

export function StudentMonthlyLogCard() {
  const defaultMonth = getISTDateString(new Date()).slice(0, 7);
  const [rollInput, setRollInput] = useState("");
  const [month, setMonth] = useState(defaultMonth);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<StudentMonthlyLogPayload | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setData(null);
    const trimmed = rollInput.trim().toUpperCase();
    if (!trimmed) {
      setError("Please enter a Roll Number.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/reports/student?roll=${encodeURIComponent(trimmed)}&month=${encodeURIComponent(month)}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        setError(json?.error || "Could not load student log.");
        return;
      }
      setData(json as StudentMonthlyLogPayload);
    } catch {
      setError("Network error while fetching student log.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!data) return;
    const pdf = generateStudentMonthlyPdf(data);
    pdf.save(`student-log-${data.student.rollNumber}-${data.month}.pdf`);
  };

  const handlePreview = () => {
    if (!data) return;
    const pdf = generateStudentMonthlyPdf(data);
    const blobUrl = pdf.output("bloburl");
    window.open(blobUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pt-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-400">
              <FileSpreadsheet className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Student Monthly Log (PDF)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Search any Roll Number to view and download their full month&apos;s library log.
              </p>
            </div>
          </div>

          <form onSubmit={handleSearch} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <input
              type="text"
              value={rollInput}
              onChange={(e) => setRollInput(e.target.value)}
              placeholder="Roll No. (e.g. 26057)"
              className="min-h-[40px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium uppercase text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:w-44"
            />
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-orange-600 dark:hover:bg-orange-700"
            >
              <Search className="h-3.5 w-3.5" />
              {loading ? "Loading..." : "Search"}
            </button>
          </form>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}

        {data && (
          <div className="mt-5 space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {data.student.fullName}{" "}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    ({data.student.rollNumber})
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {data.student.roomNumber ? `Room ${data.student.roomNumber}` : "Room —"}
                  {data.student.education ? ` • ${data.student.education}` : ""}
                  {` • ${data.month}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePreview}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Preview PDF
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Days</p>
                <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">{data.summary.daysAttended}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Sessions</p>
                <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">{data.summary.totalSessions}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Study Time</p>
                <p className="mt-0.5 text-lg font-bold text-emerald-900 dark:text-emerald-200">{formatDurationCompact(data.summary.totalWorkingSeconds)}</p>
              </div>
              <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">Break Time</p>
                <p className="mt-0.5 text-lg font-bold text-amber-900 dark:text-amber-200">{formatDurationCompact(data.summary.totalBreakSeconds)}</p>
              </div>
              <div className="rounded-xl bg-red-50 p-3 dark:bg-red-950/30">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">Overdue</p>
                <p className="mt-0.5 text-lg font-bold text-red-900 dark:text-red-200">{data.summary.overdueCount}</p>
              </div>
            </div>

            {data.sessions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No sessions recorded for {data.student.fullName} in {data.month}.
              </p>
            ) : (
              <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 text-[11px] uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Seat</th>
                      <th className="px-3 py-2">In (IST)</th>
                      <th className="px-3 py-2">Exit (IST)</th>
                      <th className="px-3 py-2">Study</th>
                      <th className="px-3 py-2">Break</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.sessions.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{s.date}</td>
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{s.seatNumber}</td>
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{formatTimeIST(s.startedAt)}</td>
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{s.endedAt ? formatTimeIST(s.endedAt) : "—"}</td>
                        <td className="px-3 py-2 font-medium text-emerald-700 dark:text-emerald-400">{formatDurationCompact(s.workingSeconds)}</td>
                        <td className="px-3 py-2 text-amber-700 dark:text-amber-400">{formatDurationCompact(s.breakSeconds)}</td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                          {s.status === "WORKING"
                            ? "Active (In)"
                            : s.status === "ON_BREAK"
                              ? "On Break"
                              : s.hasOverdueBreak
                                ? "Overdue"
                                : s.endedBy === "SYSTEM"
                                  ? "Auto-Exit"
                                  : s.endedBy === "ADMIN"
                                    ? "Admin Exit"
                                    : "Done"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}