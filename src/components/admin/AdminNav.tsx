"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays,
  ShieldAlert,
  Clock,
  LayoutDashboard,
  LogOut,
  Moon,
  Sun,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

function formatClock24IST(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

export function AdminNav({
  adminEmail,
}: {
  libraryName?: string;
  adminEmail?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [darkMode, setDarkMode] = useState(false);
  const [clockText, setClockText] = useState(() => formatClock24IST(new Date()));

  useEffect(() => {
    const saved = localStorage.getItem("vnl_admin_theme");
    const isDark = saved === "dark";
    setDarkMode(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setClockText(formatClock24IST(new Date()));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("vnl_admin_theme", next ? "dark" : "light");
  };

  const handleLogout = async () => {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/admin/login");
    router.refresh();
  };

  const initials = adminEmail
    ? adminEmail.slice(0, 2).toUpperCase()
    : "AD";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#f6f5f2]/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-2.5">
        <div className="flex items-center gap-5">
          <Link href="/admin" className="flex items-center gap-3">
            <img
              src="/mvpm-emblem.png"
              alt="MVPM Logo"
              className="h-11 w-11 shrink-0 object-contain"
            />
            <div className="flex flex-col justify-center">
            <h1
              className="text-[28px] font-bold leading-[1] tracking-wide text-slate-900 dark:text-slate-100"
              style={{ fontFamily: "'Noto Serif Devanagari', Georgia, serif", marginBottom: "-2px" }}
            >
              तक्षशिला
            </h1>
            <p className="text-[13px] font-semibold leading-[1.2] text-slate-700 dark:text-slate-300">
              VNL Library
            </p>
            <p className="mt-1 text-[11px] font-medium leading-[1.2] text-slate-500 dark:text-slate-400">
              VN Lahoti Vidyarthi Bhavan
            </p>
          </div>
          </Link>

          <nav className="flex flex-wrap items-center gap-1.5">
            <Link
              href="/admin"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                pathname === "/admin"
                  ? "border-slate-300 bg-white text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  : "border-transparent text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100"
              }`}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              Dashboard
            </Link>
            <Link
              href="/admin/calendar"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                pathname === "/admin/calendar"
                  ? "border-slate-300 bg-white text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  : "border-transparent text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Calendar & Reports
            </Link>
            <Link
              href="/admin/logs"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium sm:px-3.5 sm:py-2 sm:text-sm ${
                pathname === "/admin/logs"
                  ? "bg-slate-900 text-white dark:bg-orange-600"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <ShieldAlert className="h-4 w-4" />
              Admin Logs
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-bold tracking-wider text-slate-800 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <Clock className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
            {clockText}
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-amber-300 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <div
            title={adminEmail || "Admin"}
            className="hidden h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-orange-600 sm:flex"
          >
            {initials}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}