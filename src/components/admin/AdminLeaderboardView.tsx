"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Crown,
  Flame,
  Medal,
  Phone,
  Search,
  Trophy,
  X,
} from "lucide-react";
import { AdminNav } from "@/components/admin/AdminNav";
import { formatDurationCompact, formatTimeIST } from "@/lib/time";

type DailyPoint = {
  date: string;
  label: string;
  workingSeconds: number;
  breakSeconds: number;
  sessionsCount: number;
};

type StudentSession = {
  id: string;
  date: string;
  seatNumber: string;
  startedAt: string;
  endedAt: string | null;
  status: string;
  workingSeconds: number;
  breakSeconds: number;
  hasOverdueBreak: boolean;
  endedBy: string;
};

type LeaderboardEntry = {
  rank: number;
  studentId: string;
  rollNumber: string;
  fullName: string;
  phone: string | null;
  roomNumber: string | null;
  education: string | null;
  totalWorkingSeconds: number;
  totalBreakSeconds: number;
  totalSessions: number;
  daysAttended: number;
  overdueCount: number;
  daily: DailyPoint[];
  sessions: StudentSession[];
};

function shiftWeek(dateStr: string, deltaWeeks: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaWeeks * 7));
  return dt.toISOString().slice(0, 10);
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

function formatHours(seconds: number): string {
  return `${(seconds / 3600).toFixed(1)}h`;
}

function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

