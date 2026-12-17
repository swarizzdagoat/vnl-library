"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Coffee,
  Hash,
  KeyRound,
  LogOut,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  BREAK_LIMIT_SECONDS,
  computeSessionDurations,
  formatDurationLong,
  formatStopwatch,
  formatTimeIST,
} from "@/lib/time";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { SeatRecord, SessionRecord } from "@/types/database";

type ScreenMode = "LOADING" | "SEAT_GRID" | "ACTIVE_SESSION" | "SUMMARY";

interface SessionSummary {
  student_name: string;
  roll_number: string;
  seat_number: string;
  started_at: string;
  ended_at: string;
  total_session_seconds: number;
  total_working_seconds: number;
  total_break_seconds: number;
  break_count: number;
}

export function StudentPortal({
  libraryName,
  initialSeatNumber,
}: {
  libraryName: string;
  initialSeatNumber?: string;
}) {
  const [mode, setMode] = useState<ScreenMode>("LOADING");
  const [splashPhase, setSplashPhase] = useState<
    "ENTERING" | "VISIBLE" | "EXITING" | "DONE"
  >("ENTERING");

  const [seats, setSeats] = useState<SeatRecord[]>([]);
  const [activeSession, setActiveSession] = useState<SessionRecord | null>(
    null,
  );
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [tickNowMs, setTickNowMs] = useState(() => Date.now());

  // Target seat for Roll Number popup
  const [selectedSeat, setSelectedSeat] = useState<SeatRecord | null>(null);
  const [rollInput, setRollInput] = useState("");
  const [verifiedStudent, setVerifiedStudent] = useState<{
    rollNumber: string;
    fullName: string;
  } | null>(null);
  const [popupError, setPopupError] = useState<string | null>(null);
  const [initialSeatHandled, setInitialSeatHandled] = useState(false);

  // Double confirmations
  const [breakStep, setBreakStep] = useState<0 | 1 | 2>(0);
  const [endStep, setEndStep] = useState<0 | 1 | 2>(0);

  // Cross-device recovery modal
  const [showRecoverModal, setShowRecoverModal] = useState(false);
  const [recoverSeat, setRecoverSeat] = useState("");
  const [recoverCode, setRecoverCode] = useState("");

  useEffect(() => {
    const enterTimer = setTimeout(() => setSplashPhase("VISIBLE"), 40);
    const exitTimer = setTimeout(() => setSplashPhase("EXITING"), 1900);
    const doneTimer = setTimeout(() => setSplashPhase("DONE"), 2550);
    return () => {
      clearTimeout(enterTimer);
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  const syncClock = useCallback((serverNow?: string) => {
    if (!serverNow) return;
    const serverMs = new Date(serverNow).getTime();
    if (!Number.isNaN(serverMs)) {
      setClockOffsetMs(serverMs - Date.now());
    }
  }, []);

  const fetchSeats = useCallback(async (): Promise<SeatRecord[]> => {
    try {
      const res = await fetch("/api/seats", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load seats");
      const data = await res.json();
      const loaded: SeatRecord[] = data.seats || [];
      setSeats(loaded);
      syncClock(data.serverNow);
      setIsOffline(false);
      return loaded;
    } catch {
      setIsOffline(true);
      return [];
    }
  }, [syncClock]);

  const fetchCurrentSession = useCallback(async () => {
    try {
      const res = await fetch("/api/sessions/current", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to check session");
      const data = await res.json();
      syncClock(data.serverNow);
      setIsOffline(false);

      if (
        data.session &&
        (data.session.status === "WORKING" ||
          data.session.status === "ON_BREAK")
      ) {
        setActiveSession(data.session);
        setMode("ACTIVE_SESSION");
        return true;
      }

      if (data.session && data.session.status === "ADMIN_TERMINATED") {
        setActiveSession(null);
        setBreakStep(0);
        setEndStep(0);
        setMode("SEAT_GRID");
        setErrorMsg(
          `Your previous session on Seat ${data.session.seat_number_snapshot} was ended by an administrator${
            data.session.admin_termination_reason
              ? `: ${data.session.admin_termination_reason}`
              : "."
          }`,
        );
        return false;
      }

      // If this device had an active session that ended or moved to another device:
      setActiveSession((prev) => {
        if (prev) {
          setBreakStep(0);
          setEndStep(0);
          setMode("SEAT_GRID");
          setErrorMsg("Your session has ended or was moved to another device.");
        }
        return null;
      });
      return false;
    } catch {
      setIsOffline(true);
      return false;
    }
  }, [syncClock]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const recovered = await fetchCurrentSession();
      const loadedSeats = await fetchSeats();
      if (!mounted || recovered) return;

      setMode("SEAT_GRID");
      if (initialSeatNumber && !initialSeatHandled) {
        setInitialSeatHandled(true);
        const match = loadedSeats.find(
          (s) =>
            s.seat_number.toLowerCase() === initialSeatNumber.toLowerCase(),
        );
        if (!match) {
          setErrorMsg(`Seat ${initialSeatNumber} was not found.`);
        } else if (match.status !== "EMPTY") {
          setErrorMsg(
            `Seat ${match.seat_number} is currently ${
              match.status === "ON_BREAK" ? "on break" : "occupied"
            }. Please select an empty seat below.`,
          );
        } else {
          setSelectedSeat(match);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [fetchCurrentSession, fetchSeats, initialSeatNumber, initialSeatHandled]);

  useEffect(() => {
    const id = setInterval(() => setTickNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      fetchCurrentSession();
      fetchSeats();
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [fetchCurrentSession, fetchSeats]);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel("student-seats-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "seats" },
        () => {
          fetchSeats();
          if (mode === "ACTIVE_SESSION") fetchCurrentSession();
        },
      )
      .subscribe();

    const pollId = setInterval(() => {
      if (mode === "SEAT_GRID") fetchSeats();
      if (mode === "ACTIVE_SESSION") fetchCurrentSession();
    }, 10_000);

    return () => {
      clearInterval(pollId);
      supabase.removeChannel(channel);
    };
  }, [fetchSeats, fetchCurrentSession, mode]);

  const openSeatPopup = (seat: SeatRecord) => {
    setSelectedSeat(seat);
    setRollInput("");
    setVerifiedStudent(null);
    setPopupError(null);
  };

  const closeSeatPopup = () => {
    setSelectedSeat(null);
    setRollInput("");
    setVerifiedStudent(null);
    setPopupError(null);
  };

  const handleLookupRoll = async (e: React.FormEvent) => {
    e.preventDefault();
    setPopupError(null);
    setActionLoading(true);
    try {
      const res = await fetch("/api/students/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rollNumber: rollInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPopupError(data.error || "Roll number not found.");
        return;
      }
      setVerifiedStudent({
        rollNumber: data.rollNumber,
        fullName: data.fullName,
      });
    } catch {
      setPopupError("Network error while verifying roll number.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleOccupySeat = async () => {
    if (!selectedSeat || !verifiedStudent) return;
    setActionLoading(true);
    setPopupError(null);
    try {
      const res = await fetch("/api/sessions/occupy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seatId: selectedSeat.id,
          rollNumber: verifiedStudent.rollNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPopupError(data.error || "Could not occupy seat.");
        await fetchSeats();
        if (data.code === "ALREADY_ACTIVE_SESSION") {
          closeSeatPopup();
          await fetchCurrentSession();
        }
        return;
      }
      closeSeatPopup();
      await fetchCurrentSession();
    } catch {
      setPopupError("Network error. Please try again.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmBreak = async () => {
    if (!activeSession) return;
    setActionLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/sessions/break/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: activeSession.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBreakStep(0);
        setErrorMsg(data.error || "Failed to start break.");
        await fetchCurrentSession();
        return;
      }
      setBreakStep(0);
      await fetchCurrentSession();
    } catch {
      setErrorMsg("Network error while starting break.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReturnFromBreak = async () => {
    if (!activeSession) return;
    setActionLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/sessions/break/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: activeSession.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to resume session.");
        await fetchCurrentSession();
        return;
      }
      await fetchCurrentSession();
    } catch {
      setErrorMsg("Network error while resuming session.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmEndSession = async () => {
    if (!activeSession) return;
    setActionLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/sessions/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: activeSession.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEndStep(0);
        setErrorMsg(data.error || "Failed to end session.");
        await fetchCurrentSession();
        return;
      }
      setEndStep(0);
      setActiveSession(null);
      setSummary({
        student_name: data.student_name,
        roll_number: data.roll_number || activeSession.student_roll_snapshot,
        seat_number: data.seat_number,
        started_at: data.started_at,
        ended_at: data.ended_at,
        total_session_seconds: data.total_session_seconds,
        total_working_seconds: data.total_working_seconds,
        total_break_seconds: data.total_break_seconds,
        break_count: data.break_count,
      });
      setMode("SUMMARY");
      await fetchSeats();
    } catch {
      setErrorMsg("Network error while ending session.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRecoverSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/sessions/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seatNumber: recoverSeat.trim(),
          recoveryCode: recoverCode.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not recover session.");
        return;
      }
      setShowRecoverModal(false);
      setRecoverSeat("");
      setRecoverCode("");
      await fetchCurrentSession();
    } catch {
      setErrorMsg("Network error during recovery.");
    } finally {
      setActionLoading(false);
    }
  };

  const authoritativeNowMs = tickNowMs + clockOffsetMs;

  const liveDurations = useMemo(() => {
    if (!activeSession) return null;
    const openBreak = (activeSession.breaks ?? []).find((b) => !b.ended_at);
    return computeSessionDurations({
      startedAt: activeSession.started_at,
      endedAt: activeSession.ended_at,
      status: activeSession.status,
      completedBreakSeconds: activeSession.total_break_seconds,
      activeBreakStartedAt: openBreak?.started_at ?? null,
      nowMs: authoritativeNowMs,
    });
  }, [activeSession, authoritativeNowMs]);

  const seatCounts = useMemo(() => {
    const empty = seats.filter((s) => s.status === "EMPTY").length;
    const working = seats.filter((s) => s.status === "WORKING").length;
    const onBreak = seats.filter((s) => s.status === "ON_BREAK").length;
    return { total: seats.length, empty, working, onBreak };
  }, [seats]);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-4xl flex-col px-4 py-6">
      {splashPhase !== "DONE" && (
        <div
          className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white transition-all duration-700 ease-out ${
            splashPhase === "EXITING"
              ? "pointer-events-none opacity-0"
              : "opacity-100"
          }`}
        >
          <div
            className={`px-6 text-center transition-all duration-700 ease-out ${
              splashPhase === "ENTERING"
                ? "translate-y-3 scale-95 opacity-0"
                : splashPhase === "VISIBLE"
                  ? "translate-y-0 scale-100 opacity-100"
                  : "-translate-y-2 scale-105 opacity-0"
            }`}
          >
            <h1 className="font-display text-4xl font-bold tracking-[0.22em] text-white sm:text-6xl">
              VNL LIBRARY
            </h1>
            <div
              className={`mx-auto mt-4 h-0.5 bg-amber-400/80 transition-all duration-700 ease-out ${
                splashPhase === "VISIBLE" ? "w-32 opacity-100" : "w-0 opacity-0"
              }`}
            />
          </div>

          <span
            className={`fixed bottom-7 right-6 text-sm font-medium tracking-wider text-slate-300 transition-opacity duration-700 sm:bottom-8 sm:right-8 sm:text-base ${
              splashPhase === "VISIBLE" ? "opacity-100" : "opacity-0"
            }`}
          >
            made by swarizz
          </span>
        </div>
      )}

      {/* Header */}
      <header className="mb-6 flex items-center justify-between border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              {libraryName}
            </h1>
            <p className="text-xs text-slate-500">Student Seat Portal</p>
          </div>
        </div>
        {isOffline && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
            <WifiOff className="h-3.5 w-3.5" /> Reconnecting...
          </span>
        )}
      </header>

      {errorMsg && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div className="flex-1">{errorMsg}</div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-semibold text-red-700 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* LOADING */}
      {mode === "LOADING" && (
        <div className="flex flex-1 flex-col items-center justify-center py-20 text-slate-500">
          <RefreshCw className="h-7 w-7 animate-spin text-slate-400" />
          <p className="mt-3 text-sm">Checking your library session...</p>
        </div>
      )}

      {/* SEAT GRID */}
      {mode === "SEAT_GRID" && (
        <main className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Select an Empty Seat or Scan a Desk QR
              </p>
              <p className="text-xs text-slate-500">
                You will be asked for your Roll Number to occupy a desk.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRecoverModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Recover Session
            </button>
          </div>

          {/* Status Legend */}
          <div className="grid grid-cols-3 gap-2.5 text-center text-xs font-medium sm:gap-4">
            <div className="rounded-xl border border-slate-300 bg-slate-100 p-2.5 text-slate-800">
              <span className="block text-lg font-bold">
                {seatCounts.empty}
              </span>
              Empty (Gray)
            </div>
            <div className="rounded-xl border border-emerald-500 bg-emerald-50 p-2.5 text-emerald-900">
              <span className="block text-lg font-bold">
                {seatCounts.working}
              </span>
              Working (Green)
            </div>
            <div className="rounded-xl border border-amber-400 bg-amber-50 p-2.5 text-amber-950">
              <span className="block text-lg font-bold">
                {seatCounts.onBreak}
              </span>
              On Break (Yellow)
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
            {seats.map((seat) => {
              const isEmpty = seat.status === "EMPTY";
              const isWorking = seat.status === "WORKING";
              const cardStyles = isEmpty
                ? "border-slate-300 bg-slate-100 text-slate-900 hover:border-slate-900 hover:bg-white cursor-pointer"
                : isWorking
                  ? "border-emerald-500 bg-emerald-50 text-emerald-950 cursor-not-allowed opacity-90"
                  : "border-amber-400 bg-amber-50 text-amber-950 cursor-not-allowed opacity-90";

              const badgeStyles = isEmpty
                ? "bg-slate-600 text-white"
                : isWorking
                  ? "bg-emerald-600 text-white"
                  : "bg-amber-400 text-slate-950";

              return (
                <button
                  key={seat.id}
                  type="button"
                  disabled={!isEmpty}
                  onClick={() => isEmpty && openSeatPopup(seat)}
                  className={`flex min-h-[92px] flex-col justify-between rounded-xl border-2 p-3 text-left transition ${cardStyles}`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-base font-bold">
                      {seat.seat_number}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${badgeStyles}`}
                    >
                      {seat.status === "ON_BREAK" ? "BREAK" : seat.status}
                    </span>
                  </div>
                  <div className="mt-2 truncate text-xs font-medium">
                    {isEmpty ? (
                      <span className="text-slate-500">Tap to occupy</span>
                    ) : (
                      <span>
                        {seat.current_occupant_name || "Occupied"}
                        {seat.status === "ON_BREAK" ? " (Away)" : ""}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </main>
      )}

      {/* ACTIVE STUDENT SESSION SCREEN */}
      {mode === "ACTIVE_SESSION" && activeSession && liveDurations && (
        <main className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold text-slate-900">
                  Seat {activeSession.seat_number_snapshot}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                    activeSession.status === "ON_BREAK"
                      ? "bg-amber-400 text-slate-950"
                      : "bg-emerald-600 text-white"
                  }`}
                >
                  {activeSession.status === "ON_BREAK" ? "ON BREAK" : "WORKING"}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-slate-600">
                {activeSession.student_name_snapshot} (
                {activeSession.student_roll_snapshot}) • Started{" "}
                {formatTimeIST(activeSession.started_at)} IST
              </p>
            </div>
            <div className="rounded-xl bg-slate-100 px-3 py-1.5 text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Recovery Code
              </p>
              <p className="font-mono text-sm font-bold text-slate-900">
                {activeSession.recovery_code}
              </p>
            </div>
          </div>

          <section
            className={`rounded-2xl border-2 p-6 text-center shadow-sm ${
              activeSession.status === "ON_BREAK"
                ? liveDurations.isBreakOverdue
                  ? "border-red-500 bg-red-50"
                  : "border-amber-400 bg-amber-50"
                : "border-emerald-500 bg-emerald-50"
            }`}
          >
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-600">
              {activeSession.status === "ON_BREAK"
                ? "Working Stopwatch (Paused)"
                : "Active Working Time"}
            </p>
            <div className="mt-2 font-mono text-5xl font-bold tracking-tight text-slate-900 sm:text-6xl">
              {formatStopwatch(liveDurations.workingSeconds)}
            </div>

            {activeSession.status === "ON_BREAK" && (
              <div className="mt-5 rounded-xl border border-amber-300 bg-white p-4">
                {liveDurations.isBreakOverdue ? (
                  <div className="text-red-700">
                    <p className="text-sm font-bold uppercase">
                      Overdue Break — Exceeded 45 Minutes
                    </p>
                    <p className="mt-1 font-mono text-2xl font-bold">
                      +
                      {formatStopwatch(
                        liveDurations.currentBreakElapsedSeconds -
                          BREAK_LIMIT_SECONDS,
                      )}{" "}
                      over limit
                    </p>
                    <p className="mt-1 text-xs text-red-600">
                      The administrator has been alerted. Please return to your
                      seat immediately.
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                      Away:{" "}
                      {formatStopwatch(
                        liveDurations.currentBreakElapsedSeconds,
                      )}{" "}
                      • Remaining (45m limit)
                    </p>
                    <p className="mt-1 font-mono text-3xl font-bold text-amber-700">
                      {formatStopwatch(liveDurations.breakRemainingSeconds)}
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {activeSession.status === "WORKING" ? (
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setBreakStep(1)}
                className="flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-6 py-3.5 text-base font-bold text-slate-950 shadow-sm hover:bg-amber-400 disabled:opacity-50"
              >
                <Coffee className="h-5 w-5" />
                TAKE A BREAK
              </button>
            ) : (
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleReturnFromBreak}
                className="flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl bg-emerald-600 px-6 py-3.5 text-base font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                <Clock className="h-5 w-5" />
                I&apos;M BACK – RESUME SESSION
              </button>
            )}

            <button
              type="button"
              disabled={actionLoading}
              onClick={() => setEndStep(1)}
              className="flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl bg-slate-900 px-6 py-3.5 text-base font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
            >
              <LogOut className="h-5 w-5" />
              END SESSION
            </button>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Break Log</h2>
            {!activeSession.breaks || activeSession.breaks.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                No breaks taken yet.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {activeSession.breaks.map((b, idx) => (
                  <div
                    key={b.id}
                    className={`rounded-xl border p-3.5 text-sm ${
                      b.is_overdue
                        ? "border-red-300 bg-red-50"
                        : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>Break {idx + 1}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                          !b.ended_at
                            ? "bg-amber-200 text-amber-950"
                            : b.is_overdue
                              ? "bg-red-600 text-white"
                              : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {!b.ended_at
                          ? "In Progress"
                          : b.is_overdue
                            ? "Exceeded 45m"
                            : "Completed"}
                      </span>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-slate-700">
                      <li>Started: {formatTimeIST(b.started_at)}</li>
                      <li>
                        Ended:{" "}
                        {b.ended_at ? formatTimeIST(b.ended_at) : "Ongoing"}
                      </li>
                      {b.duration_seconds != null && (
                        <li>
                          Duration: {formatDurationLong(b.duration_seconds)}.
                        </li>
                      )}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      )}

      {/* SUMMARY SCREEN */}
      {mode === "SUMMARY" && summary && (
        <main className="mx-auto my-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-3 text-emerald-700">
            <CheckCircle2 className="h-8 w-8 shrink-0" />
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Session Ended — Thank You!
              </h2>
              <p className="text-sm text-slate-600">
                Seat {summary.seat_number} is now released.
              </p>
            </div>
          </div>

          <dl className="mt-6 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm">
            <div className="flex justify-between py-3">
              <dt className="text-slate-500">Student</dt>
              <dd className="font-semibold text-slate-900">
                {summary.student_name} ({summary.roll_number})
              </dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-500">Seat Number</dt>
              <dd className="font-semibold text-slate-900">
                {summary.seat_number}
              </dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-500">Session Start (IST)</dt>
              <dd className="font-medium text-slate-900">
                {formatTimeIST(summary.started_at)}
              </dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-500">Session End (IST)</dt>
              <dd className="font-medium text-slate-900">
                {formatTimeIST(summary.ended_at)}
              </dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-500">Total Time in Library</dt>
              <dd className="font-semibold text-slate-900">
                {formatDurationLong(summary.total_session_seconds)}
              </dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-500">Total Working Time</dt>
              <dd className="font-bold text-emerald-700">
                {formatDurationLong(summary.total_working_seconds)}
              </dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-500">Total Break Time</dt>
              <dd className="font-medium text-slate-900">
                {formatDurationLong(summary.total_break_seconds)}
              </dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-500">Number of Breaks</dt>
              <dd className="font-medium text-slate-900">
                {summary.break_count}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={() => {
              setSummary(null);
              setMode("SEAT_GRID");
            }}
            className="mt-6 min-h-[48px] w-full rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Back to Seat Map
          </button>
        </main>
      )}

      {/* PER-SEAT ROLL NUMBER POPUP */}
      {selectedSeat && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-xl font-bold text-slate-900">
              Seat {selectedSeat.seat_number}
            </h2>

            {popupError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                {popupError}
              </div>
            )}

            {!verifiedStudent ? (
              <form onSubmit={handleLookupRoll} className="mt-4 space-y-4">
                <p className="text-sm text-slate-600">
                  Enter your Roll Number to occupy Seat{" "}
                  <strong>{selectedSeat.seat_number}</strong>.
                </p>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Roll Number
                  </label>
                  <div className="relative mt-1.5">
                    <Hash className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
                    <input
                      type="text"
                      required
                      autoFocus
                      placeholder="e.g., 2024CS001"
                      value={rollInput}
                      onChange={(e) =>
                        setRollInput(e.target.value.toUpperCase())
                      }
                      className="min-h-[48px] w-full rounded-xl border border-slate-300 pl-10 pr-4 font-mono text-base uppercase focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeSeatPopup}
                    className="min-h-[48px] rounded-xl border border-slate-300 px-5 text-sm font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="min-h-[48px] rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {actionLoading ? "Verifying..." : "Continue"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-4 space-y-5">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-xs font-semibold uppercase text-emerald-800">
                    Student Verified
                  </p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {verifiedStudent.fullName}
                  </p>
                  <p className="font-mono text-xs text-slate-600">
                    Roll No: {verifiedStudent.rollNumber}
                  </p>
                </div>

                <p className="text-sm text-slate-700">
                  Do you want to occupy{" "}
                  <strong>Seat {selectedSeat.seat_number}</strong> now?
                </p>

                <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={closeSeatPopup}
                    className="min-h-[48px] rounded-xl border border-slate-300 px-5 text-sm font-medium text-slate-700"
                  >
                    Do Not Occupy
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleOccupySeat}
                    className="min-h-[48px] rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {actionLoading ? "Occupying..." : "Occupy Seat"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* DOUBLE CONFIRMATION: TAKE A BREAK */}
      <ConfirmDialog
        open={breakStep === 1}
        title="Take a Break"
        description="Are you sure you want to take a break?"
        confirmLabel="Yes, take a break"
        cancelLabel="Cancel"
        variant="warning"
        onConfirm={() => setBreakStep(2)}
        onCancel={() => setBreakStep(0)}
      />
      <ConfirmDialog
        open={breakStep === 2}
        title="Confirm Break Timer"
        description="Your seat will remain reserved for you. Your break timer will start now. You must return within 45 minutes."
        confirmLabel="Confirm break"
        cancelLabel="Go back"
        variant="danger"
        loading={actionLoading}
        onConfirm={handleConfirmBreak}
        onCancel={() => setBreakStep(0)}
      />

      {/* DOUBLE CONFIRMATION: END SESSION */}
      <ConfirmDialog
        open={endStep === 1}
        title="End Library Session"
        description="Are you sure you want to end your library session?"
        confirmLabel="Yes, end session"
        cancelLabel="Cancel"
        variant="warning"
        onConfirm={() => setEndStep(2)}
        onCancel={() => setEndStep(0)}
      />
      <ConfirmDialog
        open={endStep === 2}
        title="Confirm End Session"
        description="Ending your session will permanently release your seat. This action cannot be undone."
        confirmLabel="Confirm End Session"
        cancelLabel="Continue Session"
        variant="danger"
        loading={actionLoading}
        onConfirm={handleConfirmEndSession}
        onCancel={() => setEndStep(0)}
      />

      {/* CROSS-DEVICE RECOVERY MODAL */}
      {showRecoverModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Recover Active Session
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Enter your current seat number and the 6-character recovery code
              shown on your session screen.
            </p>
            <form onSubmit={handleRecoverSession} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Seat Number
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., 601"
                  value={recoverSeat}
                  onChange={(e) => setRecoverSeat(e.target.value)}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  6-Character Recovery Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  placeholder="e.g., K7M9P2"
                  value={recoverCode}
                  onChange={(e) => setRecoverCode(e.target.value.toUpperCase())}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 font-mono text-sm uppercase"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRecoverModal(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="min-h-[44px] rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white"
                >
                  {actionLoading ? "Recovering..." : "Recover Session"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
