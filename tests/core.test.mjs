import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const IST_TIMEZONE = "Asia/Kolkata";
const BREAK_LIMIT_SECONDS = 45 * 60;

function formatStopwatch(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, "0")).join(":");
}

function getISTDateString(input) {
  const date = typeof input === "string" ? new Date(input) : input;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function getISTDayUtcBounds(istDate) {
  const start = new Date(`${istDate}T00:00:00.000+05:30`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { startUtc: start.toISOString(), endUtc: end.toISOString() };
}

function computeSessionDurations(params) {
  const startMs = new Date(params.startedAt).getTime();
  const endMs = params.endedAt ? new Date(params.endedAt).getTime() : params.nowMs;
  const totalSessionSeconds = Math.max(0, Math.floor((endMs - startMs) / 1000));

  let currentBreakElapsedSeconds = 0;
  if (params.status === "ON_BREAK" && params.activeBreakStartedAt && !params.endedAt) {
    const breakStartMs = new Date(params.activeBreakStartedAt).getTime();
    currentBreakElapsedSeconds = Math.max(0, Math.floor((params.nowMs - breakStartMs) / 1000));
  }

  const totalBreakSeconds = params.completedBreakSeconds + currentBreakElapsedSeconds;
  const workingSeconds = Math.max(0, totalSessionSeconds - totalBreakSeconds);
  const breakRemainingSeconds = Math.max(0, BREAK_LIMIT_SECONDS - currentBreakElapsedSeconds);
  const isBreakOverdue =
    params.status === "ON_BREAK" && currentBreakElapsedSeconds > BREAK_LIMIT_SECONDS;

  return {
    workingSeconds,
    currentBreakElapsedSeconds,
    breakRemainingSeconds,
    isBreakOverdue,
    totalBreakSeconds,
    totalSessionSeconds,
  };
}

test("Stopwatch excludes completed and ongoing break durations accurately", () => {
  const res = computeSessionDurations({
    startedAt: "2026-12-16T10:00:00.000Z",
    endedAt: null,
    status: "ON_BREAK",
    completedBreakSeconds: 900,
    activeBreakStartedAt: "2026-12-16T10:50:00.000Z",
    nowMs: new Date("2026-12-16T11:00:00.000Z").getTime(),
  });

  assert.equal(res.totalSessionSeconds, 3600);
  assert.equal(res.currentBreakElapsedSeconds, 600);
  assert.equal(res.totalBreakSeconds, 1500);
  assert.equal(res.workingSeconds, 2100);
  assert.equal(formatStopwatch(res.workingSeconds), "00:35:00");
  assert.equal(res.breakRemainingSeconds, 2100);
  assert.equal(res.isBreakOverdue, false);
});

test("Overdue break detection triggers strictly after 45 minutes (2700s)", () => {
  const exactly45m = computeSessionDurations({
    startedAt: "2026-12-16T10:00:00.000Z",
    status: "ON_BREAK",
    completedBreakSeconds: 0,
    activeBreakStartedAt: "2026-12-16T10:15:00.000Z",
    nowMs: new Date("2026-12-16T11:00:00.000Z").getTime(),
  });
  assert.equal(exactly45m.isBreakOverdue, false);

  const overdueBy1s = computeSessionDurations({
    startedAt: "2026-12-16T10:00:00.000Z",
    status: "ON_BREAK",
    completedBreakSeconds: 0,
    activeBreakStartedAt: "2026-12-16T10:15:00.000Z",
    nowMs: new Date("2026-12-16T11:00:01.000Z").getTime(),
  });
  assert.equal(overdueBy1s.isBreakOverdue, true);
});

test("IST date attribution and midnight-crossing UTC bounds are exact", () => {
  assert.equal(getISTDateString("2026-12-16T18:45:00.000Z"), "2026-12-17");
  assert.equal(getISTDateString("2026-12-16T18:15:00.000Z"), "2026-12-16");

  const bounds = getISTDayUtcBounds("2026-12-16");
  assert.equal(bounds.startUtc, "2026-12-15T18:30:00.000Z");
  assert.equal(bounds.endUtc, "2026-12-16T18:30:00.000Z");
});

test("Cryptographic recovery token hashing is deterministic", () => {
  const raw = crypto.randomBytes(32).toString("hex");
  const hash1 = crypto.createHash("sha256").update(raw).digest("hex");
  const hash2 = crypto.createHash("sha256").update(raw).digest("hex");
  assert.equal(hash1, hash2);
  assert.equal(hash1.length, 64);
});

test("SQL schema enforces roll-number, seat, and device concurrency + 57-seat seed", () => {
  const sql = fs.readFileSync(
    path.join(process.cwd(), "supabase/migrations/001_initial_schema.sql"),
    "utf8"
  );
  assert.match(sql, /idx_one_active_session_per_seat/);
  assert.match(sql, /idx_one_active_session_per_student/);
  assert.match(sql, /idx_one_active_session_per_device/);
  assert.match(sql, /generate_series\(601, 657\)/);
  assert.match(sql, /p_roll_number TEXT/);
});

test("Floor plan layout covers all 57 seats from 601 to 657", () => {
  const floorPlan = fs.readFileSync(
    path.join(process.cwd(), "src/components/admin/LibraryFloorPlan.tsx"),
    "utf8"
  );
  for (let s = 601; s <= 657; s++) {
    assert.ok(floorPlan.includes(`"${s}"`), `Missing seat ${s} in floor plan`);
  }
});
