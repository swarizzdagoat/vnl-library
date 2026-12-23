"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Clock, Flame, Users } from "lucide-react";
import { AdminNav } from "@/components/admin/AdminNav";
import { formatDurationCompact } from "@/lib/time";

type RangeKey = "day" | "week" | "month";

type AnalyticsPayload = {
  range: RangeKey;
  startDate: string;
  endDate: string;
  summary: {
    totalSeats: number;
    totalSessions: number;
    uniqueStudents: number;
    totalWorkingSeconds: number;
    avgSessionSeconds: number;
    peakHourLabel: string;
    peakHourCount: number;
    busiestSeat: string;
  };
  hourly: Array<{
    hour: number;
    label: string;
    fullLabel: string;
    count: number;
    isPeak: boolean;
  }>;
  daily: Array<{
    date: string;
    label: string;
    sessions: number;
    workingSeconds: number;
  }>;
  topSeats: Array<{
    seatNumber: string;
    sessions: number;
    workingSeconds: number;
  }>;
};

export function AdminAnalyticsView({ libraryName }: { libraryName: string }) {
  const [range, setRange] = useState<RangeKey>("week");
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async (r: RangeKey) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/analytics?range=${r}`, { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json?.ok) {
        setData(json as AnalyticsPayload);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(range);
  }, [range, loadAnalytics]);

  const maxHour = Math.max(1, ...(data?.hourly.map((h) => h.count) ?? [1]));
  const maxDailyWork = Math.max(1, ...(data?.daily.map((d) => d.workingSeconds) ?? [1]));
  const maxSeatWork = Math.max(1, ...(data?.topSeats.map((s) => s.workingSeconds) ?? [1]));

  return (
    <div className="min-h-screen bg-[#f6f5f2] transition-colors dark:bg-slate-950">
      <AdminNav libraryName={libraryName} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        {/* Header + Range Toggle */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 sm:text-xl">
                Occupancy &amp; Peak-Hours Analytics
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {data ? `${data.startDate} to ${data.endDate} (IST)` : "Loading analytics..."}
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
            {(["day", "week", "month"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-4 py-1.5 text-xs font-bold capitalize transition ${
                  range === r
                    ? "bg-slate-900 text-white shadow-sm dark:bg-orange-600"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </section>

        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Users className="h-3.5 w-3.5 text-indigo-500" /> Check-Ins
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {loading || !data ? "—" : data.summary.totalSessions}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {data ? `${data.summary.uniqueStudents} unique students` : ""}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm dark:border-emerald-900/50 dark:bg-emerald-950/30">
            <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <Clock className="h-3.5 w-3.5" /> Study Hours
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-900 dark:text-emerald-200">
              {loading || !data ? "—" : `${(data.summary.totalWorkingSeconds / 3600).toFixed(1)}h`}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
              {data ? `Avg ${formatDurationCompact(data.summary.avgSessionSeconds)}/session` : ""}
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm dark:border-amber-900/50 dark:bg-amber-950/30">
            <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              <Flame className="h-3.5 w-3.5" /> Peak Hour
            </p>
            <p className="mt-1 text-xl font-extrabold text-amber-900 dark:text-amber-200 sm:text-2xl">
              {loading || !data ? "—" : data.summary.peakHourLabel}
            </p>
            <p className="mt-0.5 text-[11px] text-amber-800/80 dark:text-amber-300/80">
              {data && data.summary.peakHourCount > 0
                ? `${data.summary.peakHourCount} active sessions`
                : "No data"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Busiest Desk
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {loading || !data ? "—" : data.summary.busiestSeat === "—" ? "—" : `Seat ${data.summary.busiestSeat}`}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {data ? `of ${data.summary.totalSeats} total desks` : ""}
            </p>
          </div>
        </section>

        {/* Peak Hours Bar Chart */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Hourly Occupancy (IST)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Number of sessions overlapping each hour of the day.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Peak hour
            </span>
          </div>

          {loading || !data ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              Loading chart...
            </div>
          ) : (
            <div className="overflow-x-auto pb-2">
              <div className="flex h-48 min-w-[540px] items-end gap-1.5 pt-4">
                {data.hourly.map((h) => {
                  const pct = Math.round((h.count / maxHour) * 100);
                  return (
                    <div key={h.hour} className="group flex flex-1 flex-col items-center gap-1">
                      <span className="text-[9px] font-bold text-slate-500 opacity-0 transition group-hover:opacity-100 dark:text-slate-300">
                        {h.count}
                      </span>
                      <div className="flex h-36 w-full items-end justify-center rounded-t-md bg-slate-100/70 dark:bg-slate-800/50">
                        <div
                          title={`${h.fullLabel}: ${h.count} session(s)`}
                          className={`w-full rounded-t-md transition-all ${
                            h.isPeak
                              ? "bg-gradient-to-t from-orange-600 to-amber-400"
                              : "bg-indigo-500/85 hover:bg-indigo-600 dark:bg-indigo-500"
                          }`}
                          style={{ height: `${h.count > 0 ? Math.max(5, pct) : 0}%` }}
                        />
                      </div>
                      <span className="text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                        {h.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Daily Trend + Busiest Desks */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {range !== "day" && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Daily Study Hours Trend ({range === "week" ? "Last 7 Days" : "Last 30 Days"})
              </h2>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Total library study hours per day.
              </p>

              {loading || !data ? (
                <div className="py-12 text-center text-xs text-slate-500">Loading trend...</div>
              ) : (
                <div className="overflow-x-auto pb-2">
                  <div className="flex h-44 min-w-[420px] items-end gap-1.5 pt-2">
                    {data.daily.map((d) => {
                      const pct = Math.round((d.workingSeconds / maxDailyWork) * 100);
                      return (
                        <div key={d.date} className="group flex flex-1 flex-col items-center gap-1">
                          <span className="text-[9px] font-bold text-emerald-700 opacity-0 transition group-hover:opacity-100 dark:text-emerald-400">
                            {(d.workingSeconds / 3600).toFixed(1)}h
                          </span>
                          <div className="flex h-32 w-full items-end rounded-t-md bg-slate-100/70 dark:bg-slate-800/50">
                            <div
                              title={`${d.date}: ${(d.workingSeconds / 3600).toFixed(1)}h (${d.sessions} sessions)`}
                              className="w-full rounded-t-md bg-gradient-to-t from-emerald-600 to-teal-400 transition-all"
                              style={{ height: `${d.workingSeconds > 0 ? Math.max(5, pct) : 0}%` }}
                            />
                          </div>
                          <span className="truncate text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                            {d.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          <section
            className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 ${
              range === "day" ? "lg:col-span-3" : ""
            }`}
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Top Busiest Desks
            </h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Ranked by total study time in this period.
            </p>

            {loading || !data ? (
              <p className="py-8 text-center text-xs text-slate-500">Loading desks...</p>
            ) : data.topSeats.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No seat activity in this range yet.
              </p>
            ) : (
              <div className="space-y-3">
                {data.topSeats.map((seat) => {
                  const pct = Math.max(6, Math.round((seat.workingSeconds / maxSeatWork) * 100));
                  return (
                    <div key={seat.seatNumber} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          Seat {seat.seatNumber}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {(seat.workingSeconds / 3600).toFixed(1)}h
                          </strong>{" "}
                          ({seat.sessions} check-ins)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}