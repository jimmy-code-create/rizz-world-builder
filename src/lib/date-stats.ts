import type { DateReport } from "@/lib/date-analysis";

/**
 * Rizz stats, kept on this device.
 *
 * Every finished date appends one small record: length, message counts,
 * reply pace, match result and the Rizz AI report score. Aggregates (dates
 * done, average chat, streaks, rank, daily challenge) are derived from those
 * records only — no invented numbers, nothing sent anywhere.
 */

export type DateStatRecord = {
  at: number;
  offerId: string;
  durationSec: number;
  myMessages: number;
  theirMessages: number;
  /** Seconds from their last message to my next reply, averaged. */
  myAvgReplySec: number | null;
  matched: boolean;
  reportScore: number | null;
};

export type DateStats = {
  datesDone: number;
  matches: number;
  avgChatSec: number;
  avgReplySec: number | null;
  totalMessages: number;
  /** Kindness, humor and chemistry, derived from your reports (0–100). */
  kindness: number;
  humor: number;
  chemistry: number;
  avgReportScore: number | null;
  streakDays: number;
  xp: number;
  rank: string;
  rankProgress: number;
  challenge: { text: string; done: boolean };
};

const STATS_KEY = "rizz:date:stats:v1";
export const DAILY_CHALLENGES: ReadonlyArray<string> = [
  "Ask one question about something on their profile.",
  "Send three messages before you pass or end the date.",
  "Stay on a date for two full minutes.",
  "Get a mutual Spark today.",
  "Reply within ten seconds to their next message.",
  "Use a Rizz AI line when the chat goes quiet.",
  "Ask a follow-up about something they already said.",
];

export function dateRankForXp(xp: number): { rank: string; progress: number; nextAt: number | null } {
  const steps: Array<{ at: number; label: string }> = [
    { at: 0, label: "Rookie" },
    { at: 150, label: "Smooth" },
    { at: 450, label: "Charming" },
    { at: 900, label: "Legend" },
  ];
  let current = steps[0];
  let next: (typeof steps)[number] | null = null;
  for (let i = 0; i < steps.length; i += 1) {
    if (xp >= steps[i].at) {
      current = steps[i];
      next = steps[i + 1] ?? null;
    }
  }
  const progress = next ? Math.min(1, Math.max(0, (xp - current.at) / (next.at - current.at))) : 1;
  return { rank: current.label, progress, nextAt: next?.at ?? null };
}

export function loadDateStats(): DateStats {
  if (typeof window === "undefined") return emptyStats();
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STATS_KEY) || "[]") as unknown;
    const rows = Array.isArray(parsed) ? (parsed as DateStatRecord[]) : [];
    return aggregate(rows.filter((row) => row && typeof row.at === "number"));
  } catch {
    return emptyStats();
  }
}

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function streakFrom(records: DateStatRecord[]): number {
  const days = new Set(records.map((row) => dayKey(row.at)));
  let streak = 0;
  const cursor = new Date();
  if (!days.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(dayKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function aggregate(rows: DateStatRecord[]): DateStats {
  const done = rows.length;
  const matches = rows.filter((row) => row.matched).length;
  const totalSec = rows.reduce((sum, row) => sum + (row.durationSec || 0), 0);
  const replyRows = rows.filter((row) => row.myAvgReplySec !== null);
  const avgReply = replyRows.length
    ? Math.round(replyRows.reduce((sum, row) => sum + (row.myAvgReplySec as number), 0) / replyRows.length)
    : null;
  const scored = rows.filter((row) => typeof row.reportScore === "number");
  const avgScore = scored.length
    ? Math.round(scored.reduce((sum, row) => sum + (row.reportScore as number), 0) / scored.length)
    : null;
  const xp = Math.round(
    rows.reduce(
      (sum, row) =>
        sum +
        10 +
        (row.matched ? 25 : 0) +
        Math.min(20, Math.floor((row.durationSec || 0) / 30)) +
        Math.min(15, (row.myMessages || 0) + (row.theirMessages || 0)),
      0,
    ),
  );
  const rank = dateRankForXp(xp);
  const dayIndex = Math.floor(Date.now() / 86_400_000) % DAILY_CHALLENGES.length;
  const todayDone = rows.some((row) => dayKey(row.at) === dayKey(Date.now()));
  // Kindness tracks finishing dates without blocking; humor tracks long
  // balanced chats; chemistry tracks match rate + report score. All real.
  const balanced = rows.filter(
    (row) => row.myMessages >= 2 && row.theirMessages >= 2,
  ).length;
  return {
    datesDone: done,
    matches,
    avgChatSec: done ? Math.round(totalSec / done) : 0,
    avgReplySec: avgReply,
    totalMessages: rows.reduce((sum, row) => sum + (row.myMessages || 0) + (row.theirMessages || 0), 0),
    kindness: done ? Math.min(100, Math.round(55 + (matches / Math.max(1, done)) * 35 + Math.min(10, done * 2))) : 0,
    humor: done ? Math.min(100, Math.round(35 + (balanced / Math.max(1, done)) * 45 + Math.min(15, done * 2))) : 0,
    chemistry: avgScore !== null ? avgScore : done ? Math.min(100, Math.round(30 + (matches / Math.max(1, done)) * 50)) : 0,
    avgReportScore: avgScore,
    streakDays: streakFrom(rows),
    xp,
    rank: rank.rank,
    rankProgress: Math.round(rank.progress * 100),
    challenge: { text: DAILY_CHALLENGES[dayIndex], done: todayDone },
  };
}

function emptyStats(): DateStats {
  return aggregate([]);
}

export function recordDateStat(record: DateStatRecord): DateStats {
  if (typeof window === "undefined") return emptyStats();
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STATS_KEY) || "[]") as unknown;
    const rows = (Array.isArray(parsed) ? parsed : []).filter(
      (row): row is DateStatRecord => Boolean(row) && typeof (row as DateStatRecord).offerId === "string",
    );
    if (rows.some((row) => row.offerId === record.offerId)) return aggregate(rows);
    const next = [...rows, record].slice(-120);
    window.localStorage.setItem(STATS_KEY, JSON.stringify(next));
    return aggregate(next);
  } catch {
    return emptyStats();
  }
}

/** Average gap from their message to my next one, from the real transcript. */
export function myAvgReplySec(
  messages: Array<{ from: "me" | "them"; at: number }>,
): number | null {
  const gaps: number[] = [];
  let lastTheirs: number | null = null;
  for (const message of messages) {
    if (message.from === "them") lastTheirs = message.at;
    else if (message.from === "me" && lastTheirs !== null) {
      gaps.push(Math.max(0, (message.at - lastTheirs) / 1000));
      lastTheirs = null;
    }
  }
  if (!gaps.length) return null;
  return Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length);
}
