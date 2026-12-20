"use client";

import React, { useState } from "react";
import { Download, ExternalLink, FileSpreadsheet, Search } from "lucide-react";
import {
  generateStudentMonthlyPdf,
  type StudentMonthlyLogPayload,
} from "@/lib/pdf/student-monthly-pdf";
import {
  generateSeatHistoryPdf,
  type SeatHistoryLogPayload,
} from "@/lib/pdf/seat-history-pdf";
import {
  formatDurationCompact,
  formatTimeIST,
  getISTDateString,
} from "@/lib/time";

export function StudentMonthlyLogCard() {
  const todayIST = getISTDateString(new Date());
  const firstOfMonthIST = `${todayIST.slice(0, 7)}-01`;

  const [mode, setMode] = useState<"STUDENT" | "SEAT">("STUDENT");
  const [queryInput, setQueryInput] = useState("");
  const [startDate, setStartDate] = useState(firstOfMonthIST);
  const [endDate, setEndDate] = useState(todayIST);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [studentData, setStudentData] = useState<StudentMonthlyLogPayload | null>(null);
  const [seatData, setSeatData] = useState<SeatHistoryLogPayload | null>(null);

  const switchMode = (next: "STUDENT" | "SEAT") => {
    setMode(next);
    setQueryInput("");
    setError(null);
    setStudentData(null);
    setSeatData(null);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStudentData(null);
    setSeatData(null);

    const trimmed = queryInput.trim().toUpperCase();
    if (!trimmed) {
      setError(mode === "STUDENT" ? "Please enter a Roll Number." : "Please enter a Seat Number.");
      return;
    }
    if (!startDate || !endDate || startDate > endDate) {
      setError("Please select a valid Start Date and End Date.");
      return;
    }

    setLoading(true);
    try {
      const url =
        mode === "STUDENT"
          ? `/api/admin/reports/student?roll=${encodeURIComponent(trimmed)}&start=${encodeURIComponent(startDate)}&end=${encodeURIComponent(endDate)}`
          : `/api/admin/reports/seat?seat=${encodeURIComponent(trimmed)}&start=${encodeURIComponent(startDate)}&end=${encodeURIComponent(endDate)}`;
      const res = await fetch(url, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        setError(json?.error || "Could not load log.");
        return;
      }
      if (mode === "STUDENT") {
        setStudentData(json as StudentMonthlyLogPayload);
      } else {
        setSeatData(json as SeatHistoryLogPayload);
      }
    } catch {
      setError("Network error while fetching log.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (studentData) {
      const pdf = generateStudentMonthlyPdf(studentData);
      pdf.save(`student-log-${studentData.student.rollNumber}-${studentData.startDate}-to-${studentData.endDate}.pdf`);
    } else if (seatData) {
      const pdf = generateSeatHistoryPdf(seatData);
      pdf.save(`seat-log-${seatData.seatNumber}-${seatData.startDate}-to-${seatData.endDate}.pdf`);
    }
  };

  const handlePreview = () => {
    const pdf = studentData
      ? generateStudentMonthlyPdf(studentData)
      : seatData
        ? generateSeatHistoryPdf(seatData)
        : null;
    if (!pdf) return;
    window.open(pdf.output("bloburl"), "_blank", "noopener,noreferrer");
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-400">
            <FileSpreadsheet className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Attendance Log Search (PDF)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Search by Student Roll Number or Seat Number for any date range.
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => switchMode("STUDENT")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mode === "STUDENT"
                ? "bg-slate-900 text-white dark:bg-orange-600"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
            }`}
          >
            By Student
          </button>
          <button
            type="button"
            onClick={() => switchMode("SEAT")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              mode === "SEAT"
                ? "bg-slate-900 text-white dark:bg-orange-600"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
            }`}
          >
            By Seat
          </button>
        </div>
      </div>

      <form onSubmit={handleSearch} className="flex w-full flex-wrap items-end gap-2">
        <div className="flex-1 sm:flex-none">
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {mode === "STUDENT" ? "Roll No." : "Seat No."}
          </label>
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder={mode === "STUDENT" ? "e.g. 26057" : "e.g. 625"}
            className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium uppercase text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:w-40"
          />
        </div>
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            From
          </label>
          <input
            type="date"
            value={startDate}
            max={endDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            To
          </label>
          <input
            type="date"
            value={endDate}
            min={startDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-orange-600 dark:hover:bg-orange-700"
        >
          <Search className="h-3.5 w-3.5" />
          {loading ? "Loading..." : "Search"}
        </button>
      </form>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* STUDENT RESULTS */}
      {studentData && (
        <div className="mt-5 space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {studentData.student.fullName}{" "}
                <span className="font-normal text-slate-500 dark:text-slate-400">
                  ({studentData.student.rollNumber})
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {studentData.student.roomNumber ? `Room ${studentData.student.roomNumber}` : "Room —"}
                {studentData.student.education ? ` • ${studentData.student.education}` : ""}
                {` • ${studentData.startDate} to ${studentData.endDate}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePreview}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Preview PDF
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Days</p>
              <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">{studentData.summary.daysAttended}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Sessions</p>
              <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">{studentData.summary.totalSessions}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Study Time</p>
              <p className="mt-0.5 text-lg font-bold text-emerald-900 dark:text-emerald-200">{formatDurationCompact(studentData.summary.totalWorkingSeconds)}</p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">Break Time</p>
              <p className="mt-0.5 text-lg font-bold text-amber-900 dark:text-amber-200">{formatDurationCompact(studentData.summary.totalBreakSeconds)}</p>
            </div>
            <div className="rounded-xl bg-red-50 p-3 dark:bg-red-950/30">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">Overdue</p>
              <p className="mt-0.5 text-lg font-bold text-red-900 dark:text-red-200">{studentData.summary.overdueCount}</p>
            </div>
          </div>

          {studentData.sessions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No sessions recorded between {studentData.startDate} and {studentData.endDate}.
            </p>
          ) : (
            <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 text-[11px] uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Seat</th>
                    <th className="px-3 py-2">In (IST)</th>
                    <th className="px-3 py-2">Exit (IST)</th>
                    <th className="px-3 py-2">Study</th>
                    <th className="px-3 py-2">Break</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {studentData.sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{s.date}</td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{s.seatNumber}</td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{formatTimeIST(s.startedAt)}</td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{s.endedAt ? formatTimeIST(s.endedAt) : "—"}</td>
                      <td className="px-3 py-2 font-medium text-emerald-700 dark:text-emerald-400">{formatDurationCompact(s.workingSeconds)}</td>
                      <td className="px-3 py-2 text-amber-700 dark:text-amber-400">{formatDurationCompact(s.breakSeconds)}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                        {s.status === "WORKING"
                          ? "Active (In)"
                          : s.status === "ON_BREAK"
                            ? "On Break"
                            : s.hasOverdueBreak
                              ? "Overdue"
                              : s.endedBy === "SYSTEM"
                                ? "Auto-Exit"
                                : s.endedBy === "ADMIN"
                                  ? "Admin Exit"
                                  : "Done"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SEAT RESULTS */}
      {seatData && (
        <div className="mt-5 space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Seat {seatData.seatNumber} Log-In History
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {seatData.startDate} to {seatData.endDate}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePreview}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Preview PDF
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Days Used</p>
              <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">{seatData.summary.daysUsed}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Log-Ins</p>
              <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">{seatData.summary.totalSessions}</p>
            </div>
            <div className="rounded-xl bg-sky-50 p-3 dark:bg-sky-950/30">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">Students</p>
              <p className="mt-0.5 text-lg font-bold text-sky-900 dark:text-sky-200">{seatData.summary.uniqueStudents}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Study Time</p>
              <p className="mt-0.5 text-lg font-bold text-emerald-900 dark:text-emerald-200">{formatDurationCompact(seatData.summary.totalWorkingSeconds)}</p>
            </div>
            <div className="rounded-xl bg-red-50 p-3 dark:bg-red-950/30">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">Overdue</p>
              <p className="mt-0.5 text-lg font-bold text-red-900 dark:text-red-200">{seatData.summary.overdueCount}</p>
            </div>
          </div>

          {seatData.sessions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No log-ins recorded for Seat {seatData.seatNumber} between {seatData.startDate} and {seatData.endDate}.
            </p>
          ) : (
            <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 text-[11px] uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Student</th>
                    <th className="px-3 py-2">Roll No.</th>
                    <th className="px-3 py-2">In (IST)</th>
                    <th className="px-3 py-2">Exit (IST)</th>
                    <th className="px-3 py-2">Study</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {seatData.sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{s.date}</td>
                      <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">{s.studentName}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{s.rollNumber}</td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{formatTimeIST(s.startedAt)}</td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{s.endedAt ? formatTimeIST(s.endedAt) : "—"}</td>
                      <td className="px-3 py-2 font-medium text-emerald-700 dark:text-emerald-400">{formatDurationCompact(s.workingSeconds)}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                        {s.status === "WORKING"
                          ? "Active (In)"
                          : s.status === "ON_BREAK"
                            ? "On Break"
                            : s.hasOverdueBreak
                              ? "Overdue"
                              : s.endedBy === "SYSTEM"
                                ? "Auto-Exit"
                                : s.endedBy === "ADMIN"
                                  ? "Admin Exit"
                                  : "Done"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}