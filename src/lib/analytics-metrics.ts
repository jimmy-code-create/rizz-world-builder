import type { AnalyticsData } from "@/lib/analytics-data";
import type { DayBucket } from "@/lib/analytics";

/** A metric the main graph can show, YouTube Studio style. */
export type MetricKey =
  | "views" | "likes" | "comments" | "reactions" | "saves"
  | "storyViews" | "follows" | "posts" | "reels" | "engagement" | "profileViews";

export type MetricDef = {
  key: MetricKey;
  label: string;
  /** Sum of this metric over the current buckets. */
  total: (b: DayBucket[]) => number;
  /** Previous-period total, for the +% chip. Null when it cannot be told. */
  prevTotal: (d: AnalyticsData) => number | null;
  color: string;
  /** True when the metric needs a database table that may not be live yet. */
  needsTracking?: boolean;
  /** Plain words for the "what this means" line under the graph. */
  hint: string;
};

const sumKey = (key: keyof DayBucket) => (b: DayBucket[]) =>
  b.reduce((s, x) => s + (x[key] as number), 0);

const sumEngagement = (b: DayBucket[]) =>
  b.reduce((s, x) => s + x.likes + x.comments + x.reactions + x.saves, 0);

const bucketTotal = (d: AnalyticsData, key: keyof DayBucket) =>
  d.prevBuckets.reduce((s, x) => s + (x[key] as number), 0);
const bucketEngagement = (d: AnalyticsData) =>
  d.prevBuckets.reduce((s, x) => s + x.likes + x.comments + x.reactions + x.saves, 0);

export const CHANNEL_METRICS: MetricDef[] = [
  { key: "views", label: "Reel views", total: sumKey("views"), prevTotal: (d) => bucketTotal(d, "views"), color: "var(--primary)", needsTracking: true, hint: "One view counts once per person, per reel, per day." },
  { key: "likes", label: "Likes", total: sumKey("likes"), prevTotal: (d) => bucketTotal(d, "likes"), color: "var(--chart-1)", hint: "Likes on your reels and posts in this period." },
  { key: "comments", label: "Comments", total: sumKey("comments"), prevTotal: (d) => bucketTotal(d, "comments"), color: "var(--chart-2)", hint: "New comments in this period." },
  { key: "reactions", label: "Reactions", total: sumKey("reactions"), prevTotal: (d) => bucketTotal(d, "reactions"), color: "var(--chart-3)", hint: "Emoji reactions on posts and stories." },
  { key: "saves", label: "Saves", total: sumKey("saves"), prevTotal: (d) => bucketTotal(d, "saves"), color: "var(--chart-4)", hint: "People who saved your work to look at later." },
  { key: "storyViews", label: "Story views", total: sumKey("storyViews"), prevTotal: () => null, color: "var(--chart-2)", hint: "Views on all your stories." },
  { key: "follows", label: "New followers", total: sumKey("follows"), prevTotal: (d) => bucketTotal(d, "follows"), color: "var(--chart-1)", hint: "People who followed you in this period." },
  { key: "engagement", label: "Engagement", total: sumEngagement, prevTotal: bucketEngagement, color: "var(--primary)", hint: "Likes + comments + reactions + saves together." },
  { key: "profileViews", label: "Profile views", total: (b) => b.reduce((s, x) => s + (((x as any).profileViews as number) ?? 0), 0), prevTotal: () => null, color: "var(--chart-4)", needsTracking: true, hint: "People who opened your profile page." },
  { key: "posts", label: "Posts made", total: sumKey("posts"), prevTotal: (d) => bucketTotal(d, "posts"), color: "var(--chart-3)", hint: "Posts and reels you published in this period." },
];

/** Key numbers shown as the big row at the top, like YouTube Studio. */
export function channelKeyNumbers(d: AnalyticsData, buckets: DayBucket[], prevBuckets: DayBucket[]) {
  const sum = (arr: DayBucket[], k: keyof DayBucket) => arr.reduce((s, x) => s + (x[k] as number), 0);
  const sumE = (arr: DayBucket[]) => arr.reduce((s, x) => s + x.likes + x.comments + x.reactions + x.saves, 0);
  return [
    { key: "views" as MetricKey, label: "Reel views", value: d.tracked.reels ? sum(buckets, "views") : null, prev: sum(prevBuckets, "views") },
    { key: "storyViews" as MetricKey, label: "Story views", value: d.tracked.storyViews ? sum(buckets, "storyViews") : null, prev: null },
    { key: "likes" as MetricKey, label: "Likes", value: sum(buckets, "likes"), prev: sum(prevBuckets, "likes") },
    { key: "engagement" as MetricKey, label: "Engagement", value: sumE(buckets), prev: sumE(prevBuckets) },
  ];
}
