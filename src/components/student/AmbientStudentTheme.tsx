"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Moon, Sun } from "lucide-react";

type TimePhase = "dawn" | "morning" | "afternoon" | "evening" | "night";

function getISTHour(): number {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.getUTCHours();
}

function getTimePhase(hour: number): TimePhase {
  if (hour >= 5 && hour < 7) return "dawn";
  if (hour >= 7 && hour < 11) return "morning";
  if (hour >= 11 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 20) return "evening";
  return "night";
}

const DAILY_QUOTES = [
  "Your future self will thank you for this hour of deep study.",
  "Discipline today builds freedom tomorrow.",
  "Silence builds success. One focused page at a time.",
  "Small daily progress compounds into extraordinary results.",
  "Stay steady — consistency beats intensity every single time.",
  "Guard your focus like it is your most valuable asset.",
  "Finish what you started this session. Make it count.",
];

export function useStudentTheme() {
  const [dark, setDark] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("vnl_student_theme");
      if (saved === "light") {
        setDark(false);
        document.documentElement.classList.remove("dark");
      } else {
        setDark(true);
        document.documentElement.classList.add("dark");
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggle = () => {
    setDark((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("vnl_student_theme", next ? "dark" : "light");
      } catch {
        // ignore storage errors
      }
      if (next) {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      return next;
    });
  };

  return { dark, toggle };
}

function SceneryLayer({ phase, dark }: { phase: TimePhase; dark: boolean }) {
  const stars = useMemo(
    () => [
      { top: "10%", left: "12%", delay: "0s", size: 2.5 },
      { top: "18%", left: "78%", delay: "0.7s", size: 2 },
      { top: "24%", left: "34%", delay: "1.3s", size: 1.8 },
      { top: "14%", left: "58%", delay: "1.8s", size: 2.2 },
      { top: "32%", left: "88%", delay: "0.4s", size: 2 },
      { top: "38%", left: "8%", delay: "1.1s", size: 2.4 },
      { top: "48%", left: "68%", delay: "2.1s", size: 1.6 },
      { top: "28%", left: "92%", delay: "1.5s", size: 1.8 },
      { top: "55%", left: "18%", delay: "0.9s", size: 1.6 },
      { top: "62%", left: "82%", delay: "2.4s", size: 2 },
    ],
    []
  );

  // DAWN (5:00 - 6:59 AM IST): low sunrise glow on horizon + soft stars fading out
  if (phase === "dawn") {
    return (
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        {stars.slice(0, 5).map((s, i) => (
          <span
            key={i}
            className="vnl-animate-twinkle absolute rounded-full bg-amber-100/55"
            style={{
              top: s.top,
              left: s.left,
              width: s.size,
              height: s.size,
              animationDelay: s.delay,
            }}
          />
        ))}
        {/* Low rising sun glow along horizon */}
        <div
          className="vnl-animate-float absolute bottom-8 left-1/2 h-52 w-52 -translate-x-1/2 rounded-full blur-2xl"
          style={{
            background: dark
              ? "radial-gradient(circle, rgba(253,186,116,0.5), rgba(244,114,182,0.18), transparent 72%)"
              : "radial-gradient(circle, rgba(254,240,138,0.75), rgba(251,146,60,0.32), transparent 72%)",
          }}
        />
        <div className="vnl-animate-drift absolute left-[12%] top-[24%] h-7 w-28 rounded-full bg-rose-100/35 blur-[1px]" />
        <svg
          className="absolute bottom-0 left-0 h-20 w-full opacity-[0.14]"
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
        >
          <path d="M0,120 Q360,55 720,105 T1440,85 L1440,160 L0,160 Z" fill={dark ? "#312e81" : "#fb923c"} />
        </svg>
      </div>
    );
  }

  // NIGHT (8:00 PM - 4:59 AM IST) or Dark Mode during Afternoon
  if (phase === "night" || (dark && phase === "afternoon")) {
    return (
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        {stars.map((s, i) => (
          <span
            key={i}
            className="vnl-animate-twinkle absolute rounded-full bg-amber-100/80"
            style={{
              top: s.top,
              left: s.left,
              width: s.size,
              height: s.size,
              animationDelay: s.delay,
              boxShadow: "0 0 8px rgba(254,243,199,0.7)",
            }}
          />
        ))}
        <div className="vnl-animate-float absolute right-[10%] top-[10%] opacity-80">
          <svg width="46" height="46" viewBox="0 0 48 48" fill="none">
            <path
              d="M32 30.5A14 14 0 0 1 17.5 16c0-2.6.7-5 1.9-7.1A15 15 0 1 0 39.1 28.6a13.9 13.9 0 0 1-7.1 1.9Z"
              fill="#fde68a"
              fillOpacity="0.85"
            />
          </svg>
        </div>
        <svg
          className="absolute bottom-0 left-0 h-20 w-full opacity-[0.12]"
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
        >
          <path d="M0,120 Q360,40 720,100 T1440,85 L1440,160 L0,160 Z" fill="#0f172a" />
          <path d="M0,140 Q480,85 960,125 T1440,105 L1440,160 L0,160 Z" fill="#020617" />
        </svg>
      </div>
    );
  }

  // EVENING (5:00 - 7:59 PM IST): golden-hour sunset
  if (phase === "evening") {
    return (
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div
          className="vnl-animate-float absolute bottom-14 left-1/2 h-44 w-44 -translate-x-1/2 rounded-full blur-2xl"
          style={{
            background: dark
              ? "radial-gradient(circle, rgba(251,146,60,0.45), rgba(236,72,153,0.12), transparent 70%)"
              : "radial-gradient(circle, rgba(251,191,36,0.55), rgba(249,115,22,0.18), transparent 70%)",
          }}
        />
        <svg
          className="absolute bottom-0 left-0 h-20 w-full opacity-[0.15]"
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
        >
          <path d="M0,115 Q320,55 680,105 T1440,75 L1440,160 L0,160 Z" fill={dark ? "#1e1b4b" : "#9a3412"} />
          <path d="M0,138 Q500,90 980,130 T1440,110 L1440,160 L0,160 Z" fill={dark ? "#090d1f" : "#431407"} />
        </svg>
      </div>
    );
  }

  // BRIGHT MORNING (7:00 - 10:59 AM IST) & DAYTIME AFTERNOON
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div
        className="vnl-animate-float absolute right-[12%] top-[9%] h-24 w-24 rounded-full"
        style={{
          background:
            phase === "morning"
              ? dark
                ? "radial-gradient(circle, rgba(254,240,138,0.65) 20%, rgba(253,186,116,0.28) 55%, transparent 75%)"
                : "radial-gradient(circle, #fef08a 25%, rgba(253,186,116,0.45) 55%, transparent 75%)"
              : "radial-gradient(circle, #fde047 25%, rgba(254,240,138,0.35) 55%, transparent 75%)",
        }}
      />
      <div className="vnl-animate-drift absolute left-[8%] top-[16%] h-9 w-32 rounded-full bg-white/40 blur-[1px]" />
      <div
        className="vnl-animate-drift absolute right-[18%] top-[28%] h-7 w-24 rounded-full bg-white/30 blur-[1px]"
        style={{ animationDelay: "4s" }}
      />
      <svg
        className="absolute bottom-0 left-0 h-20 w-full opacity-[0.12]"
        viewBox="0 0 1440 160"
        preserveAspectRatio="none"
      >
        <path d="M0,125 Q400,65 820,110 T1440,95 L1440,160 L0,160 Z" fill={phase === "morning" ? "#38bdf8" : "#0284c7"} />
      </svg>
    </div>
  );
}

