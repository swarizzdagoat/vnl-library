"use client";
import Link from "next/link";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertOctagon,
  Armchair,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Download,
  GraduationCap,
  LayoutGrid,
  Map as MapIcon,
  Phone,
  Search,
  Trophy,
  BarChart3,
  Upload,
  UserCheck,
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
import { AdminAssignSeatButton } from "@/components/admin/AdminAssignSeatButton";
import { AdminSendNoticeButton } from "@/components/admin/AdminSendNoticeButton";
import { AdminManageStudentsButton } from "@/components/admin/AdminManageStudentsButton";
import { AdminBanButton } from "@/components/admin/AdminBanButton";
import { AdminDeviceLogsButton } from "@/components/admin/AdminDeviceLogsButton";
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

  const [inspectSeat, setInspectSeat] = useState<SeatRecord | null>(null);
  const [releaseReason, setReleaseReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [showImportModal, setShowImportModal] = useState(false);
  const [rosterJsonText, setRosterJsonText] = useState("");

  const desksSectionRef = useRef<HTMLDivElement>(null);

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
        () => loadDashboard(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        () => loadDashboard(),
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
        ? (sessionById.get(seat.current_session_id) ?? null)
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
    const inCount = enrichedSeats.filter(
      (x) => x.seat.status === "WORKING",
    ).length;
    const onBreak = enrichedSeats.filter(
      (x) => x.seat.status === "ON_BREAK",
    ).length;
    const overdue = enrichedSeats.filter(
      (x) => x.durations?.isBreakOverdue,
    ).length;
    return {
      total,
      empty,
      occupied: inCount + onBreak,
      inCount,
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
    [notifications],
  );

  // Clicking any KPI card jumps straight to Grid view filtered to that exact group
  const jumpToFilter = (status: FilterStatus) => {
    setFilterStatus(status);
    setViewMode("GRID");
    setTimeout(() => {
      desksSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  };

  const handleReleaseSession = async (e: React.FormEvent) => {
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
          body: JSON.stringify({
            reason: releaseReason.trim() || "Exited by admin",
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to exit session.");
        return;
      }
      setInspectSeat(null);
      setReleaseReason("");
      setSuccessMsg("Session exited and seat released.");
      await loadDashboard();
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRosterJsonText(text);
  };

  const handleImportStudents = async (e: React.FormEvent) => {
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
        setErrorMsg(data.error || "Failed to import students JSON.");
        return;
      }
      setShowImportModal(false);
      setRosterJsonText("");
      setSuccessMsg(`Imported ${data.importedCount} student records.`);
    } catch {
      setErrorMsg(
        "Invalid JSON format. Please upload or paste a valid JSON array.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadQrPdf = async () => {
    const pdf = await generateAllSeatQrPdf(
      seats,
      studentPortalUrl,
      libraryName,
    );
    pdf.save("all-seat-qr-codes.pdf");
  };

  const handleAckNotification = async (id: string) => {
    await fetch(`/api/admin/notifications/${id}/ack`, { method: "POST" });
    await loadDashboard();
  };

  const inspectedSession = inspectSeat?.current_session_id
    ? (sessionById.get(inspectSeat.current_session_id) ?? null)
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

  const studentInitials = (name?: string | null) => {
    if (!name) return "ST";
    const parts = name.trim().split(/\s+/);
    return (
      (parts[0]?.[0] || "") + (parts[1]?.[0] || parts[0]?.[1] || "")
    ).toUpperCase();
  };

  const kpiCards: {
    label: string;
    value: number;
    sub: string;
    status: FilterStatus;
    accent: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      label: "Total Seats",
      value: stats.total,
      sub: `${stats.occupied} occupied right now`,
      status: "ALL",
      accent: "text-slate-400 dark:text-slate-700",
      icon: Armchair,
    },
    {
      label: "In",
      value: stats.inCount,
      sub: `${stats.total ? Math.round((stats.inCount / stats.total) * 100) : 0}% of total`,
      status: "WORKING",
      accent: "text-emerald-500/20 dark:text-emerald-500/15",
      icon: UserCheck,
    },
    {
      label: "On Break",
      value: stats.onBreak,
      sub: "Away from desk",
      status: "ON_BREAK",
      accent: "text-amber-500/25 dark:text-amber-500/15",
      icon: Coffee,
    },
    {
      label: "Empty",
      value: stats.empty,
      sub: "Available to occupy",
      status: "EMPTY",
      accent: "text-slate-400/30 dark:text-slate-600/30",
      icon: CheckCircle2,
    },
    {
      label: "Overdue (>45m)",
      value: stats.overdue,
      sub: stats.overdue > 0 ? "Needs attention" : "All breaks on time",
      status: "OVERDUE",
      accent: "text-red-500/25 dark:text-red-500/15",
      icon: AlertOctagon,
    },
  ];

  return (
    <div className="min-h-screen bg-[#f6f5f2] text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <AdminNav libraryName={libraryName} adminEmail={admin?.email} />
      <div className="mx-auto flex max-w-7xl justify-end gap-2 px-4 pt-3">
        <AdminDeviceLogsButton />
        <Link href="/admin/leaderboard" className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-600"><Trophy className="h-3.5 w-3.5" />Leaderboard</Link>
        <Link href="/admin/analytics" className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"><BarChart3 className="h-3.5 w-3.5" />Analytics</Link>
        <AdminManageStudentsButton onChanged={loadDashboard} />
        <AdminBanButton />
        <AdminSendNoticeButton activeSessions={activeSessions} onSent={loadDashboard} />
        <AdminAssignSeatButton seats={seats} onAssigned={loadDashboard} />
      </div>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        {errorMsg && (
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {successMsg && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
            <span>{successMsg}</span>
            <button type="button" onClick={() => setSuccessMsg(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Clickable KPI Stat Cards (with watermark icons) */}
        <section className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            const isSelected =
              viewMode === "GRID" && filterStatus === card.status;
            return (
              <button
                key={card.label}
                type="button"
                onClick={() => jumpToFilter(card.status)}
                className={`group relative overflow-hidden rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900 ${
                  isSelected
                    ? "border-orange-500 ring-2 ring-orange-500/20 dark:border-orange-400"
                    : "border-slate-200/90 dark:border-slate-800"
                }`}
              >
                <Icon
                  className={`pointer-events-none absolute -bottom-3 -right-3 h-20 w-20 transition-transform group-hover:scale-105 ${card.accent}`}
                />
                <p className="relative text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {card.label}
                </p>
                <p className="relative mt-1.5 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {card.value}
                </p>
                <p className="relative mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.sub}
                </p>
              </button>
            );
          })}
        </section>

        {/* Unread Overdue Alerts */}
        {unreadNotifications.length > 0 && (
          <section className="rounded-2xl border border-red-200 bg-red-50/80 p-4 dark:border-red-900/60 dark:bg-red-950/30">
            <div className="mb-2 flex items-center gap-2 text-sm font-bold text-red-800 dark:text-red-300">
              <Bell className="h-4 w-4" />
              Overdue Break Alerts ({unreadNotifications.length})
            </div>
            <div className="space-y-2">
              {unreadNotifications.map((n) => (
                <div
                  key={n.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 text-xs shadow-sm dark:bg-slate-900"
                >
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white">
                      Seat {n.seat_number_snapshot}
                    </span>{" "}
                    — {n.student_name_snapshot}: {n.message}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAckNotification(n.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 font-semibold text-white hover:bg-slate-800 dark:bg-orange-600 dark:hover:bg-orange-500"
                  >
                    <Check className="h-3 w-3" />
                    Acknowledge
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Toolbar */}
        <section
          ref={desksSectionRef}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setViewMode("FLOOR_PLAN")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === "FLOOR_PLAN"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                Floor Plan
              </button>
              <button
                type="button"
                onClick={() => setViewMode("GRID")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === "GRID"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Grid
              </button>
            </div>

            {viewMode === "GRID" && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search seat, name, roll..."
                  className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            )}

            {viewMode === "GRID" && filterStatus !== "ALL" && (
              <button
                type="button"
                onClick={() => setFilterStatus("ALL")}
                className="inline-flex items-center gap-1 rounded-xl border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-orange-700 dark:border-orange-900/60 dark:bg-orange-950/40 dark:text-orange-300"
              >
                Filter:{" "}
                {filterStatus === "WORKING"
                  ? "In"
                  : filterStatus.replace("_", " ")}
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Students JSON
            </button>
            <button
              type="button"
              onClick={handleDownloadQrPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-orange-600 dark:hover:bg-orange-500"
            >
              <Download className="h-3.5 w-3.5" />
              All Seat QR PDF
            </button>
          </div>
        </section>

        {/* Main View */}
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Loading live library seating...
          </div>
        ) : viewMode === "FLOOR_PLAN" ? (
          <LibraryFloorPlan
            seats={seats}
            sessionById={sessionById}
            authoritativeNowMs={authoritativeNowMs}
            onSelectSeat={(seat) => {
              setInspectSeat(seat);
              setReleaseReason("");
            }}
          />
        ) : (
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {filteredSeats.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                No desks match this filter.
              </div>
            ) : (
              filteredSeats.map(({ seat, durations }) => {
                const isEmpty = seat.status === "EMPTY";
                const isIn = seat.status === "WORKING";
                const isOverdue = Boolean(durations?.isBreakOverdue);
                return (
                  <button
                    key={seat.id}
                    type="button"
                    onClick={() => {
                      setInspectSeat(seat);
                      setReleaseReason("");
                    }}
                    className={`flex flex-col justify-between rounded-2xl border-2 p-3.5 text-left shadow-sm transition hover:-translate-y-0.5 ${
                      isEmpty
                        ? "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                        : isIn
                          ? "border-emerald-500 bg-emerald-50/70 dark:border-emerald-500/80 dark:bg-emerald-950/40"
                          : isOverdue
                            ? "border-red-500 bg-red-50/80 ring-2 ring-red-400/50 dark:border-red-500 dark:bg-red-950/50"
                            : "border-amber-400 bg-amber-50/80 dark:border-amber-500/80 dark:bg-amber-950/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {seat.seat_number}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isEmpty
                            ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                            : isIn
                              ? "bg-emerald-600 text-white"
                              : isOverdue
                                ? "bg-red-600 text-white"
                                : "bg-amber-500 text-amber-950"
                        }`}
                      >
                        {isEmpty
                          ? "Empty"
                          : isIn
                            ? "In"
                            : isOverdue
                              ? "Overdue"
                              : "Break"}
                      </span>
                    </div>
                    <div className="mt-3 space-y-0.5">
                      {isEmpty ? (
                        <p className="text-xs text-slate-400 dark:text-slate-500">
                          Available
                        </p>
                      ) : (
                        <>
                          <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {seat.current_occupant_name}
                          </p>
                          <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            Roll: {seat.current_occupant_roll}
                          </p>
                          {durations && (
                            <p className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              {isIn
                                ? formatStopwatch(durations.workingSeconds)
                                : `Away ${formatStopwatch(durations.currentBreakElapsedSeconds)}`}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </section>
        )}

        {/* Recent Admin Actions */}
        {recentActions.length > 0 && (
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recent Activity
            </h2>
            <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {recentActions.slice(0, 6).map((act) => (
                <div
                  key={act.id}
                  className="flex items-center justify-between gap-3 py-1"
                >
                  <span className="truncate">{act.reason}</span>
                  <span className="shrink-0 font-mono text-[10px] text-slate-400">
                    {formatTimeIST(act.created_at)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Upgraded Occupied-Desk Student Profile Modal */}
      {inspectSeat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex items-center gap-2.5">
                <span className="rounded-xl bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white dark:bg-orange-600">
                  Seat {inspectSeat.seat_number}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                    inspectSeat.status === "EMPTY"
                      ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
                      : inspectSeat.status === "WORKING"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
                        : inspectedDurations?.isBreakOverdue
                          ? "bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
                  }`}
                >
                  {inspectSeat.status === "EMPTY"
                    ? "Empty"
                    : inspectSeat.status === "WORKING"
                      ? "In"
                      : inspectedDurations?.isBreakOverdue
                        ? "Overdue Break"
                        : "On Break"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInspectSeat(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {inspectSeat.status === "EMPTY" || !inspectedSession ? (
              <div className="p-8 text-center">
                <Armchair className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
                <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
                  This desk is currently empty.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Students can occupy it by scanning the seat QR code.
                </p>
              </div>
            ) : (
              <div className="space-y-5 p-5">
                {/* Student Identity */}
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-600 text-sm font-extrabold text-white shadow-sm">
                    {studentInitials(inspectedSession.student_name_snapshot)}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">
                      {inspectedSession.student_name_snapshot}
                    </h3>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      Roll No: {inspectedSession.student_roll_snapshot}
                    </p>
                  </div>
                </div>

                {/* Profile Details (Room, Education, Phone) */}
                <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Building2 className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                      Room Number
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {inspectedSession.student_profile?.room_number ||
                        "Not set"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <GraduationCap className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                      Education
                    </span>
                    <span className="text-right font-semibold text-slate-900 dark:text-white">
                      {inspectedSession.student_profile?.education || "Not set"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Phone className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                      Phone
                    </span>
                    {inspectedSession.student_profile?.phone ? (
                      <a
                        href={`tel:${inspectedSession.student_profile.phone}`}
                        className="font-mono font-bold text-orange-600 hover:underline dark:text-orange-400"
                      >
                        {inspectedSession.student_profile.phone}
                      </a>
                    ) : (
                      <span className="text-slate-400">Not set</span>
                    )}
                  </div>
                </div>

                {/* Timers */}
                {inspectedDurations && (
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
                      <p className="text-[10px] font-semibold uppercase text-slate-400">
                        Started
                      </p>
                      <p className="mt-0.5 font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                        {formatTimeIST(inspectedSession.started_at)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                      <p className="text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                        In Time
                      </p>
                      <p className="mt-0.5 font-mono text-xs font-bold text-emerald-900 dark:text-emerald-200">
                        {formatStopwatch(inspectedDurations.workingSeconds)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-2.5 dark:border-amber-900/50 dark:bg-amber-950/30">
                      <p className="text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-400">
                        Break Time
                      </p>
                      <p className="mt-0.5 font-mono text-xs font-bold text-amber-900 dark:text-amber-200">
                        {formatDurationCompact(
                          inspectedDurations.totalBreakSeconds,
                        )}
                      </p>
                    </div>
                  </div>
                )}

                {inspectedDurations?.isBreakOverdue && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                    <Clock className="h-4 w-4 shrink-0" />
                    Break exceeded {formatDurationLong(BREAK_LIMIT_SECONDS)}!
                  </div>
                )}

                {/* Exit Form */}
                <form
                  onSubmit={handleReleaseSession}
                  className="space-y-2.5 pt-1"
                >
                  <input
                    type="text"
                    value={releaseReason}
                    onChange={(e) => setReleaseReason(e.target.value)}
                    placeholder="Reason for exit (optional)"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-red-600 py-2.5 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                  >
                    {submitting ? "Exiting..." : "Exit Student Session"}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Student JSON Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Import Students JSON
              </h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleImportStudents} className="space-y-3">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 py-3 text-xs font-semibold text-slate-700 hover:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Upload className="h-4 w-4 text-orange-600" />
                Choose students_enriched.json file
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </label>
              <textarea
                rows={8}
                value={rosterJsonText}
                onChange={(e) => setRosterJsonText(e.target.value)}
                placeholder='[{"roll_number":"25004","name":"...","phone":"...","education":"...","room_number":"T-406"}]'
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={submitting || !rosterJsonText.trim()}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-orange-600 dark:hover:bg-orange-500"
              >
                {submitting ? "Importing..." : "Import Students"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
