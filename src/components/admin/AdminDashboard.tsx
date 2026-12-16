"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  Bell,
  Check,
  Download,
  Edit3,
  LayoutGrid,
  Map as MapIcon,
  Plus,
  QrCode,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  BREAK_LIMIT_SECONDS,
  computeSessionDurations,
  formatDurationCompact,
  formatDurationLong,
  formatStopwatch,
  formatTimeIST,
} from "@/lib/time";
import { generateAllSeatQrPdf } from "@/lib/pdf/seat-qr-pdf";
import { AdminNav } from "@/components/admin/AdminNav";
import { LibraryFloorPlan } from "@/components/admin/LibraryFloorPlan";
import type {
  AdminActionRecord,
  AdminUserRecord,
  NotificationRecord,
  SeatRecord,
  SessionRecord,
} from "@/types/database";

type FilterStatus = "ALL" | "EMPTY" | "WORKING" | "ON_BREAK" | "OVERDUE";
type ViewMode = "FLOOR_PLAN" | "GRID";

export function AdminDashboard({
  libraryName,
  studentPortalUrl,
}: {
  libraryName: string;
  studentPortalUrl: string;
}) {
  const [admin, setAdmin] = useState<AdminUserRecord | null>(null);
  const [seats, setSeats] = useState<SeatRecord[]>([]);
  const [activeSessions, setActiveSessions] = useState<SessionRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [recentActions, setRecentActions] = useState<AdminActionRecord[]>([]);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [tickNowMs, setTickNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>("FLOOR_PLAN");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("ALL");

  const [newSeatNumber, setNewSeatNumber] = useState("");
  const [editingSeat, setEditingSeat] = useState<SeatRecord | null>(null);
  const [editSeatValue, setEditSeatValue] = useState("");

  const [inspectSeat, setInspectSeat] = useState<SeatRecord | null>(null);
  const [releaseReason, setReleaseReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Student JSON Roster Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [rosterJsonText, setRosterJsonText] = useState("");

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/dashboard", { cache: "no-store" });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          window.location.href = "/admin/login";
          return;
        }
        throw new Error("Failed to load dashboard");
      }
      const data = await res.json();
      setAdmin(data.admin);
      setSeats(data.seats ?? []);
      setActiveSessions(data.activeSessions ?? []);
      setNotifications(data.notifications ?? []);
      setRecentActions(data.recentActions ?? []);
      if (data.serverNow) {
        setClockOffsetMs(new Date(data.serverNow).getTime() - Date.now());
      }
      setErrorMsg(null);
    } catch {
      setErrorMsg("Unable to refresh dashboard data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const id = setInterval(() => setTickNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel("admin-live-overview")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "seats" },
        () => loadDashboard()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        () => loadDashboard()
      )
      .subscribe();

    const pollId = setInterval(loadDashboard, 30_000);
    return () => {
      clearInterval(pollId);
      supabase.removeChannel(channel);
    };
  }, [loadDashboard]);

  const authoritativeNowMs = tickNowMs + clockOffsetMs;

  const sessionById = useMemo(() => {
    const map = new Map<string, SessionRecord>();
    for (const s of activeSessions) {
      map.set(s.id, s);
    }
    return map;
  }, [activeSessions]);

  const enrichedSeats = useMemo(() => {
    return seats.map((seat) => {
      const session = seat.current_session_id
        ? sessionById.get(seat.current_session_id) ?? null
        : null;
      let durations = null;
      if (session) {
        const openBreak = (session.breaks ?? []).find((b) => !b.ended_at);
        durations = computeSessionDurations({
          startedAt: session.started_at,
          endedAt: null,
          status: session.status,
          completedBreakSeconds: session.total_break_seconds,
          activeBreakStartedAt: openBreak?.started_at ?? null,
          nowMs: authoritativeNowMs,
        });
      }
      return { seat, session, durations };
    });
  }, [seats, sessionById, authoritativeNowMs]);

  const stats = useMemo(() => {
    const total = enrichedSeats.length;
    const empty = enrichedSeats.filter((x) => x.seat.status === "EMPTY").length;
    const working = enrichedSeats.filter(
      (x) => x.seat.status === "WORKING"
    ).length;
    const onBreak = enrichedSeats.filter(
      (x) => x.seat.status === "ON_BREAK"
    ).length;
    const overdue = enrichedSeats.filter(
      (x) => x.durations?.isBreakOverdue
    ).length;
    return {
      total,
      empty,
      occupied: working + onBreak,
      working,
      onBreak,
      overdue,
    };
  }, [enrichedSeats]);

  const filteredSeats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedSeats.filter(({ seat, durations }) => {
      if (filterStatus === "OVERDUE") {
        if (!durations?.isBreakOverdue) return false;
      } else if (filterStatus !== "ALL" && seat.status !== filterStatus) {
        return false;
      }

      if (q) {
        const matchSeat = seat.seat_number.toLowerCase().includes(q);
        const matchName = (seat.current_occupant_name || "")
          .toLowerCase()
          .includes(q);
        const matchRoll = (seat.current_occupant_roll || "")
          .toLowerCase()
          .includes(q);
        return matchSeat || matchName || matchRoll;
      }
      return true;
    });
  }, [enrichedSeats, filterStatus, searchQuery]);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.is_read),
    [notifications]
  );

  const handleAddSeat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSeatNumber.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/seats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seatNumber: newSeatNumber.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to add seat.");
        return;
      }
      setNewSeatNumber("");
      await loadDashboard();
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditSeat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSeat || !editSeatValue.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/seats", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seatId: editingSeat.id,
          seatNumber: editSeatValue.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to update seat.");
        return;
      }
      setEditingSeat(null);
      await loadDashboard();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSeat = async (seat: SeatRecord) => {
    if (
      !window.confirm(
        `Delete Seat ${seat.seat_number}? Past session history will still be preserved in reports.`
      )
    ) {
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/seats", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seatId: seat.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to delete seat.");
        return;
      }
      setInspectSeat(null);
      await loadDashboard();
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectSeat?.current_session_id) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/admin/sessions/${inspectSeat.current_session_id}/release`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: releaseReason }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to release seat.");
        return;
      }
      setInspectSeat(null);
      setReleaseReason("");
      await loadDashboard();
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportRoster = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const parsed = JSON.parse(rosterJsonText);
      const res = await fetch("/api/admin/students/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Import failed.");
        return;
      }
      setShowImportModal(false);
      setRosterJsonText("");
      setSuccessMsg(`Imported ${data.importedCount} students successfully.`);
      await loadDashboard();
    } catch {
      setErrorMsg("Invalid JSON format. Expected an array of { roll_number, name }.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadAllQrPdf = async () => {
    const pdf = await generateAllSeatQrPdf(seats, studentPortalUrl, libraryName);
    pdf.save("all-seat-qr-codes.pdf");
  };

  const handleAckNotification = async (id: string) => {
    await fetch(`/api/admin/notifications/${id}/ack`, { method: "POST" });
    await loadDashboard();
  };

  const inspectedSession = inspectSeat?.current_session_id
    ? sessionById.get(inspectSeat.current_session_id) ?? null
    : null;

  const inspectedDurations = useMemo(() => {
    if (!inspectedSession) return null;
    const openBreak = (inspectedSession.breaks ?? []).find((b) => !b.ended_at);
    return computeSessionDurations({
      startedAt: inspectedSession.started_at,
      endedAt: null,
      status: inspectedSession.status,
      completedBreakSeconds: inspectedSession.total_break_seconds,
      activeBreakStartedAt: openBreak?.started_at ?? null,
      nowMs: authoritativeNowMs,
    });
  }, [inspectedSession, authoritativeNowMs]);

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminNav libraryName={libraryName} adminEmail={admin?.email} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        {errorMsg && (
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {successMsg && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <span>{successMsg}</span>
            <button
              type="button"
              onClick={() => setSuccessMsg(null)}
              className="font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {stats.overdue > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-red-500 bg-red-50 p-4 text-red-900">
            <div className="flex items-center gap-3">
              <AlertOctagon className="h-6 w-6 shrink-0 text-red-600" />
              <div>
                <p className="font-bold">
                  {stats.overdue} Student{stats.overdue > 1 ? "s" : ""} Exceeded
                  the 45-Minute Break Limit
                </p>
                <p className="text-xs text-red-700">
                  Seats remain reserved until the student returns or you
                  manually release them.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setViewMode("GRID");
                setFilterStatus("OVERDUE");
              }}
              className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700"
            >
              View Overdue Seats
            </button>
          </div>
        )}

        {/* Summary Cards: Gray (Empty), Green (Working), Yellow (On Break) */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Total Seats</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {stats.total}
            </p>
          </div>
          <div className="rounded-xl border border-slate-300 bg-slate-100 p-4">
            <p className="text-xs font-medium text-slate-600">Empty (Gray)</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {stats.empty}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Occupied</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {stats.occupied}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500 bg-emerald-50 p-4">
            <p className="text-xs font-medium text-emerald-800">
              Working (Green)
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-900">
              {stats.working}
            </p>
          </div>
          <div className="rounded-xl border border-amber-400 bg-amber-50 p-4">
            <p className="text-xs font-medium text-amber-900">
              On Break (Yellow)
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-950">
              {stats.onBreak}
            </p>
          </div>
          <div className="rounded-xl border border-red-600 bg-red-600 p-4 text-white">
            <p className="text-xs font-medium text-red-100">Overdue (&gt;45m)</p>
            <p className="mt-1 text-2xl font-bold">{stats.overdue}</p>
          </div>
        </section>

        {/* Controls Bar */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("FLOOR_PLAN")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                  viewMode === "FLOOR_PLAN"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                Floor Plan
              </button>
              <button
                type="button"
                onClick={() => setViewMode("GRID")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                  viewMode === "GRID"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Grid & Search
              </button>
            </div>

            {viewMode === "GRID" && (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search name, roll, seat..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-9 rounded-lg border border-slate-300 pl-9 pr-3 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <select
                  value={filterStatus}
                  onChange={(e) =>
                    setFilterStatus(e.target.value as FilterStatus)
                  }
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700"
                >
                  <option value="ALL">All Seats</option>
                  <option value="EMPTY">Empty</option>
                  <option value="WORKING">Working</option>
                  <option value="ON_BREAK">On Break</option>
                  <option value="OVERDUE">Overdue Breaks</option>
                </select>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleAddSeat} className="flex items-center gap-1.5">
              <input
                type="text"
                placeholder="New seat # (e.g. 658)"
                value={newSeatNumber}
                onChange={(e) => setNewSeatNumber(e.target.value)}
                className="h-9 w-40 rounded-lg border border-slate-300 px-3 text-sm"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                Add Seat
              </button>
            </form>

            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" />
              Import Students JSON
            </button>

            <button
              type="button"
              onClick={handleDownloadAllQrPdf}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <QrCode className="h-4 w-4" />
              <Download className="h-3.5 w-3.5" />
              All Seat QRs (PDF)
            </button>
          </div>
        </section>

        {/* FLOOR PLAN OR GRID */}
        <section>
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Loading live library overview...
            </div>
          ) : viewMode === "FLOOR_PLAN" ? (
            <LibraryFloorPlan
              seats={seats}
              sessionById={sessionById}
              authoritativeNowMs={authoritativeNowMs}
              onSelectSeat={(seat) => setInspectSeat(seat)}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5">
              {filteredSeats.map(({ seat, session, durations }) => {
                const isEmpty = seat.status === "EMPTY";
                const isWorking = seat.status === "WORKING";
                const isOverdue = Boolean(durations?.isBreakOverdue);

                const cardColor = isEmpty
                  ? "border-slate-300 bg-slate-100"
                  : isWorking
                    ? "border-emerald-500 bg-emerald-50"
                    : isOverdue
                      ? "border-red-600 bg-amber-100 ring-2 ring-red-500"
                      : "border-amber-400 bg-amber-50";

                const badgeColor = isEmpty
                  ? "bg-slate-600 text-white"
                  : isWorking
                    ? "bg-emerald-600 text-white"
                    : isOverdue
                      ? "bg-red-600 text-white"
                      : "bg-amber-400 text-slate-950";

                return (
                  <div
                    key={seat.id}
                    className={`flex flex-col justify-between rounded-xl border-2 p-3.5 ${cardColor}`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-base font-bold text-slate-900">
                          {seat.seat_number}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${badgeColor}`}
                        >
                          {isOverdue
                            ? "OVERDUE"
                            : seat.status === "ON_BREAK"
                              ? "ON BREAK"
                              : seat.status}
                        </span>
                      </div>

                      {isEmpty ? (
                        <p className="mt-2 text-xs text-slate-500">
                          Available
                        </p>
                      ) : (
                        <div className="mt-2 space-y-1 text-xs text-slate-800">
                          <p className="truncate font-semibold">
                            {seat.current_occupant_name}
                          </p>
                          <p className="font-mono text-[11px] text-slate-600">
                            {seat.current_occupant_roll}
                          </p>
                          {session && (
                            <p className="text-[11px] text-slate-600">
                              Started: {formatTimeIST(session.started_at)}
                            </p>
                          )}
                          {durations && (
                            <p className="font-mono text-xs font-bold text-slate-900">
                              Work: {formatStopwatch(durations.workingSeconds)}
                            </p>
                          )}
                          {seat.status === "ON_BREAK" && durations && (
                            <p
                              className={`font-mono text-[11px] font-bold ${
                                isOverdue ? "text-red-700" : "text-amber-900"
                              }`}
                            >
                              Away: {formatStopwatch(durations.currentBreakElapsedSeconds)} / 45:00
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title="Edit seat number"
                          onClick={() => {
                            setEditingSeat(seat);
                            setEditSeatValue(seat.seat_number);
                          }}
                          className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-900"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        {isEmpty && (
                          <button
                            type="button"
                            title="Delete empty seat"
                            onClick={() => handleDeleteSeat(seat)}
                            className="rounded p-1 text-slate-500 hover:bg-white hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {!isEmpty && (
                        <button
                          type="button"
                          onClick={() => setInspectSeat(seat)}
                          className="rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-sm hover:bg-slate-900 hover:text-white"
                        >
                          Details / Release
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Notifications & Audit Log */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Bell className="h-4 w-4 text-red-600" />
              Overdue Break Alerts ({unreadNotifications.length} unread)
            </h2>
            {notifications.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No overdue break alerts recorded.
              </p>
            ) : (
              <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-xs ${
                      n.is_read
                        ? "border-slate-200 bg-slate-50 text-slate-600"
                        : "border-red-300 bg-red-50 text-red-900"
                    }`}
                  >
                    <div>
                      <p className="font-semibold">{n.message}</p>
                      <p className="mt-0.5 text-[11px] opacity-80">
                        {formatTimeIST(n.created_at)} IST
                      </p>
                    </div>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => handleAckNotification(n.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 shadow-sm hover:bg-slate-100"
                      >
                        <Check className="h-3 w-3" />
                        Ack
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold text-slate-900">
              Recent Admin Audit Log
            </h2>
            {recentActions.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No administrative actions logged yet.
              </p>
            ) : (
              <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
                {recentActions.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>
                        {a.action_type}{" "}
                        {a.seat_number_snapshot
                          ? `• Seat ${a.seat_number_snapshot}`
                          : ""}
                      </span>
                      <span className="text-[11px] font-normal text-slate-500">
                        {formatTimeIST(a.created_at)} IST
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700">{a.reason}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      By: {a.admin_email_snapshot}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Edit Seat Modal */}
      {editingSeat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Edit Seat Number
            </h3>
            <form onSubmit={handleEditSeat} className="mt-4 space-y-4">
              <input
                type="text"
                required
                value={editSeatValue}
                onChange={(e) => setEditSeatValue(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSeat(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Seat / Session Modal */}
      {inspectSeat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Seat {inspectSeat.seat_number}
                {inspectedSession
                  ? ` — ${inspectedSession.student_name_snapshot}`
                  : " (Empty)"}
              </h3>
              <button
                type="button"
                onClick={() => setInspectSeat(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!inspectedSession ? (
              <div className="mt-4 space-y-4">
                <p className="text-sm text-slate-600">
                  This seat is currently empty. Direct QR URL:{" "}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
                    {studentPortalUrl}/seat/{inspectSeat.seat_number}
                  </code>
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSeat(inspectSeat);
                      setEditSeatValue(inspectSeat.seat_number);
                      setInspectSeat(null);
                    }}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold"
                  >
                    Rename Seat
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSeat(inspectSeat)}
                    className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Delete Seat
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="mt-4 space-y-1.5 rounded-xl bg-slate-50 p-4 text-xs text-slate-700">
                  <p>
                    <strong>Roll Number:</strong>{" "}
                    {inspectedSession.student_roll_snapshot}
                  </p>
                  <p>
                    <strong>Status:</strong> {inspectedSession.status}
                  </p>
                  <p>
                    <strong>Started:</strong>{" "}
                    {formatTimeIST(inspectedSession.started_at)} IST
                  </p>
                  {inspectedDurations && (
                    <p>
                      <strong>Working Time:</strong>{" "}
                      {formatStopwatch(inspectedDurations.workingSeconds)}
                    </p>
                  )}
                  {inspectedSession.status === "ON_BREAK" &&
                    inspectedDurations && (
                      <p className="font-bold text-amber-800">
                        <strong>Time Away:</strong>{" "}
                        {formatStopwatch(
                          inspectedDurations.currentBreakElapsedSeconds
                        )}{" "}
                        (Limit: 45:00)
                      </p>
                    )}
                  <p>
                    <strong>Breaks Taken:</strong>{" "}
                    {inspectedSession.break_count} (
                    {formatDurationCompact(
                      inspectedSession.total_break_seconds
                    )}{" "}
                    completed)
                  </p>
                </div>

                <div className="mt-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Break History
                  </h4>
                  {(!inspectedSession.breaks ||
                    inspectedSession.breaks.length === 0) ? (
                    <p className="mt-2 text-xs text-slate-500">
                      No breaks taken yet.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2 text-xs">
                      {inspectedSession.breaks.map((b, i) => (
                        <li
                          key={b.id}
                          className={`rounded-lg border p-2.5 ${
                            b.is_overdue
                              ? "border-red-300 bg-red-50"
                              : "border-slate-200"
                          }`}
                        >
                          <span className="font-semibold">Break {i + 1}:</span>{" "}
                          {formatTimeIST(b.started_at)} –{" "}
                          {b.ended_at ? formatTimeIST(b.ended_at) : "Ongoing"}{" "}
                          {b.duration_seconds != null &&
                            `(${formatDurationLong(b.duration_seconds)})`}
                          {b.is_overdue && (
                            <span className="ml-2 font-bold text-red-700">
                              OVERDUE (&gt;45m)
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <form
                  onSubmit={handleManualRelease}
                  className="mt-6 border-t border-slate-200 pt-4"
                >
                  <h4 className="text-sm font-bold text-red-700">
                    Manually Release Seat / End Student Session
                  </h4>
                  <input
                    type="text"
                    required
                    minLength={3}
                    placeholder="Reason (e.g., Student left without ending session)"
                    value={releaseReason}
                    onChange={(e) => setReleaseReason(e.target.value)}
                    className="mt-3 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setInspectSeat(null)}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      {submitting ? "Releasing..." : "Confirm Release Seat"}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* Import Student JSON Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              Import Student Roster (JSON)
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Upload a <code>.json</code> file or paste an array of{" "}
              <code>{`[{"roll_number": "2024CS001", "name": "Aarav Sharma"}]`}</code>.
            </p>
            <form onSubmit={handleImportRoster} className="mt-4 space-y-4">
              <input
                type="file"
                accept=".json,application/json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setRosterJsonText(await file.text());
                  }
                }}
                className="block w-full text-xs text-slate-600"
              />
              <textarea
                required
                rows={7}
                value={rosterJsonText}
                onChange={(e) => setRosterJsonText(e.target.value)}
                placeholder='[{"roll_number": "2024CS001", "name": "Aarav Sharma"}]'
                className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                >
                  {submitting ? "Importing..." : "Import Roster"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