export function StudyModeGraphic({ isBreak }: { isBreak: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center py-2">
      <span
        className={`text-[10px] font-bold uppercase tracking-[0.22em] ${
          isBreak ? "text-amber-500 dark:text-amber-300" : "text-emerald-600 dark:text-emerald-300"
        }`}
      >
        {isBreak ? "Break Active" : "Focus Mode"}
      </span>

      <div className="vnl-animate-float relative mt-2 flex items-center justify-center">
        {isBreak ? (
          <svg width="78" height="70" viewBox="0 0 80 72" fill="none" aria-hidden="true">
            <path className="vnl-animate-steam" d="M28 20 C26 14, 32 10, 30 4" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />
            <path className="vnl-animate-steam" style={{ animationDelay: "0.5s" }} d="M40 18 C38 12, 44 8, 42 2" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" />
            <path className="vnl-animate-steam" style={{ animationDelay: "1s" }} d="M52 20 C50 14, 56 10, 54 4" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="18" y="26" width="38" height="28" rx="8" stroke="#f59e0b" strokeWidth="3" fill="rgba(245,158,11,0.12)" />
            <path d="M56 32 H62 A6 6 0 0 1 62 46 H56" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
            <line x1="12" y1="60" x2="66" y2="60" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
          </svg>
        ) : (
          <svg width="86" height="68" viewBox="0 0 90 70" fill="none" aria-hidden="true">
            <path d="M45 6 L20 34 H70 L45 6Z" fill="rgba(52,211,153,0.12)" />
            <circle cx="45" cy="12" r="4.5" fill="#fde047" />
            <path d="M12 52 C24 44, 36 44, 45 50 C54 44, 66 44, 78 52 V34 C66 28, 54 28, 45 34 C36 28, 24 28, 12 34 Z" stroke="#34d399" strokeWidth="2.8" strokeLinejoin="round" fill="rgba(16,185,129,0.12)" />
            <line x1="45" y1="34" x2="45" y2="52" stroke="#34d399" strokeWidth="2.5" />
            <line x1="16" y1="58" x2="74" y2="58" stroke="#6ee7b7" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.6" />
          </svg>
        )}
      </div>
    </div>
  );
}

