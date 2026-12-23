"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Wifi,
  WifiOff,
} from "lucide-react";
import { AdminNav } from "@/components/admin/AdminNav";
import { AdminWifiLockButton } from "@/components/admin/AdminWifiLockButton";
import { formatDateTimeIST } from "@/lib/time";

type DeviceLog = {
  id: string;
  device_code: string;
  attempted_roll_number: string;
  active_roll_number: string | null;
  seat_number: string | null;
  event_type: string;
  reason: string;
  client_ip: string | null;
  user_agent: string | null;
  created_at: string;
};

type LogFilter =
  | "ALL"
  | "BLOCKED"
  | "BLOCKED_DEVICE_ALREADY_ACTIVE"
  | "BLOCKED_ROLL_ALREADY_ACTIVE"
  | "BLOCKED_NON_LIBRARY_WIFI"
  | "LOGIN_OK" | "RELOGIN_OK" | "RELOGIN_OTHER_DEVICE";

function shortDeviceLabel(ua: string | null): string {
  if (!ua) return "Unknown";
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return "Android";
  if (/Windows/i.test(ua)) return /Edg/i.test(ua) ? "Windows (Edge)" : "Windows PC";
  if (/Macintosh/i.test(ua)) return "Mac";
  return "Browser";
}

function eventMeta(type: string) {
  switch (type) {
    case "BLOCKED_DEVICE_ALREADY_ACTIVE":
      return {
        label: "2nd Login Blocked",
        cls: "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300",
      };
    case "BLOCKED_ROLL_ALREADY_ACTIVE":
      return {
        label: "Roll Busy",
        cls: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
      };
    case "BLOCKED_NON_LIBRARY_WIFI":
      return {
        label: "Wrong Wi-Fi",
        cls: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
      };
    case "RELOGIN_OTHER_DEVICE":
      return {
        label: "Re-Login (New Device!)",
        cls: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
      };
    case "RELOGIN_OK":
      return {
        label: "Re-Login (Same Device)",
        cls: "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
      };
    default:
      return {
        label: "Check-In OK",
        cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
      };
  }
}

