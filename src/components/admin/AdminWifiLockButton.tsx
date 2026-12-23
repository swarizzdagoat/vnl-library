"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert, Wifi, WifiOff, X } from "lucide-react";

type WifiLockState = {
  enabled: boolean;
  allowedIps: string;
  currentIp: string;
  updatedAt: string | null;
  updatedBy: string | null;
};

export function AdminWifiLockButton() {
  const [state, setState] = useState<WifiLockState | null>(null);
  const [open, setOpen] = useState(false);
  const [draftIps, setDraftIps] = useState("");
  const [confirmMode, setConfirmMode] = useState<null | "enable" | "disable">(null);
  const [ackChecked, setAckChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/security/wifi-lock", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json?.ok) {
        setState({
          enabled: Boolean(json.enabled),
          allowedIps: json.allowedIps || "",
          currentIp: json.currentIp || "",
          updatedAt: json.updatedAt || null,
          updatedBy: json.updatedBy || null,
        });
        setDraftIps(json.allowedIps || "");
      }
    } catch {
      // Ignore silent load errors
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const applySave = async (nextEnabled: boolean, ipsToSave: string) => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/security/wifi-lock", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled, allowedIps: ipsToSave }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        setMessage({ type: "err", text: json?.error || "Could not update Wi-Fi lock." });
        return;
      }
      setState((prev) => ({
        enabled: Boolean(json.enabled),
        allowedIps: json.allowedIps || "",
        currentIp: prev?.currentIp || "",
        updatedAt: json.updatedAt || null,
        updatedBy: json.updatedBy || null,
      }));
      setDraftIps(json.allowedIps || "");
      setConfirmMode(null);
      setAckChecked(false);
      setMessage({
        type: "ok",
        text: json.enabled ? "Wi-Fi Lock is now ON." : "Wi-Fi Lock is now OFF.",
      });
    } catch {
      setMessage({ type: "err", text: "Network error while saving." });
    } finally {
      setSaving(false);
    }
  };

  const addCurrentIp = (asPrefix: boolean) => {
    if (!state?.currentIp) return;
    let token = state.currentIp.trim();
    if (asPrefix && token.includes(".")) {
      const parts = token.split(".");
      if (parts.length === 4) token = `${parts[0]}.${parts[1]}.${parts[2]}.`;
    }
    const existing = draftIps
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!existing.includes(token)) {
      setDraftIps([...existing, token].join(", "));
    }
  };

  if (!state) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setMessage(null);
          setConfirmMode(null);
          setAckChecked(false);
          setDraftIps(state.allowedIps);
          setOpen(true);
        }}
        className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold shadow-sm transition ${
          state.enabled
            ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        }`}
      >
        {state.enabled ? (
          <Wifi className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <WifiOff className="h-3.5 w-3.5 text-slate-500" />
        )}
        Wi-Fi Lock: {state.enabled ? "ON" : "OFF"}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                    state.enabled
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {state.enabled ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Library Wi-Fi Lock
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Currently{" "}
                    <span className={state.enabled ? "font-bold text-emerald-600" : "font-bold text-slate-600 dark:text-slate-300"}>
                      {state.enabled ? "ENABLED" : "DISABLED"}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {message && (
              <div
                className={`mt-3 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                  message.type === "ok"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                }`}
              >
                {message.type === "ok" ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                )}
                {message.text}
              </div>
            )}

            <div className="mt-4 space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Allowed IPs or Prefixes (comma-separated)
              </label>
              <textarea
                rows={2}
                value={draftIps}
                onChange={(e) => setDraftIps(e.target.value)}
                placeholder="e.g. 59.184.211.215, 59.184.211."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              />
              <div className="flex flex-wrap items-center gap-2">
                {state.currentIp && (
                  <>
                    <button
                      type="button"
                      onClick={() => addCurrentIp(false)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      + My IP ({state.currentIp})
                    </button>
                    <button
                      type="button"
                      onClick={() => addCurrentIp(true)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      + Prefix (safer for restarts)
                    </button>
                  </>
                )}
              </div>
            </div>

            {!confirmMode ? (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => applySave(state.enabled, draftIps)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Save IP List
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setAckChecked(false);
                    setMessage(null);
                    setConfirmMode(state.enabled ? "disable" : "enable");
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm transition disabled:opacity-50 ${
                    state.enabled
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  {state.enabled ? "Turn OFF Wi-Fi Lock" : "Turn ON Wi-Fi Lock"}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-800/70 dark:bg-amber-950/40">
                <div className="flex items-start gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <p>
                    {confirmMode === "disable"
                      ? "Are you sure? Turning Wi-Fi Lock OFF allows students on mobile data or outside Wi-Fi to check in."
                      : "Confirm turning Wi-Fi Lock ON. Only devices matching the allowed IPs/prefixes above can check in."}
                  </p>
                </div>

                {confirmMode === "disable" && (
                  <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-amber-900 dark:text-amber-200">
                    <input
                      type="checkbox"
                      checked={ackChecked}
                      onChange={(e) => setAckChecked(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-amber-400 accent-rose-600"
                    />
                    I understand anyone outside the library Wi-Fi can check in.
                  </label>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setConfirmMode(null);
                      setAckChecked(false);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving || (confirmMode === "disable" && !ackChecked)}
                    onClick={() => applySave(confirmMode === "enable", draftIps)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold text-white shadow-sm disabled:opacity-40 ${
                      confirmMode === "disable"
                        ? "bg-rose-600 hover:bg-rose-700"
                        : "bg-emerald-600 hover:bg-emerald-700"
                    }`}
                  >
                    {saving
                      ? "Saving..."
                      : confirmMode === "disable"
                        ? "Yes, Turn OFF"
                        : "Yes, Turn ON"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}