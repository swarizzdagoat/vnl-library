"use client";

import React, { useEffect, useState } from "react";

export function TakshashilaSplash({ subtitle = "VN Lahoti Vidyarthi Bhavan" }: { subtitle?: string }) {
  const [phase, setPhase] = useState<"in" | "out" | "done">("in");

  useEffect(() => {
    const outTimer = setTimeout(() => setPhase("out"), 2450);
    const doneTimer = setTimeout(() => setPhase("done"), 3050);
    return () => {
      clearTimeout(outTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  if (phase === "done") return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#f6f5f2] px-6 transition-opacity duration-500 ease-out dark:bg-slate-950 ${
        phase === "out" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <img
        src="/mvpm-emblem.png"
        alt="MVPM"
        className="mb-4 h-16 w-16 object-contain opacity-95"
      />
      <div
        className="animate-taksh-word text-5xl font-bold tracking-wide text-slate-900 dark:text-slate-100 sm:text-6xl"
        style={{ fontFamily: "'Noto Serif Devanagari', Georgia, serif" }}
      >
        तक्षशिला
      </div>
      <div className="mt-3 h-[3px] w-36 overflow-hidden rounded-full bg-orange-200/70 dark:bg-orange-900/40">
        <div className="animate-taksh-line h-full w-full origin-center rounded-full bg-gradient-to-r from-amber-500 via-orange-600 to-amber-500" />
      </div>
      <p className="animate-taksh-sub mt-3 text-xs font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400 sm:text-sm">
        {subtitle}
      </p>

      <p className="animate-taksh-sub absolute bottom-[25vh] text-xs font-medium tracking-[0.2em] text-slate-500 dark:text-slate-400 sm:text-sm">
        made by swarizz
      </p>
    </div>
  );
}