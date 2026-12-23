export interface StudyBadge {
  id: string;
  symbol: string;
  label: string;
  hint: string;
  tone: "amber" | "orange" | "indigo" | "emerald" | "violet" | "sky";
}

export interface BadgeSessionInput {
  ist_start_date: string;
  started_at: string;
  ended_at?: string | null;
  total_working_seconds: number | null;
}

function toISTHour(iso: string): number {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 12;
  const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.getUTCHours();
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function computeStreakDays(
  activeDateKeys: Set<string>,
  todayIST: string
): number {
  if (activeDateKeys.size === 0) return 0;
  let cursor = activeDateKeys.has(todayIST)
    ? todayIST
    : shiftDateKey(todayIST, -1);

  if (!activeDateKeys.has(cursor)) return 0;

  let streak = 0;
  while (activeDateKeys.has(cursor)) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

export function computeStudyBadges(params: {
  streakDays: number;
  weekWorkingSeconds: number;
  daysAttendedInWeek: number;
  rank?: number;
  weekSessions: BadgeSessionInput[];
}): StudyBadge[] {
  const { streakDays, weekWorkingSeconds, daysAttendedInWeek, rank, weekSessions } = params;
  const badges: StudyBadge[] = [];

  let hasEarlyBird = false;
  let hasNightOwl = false;
  const daySec = new Map<string, number>();

  for (const s of weekSessions) {
    if (s.started_at && toISTHour(s.started_at) < 7) hasEarlyBird = true;
    const endIso = s.ended_at || s.started_at;
    if (endIso && toISTHour(endIso) >= 21) hasNightOwl = true;
    if (s.ist_start_date) {
      daySec.set(
        s.ist_start_date,
        (daySec.get(s.ist_start_date) || 0) + (s.total_working_seconds || 0)
      );
    }
  }

  const maxDaySec = Math.max(0, ...Array.from(daySec.values()));

  if (rank === 1 && weekWorkingSeconds > 0) {
    badges.push({ id: "week-champ", symbol: "👑", label: "Weekly Champ", hint: "Ranked #1 this week", tone: "amber" });
  }
  if (streakDays >= 7) {
    badges.push({ id: "streak-7", symbol: "🔥", label: `${streakDays}-Day Streak`, hint: "7+ consecutive days studying", tone: "orange" });
  } else if (streakDays >= 3) {
    badges.push({ id: "streak-3", symbol: "🔥", label: `${streakDays}-Day Streak`, hint: "3+ consecutive days studying", tone: "orange" });
  }
  if (weekWorkingSeconds >= 36000) {
    badges.push({ id: "ten-hour-club", symbol: "⚡", label: "10-Hour Club", hint: "10+ focused hours this week", tone: "violet" });
  }
  if (maxDaySec >= 21600) {
    badges.push({ id: "daily-marathon", symbol: "🎯", label: "6h Marathon", hint: "6+ hours in a single day", tone: "emerald" });
  }
  if (daysAttendedInWeek >= 5) {
    badges.push({ id: "consistent", symbol: "📚", label: "Consistent", hint: "Studied 5+ days this week", tone: "sky" });
  }
  if (hasEarlyBird) {
    badges.push({ id: "early-bird", symbol: "🌅", label: "Early Bird", hint: "Checked in before 7:00 AM IST", tone: "amber" });
  }
  if (hasNightOwl) {
    badges.push({ id: "night-owl", symbol: "🦉", label: "Night Owl", hint: "Studied past 9:00 PM IST", tone: "indigo" });
  }

  return badges;
}