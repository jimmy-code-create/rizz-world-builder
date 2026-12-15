/**
 * Pure aggregation helpers for the analytics page.
 *
 * Every number here comes from real rows: post counters, engagement events
 * (likes, comments, reactions, saves, follows), story counters and reel view
 * marks. Nothing is invented — a missing table reads as "not tracked yet".
 */

export type DayBucket = {
  /** yyyy-mm-dd in the viewer's local time. */
  day: string;
  label: string;
  views: number;
  likes: number;
  comments: number;
  reactions: number;
  saves: number;
  follows: number;
  storyViews: number;
  posts: number;
  reels: number;
};

export type AnalyticsSummary = {
  views: number;
  likes: number;
  comments: number;
  reactions: number;
  saves: number;
  follows: number;
  storyViews: number;
  posts: number;
  reels: number;
  engagement: number;
};

export type TopReel = {
  id: string;
  caption: string;
  mediaUrl: string | null;
  createdAt: string;
  views: number | null;
  likes: number;
  comments: number;
  reactions: number;
  score: number;
};

export type HeatCell = { hour: number; dow: number; count: number };

export type AnalyticsRange = 7 | 28 | 90;

function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function dayLabel(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], { month: "short", day: "numeric" });
}

/** Builds `days` empty local-day buckets ending today, oldest first. */
export function buildDayBuckets(days: number, now: Date = new Date()): DayBucket[] {
  const buckets: DayBucket[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = dayKey(date);
    buckets.push({
      day: key,
      label: dayLabel(key),
      views: 0,
      likes: 0,
      comments: 0,
      reactions: 0,
      saves: 0,
      follows: 0,
      storyViews: 0,
      posts: 0,
      reels: 0,
    });
  }
  return buckets;
}

const FIELD_BY_KIND: Record<string, keyof DayBucket> = {
  views: "views",
  likes: "likes",
  comments: "comments",
  reactions: "reactions",
  saves: "saves",
  follows: "follows",
  storyViews: "storyViews",
  posts: "posts",
  reels: "reels",
};

/** Adds dated events into buckets. Events older than the window are ignored. */
export function applyEvents(
  buckets: DayBucket[],
  events: Array<{ kind: string; at: string | null | undefined }>,
): DayBucket[] {
  const index = new Map(buckets.map((bucket, i) => [bucket.day, i]));
  for (const event of events) {
    const field = FIELD_BY_KIND[event.kind];
    if (!field || !event.at) continue;
    const date = new Date(event.at);
    if (Number.isNaN(date.getTime())) continue;
    const slot = index.get(dayKey(date));
    if (slot === undefined) continue;
    const bucket = buckets[slot];
    const current = bucket[field];
    if (typeof current === "number") bucket[field] = current + 1;
  }
  return buckets;
}

export function sumBuckets(buckets: DayBucket[]): AnalyticsSummary {
  const summary: AnalyticsSummary = {
    views: 0,
    likes: 0,
    comments: 0,
    reactions: 0,
    saves: 0,
    follows: 0,
    storyViews: 0,
    posts: 0,
    reels: 0,
    engagement: 0,
  };
  for (const bucket of buckets) {
    summary.views += bucket.views;
    summary.likes += bucket.likes;
    summary.comments += bucket.comments;
    summary.reactions += bucket.reactions;
    summary.saves += bucket.saves;
    summary.follows += bucket.follows;
    summary.storyViews += bucket.storyViews;
    summary.posts += bucket.posts;
    summary.reels += bucket.reels;
  }
  summary.engagement =
    summary.likes + summary.comments + summary.reactions + summary.saves;
  return summary;
}

/** Previous-window comparison: percentage change, or null when it cannot be told. */
export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function sumField(rows: Array<Record<string, unknown>>, field: string): number {
  let total = 0;
  for (const row of rows) {
    const value = row[field];
    if (typeof value === "number" && Number.isFinite(value)) total += value;
  }
  return total;
}

type PostLike = {
  id: string;
  caption?: string | null;
  media_url?: string | null;
  created_at: string;
  like_count?: number | null;
  comment_count?: number | null;
  reaction_count?: number | null;
  media_type?: string | null;
};

/** Ranks reels by real engagement, with view marks when they exist. */
export function rankTopReels(
  posts: PostLike[],
  viewCounts: Record<string, number> | null,
  limit = 5,
): TopReel[] {
  return posts
    .filter((post) => post.media_type === "video")
    .map((post) => {
      const likes = post.like_count ?? 0;
      const comments = post.comment_count ?? 0;
      const reactions = post.reaction_count ?? 0;
      const views = viewCounts ? (viewCounts[post.id] ?? 0) : null;
      return {
        id: post.id,
        caption: (post.caption ?? "").trim(),
        mediaUrl: post.media_url ?? null,
        createdAt: post.created_at,
        views,
        likes,
        comments,
        reactions,
        score: likes * 3 + comments * 5 + reactions * 2 + (views ?? 0),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** 7 × 24 grid of when engagement happened. */
export function buildHeatmap(
  events: Array<{ at: string | null | undefined }>,
): HeatCell[] {
  const cells: HeatCell[] = [];
  for (let dow = 0; dow < 7; dow += 1) {
    for (let hour = 0; hour < 24; hour += 1) {
      cells.push({ dow, hour, count: 0 });
    }
  }
  for (const event of events) {
    if (!event.at) continue;
    const date = new Date(event.at);
    if (Number.isNaN(date.getTime())) continue;
    const index = date.getDay() * 24 + date.getHours();
    cells[index].count += 1;
  }
  return cells;
}

/** Compact axis number: 950, 1.2K, 3.4M. */
export function formatAxis(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(value));
}