export function AdminLogsView({ libraryName }: { libraryName: string }) {
  const [logs, setLogs] = useState<DeviceLog[]>([]);
  const [wifiLockEnabled, setWifiLockEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<LogFilter>("ALL");
  const [search, setSearch] = useState("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/security/device-logs?blocked=false", {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data?.ok) {
        setLogs(data.logs ?? []);
        setWifiLockEnabled(Boolean(data.wifiLockEnabled));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const counts = useMemo(() => {
    const blockedDevice = logs.filter((l) => l.event_type === "BLOCKED_DEVICE_ALREADY_ACTIVE").length;
    const rollBusy = logs.filter((l) => l.event_type === "BLOCKED_ROLL_ALREADY_ACTIVE").length;
    const wrongWifi = logs.filter((l) => l.event_type === "BLOCKED_NON_LIBRARY_WIFI").length;
    const ok = logs.filter((l) => l.event_type === "LOGIN_OK").length;
    return {
      total: logs.length,
      blocked: blockedDevice + rollBusy + wrongWifi,
      blockedDevice,
      rollBusy,
      wrongWifi,
      ok,
    };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (filter === "BLOCKED" && (l.event_type === "LOGIN_OK" || l.event_type === "RELOGIN_OK")) return false;
      if (filter !== "ALL" && filter !== "BLOCKED" && l.event_type !== filter) return false;
      if (!q) return true;
      return (
        l.device_code.toLowerCase().includes(q) ||
        l.attempted_roll_number.toLowerCase().includes(q) ||
        (l.active_roll_number || "").toLowerCase().includes(q) ||
        (l.seat_number || "").toLowerCase().includes(q) ||
        (l.client_ip || "").toLowerCase().includes(q) ||
        l.reason.toLowerCase().includes(q)
      );
    });
  }, [logs, filter, search]);

  return (
    <div className="min-h-screen bg-[#f6f5f2] transition-colors dark:bg-slate-950">
      <AdminNav libraryName={libraryName} />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6">
        <div className="flex justify-end"><AdminWifiLockButton /></div>
        {/* Page Header */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-950/60 dark:text-red-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Admin Security Logs
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Device IDs, duplicate-login attempts, roll conflicts, and Wi-Fi access checks.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                wifiLockEnabled
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
              }`}
            >
              {wifiLockEnabled ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              Wi-Fi Lock: {wifiLockEnabled ? "ON" : "OFF"}
            </span>
            <button
              type="button"
              onClick={loadLogs}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-orange-600 dark:hover:bg-orange-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </section>

        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Events
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
              {counts.total}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFilter("BLOCKED_DEVICE_ALREADY_ACTIVE")}
            className="rounded-2xl border border-red-200 bg-red-50/70 p-4 text-left shadow-sm transition hover:border-red-300 dark:border-red-900/50 dark:bg-red-950/30"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
              2nd Login Blocked
            </p>
            <p className="mt-1 text-2xl font-bold text-red-900 dark:text-red-200">
              {counts.blockedDevice}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFilter("BLOCKED_ROLL_ALREADY_ACTIVE")}
            className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-left shadow-sm transition hover:border-amber-300 dark:border-amber-900/50 dark:bg-amber-950/30"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Roll Conflicts
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-900 dark:text-amber-200">
              {counts.rollBusy}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFilter("BLOCKED_NON_LIBRARY_WIFI")}
            className="rounded-2xl border border-purple-200 bg-purple-50/70 p-4 text-left shadow-sm transition hover:border-purple-300 dark:border-purple-900/50 dark:bg-purple-950/30"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-purple-700 dark:text-purple-400">
              Wrong Wi-Fi
            </p>
            <p className="mt-1 text-2xl font-bold text-purple-900 dark:text-purple-200">
              {counts.wrongWifi}
            </p>
          </button>
        </section>

        {/* Filters + Log List */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["ALL", `All (${counts.total})`],
                  ["BLOCKED", `Blocked (${counts.blocked})`],
                  ["BLOCKED_DEVICE_ALREADY_ACTIVE", "2nd Login"],
                  ["BLOCKED_ROLL_ALREADY_ACTIVE", "Roll Busy"],
                  ["BLOCKED_NON_LIBRARY_WIFI", "Wrong Wi-Fi"], ["RELOGIN_OTHER_DEVICE", "Re-Login (New)"], ["RELOGIN_OK", "Re-Login (Same)"],
                  ["LOGIN_OK", `OK (${counts.ok})`],
                ] as Array<[LogFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    filter === key
                      ? "bg-slate-900 text-white dark:bg-orange-600"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search DEV ID, roll, seat, IP..."
                className="min-h-[38px] w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Loading security logs...
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <CheckCircle2 className="mb-2 h-8 w-8 text-emerald-500/80" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No matching log entries
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Blocked login attempts and check-ins will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {filteredLogs.map((log) => {
                const meta = eventMeta(log.event_type);
                return (
                  <div
                    key={log.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800/70"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}>
                          {meta.label}
                        </span>
                        <code className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[11px] font-bold text-slate-800 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700">
                          <Smartphone className="h-3 w-3 text-orange-600 dark:text-orange-400" />
                          {log.device_code}
                        </code>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {shortDeviceLabel(log.user_agent)}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatDateTimeIST(log.created_at)}
                      </span>
                    </div>

                    <p className="mt-2 font-medium text-slate-800 dark:text-slate-200">
                      {log.reason}
                    </p>

                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Attempted Roll: <strong className="text-slate-800 dark:text-slate-200">{log.attempted_roll_number}</strong></span>
                      {log.active_roll_number && (
                        <span>Active Roll: <strong className="text-red-700 dark:text-red-300">{log.active_roll_number}</strong></span>
                      )}
                      {log.seat_number && (
                        <span>Seat: <strong className="text-slate-800 dark:text-slate-200">{log.seat_number}</strong></span>
                      )}
                      {log.client_ip && (
                        <span>IP: <strong className="font-mono text-slate-800 dark:text-slate-200">{log.client_ip}</strong></span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}