"use client";
import { DailyFocusQuote, StudentAmbientShell, StudyModeGraphic } from "@/components/student/AmbientStudentTheme";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Coffee, LogOut, Play, Search } from "lucide-react";
import { computeSessionDurations, formatStopwatch } from "@/lib/time";
import type { SeatRecord, SessionRecord } from "@/types/database";

export function QrSeatGate({
  libraryName,
  seatNumber,
}: {
  libraryName: string;
  seatNumber: string;
}) {
  const router = useRouter();
  const [seat, setSeat] = useState<SeatRecord | null>(null);
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [rollInput, setRollInput] = useState("");
  const [verifiedStudent, setVerifiedStudent] = useState<{
    roll_number: string;
    full_name: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [tickNowMs, setTickNowMs] = useState(() => Date.now());

  const loadState = useCallback(async () => {
    try {
      const [seatsRes, currRes] = await Promise.all([
        fetch("/api/seats", { cache: "no-store" }),
        fetch("/api/sessions/current", { cache: "no-store" }),
      ]);
      const seatsData = await seatsRes.json();
      const allSeats: SeatRecord[] = seatsData.seats ?? [];
      const found = allSeats.find(
        (s) => s.seat_number.toLowerCase() === seatNumber.trim().toLowerCase()
      );
      setSeat(found ?? null);

      const currData = await currRes.json();
      if (currData.serverNow) {
        setClockOffsetMs(new Date(currData.serverNow).getTime() - Date.now());
      }
      const currSess: SessionRecord | null = currData.session ?? null;
      if (currSess && (currSess.status === "WORKING" || currSess.status === "ON_BREAK")) {
        setSession(currSess);
      } else {
        setSession(null);
      }
    } catch {
      setErrorMsg("Unable to connect right now. Please refresh.");
    } finally {
      setLoading(false);
    }
  }, [seatNumber]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  useEffect(() => {
    const id = setInterval(() => setTickNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rollInput.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    setVerifiedStudent(null);
    try {
      const res = await fetch("/api/students/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rollNumber: rollInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Roll number not found.");
        return;
      }
      setVerifiedStudent({
        roll_number: data.rollNumber,
        full_name: data.fullName,
      });
    } catch {
      setErrorMsg("Network error while checking roll number.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckIn = async () => {
    if (!seat || !verifiedStudent) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/sessions/occupy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seatId: seat.id,
          rollNumber: verifiedStudent.roll_number,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not check In.");
        return;
      }
      await loadState();
    } catch {
      setErrorMsg("Unable to check In. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleBreakToggle = async (action: "start" | "end") => {
    if (!session) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/sessions/break/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id }),
      });
      if (!res.ok) {
        const data = await res.json();
        setErrorMsg(data.error || "Action failed.");
      }
      await loadState();
    } finally {
      setSubmitting(false);
    }
  };

  const handleExit = async () => {
    if (!session) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/sessions/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id }),
      });
      if (!res.ok) {
        const data = await res.json();
        setErrorMsg(data.error || "Could not exit session.");
        return;
      }
      router.replace("/thank-you");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResume = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seat || !rollInput.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/sessions/resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seatNumber: seat.seat_number,
          rollNumber: rollInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not resume session.");
        return;
      }
      setRollInput("");
      await loadState();
    } catch {
      setErrorMsg("Unable to resume session right now.");
    } finally {
      setSubmitting(false);
    }
  };

  const nowMs = tickNowMs + clockOffsetMs;
  let durations = null;
  if (session) {
    const openBreak = (session.breaks ?? []).find((b) => !b.ended_at);
    durations = computeSessionDurations({
      startedAt: session.started_at,
      endedAt: null,
      status: session.status,
      completedBreakSeconds: session.total_break_seconds,
      activeBreakStartedAt: openBreak?.started_at ?? null,
      nowMs,
    });
  }

  return (
    <StudentAmbientShell libraryName={libraryName}>
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/mvpm-logo.png"
            alt="MVPM Logo"
            className="mb-2 h-10 w-auto rounded-lg bg-white/90 px-2 py-1 object-contain shadow-sm"
          />
          <h1 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
            {libraryName}
          </h1>
          <p className="mt-1 rounded-full border border-slate-900/10 bg-white/60 px-3 py-0.5 font-mono text-xs font-bold text-slate-800 backdrop-blur-sm dark:border-white/15 dark:bg-white/10 dark:text-amber-200">
            Seat {seatNumber}
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loading ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading desk...</p>
        ) : session ? (
          <div className="space-y-4">
            <StudyModeGraphic isBreak={session.status !== "WORKING"} />
            <div className="rounded-2xl border border-slate-900/10 bg-white/60 p-4 text-center shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-white/[0.06]">
              <span
                className={`inline-block rounded-full px-3 py-1 text-xs font-bold uppercase ${
                  session.status === "WORKING"
                    ? "bg-emerald-600 text-white"
                    : "bg-amber-500 text-amber-950"
                }`}
              >
                {session.status === "WORKING" ? "In" : "On Break"}
              </span>
              <p className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                {session.student_name_snapshot}
              </p>
              <p className="font-mono text-xs text-slate-600 dark:text-slate-300">
                Seat {session.seat_number_snapshot} - Roll {session.student_roll_snapshot}
              </p>
            </div>

            {durations && (
              <div className="grid grid-cols-1 gap-3 text-center">
                <div className="w-full rounded-3xl border border-emerald-400/45 bg-white/65 px-5 py-7 shadow-lg backdrop-blur-md dark:border-emerald-400/35 dark:bg-slate-900/60">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-300">
                    {session.status === "WORKING" ? "In Time (Active)" : "In Time (Paused)"}
                  </p>
                  <p className="mt-2 font-mono text-5xl font-black tracking-tight tabular-nums text-slate-900 dark:text-white sm:text-6xl">
                    {formatStopwatch(durations.workingSeconds)}
                  </p>
                </div>
                <div className="mx-auto w-full max-w-xs rounded-2xl border border-amber-400/45 bg-amber-50/75 px-4 py-3 shadow-sm backdrop-blur-md dark:border-amber-400/35 dark:bg-amber-950/45">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
                    Break Time
                  </p>
                  <p className="mt-0.5 font-mono text-xl font-extrabold tabular-nums text-amber-900 dark:text-amber-100">
                    {formatStopwatch(durations.totalBreakSeconds)}
                  </p>
                </div>
              </div>
            )}

            <DailyFocusQuote />

            <div className="space-y-2.5">
              {session.status === "WORKING" ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleBreakToggle("start")}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3 text-sm font-bold text-amber-950 transition hover:bg-amber-400 disabled:opacity-50"
                >
                  <Coffee className="h-4 w-4" />
                  Take Break
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleBreakToggle("end")}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                >
                  <Play className="h-4 w-4" />
                  Back In
                </button>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={handleExit}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 py-3 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                Exit
              </button>
            </div>
          </div>
        ) : !seat ? (
          <p className="py-6 text-center text-sm text-slate-600">
            Seat {seatNumber} was not found.
          </p>
        ) : seat.status !== "EMPTY" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center text-xs text-amber-900">
              Seat <strong>{seat.seat_number}</strong> is currently occupied. If this is your desk, enter your Roll Number to resume your session.
            </div>
            <form onSubmit={handleResume} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={rollInput}
                  onChange={(e) => setRollInput(e.target.value)}
                  placeholder="Your Roll No."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-sm font-semibold text-slate-900 outline-none focus:border-orange-500"
                />
                <button
                  type="submit"
                  disabled={submitting || !rollInput.trim()}
                  className="inline-flex shrink-0 items-center rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {submitting ? "..." : "Resume"}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            <form onSubmit={handleLookup} className="space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                Enter Roll Number
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={rollInput}
                  onChange={(e) => {
                    setRollInput(e.target.value);
                    setVerifiedStudent(null);
                  }}
                  placeholder="e.g. 25004"
                  autoFocus
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-sm font-semibold text-slate-900 outline-none focus:border-orange-500"
                />
                <button
                  type="submit"
                  disabled={submitting || !rollInput.trim()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" />
                  Verify
                </button>
              </div>
            </form>

            {verifiedStudent && (
              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Verified Student
                </div>
                <p className="text-base font-extrabold text-slate-900">
                  {verifiedStudent.full_name}
                </p>
                <p className="font-mono text-xs text-slate-600">
                  Roll No: {verifiedStudent.roll_number}
                </p>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCheckIn}
                  className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {submitting ? "Checking In..." : "In"}
                </button>
              </div>
            )}
          </div>
        )}
    
      
    </div>
          <p className="mx-auto mt-4 w-full max-w-lg pr-1 text-right text-[11px] font-medium tracking-[0.14em] text-slate-500/80 dark:text-slate-300/60">-swarizz</p>
    </StudentAmbientShell>
  );
}