export function DailyFocusQuote() {
  const quote = useMemo(() => {
    const dayIndex = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
    return DAILY_QUOTES[dayIndex % DAILY_QUOTES.length];
  }, []);

  return (
    <div className="rounded-2xl border border-slate-900/10 bg-white/60 p-4 text-left shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-white/[0.06]">
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-600 dark:text-amber-300">
        Daily Focus
      </p>
      <p className="mt-1 text-xs font-medium italic leading-relaxed text-slate-700 dark:text-slate-200">
        &ldquo;{quote}&rdquo;
      </p>
    </div>
  );
}

export function StudentAmbientShell({
  libraryName,
  children,
}: {
  libraryName: string;
  children: React.ReactNode;
}) {
  const { dark, toggle } = useStudentTheme();
  const [phase, setPhase] = useState<TimePhase>(() => getTimePhase(getISTHour()));

  useEffect(() => {
    const id = setInterval(() => setPhase(getTimePhase(getISTHour())), 60_000);
    return () => clearInterval(id);
  }, []);

  const bgGradient = useMemo(() => {
    if (dark) {
      if (phase === "dawn") return "from-[#1e1b3a] via-[#4a2b49] to-[#2e1e36]";
      if (phase === "morning") return "from-[#0f2942] via-[#1a3a5c] to-[#112233]";
      if (phase === "afternoon") return "from-[#0f2238] via-[#132f4c] to-[#0b1220]";
      if (phase === "evening") return "from-[#1c1635] via-[#3a2042] to-[#111322]";
      return "from-[#0b1026] via-[#131a3a] to-[#090d1f]";
    }
    if (phase === "dawn") return "from-[#c7d2fe] via-[#fbcfe8] to-[#fed7aa]";
    if (phase === "morning") return "from-[#bae6fd] via-[#e0f2fe] to-[#fef9c3]";
    if (phase === "afternoon") return "from-[#e0f2fe] via-[#f0f9ff] to-[#fefce8]";
    if (phase === "evening") return "from-[#fed7aa] via-[#fbcfe8] to-[#c7d2fe]";
    return "from-[#e2e8f0] via-[#cbd5e1] to-[#e0e7ff]";
  }, [dark, phase]);

  return (
    <div
      className={`relative isolate min-h-screen w-full overflow-x-hidden bg-gradient-to-b ${bgGradient} text-slate-900 transition-colors duration-700 dark:text-white`}
    >
      <SceneryLayer phase={phase} dark={dark} />

      <header className="relative z-10 w-full border-b border-slate-900/10 bg-white/40 backdrop-blur-md dark:border-white/10 dark:bg-slate-950/35">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-extrabold uppercase tracking-[0.14em] text-slate-900 dark:text-white">
              {libraryName}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              Live
            </span>
            <button
              type="button"
              onClick={toggle}
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-900/15 bg-white/70 text-slate-800 shadow-sm transition hover:scale-105 dark:border-white/20 dark:bg-white/10 dark:text-amber-200"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="overflow-hidden border-t border-slate-900/5 py-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-amber-700/80 dark:border-white/5 dark:text-amber-300/85">
          <div className="vnl-animate-marquee">
            <span className="mx-6">• Work in Progress • Silence Builds Success • Stay Focused</span>
            <span className="mx-6">• Work in Progress • Silence Builds Success • Stay Focused</span>
            <span className="mx-6">• Work in Progress • Silence Builds Success • Stay Focused</span>
            <span className="mx-6">• Work in Progress • Silence Builds Success • Stay Focused</span>
          </div>
        </div>
      </header>

      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-col px-4 py-6 pb-28">
        {children}
      </div>
    </div>
  );
}