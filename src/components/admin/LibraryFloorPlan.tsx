"use client";

import React from "react";
import { computeSessionDurations, formatStopwatch } from "@/lib/time";
import type { SeatRecord, SessionRecord } from "@/types/database";

const FLOOR_PLAN_SEAT_SET = new Set([
  "601",
  "602",
  "603",
  "604",
  "605",
  "606",
  "607",
  "608",
  "609",
  "610",
  "611",
  "612",
  "613",
  "614",
  "615",
  "616",
  "617",
  "618",
  "619",
  "620",
  "621",
  "622",
  "623",
  "624",
  "625",
  "626",
  "627",
  "628",
  "629",
  "630",
  "631",
  "632",
  "633",
  "634",
  "635",
  "636",
  "637",
  "638",
  "639",
  "640",
  "641",
  "642",
  "643",
  "644",
  "645",
  "646",
  "647",
  "648",
  "649",
  "650",
  "651",
  "652",
  "653",
  "654",
  "655",
  "656",
  "657",
]);

interface LibraryFloorPlanProps {
  seats: SeatRecord[];
  sessionById: Map<string, SessionRecord>;
  authoritativeNowMs: number;
  onSelectSeat: (seat: SeatRecord) => void;
}

export function LibraryFloorPlan({
  seats,
  sessionById,
  authoritativeNowMs,
  onSelectSeat,
}: LibraryFloorPlanProps) {
  const seatMap = new Map<string, SeatRecord>();
  for (const s of seats) {
    seatMap.set(s.seat_number, s);
  }

  const extraSeats = seats.filter(
    (s) => !FLOOR_PLAN_SEAT_SET.has(s.seat_number),
  );

  const renderDesk = (seatNum: string) => {
    const seat = seatMap.get(seatNum);
    if (!seat) {
      return (
        <div
          key={seatNum}
          className="flex h-[68px] w-[72px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-[10px] text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500"
        >
          {seatNum}
          <span>(—)</span>
        </div>
      );
    }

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

    const isEmpty = seat.status === "EMPTY";
    const isIn = seat.status === "WORKING";
    const isOverdue = Boolean(durations?.isBreakOverdue);

    const tileStyle = isEmpty
      ? "border-slate-300/90 bg-slate-100 text-slate-700 hover:border-slate-500 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-slate-500"
      : isIn
        ? "border-emerald-500 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 dark:border-emerald-500/80 dark:bg-emerald-950/60 dark:text-emerald-100"
        : isOverdue
          ? "border-red-500 bg-red-50 text-red-950 ring-2 ring-red-500/70 dark:border-red-500 dark:bg-red-950/60 dark:text-red-100"
          : "border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100 dark:border-amber-500/80 dark:bg-amber-950/60 dark:text-amber-100";

    return (
      <button
        key={seat.id}
        type="button"
        onClick={() => onSelectSeat(seat)}
        title={
          isEmpty
            ? `Seat ${seat.seat_number} — Empty`
            : `Seat ${seat.seat_number} — ${seat.current_occupant_name} (${isIn ? "In" : "On Break"})`
        }
        className={`flex h-[68px] w-[72px] flex-col justify-between rounded-xl border-2 p-1.5 text-left shadow-sm transition hover:-translate-y-0.5 ${tileStyle}`}
      >
        <div className="flex w-full items-center justify-between">
          <span className="text-xs font-extrabold leading-none">
            {seat.seat_number}
          </span>
          <span
            className={`h-2 w-2 rounded-full ${
              isEmpty
                ? "bg-slate-400 dark:bg-slate-500"
                : isIn
                  ? "bg-emerald-500"
                  : isOverdue
                    ? "animate-pulse bg-red-500"
                    : "bg-amber-500"
            }`}
          />
        </div>

        {isEmpty ? (
          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            Empty
          </span>
        ) : (
          <div className="w-full space-y-0.5 leading-tight">
            <p className="truncate text-[10px] font-semibold">
              {seat.current_occupant_name?.split(" ")[0]}
            </p>
            {seat.status === "ON_BREAK" && durations ? (
              <p
                className={`font-mono text-[9px] font-bold ${
                  isOverdue
                    ? "text-red-700 dark:text-red-300"
                    : "text-amber-800 dark:text-amber-200"
                }`}
              >
                Away{" "}
                {formatStopwatch(durations.currentBreakElapsedSeconds).slice(3)}
              </p>
            ) : durations ? (
              <p className="font-mono text-[9px] text-emerald-800 dark:text-emerald-200">
                {formatStopwatch(durations.workingSeconds)}
              </p>
            ) : null}
          </div>
        )}
      </button>
    );
  };

  const Pillar = () => (
    <div className="h-[68px] w-2.5 shrink-0 rounded-sm bg-slate-300 dark:bg-slate-700" />
  );

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="min-w-[1060px] space-y-6">
        {/* TOP WALL ROW */}
        <div className="flex items-center gap-1.5">
          {["601", "602", "603"].map(renderDesk)}
          <Pillar />
          {["604", "605", "606"].map(renderDesk)}
          <Pillar />
          {["607", "608", "609"].map(renderDesk)}
          <Pillar />
          {["624", "625", "626"].map(renderDesk)}
          <Pillar />
          {["641", "642"].map(renderDesk)}
        </div>

        {/* MIDDLE SECTION */}
        <div className="flex items-start justify-between gap-6">
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-4">
              <div className="space-y-3">
                <div className="flex h-14 w-44 items-center justify-center rounded-xl border-2 border-slate-300 bg-slate-100 text-xs font-bold tracking-widest text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  SHELVES
                </div>
                <div className="flex h-16 w-24 items-center justify-center rounded-xl border border-dashed border-slate-400 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
                  → ENTRANCE
                </div>
              </div>
              <div className="flex flex-col gap-1.5 pt-8">
                {["610", "611"].map(renderDesk)}
              </div>
            </div>

            <div className="border-t-4 border-slate-300 pt-2 dark:border-slate-700">
              <div className="flex flex-col gap-1.5">
                {["612", "613", "614"].map(renderDesk)}
              </div>
            </div>
          </div>

          <div className="flex items-stretch gap-1.5 pt-4">
            <div className="flex flex-col gap-1.5">
              {["623", "622", "621", "620", "619"].map(renderDesk)}
            </div>
            <div className="w-2.5 rounded-sm bg-slate-300 dark:bg-slate-700" />
            <div className="flex flex-col gap-1.5">
              {["627", "628", "629", "630", "631"].map(renderDesk)}
            </div>
          </div>

          <div className="flex items-stretch gap-1.5 pt-4">
            <div className="flex flex-col gap-1.5">
              {["640", "639", "638", "637", "636"].map(renderDesk)}
            </div>
            <div className="w-2.5 rounded-sm bg-slate-300 dark:bg-slate-700" />
            <div className="flex flex-col gap-1.5">
              {["643", "644", "645", "646", "647"].map(renderDesk)}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            {["657", "656", "655", "654", "653", "652", "651"].map(renderDesk)}
          </div>
        </div>

        {/* BOTTOM WALL ROW */}
        <div className="flex items-center justify-end gap-1.5 pt-2">
          {[
            "615",
            "616",
            "617",
            "618",
            "632",
            "633",
            "634",
            "635",
            "648",
            "649",
            "650",
          ].map(renderDesk)}
        </div>

        {extraSeats.length > 0 && (
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Additional Configured Seats
            </p>
            <div className="flex flex-wrap gap-2">
              {extraSeats.map((s) => renderDesk(s.seat_number))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
