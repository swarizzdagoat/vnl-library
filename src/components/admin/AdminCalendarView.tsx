"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
} from "lucide-react";
import { AdminNav } from "@/components/admin/AdminNav";
import { StudentMonthlyLogCard } from "@/components/admin/StudentMonthlyLogCard";
import { generateDailyReportPdf } from "@/lib/pdf/daily-report-pdf";
import {
  formatDurationCompact,
  formatTimeIST,
  getISTDateString,
} from "@/lib/time";
import type { DailyReportPayload } from "@/types/database";

interface MonthDayStat {
  totalSessions: number;
  overdueCount: number;
  activeCount: number;
}

export function AdminCalendarView({ libraryName }: { libraryName: string }) {
  const todayIST = getISTDateString(new Date());
  const [year, setYear] = useState(() => Number(todayIST.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(todayIST.slice(5, 7))); // 1..12
  const [monthStats, setMonthStats] = useState<Record<string, MonthDayStat>>(
    {}
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayIST);
  const [report, setReport] = useState<DailyReportPayload | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  const monthKey = `${year}-${String(month).padStart(2, "0")}`;

  const loadMonthStats = useCallback(async () => {
    const res = await fetch(`/api/admin/reports?month=${monthKey}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setMonthStats(data.days ?? {});
    }
  }, [monthKey]);

  const loadDayReport = useCallback(async (dateStr: string) => {
    setLoadingReport(true);
    try {
      const res = await fetch(`/api/admin/reports?date=${dateStr}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setReport(data);
      }
    } finally {
      setLoadingReport(false);
    }
  }, []);

  useEffect(() => {
    loadMonthStats();
  }, [loadMonthStats]);

  useEffect(() => {
    loadDayReport(selectedDate);
  }, [selectedDate, loadDayReport]);

  const handlePrevMonth = () => {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const handleDownloadPdf = () => {
    if (!report) return;
    const pdf = generateDailyReportPdf(report);
    pdf.save(`library-report-${report.date}.pdf`);
  };

  const firstWeekday = new Date(year, month - 1, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthLabel = new Date(year, month - 1, 1).toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="min-h-screen bg-[#f6f5f2] transition-colors dark:bg-slate-950">
      <AdminNav libraryName={libraryName} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        <StudentMonthlyLogCard />

        {/* Monthly Calendar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {monthLabel}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div
                key={`empty-${i}`}
                className="h-16 rounded-xl bg-slate-50 dark:bg-slate-800/40"
              />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dateStr = `${monthKey}-${String(dayNum).padStart(2, "0")}`;
              const stat = monthStats[dateStr];
              const isSelected = selectedDate === dateStr;
              const isToday = todayIST === dateStr;

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  className={`flex h-16 flex-col justify-between rounded-xl border p-2 text-left transition ${
                    isSelected
                      ? "border-slate-900 bg-slate-900 text-white dark:border-orange-500 dark:bg-orange-600 dark:text-white"
                      : isToday
                        ? "border-emerald-500 bg-emerald-50 text-slate-900 dark:border-emerald-500/80 dark:bg-emerald-950/40 dark:text-emerald-100"
                        : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="text-xs font-bold">{dayNum}</span>
                  {stat && (
                    <div className="flex flex-wrap gap-1 text-[10px]">
                      <span
                        className={`rounded px-1 font-semibold ${
                          isSelected
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {stat.totalSessions} sess
                      </span>
                      {stat.overdueCount > 0 && (
                        <span className="rounded bg-red-600 px-1 font-bold text-white">
                          {stat.overdueCount}!
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Daily Report View */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5 text-slate-700 dark:text-slate-300" />
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Daily Report — {selectedDate} (IST)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sessions attributed by IST start date; midnight-crossing
                  sessions shown separately.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={!report || loadingReport}
              onClick={handleDownloadPdf}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-orange-600 dark:hover:bg-orange-700"
            >
              <Download className="h-4 w-4" />
              DOWNLOAD PDF
            </button>
          </div>

          {loadingReport || !report ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Loading report from database...
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              {/* Summary Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Total Students
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                    {report.summary.totalStudents}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3.5 dark:bg-emerald-950/35">
                  <p className="text-xs text-emerald-800 dark:text-emerald-400">
                    Total Working Time
                  </p>
                  <p className="mt-1 text-xl font-bold text-emerald-900 dark:text-emerald-200">
                    {formatDurationCompact(report.summary.totalWorkingSeconds)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Total Break Time
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                    {formatDurationCompact(report.summary.totalBreakSeconds)}
                  </p>
                </div>
                <div className="rounded-xl bg-red-50 p-3.5 dark:bg-red-950/35">
                  <p className="text-xs text-red-800 dark:text-red-400">
                    Overdue Breaks
                  </p>
                  <p className="mt-1 text-xl font-bold text-red-900 dark:text-red-200">
                    {report.summary.overdueBreakCount}
                  </p>
                </div>
              </div>

              {/* Sessions Table */}
              <div>
                <h4 className="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  Student Sessions ({report.sessions.length})
                </h4>
                {report.sessions.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No sessions recorded on this date.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        <tr>
                          <th className="p-3">Seat</th>
                          <th className="p-3">Student</th>
                          <th className="p-3">Start (IST)</th>
                          <th className="p-3">End (IST)</th>
                          <th className="p-3">Working</th>
                          <th className="p-3">Breaks</th>
                          <th className="p-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {report.sessions.map((s) => (
                          <tr
                            key={s.id}
                            className="text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40"
                          >
                            <td className="p-3 font-bold text-slate-900 dark:text-slate-100">
                              {s.seat_number_snapshot}
                            </td>
                            <td className="p-3">{s.student_name_snapshot}</td>
                            <td className="p-3">
                              {formatTimeIST(s.started_at)}
                            </td>
                            <td className="p-3">
                              {s.ended_at
                                ? formatTimeIST(s.ended_at)
                                : "ACTIVE"}
                            </td>
                            <td className="p-3 font-mono text-emerald-700 dark:text-emerald-400">
                              {formatDurationCompact(s.total_working_seconds)}
                            </td>
                            <td className="p-3">
                              {s.break_count} (
                              {formatDurationCompact(s.total_break_seconds)})
                              {s.has_overdue_break && (
                                <span className="ml-1.5 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  OVERDUE
                                </span>
                              )}
                            </td>
                            <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">
                              {s.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}