export function AdminLeaderboardView({ libraryName }: { libraryName: string }) {
  const [weekStart, setWeekStart] = useState<string>("");
  const [weekEnd, setWeekEnd] = useState<string>("");
  const [currentWeekStart, setCurrentWeekStart] = useState<string>("");
  const [rankings, setRankings] = useState<LeaderboardEntry[]>([]);
  const [totalLibrarySec, setTotalLibrarySec] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<LeaderboardEntry | null>(null);

  const loadLeaderboard = useCallback(async (targetStart?: string) => {
    setLoading(true);
    try {
      const qs = targetStart ? `?weekStart=${encodeURIComponent(targetStart)}` : "";
      const res = await fetch(`/api/admin/leaderboard${qs}`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data?.ok) {
        setWeekStart(data.weekStart);
        setWeekEnd(data.weekEnd);
        setCurrentWeekStart(data.currentWeekStart);
        setRankings(data.rankings ?? []);
        setTotalLibrarySec(data.totalLibraryWorkingSeconds ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  const top3 = rankings.slice(0, 3);
  const maxSeconds = rankings[0]?.totalWorkingSeconds || 1;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rankings;
    return rankings.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.rollNumber.toLowerCase().includes(q) ||
        (r.phone || "").toLowerCase().includes(q)
    );
  }, [rankings, search]);

  const isCurrentWeek = Boolean(weekStart && currentWeekStart && weekStart === currentWeekStart);

  return (
    <div className="min-h-screen bg-[#f6f5f2] transition-colors dark:bg-slate-950">
      <AdminNav libraryName={libraryName} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        {/* Hero Header */}
        <section className="relative overflow-hidden rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-5 shadow-sm dark:border-amber-900/40 dark:from-slate-900 dark:via-slate-900 dark:to-orange-950/30 sm:p-6">
          <Trophy className="pointer-events-none absolute -bottom-4 -right-3 h-32 w-32 text-amber-500/10 dark:text-amber-400/10" />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md">
                <Trophy className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
                  Weekly Leaderboards
                </h1>
                <p className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                  {weekStart && weekEnd
                    ? `${formatShortDate(weekStart)} – ${formatShortDate(weekEnd)} • ${rankings.length} students • ${formatHours(totalLibrarySec)} total study`
                    : "Loading weekly rankings..."}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!weekStart || loading}
                onClick={() => loadLeaderboard(shiftWeek(weekStart, -1))}
                className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                aria-label="Previous week"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={isCurrentWeek || loading}
                onClick={() => loadLeaderboard(currentWeekStart)}
                className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-800 dark:bg-slate-800 dark:text-amber-300"
              >
                This Week
              </button>
              <button
                type="button"
                disabled={!weekStart || isCurrentWeek || loading}
                onClick={() => loadLeaderboard(shiftWeek(weekStart, 1))}
                className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                aria-label="Next week"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        {/* Top 3 Podium */}
        {!loading && top3.length > 0 && (
          <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {top3.map((entry, idx) => {
              const style =
                idx === 0
                  ? {
                      ring: "border-amber-400 bg-gradient-to-b from-amber-50 to-white dark:border-amber-500/70 dark:from-amber-950/40 dark:to-slate-900",
                      badge: "bg-amber-500 text-white",
                      icon: <Crown className="h-4 w-4" />,
                      label: "1st Place",
                    }
                  : idx === 1
                    ? {
                        ring: "border-slate-300 bg-gradient-to-b from-slate-100 to-white dark:border-slate-600 dark:from-slate-800/80 dark:to-slate-900",
                        badge: "bg-slate-500 text-white",
                        icon: <Medal className="h-4 w-4" />,
                        label: "2nd Place",
                      }
                    : {
                        ring: "border-orange-300 bg-gradient-to-b from-orange-50 to-white dark:border-orange-700/70 dark:from-orange-950/35 dark:to-slate-900",
                        badge: "bg-orange-600 text-white",
                        icon: <Medal className="h-4 w-4" />,
                        label: "3rd Place",
                      };

              return (
                <button
                  key={entry.rollNumber}
                  type="button"
                  onClick={() => setSelected(entry)}
                  className={`flex flex-col items-center rounded-2xl border-2 p-5 text-center shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${style.ring}`}
                >
                  <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold shadow-sm ${style.badge}`}>
                    {style.icon}
                    {style.label}
                  </span>
                  <div className="mt-3 flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 text-base font-extrabold text-white dark:bg-orange-600">
                    {getInitials(entry.fullName)}
                  </div>
                  <h2 className="mt-3 line-clamp-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                    {entry.fullName}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Roll {entry.rollNumber}
                    {entry.phone ? ` • ${entry.phone}` : ""}
                  </p>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400">
                      {formatHours(entry.totalWorkingSeconds)}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      ({entry.daysAttended}/7 days)
                    </span>
                  </div>
                </button>
              );
            })}
          </section>
        )}

        {/* Full Ranked List */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Full Rankings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any student to open their in-depth weekly analysis &amp; daily graphs.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, roll, phone..."
                className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Loading weekly leaderboard...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No study sessions recorded for this week yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-slate-100 text-[11px] uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <tr>
                    <th className="px-3.5 py-2.5">Rank</th>
                    <th className="px-3.5 py-2.5">Student</th>
                    <th className="px-3.5 py-2.5">Roll No.</th>
                    <th className="px-3.5 py-2.5">Phone</th>
                    <th className="px-3.5 py-2.5">Days</th>
                    <th className="px-3.5 py-2.5">Weekly Study Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.map((r) => {
                    const pct = Math.max(4, Math.round((r.totalWorkingSeconds / maxSeconds) * 100));
                    return (
                      <tr
                        key={r.rollNumber}
                        onClick={() => setSelected(r)}
                        className="cursor-pointer transition hover:bg-orange-50/70 dark:hover:bg-slate-800/70"
                      >
                        <td className="px-3.5 py-3 font-extrabold text-slate-900 dark:text-slate-100">
                          {r.rank <= 3 ? (
                            <span
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black text-white ${
                                r.rank === 1
                                  ? "bg-amber-500"
                                  : r.rank === 2
                                    ? "bg-slate-500"
                                    : "bg-orange-600"
                              }`}
                            >
                              {r.rank}
                            </span>
                          ) : (
                            <span className="pl-1.5 text-slate-500 dark:text-slate-400">#{r.rank}</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3 font-bold text-slate-900 dark:text-slate-100">
                          {r.fullName}
                        </td>
                        <td className="px-3.5 py-3 font-mono text-slate-600 dark:text-slate-300">
                          {r.rollNumber}
                        </td>
                        <td className="px-3.5 py-3 text-slate-600 dark:text-slate-300">
                          {r.phone ? (
                            <a
                              href={`tel:${r.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                            >
                              <Phone className="h-3 w-3" />
                              {r.phone}
                            </a>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-3.5 py-3">
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            <Flame className="h-3 w-3 text-orange-500" />
                            {r.daysAttended}/7
                          </span>
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="flex items-center gap-2.5">
                            <span className="w-14 font-mono font-extrabold text-emerald-700 dark:text-emerald-400">
                              {formatDurationCompact(r.totalWorkingSeconds)}
                            </span>
                            <div className="h-2.5 w-28 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 sm:w-40">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* In-Depth Student Weekly Analysis Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-[2px]">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[#f6f5f2] shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-base font-extrabold text-white dark:bg-orange-600">
                  {getInitials(selected.fullName)}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                      {selected.fullName}
                    </h3>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      Rank #{selected.rank}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Roll {selected.rollNumber}
                    {selected.roomNumber ? ` • Room ${selected.roomNumber}` : ""}
                    {selected.education ? ` • ${selected.education}` : ""}
                  </p>
                  {selected.phone && (
                    <a
                      href={`tel:${selected.phone}`}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      <Phone className="h-3 w-3" />
                      {selected.phone}
                    </a>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Weekly KPIs */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/35">
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    <Clock className="h-3 w-3" /> Study
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-emerald-900 dark:text-emerald-200">
                    {formatDurationCompact(selected.totalWorkingSeconds)}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/35">
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    <Coffee className="h-3 w-3" /> Break
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-amber-900 dark:text-amber-200">
                    {formatDurationCompact(selected.totalBreakSeconds)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-800/70">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Days Active
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-slate-900 dark:text-slate-100">
                    {selected.daysAttended} / 7
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-800/70">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Sessions
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-slate-900 dark:text-slate-100">
                    {selected.totalSessions}
                  </p>
                </div>
              </div>

              {/* Daily Study vs Break Bar Graph (Mon - Sun) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Daily Work Time (Mon – Sun)
                  </h4>
                  <div className="flex items-center gap-3 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Study
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Break
                    </span>
                  </div>
                </div>

                {(() => {
                  const maxDaily = Math.max(
                    3600,
                    ...selected.daily.map((d) => d.workingSeconds),
                    ...selected.daily.map((d) => d.breakSeconds)
                  );
                  return (
                    <div className="grid grid-cols-7 items-end gap-2 pt-2">
                      {selected.daily.map((d) => {
                        const workPct = Math.round((d.workingSeconds / maxDaily) * 100);
                        const breakPct = Math.round((d.breakSeconds / maxDaily) * 100);
                        return (
                          <div key={d.date} className="flex flex-col items-center gap-1.5">
                            <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                              {d.workingSeconds > 0 ? formatHours(d.workingSeconds) : "0h"}
                            </span>
                            <div className="flex h-36 w-full max-w-[44px] items-end justify-center gap-1 rounded-lg bg-slate-100/80 p-1 dark:bg-slate-900/70">
                              <div
                                title={`Study: ${formatDurationCompact(d.workingSeconds)}`}
                                className="w-1/2 rounded-t bg-emerald-500 transition-all"
                                style={{ height: `${d.workingSeconds > 0 ? Math.max(6, workPct) : 0}%` }}
                              />
                              <div
                                title={`Break: ${formatDurationCompact(d.breakSeconds)}`}
                                className="w-1/2 rounded-t bg-amber-400 transition-all"
                                style={{ height: `${d.breakSeconds > 0 ? Math.max(6, breakPct) : 0}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              {d.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Weekly Sessions Breakdown */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-800/50">
                <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  All Sessions This Week ({selected.sessions.length})
                </h4>
                <div className="max-h-56 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full min-w-[460px] text-left text-xs">
                    <thead className="sticky top-0 bg-slate-100 text-[10px] uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <tr>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Seat</th>
                        <th className="px-3 py-2">In</th>
                        <th className="px-3 py-2">Exit</th>
                        <th className="px-3 py-2">Study</th>
                        <th className="px-3 py-2">Break</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selected.sessions.map((s) => (
                        <tr key={s.id}>
                          <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{s.date}</td>
                          <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{s.seatNumber}</td>
                          <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{formatTimeIST(s.startedAt)}</td>
                          <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{s.endedAt ? formatTimeIST(s.endedAt) : "ACTIVE"}</td>
                          <td className="px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-400">{formatDurationCompact(s.workingSeconds)}</td>
                          <td className="px-3 py-2 text-amber-700 dark:text-amber-400">{formatDurationCompact(s.breakSeconds)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}