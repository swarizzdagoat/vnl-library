"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckSquare,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
} from "lucide-react";

type TodoItem = {
  id: string;
  title: string;
  is_done: boolean;
  created_at: string;
};

const PRESETS = {
  "50/10": { focus: 50 * 60, break: 10 * 60, label: "50 / 10" },
  "25/5": { focus: 25 * 60, break: 5 * 60, label: "25 / 5" },
} as const;

type PresetKey = keyof typeof PRESETS;

function playGentleChime() {
  try {
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate([120, 80, 120]);
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.95);
  } catch {
    // ignore audio blocks
  }
}

export function StudentStudyTools() {
  const [hasActiveSession, setHasActiveSession] = useState(false);
  const [tab, setTab] = useState<"TODO" | "POMODORO">("TODO");

  // To-Do state
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [newTask, setNewTask] = useState("");
  const [savingTask, setSavingTask] = useState(false);
  const [todoError, setTodoError] = useState<string | null>(null);

  // Pomodoro state
  const [preset, setPreset] = useState<PresetKey>("50/10");
  const [phase, setPhase] = useState<"FOCUS" | "BREAK">("FOCUS");
  const [secondsLeft, setSecondsLeft] = useState<number>(PRESETS["50/10"].focus);
  const [running, setRunning] = useState(false);
  const [completedBlocks, setCompletedBlocks] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadTodos = useCallback(async () => {
    try {
      const res = await fetch("/api/sessions/todos", { cache: "no-store" });
      if (res.status === 401) {
        setHasActiveSession(false);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setHasActiveSession(true);
      setTodos(data.todos ?? []);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    loadTodos();
    const poll = setInterval(loadTodos, 15000);
    return () => clearInterval(poll);
  }, [loadTodos]);

  useEffect(() => {
    if (!running) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          playGentleChime();
          setRunning(false);
          if (phase === "FOCUS") {
            setCompletedBlocks((c) => c + 1);
            setPhase("BREAK");
            return PRESETS[preset].break;
          } else {
            setPhase("FOCUS");
            return PRESETS[preset].focus;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [running, phase, preset]);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTask.trim();
    if (!title) return;
    setSavingTask(true);
    setTodoError(null);
    try {
      const res = await fetch("/api/sessions/todos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setTodoError(data?.error || "Could not add task.");
        return;
      }
      setTodos((prev) => [...prev, data.todo]);
      setNewTask("");
    } catch {
      setTodoError("Network error.");
    } finally {
      setSavingTask(false);
    }
  };

  const handleToggle = async (item: TodoItem) => {
    const next = !item.is_done;
    setTodos((prev) => prev.map((t) => (t.id === item.id ? { ...t, is_done: next } : t)));
    const res = await fetch("/api/sessions/todos", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, isDone: next }),
    });
    if (!res.ok) {
      setTodos((prev) => prev.map((t) => (t.id === item.id ? { ...t, is_done: !next } : t)));
    }
  };

  const handleDelete = async (id: string) => {
    setTodos((prev) => prev.filter((t) => t.id !== id));
    await fetch(`/api/sessions/todos?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  };

  const selectPreset = (nextPreset: PresetKey) => {
    setRunning(false);
    setPreset(nextPreset);
    setSecondsLeft(phase === "FOCUS" ? PRESETS[nextPreset].focus : PRESETS[nextPreset].break);
  };

  const switchPhase = (nextPhase: "FOCUS" | "BREAK") => {
    setRunning(false);
    setPhase(nextPhase);
    setSecondsLeft(nextPhase === "FOCUS" ? PRESETS[preset].focus : PRESETS[preset].break);
  };

  if (!hasActiveSession) return null;

  const doneCount = todos.filter((t) => t.is_done).length;
  const totalCount = todos.length;
  const todoPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const totalPhaseSec = phase === "FOCUS" ? PRESETS[preset].focus : PRESETS[preset].break;
  const progress = Math.max(0, Math.min(1, 1 - secondsLeft / totalPhaseSec));
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <section className="mx-auto w-full max-w-md px-4 pb-8 pt-2">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-slate-100 bg-slate-50/80 p-1.5">
          <button
            type="button"
            onClick={() => setTab("TODO")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              tab === "TODO"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" />
            To-Do {totalCount > 0 ? `(${doneCount}/${totalCount})` : ""}
          </button>
          <button
            type="button"
            onClick={() => setTab("POMODORO")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              tab === "POMODORO"
                ? "bg-orange-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Timer className="h-3.5 w-3.5" />
            Pomodoro
          </button>
        </div>

        {/* To-Do Panel */}
        {tab === "TODO" && (
          <div className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Today&apos;s Private Goals
              </p>
              {totalCount > 0 && (
                <span className="text-[11px] font-bold text-emerald-700">
                  {todoPct}% done
                </span>
              )}
            </div>

            {totalCount > 0 && (
              <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${todoPct}%` }}
                />
              </div>
            )}

            <form onSubmit={handleAddTask} className="flex gap-2">
              <input
                type="text"
                value={newTask}
                maxLength={120}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="Add a study task..."
                className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingTask || !newTask.trim()}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
                aria-label="Add task"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>

            {todoError && (
              <p className="mt-2 text-[11px] font-medium text-red-600">{todoError}</p>
            )}

            {todos.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-400">
                Add your goals for today — only you can see this list.
              </p>
            ) : (
              <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                {todos.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggle(item)}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                        item.is_done
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-300 bg-white"
                      }`}
                      aria-label={item.is_done ? "Mark incomplete" : "Mark complete"}
                    >
                      {item.is_done && <Check className="h-3.5 w-3.5" />}
                    </button>
                    <span
                      className={`min-w-0 flex-1 break-words text-xs ${
                        item.is_done
                          ? "text-slate-400 line-through"
                          : "font-medium text-slate-800"
                      }`}
                    >
                      {item.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      aria-label="Delete task"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Aesthetic Pomodoro Panel */}
        {tab === "POMODORO" && (
          <div className="flex flex-col items-center p-5">
            <div className="mb-3 flex w-full items-center justify-between gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                {(["FOCUS", "BREAK"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => switchPhase(p)}
                    className={`rounded-md px-2.5 py-1 transition ${
                      phase === p
                        ? p === "FOCUS"
                          ? "bg-orange-600 text-white"
                          : "bg-emerald-600 text-white"
                        : "text-slate-500"
                    }`}
                  >
                    {p === "FOCUS" ? "Focus" : "Break"}
                  </button>
                ))}
              </div>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                {(Object.keys(PRESETS) as PresetKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => selectPreset(key)}
                    className={`rounded-md px-2 py-1 transition ${
                      preset === key ? "bg-slate-900 text-white" : "text-slate-500"
                    }`}
                  >
                    {PRESETS[key].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Circular Progress Ring */}
            <div className="relative my-2 flex h-36 w-36 items-center justify-center">
              <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#f1f5f9"
                  strokeWidth="10"
                />
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={phase === "FOCUS" ? "#ea580c" : "#10b981"}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-700"
                />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="font-mono text-3xl font-extrabold tracking-tight text-slate-900">
                  {mm}:{ss}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
                  {phase === "FOCUS" ? "Stay Focused" : "Short Break"}
                </span>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-6 text-xs font-bold text-white shadow-sm transition ${
                  phase === "FOCUS"
                    ? "bg-orange-600 hover:bg-orange-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {running ? "Pause" : "Start"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setSecondsLeft(
                    phase === "FOCUS" ? PRESETS[preset].focus : PRESETS[preset].break
                  );
                }}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-slate-600 hover:bg-slate-50"
                aria-label="Reset timer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>

            {completedBlocks > 0 && (
              <p className="mt-3 text-[11px] font-semibold text-emerald-700">
                {completedBlocks} focus block{completedBlocks > 1 ? "s" : ""} completed today
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}