"use client";

import React from "react";
import { BREAK_LIMIT_SECONDS, formatStopwatch } from "@/lib/time";

export function AmbientSessionHero({
  isBreak,
  workingSeconds,
  breakElapsedSeconds,
  breakRemainingSeconds,
  isBreakOverdue,
}: {
  isBreak: boolean;
  workingSeconds: number;
  breakElapsedSeconds: number;
  breakRemainingSeconds: number;
  isBreakOverdue: boolean;
}) {
  return (
    <section className="grid w-full grid-cols-1 gap-3">
      {/* WORKING HOURS — BIGGER, FULL-WIDTH (1fr) */}
      <div
        className={`w-full rounded-3xl border px-5 py-8 text-center shadow-lg backdrop-blur-md transition ${
          isBreak
            ? "border-amber-400/35 bg-white/55 dark:border-amber-400/30 dark:bg-slate-900/55"
            : "border-emerald-400/45 bg-white/65 dark:border-emerald-400/35 dark:bg-slate-900/60"
        }`}
      >
        <p
          className={`text-[11px] font-bold uppercase tracking-[0.22em] ${
            isBreak ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {isBreak ? "Active Study (Paused)" : "Active Study Time"}
        </p>
        <div className="mt-2 font-mono text-5xl font-black tracking-tight tabular-nums text-slate-900 dark:text-white sm:text-7xl">
          {formatStopwatch(workingSeconds)}
        </div>
      </div>

      {/* BREAK BOX — DIRECTLY BELOW, SMALLER */}
      <div
        className={`mx-auto w-full max-w-md rounded-2xl border px-4 py-3 text-center shadow-sm backdrop-blur-md ${
          isBreakOverdue
            ? "border-rose-400/60 bg-rose-100/75 text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/60 dark:text-rose-200"
            : isBreak
              ? "border-amber-400/50 bg-amber-50/75 text-amber-900 dark:border-amber-400/40 dark:bg-amber-950/45 dark:text-amber-200"
              : "border-slate-900/10 bg-white/45 text-slate-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
        }`}
      >
        {isBreakOverdue ? (
          <>
            <p className="text-[10px] font-bold uppercase tracking-widest">
              Break Overdue (45m Limit)
            </p>
            <p className="mt-0.5 font-mono text-xl font-extrabold tabular-nums">
              +{formatStopwatch(Math.max(0, breakElapsedSeconds - BREAK_LIMIT_SECONDS))} over limit
            </p>
          </>
        ) : isBreak ? (
          <>
            <p className="text-[10px] font-bold uppercase tracking-widest">
              Break Remaining (45m Limit)
            </p>
            <p className="mt-0.5 font-mono text-2xl font-extrabold tabular-nums">
              {formatStopwatch(breakRemainingSeconds)}
            </p>
          </>
        ) : (
          <p className="text-[11px] font-semibold">
            Break Allowance: <span className="font-mono font-bold">45:00</span> remaining when you step out
          </p>
        )}
      </div>
    </section>
  );
}