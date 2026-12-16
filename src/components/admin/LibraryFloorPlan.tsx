"use client";

import React from "react";
import { computeSessionDurations, formatStopwatch } from "@/lib/time";
import type { SeatRecord, SessionRecord } from "@/types/database";

const FLOOR_PLAN_SEAT_SET = new Set([
  "601", "602", "603", "604", "605", "606", "607", "608", "609",
  "610", "611", "612", "613", "614",
  "615", "616", "617", "618",
  "619", "620", "621", "622", "623",
  "624", "625", "626",
  "627", "628", "629", "630", "631",
  "632", "633", "634", "635",
  "636", "637", "638", "639", "640",
  "641", "642",
  "643", "644", "645", "646", "647",
  "648", "649", "650",
  "651", "652", "653", "654", "655", "656", "657",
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
    (s) => !FLOOR_PLAN_SEAT_SET.has(s.seat_number)
  );

  const renderDesk = (seatNum: string) => {
    const seat = seatMap.get(seatNum);
    if (!seat) {
      return (
        <div
          key={seatNum}
          className="flex h-[68px] w-[72px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-[10px] text-slate-400"
        >
          {seatNum}
          <span>(Removed)</span>
        </div>
      );
    }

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

    const isEmpty = seat.status === "EMPTY";
    const isWorking = seat.status === "WORKING";
    const isOverdue = Boolean(durations?.isBreakOverdue);

    const tileStyle = isEmpty
      ? "border-slate-300 bg-slate-200/80 text-slate-800 hover:border-slate-500"
      : isWorking
        ? "border-emerald-600 bg-emerald-100 text-emerald-950 hover:bg-emerald-200/80"
        : isOverdue
          ? "border-red-600 bg-amber-100 text-red-950 ring-2 ring-red-500"
          : "border-amber-500 bg-amber-100 text-amber-950 hover:bg-amber-200/80";

    return (
      <button
        key={seat.id}
        type="button"
        onClick={() => onSelectSeat(seat)}
        title={
          isEmpty
            ? `Seat ${seat.seat_number} — Empty`
            : `Seat ${seat.seat_number} — ${seat.current_occupant_name} (${seat.status})`
        }
        className={`flex h-[68px] w-[72px] flex-col justify-between rounded-lg border-2 p-1.5 text-left transition ${tileStyle}`}
      >
        <div className="flex w-full items-center justify-between">
          <span className="text-xs font-extrabold leading-none">
            {seat.seat_number}
          </span>
          <span
            className={`h-2 w-2 rounded-full ${
              isEmpty
                ? "bg-slate-500"
                : isWorking
                  ? "bg-emerald-600"
                  : isOverdue
                    ? "bg-red-600"
                    : "bg-amber-500"
            }`}
          />
        </div>

        {isEmpty ? (
          <span className="text-[10px] font-medium text-slate-500">Empty</span>
        ) : (
          <div className="w-full space-y-0.5 leading-tight">
            <p className="truncate text-[10px] font-semibold">
              {seat.current_occupant_name?.split(" ")[0]}
            </p>
            {seat.status === "ON_BREAK" && durations ? (
              <p
                className={`font-mono text-[9px] font-bold ${
                  isOverdue ? "text-red-700" : "text-amber-900"
                }`}
              >
                Away {formatStopwatch(durations.currentBreakElapsedSeconds).slice(3)}
              </p>
            ) : durations ? (
              <p className="font-mono text-[9px] text-emerald-900">
                {formatStopwatch(durations.workingSeconds)}
              </p>
            ) : null}
          </div>
        )}
      </button>
    );
  };

  const Pillar = () => (
    <div className="h-[68px] w-2.5 shrink-0 rounded-sm bg-slate-400/70" />
  );

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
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
          {/* Left Zone: Shelves, Entrance, 610-614 */}
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-4">
              <div className="space-y-3">
                <div className="flex h-14 w-44 items-center justify-center rounded-lg border-2 border-slate-400 bg-slate-100 text-xs font-bold tracking-widest text-slate-600">
                  SHELVES
                </div>
                <div className="flex h-16 w-24 items-center justify-center rounded-lg border border-dashed border-slate-400 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  → ENTRANCE
                </div>
              </div>
              <div className="flex flex-col gap-1.5 pt-8">
                {["610", "611"].map(renderDesk)}
              </div>
            </div>

            <div className="border-t-4 border-slate-400 pt-2">
              <div className="flex flex-col gap-1.5">
                {["612", "613", "614"].map(renderDesk)}
              </div>
            </div>
          </div>

          {/* Center-Left Double Column: 623-619 | 627-631 */}
          <div className="flex items-stretch gap-1.5 pt-4">
            <div className="flex flex-col gap-1.5">
              {["623", "622", "621", "620", "619"].map(renderDesk)}
            </div>
            <div className="w-2.5 rounded-sm bg-slate-400/70" />
            <div className="flex flex-col gap-1.5">
              {["627", "628", "629", "630", "631"].map(renderDesk)}
            </div>
          </div>

          {/* Center-Right Double Column: 640-636 | 643-647 */}
          <div className="flex items-stretch gap-1.5 pt-4">
            <div className="flex flex-col gap-1.5">
              {["640", "639", "638", "637", "636"].map(renderDesk)}
            </div>
            <div className="w-2.5 rounded-sm bg-slate-400/70" />
            <div className="flex flex-col gap-1.5">
              {["643", "644", "645", "646", "647"].map(renderDesk)}
            </div>
          </div>

          {/* Right Wall Vertical Column: 657-651 */}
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

        {/* EXTRA ADMIN-ADDED SEATS (if any outside 601-657) */}
        {extraSeats.length > 0 && (
          <div className="border-t border-slate-200 pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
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
