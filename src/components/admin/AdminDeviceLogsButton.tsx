"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldAlert, Wifi, X } from "lucide-react";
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

function shortDeviceLabel(ua: string | null): string {
  if (!ua) return "Unknown";
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return "Android";
  if (/Windows/i.test(ua)) return /Edg/i.test(ua) ? "Windows (Edge)" : "Windows PC";
  if (/Macintosh/i.test(ua)) return "Mac";
  return "Browser";
}

function eventBadge(type: string) {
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
    default:
      return {
        label: "Check-In OK",
        cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
      };
  }
}

export function AdminDeviceLogsButton() {
  const [open, setOpen] = useState(false);
  const [blockedOnly, setBlockedOnly] = useState(true);
  const [logs, setLogs] = useState<DeviceLog[]>([]);
  const [wifiLockEnabled, setWifiLockEnabled] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadLogs = useCallback(async (onlyBlocked: boolean) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/security/device-logs?blocked=${onlyBlocked ? "true" : "false"}`,
        { cache: "no-store" }
      );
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
    if (open) loadLogs(blockedOnly);
  }, [open, blockedOnly, loadLogs]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
      >
        <ShieldAlert className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
        Device Logs
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px]">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[#f6f5f2] shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Device Security &amp; Login Logs
                </h3>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Wifi className="h-3.5 w-3.5" />
                  Wi-Fi IP Lock:{" "}
                  <strong className={wifiLockEnabled ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}>
                    {wifiLockEnabled ? "ACTIVE" : "OFF (set ALLOWED_LIBRARY_IPS in Vercel)"}
                  </strong>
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

            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white/70 px-5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setBlockedOnly(true)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    blockedOnly
                      ? "bg-red-600 text-white"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  Blocked Attempts
                </button>
                <button
                  type="button"
                  onClick={() => setBlockedOnly(false)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    !blockedOnly
                      ? "bg-slate-900 text-white dark:bg-orange-600"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  All Activity
                </button>
              </div>
              <button
                type="button"
                onClick={() => loadLogs(blockedOnly)}
                className="text-xs font-semibold text-orange-600 hover:underline dark:text-orange-400"
              >
                Refresh
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {loading ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Loading logs...
                </p>
              ) : logs.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  {blockedOnly
                    ? "No blocked duplicate-device or wrong-Wi-Fi attempts yet."
                    : "No device login logs recorded yet."}
                </p>
              ) : (
                <div className="space-y-2">
                  {logs.map((log) => {
                    const badge = eventBadge(log.event_type);
                    return (
                      <div
                        key={log.id}
                        className="rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-800 dark:bg-slate-700 dark:text-slate-100">
                              {log.device_code}
                            </code>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {shortDeviceLabel(log.user_agent)}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTimeIST(log.created_at)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-slate-700 dark:text-slate-200">
                          {log.reason}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>Attempted: <strong>{log.attempted_roll_number}</strong></span>
                          {log.active_roll_number && (
                            <span>Active: <strong>{log.active_roll_number}</strong></span>
                          )}
                          {log.seat_number && <span>Seat: <strong>{log.seat_number}</strong></span>}
                          {log.client_ip && <span>IP: <strong>{log.client_ip}</strong></span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}