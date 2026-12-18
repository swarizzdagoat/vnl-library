"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Search, UserPlus, X } from "lucide-react";
import type { SeatRecord } from "@/types/database";

export function AdminAssignSeatButton({
  seats,
  onAssigned,
}: {
  seats: SeatRecord[];
  onAssigned: () => void | Promise<void>;
}) {
  const emptySeats = useMemo(
    () =>
      seats
        .filter((s) => s.status === "EMPTY")
        .sort((a, b) => a.display_order - b.display_order),
    [seats]
  );

  const [open, setOpen] = useState(false);
  const [seatId, setSeatId] = useState("");
  const [rollInput, setRollInput] = useState("");
  const [verifiedStudent, setVerifiedStudent] = useState<{
    rollNumber: string;
    fullName: string;
  } | null>(null);
  const [checking, setChecking] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const openModal = () => {
    setError(null);
    setSuccess(null);
    setVerifiedStudent(null);
    setRollInput("");
    setSeatId(emptySeats[0]?.id ?? "");
    setOpen(true);
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setVerifiedStudent(null);
    const trimmed = rollInput.trim().toUpperCase();
    if (!trimmed) {
      setError("Enter a Roll Number first.");
      return;
    }
    setChecking(true);
    try {
      const res = await fetch("/api/students/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rollNumber: trimmed }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Student not found.");
        return;
      }
      setVerifiedStudent({
        rollNumber: data.rollNumber,
        fullName: data.fullName,
      });
    } catch {
      setError("Network error while verifying roll number.");
    } finally {
      setChecking(false);
    }
  };

  const handleAssign = async () => {
    if (!seatId || !verifiedStudent) return;
    setError(null);
    setAssigning(true);
    try {
      const res = await fetch("/api/admin/seats/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seatId,
          rollNumber: verifiedStudent.rollNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not assign student to seat.");
        return;
      }
      setSuccess(
        `Checked in ${data.studentName} (${data.rollNumber}) at Seat ${data.seatNumber}.`
      );
      setVerifiedStudent(null);
      setRollInput("");
      await onAssigned();
      setTimeout(() => setOpen(false), 1100);
    } catch {
      setError("Network error while assigning seat.");
    } finally {
      setAssigning(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        disabled={emptySeats.length === 0}
        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <UserPlus className="h-3.5 w-3.5" />
        Assign Seat
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Assign Student to Desk
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Check a student In directly by Roll Number.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}
            {success && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                {success}
              </div>
            )}

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Empty Desk
                </label>
                <select
                  value={seatId}
                  onChange={(e) => setSeatId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {emptySeats.map((s) => (
                    <option key={s.id} value={s.id}>
                      Seat {s.seat_number}
                    </option>
                  ))}
                </select>
              </div>

              <form onSubmit={handleLookup}>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Roll Number
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    type="text"
                    value={rollInput}
                    onChange={(e) => {
                      setRollInput(e.target.value);
                      setVerifiedStudent(null);
                    }}
                    placeholder="e.g. 26057"
                    className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm uppercase text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={checking}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
                  >
                    <Search className="h-3.5 w-3.5" />
                    {checking ? "..." : "Verify"}
                  </button>
                </div>
              </form>

              {verifiedStudent && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                        {verifiedStudent.fullName}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Roll: {verifiedStudent.rollNumber}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAssign}
                    disabled={assigning}
                    className="mt-3 min-h-[42px] w-full rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {assigning ? "Checking In..." : "Check In Student"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}