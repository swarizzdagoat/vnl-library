"use client";

import React, { useEffect, useState } from "react";
import { Clock, Flame, Trophy } from "lucide-react";
import { formatDurationCompact } from "@/lib/time";

type StudyBadge = {
  id: string;
  symbol: string;
  label: string;
  hint: string;
  tone: "amber" | "orange" | "indigo" | "emerald" | "violet" | "sky";
};

type RankStats = {
  studentName: string;
  rollNumber: string;
  todayWorkingSeconds: number;
  weekWorkingSeconds: number;
  rank: number;
  totalStudents: number;
  gapToNextSeconds: number;
  streakDays?: number;
  badges?: StudyBadge[];
};

const BADGE_TONE_CLASSES: Record<StudyBadge["tone"], string> = {
  amber: "border-amber-200 bg-amber-100/80 text-amber-900",
  orange: "border-orange-200 bg-orange-100/80 text-orange-900",
  indigo: "border-indigo-200 bg-indigo-100/80 text-indigo-900",
  emerald: "border-emerald-200 bg-emerald-100/80 text-emerald-900",
  violet: "border-violet-200 bg-violet-100/80 text-violet-900",
  sky: "border-sky-200 bg-sky-100/80 text-sky-900",
};

export function ExitRankCard() {
  const [stats, setStats] = useState<RankStats | null>(null);

  useEffect(() => {
    fetch("/api/sessions/my-rank", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.ok) setStats(data as RankStats);
      })
      .catch(() => {});
  }, []);

  if (!stats) return null;

  const badges = stats.badges ?? [];
  const streak = stats.streakDays ?? 0;

  return (
    <div className="mt-5 space-y-3 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50/60 p-4 text-center">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3 py-1 text-[11px] font-extrabold text-white shadow-sm">
          <Trophy className="h-3.5 w-3.5" />
          Rank #{stats.rank} of {stats.totalStudents} This Week
        </div>
        {streak >= 2 && (
          <div className="inline-flex items-center gap-1 rounded-full border border-orange-300 bg-orange-100 px-2.5 py-1 text-[11px] font-bold text-orange-800 shadow-sm">
            <span aria-hidden="true">{"\uD83D\uDD25"}</span>
            {streak}-day streak
          </div>
        )}
      </div>

      {stats.studentName && (
        <p className="text-xs font-semibold text-slate-700">
          Great work, {stats.studentName.split(" ")[0]}!
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <div className="rounded-xl bg-white/90 p-2.5 shadow-sm">
          <p className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <Clock className="h-3 w-3 text-emerald-600" /> Today
          </p>
          <p className="mt-0.5 text-base font-extrabold text-emerald-700">
            {formatDurationCompact(stats.todayWorkingSeconds)}
          </p>
        </div>
        <div className="rounded-xl bg-white/90 p-2.5 shadow-sm">
          <p className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <Flame className="h-3 w-3 text-orange-500" /> This Week
          </p>
          <p className="mt-0.5 text-base font-extrabold text-orange-700">
            {formatDurationCompact(stats.weekWorkingSeconds)}
          </p>
        </div>
      </div>

      {badges.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
          {badges.map((b) => (
            <span
              key={b.id}
              title={b.hint}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${BADGE_TONE_CLASSES[b.tone]}`}
            >
              <span aria-hidden="true">{b.symbol}</span>
              {b.label}
            </span>
          ))}
        </div>
      )}

      <p className="text-[11px] font-medium text-amber-900/80">
        {stats.rank === 1
          ? "You're leading the library this week \u2014 keep it up!"
          : `Only ${formatDurationCompact(stats.gapToNextSeconds)} behind #${stats.rank - 1}!`}
      </p>
    </div>
  );
}