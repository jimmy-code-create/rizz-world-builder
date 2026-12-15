import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Bookmark,
  Eye,
  Film,
  Heart,
  Info,
  MessageCircle,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { fetchUserPosts } from "@/lib/posts";
import { fetchReelViewCounts, fetchReelViewMarks } from "@/lib/reel-view-marks";
import { formatNumber } from "@/lib/formatters";
import {
  applyEvents,
  buildDayBuckets,
  buildHeatmap,
  percentChange,
  rankTopReels,
  sumBuckets,
  sumField,
  type AnalyticsRange,
  type DayBucket,
} from "@/lib/analytics";
import { Heatmap } from "@/components/analytics/Heatmap";
import { ReelViewsChart } from "@/components/analytics/ReelViewsChart";
import { EngagementChart } from "@/components/analytics/EngagementChart";
import { AudienceChart } from "@/components/analytics/AudienceChart";

export const Route = createFileRoute("/_app/analytics")({
  head: () => ({ meta: [{ title: "Analytics · RIZZ" }] }),
  component: AnalyticsPage,
});

const RANGES: Array<{ value: AnalyticsRange; label: string }> = [
  { value: 7, label: "7 days" },
  { value: 28, label: "28 days" },
  { value: 90, label: "90 days" },
];

type EventRow = { kind: string; at: string };

async function safeRows(
  run: () => Promise<{ data: unknown; error: { message: string } | null }>,
): Promise<{ rows: Array<Record<string, unknown>>; ok: boolean }> {
  try {
    const { data, error } = await run();
    if (error) return { rows: [], ok: false };
    return { rows: (data ?? []) as Array<Record<string, unknown>>, ok: true };
  } catch {
    return { rows: [], ok: false };
  }
}

function Delta({ current, previous }: { current: number; previous: number }) {
  const change = percentChange(current, previous);
  if (change === null) {
    return <span className="text-[11px] text-muted-foreground">no last period yet</span>;
  }
  const up = change >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span
      className={`flex items-center gap-1 text-[11px] font-bold tabular-nums ${up ? "text-primary" : "text-danger"}`}
      aria-label={`${up ? "Up" : "Down"} ${Math.abs(change)}% from last period`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {up ? "+" : ""}
      {change}%
    </span>
  );
}

function AnalyticsPage() {
  const { user } = useAuth();
  const [rangeDays, setRangeDays] = useState<AnalyticsRange>(28);

  const query = useQuery({
    queryKey: ["analytics", user?.id ?? "anon", rangeDays],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async () => {
      const uid = user!.id;
      const now = new Date();
      const startOfWindow = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (rangeDays - 1));
      const startOfPrev = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (rangeDays * 2 - 1));
      const since = startOfWindow.toISOString();
      const sincePrev = startOfPrev.toISOString();
      const prevEnd = startOfWindow.toISOString();

      const posts = await fetchUserPosts(uid);
      const postIds = posts.map((p) => p.id);
      const reelIds = posts.filter((p) => p.media_type === "video").map((p) => p.id);

      const [likesR, commentsR, reactionsR, savesR, followsR, storiesR, viewMarksR] =
        await Promise.all([
          safeRows(() =>
            supabase
              .from("post_likes")
              .select("post_id, created_at")
              .in("post_id", postIds)
              .gte("created_at", sincePrev)
              .limit(10000),
          ),
          safeRows(() =>
            supabase
              .from("post_comments")
              .select("post_id, created_at")
              .in("post_id", postIds)
              .is("deleted_at", null)
              .gte("created_at", sincePrev)
              .limit(10000),
          ),
          safeRows(() =>
            supabase
              .from("post_reactions")
              .select("post_id, created_at")
              .in("post_id", postIds)
              .gte("created_at", sincePrev)
              .limit(10000),
          ),
          safeRows(() =>
            supabase
              .from("bookmarks")
              .select("post_id, created_at")
              .in("post_id", postIds)
              .gte("created_at", sincePrev)
              .limit(10000),
          ),
          safeRows(() =>
            supabase
              .from("follows")
              .select("created_at")
              .eq("following_id", uid)
              .gte("created_at", sincePrev)
              .limit(10000),
          ),
          safeRows(() =>
            supabase
              .from("stories")
              .select("id, created_at, view_count, like_count")
              .eq("author_id", uid)
              .gte("created_at", sincePrev)
              .limit(500),
          ),
          Promise.allSettled([
            fetchReelViewMarks(reelIds, sincePrev),
            fetchReelViewCounts(postIds),
          ]).then(async ([marksResult, countsResult]) => {
            let marks: Array<{ post_id: string; viewed_at: string }> = [];
            if (marksResult.status === "fulfilled") marks = marksResult.value;
            let counts: Record<string, number> | null = null;
            if (countsResult.status === "fulfilled") counts = countsResult.value;
            return { marks, counts };
          }),
        ]);

      const build = (fromIso: string, toIso: string | null): DayBucket[] => {
        const events: EventRow[] = [];
        const push = (rows: Array<Record<string, unknown>>, kind: string, field = "created_at") => {
          for (const row of rows) {
            const at = row[field];
            if (typeof at === "string" && at >= fromIso && (!toIso || at < toIso)) {
              events.push({ kind, at });
            }
          }
        };
        push(likesR.rows, "likes");
        push(commentsR.rows, "comments");
        push(reactionsR.rows, "reactions");
        push(savesR.rows, "saves");
        push(followsR.rows, "follows");
        for (const mark of viewMarksR.marks) {
          if (mark.viewed_at >= fromIso && (!toIso || mark.viewed_at < toIso)) {
            events.push({ kind: "views", at: mark.viewed_at });
          }
        }
        // Story views have no per-view timestamp in this window query, so they
        // are graphed by story creation day using the stored counter once.
        for (const story of storiesR.rows) {
          const at = story.created_at;
          const count = typeof story.view_count === "number" ? story.view_count : 0;
          if (typeof at === "string" && at >= fromIso && (!toIso || at < toIso)) {
            for (let i = 0; i < count; i += 1) events.push({ kind: "storyViews", at });
          }
        }
        for (const post of posts) {
          if (post.created_at >= fromIso && (!toIso || post.created_at < toIso)) {
            events.push({ kind: "posts", at: post.created_at });
            if (post.media_type === "video") events.push({ kind: "reels", at: post.created_at });
          }
        }
        return applyEvents(buildDayBuckets(rangeDays, toIso ? new Date(new Date(toIso).getTime() - 1) : now), events);
      };

      const buckets = build(since, null);
      const prevBuckets = build(sincePrev, prevEnd);
      const heatEvents: Array<{ at: string }> = [
        ...likesR.rows,
        ...commentsR.rows,
        ...reactionsR.rows,
        ...savesR.rows,
      ]
        .map((row) => ({ at: typeof row.created_at === "string" ? row.created_at : "" }))
        .filter((row) => row.at && row.at >= since);

      const totals = {
        likes: sumField(posts as unknown as Array<Record<string, unknown>>, "like_count"),
        comments: sumField(posts as unknown as Array<Record<string, unknown>>, "comment_count"),
        reactions: sumField(posts as unknown as Array<Record<string, unknown>>, "reaction_count"),
      };

      return {
        posts,
        buckets,
        prevBuckets,
        heatEvents,
        topReels: rankTopReels(posts, viewMarksR.counts),
        // Which sources actually answered. A source that failed reads as
        // "not tracked yet", never as a fake zero graph.
        tracked: {
          likes: likesR.ok,
          comments: commentsR.ok,
          reactions: reactionsR.ok,
          saves: savesR.ok,
          follows: followsR.ok,
          storyViews: storiesR.ok,
          reels: viewMarksR.counts !== null,
        },
        totals,
        storyRows: storiesR.rows,
        rangeDays,
      };
    },
  });

  const data = useMemo(() => {
    if (!query.data) return null;
    const summary = sumBuckets(query.data.buckets);
    const prev = sumBuckets(query.data.prevBuckets);
    const avgViews = query.data.buckets.length
      ? Math.round(summary.views / query.data.buckets.length)
      : 0;
    return {
      ...query.data,
      summary,
      prev,
      avgViews,
      heatmap: buildHeatmap(query.data.heatEvents),
      storyViewsTotal: sumField(
        query.data.storyRows as Array<Record<string, unknown>>,
        "view_count",
      ),
    };
  }, [query.data]);

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10 text-center">
        <BarChart3 className="mx-auto h-10 w-10 text-primary" aria-hidden />
        <h1 className="mt-3 font-display text-2xl font-bold text-foreground">Analytics</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Sign in to see how your reels and posts are doing.
        </p>
        <Button asChild className="mt-4 h-11">
          <Link to="/login">Sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-28 pt-4">
      <div className="flex items-center gap-2">
        <BarChart3 className="h-7 w-7 text-primary" aria-hidden />
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Analytics
        </h1>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
          aria-label="Refresh analytics"
          className="ml-auto h-11 w-11"
        >
          <RefreshCw className={`h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`} aria-hidden />
        </Button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Your reels, posts and audience — real numbers from real activity.
      </p>

      <div className="mt-4 flex gap-1.5" role="tablist" aria-label="Analytics period">
        {RANGES.map((range) => {
          const selected = rangeDays === range.value;
          return (
            <button
              key={range.value}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setRangeDays(range.value)}
              className={`flex min-h-[44px] flex-1 items-center justify-center rounded-xl border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                selected
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-divider text-muted-foreground hover:text-foreground"
              }`}
            >
              {range.label}
            </button>
          );
        })}
      </div>

      {query.isLoading && (
        <div className="mt-6 space-y-3" role="status" aria-label="Loading analytics">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="skeleton-shimmer h-24 rounded-2xl" />
            ))}
          </div>
          <div className="skeleton-shimmer h-72 rounded-2xl" />
          <div className="skeleton-shimmer h-56 rounded-2xl" />
        </div>
      )}

      {query.isError && (
        <div className="mt-6 rounded-2xl border border-divider bg-card p-6 text-center">
          <p className="text-sm text-muted-foreground">Couldn&apos;t load your analytics.</p>
          <Button type="button" variant="outline" onClick={() => void query.refetch()} className="mt-3 h-11">
            Try again
          </Button>
        </div>
      )}

      {data && (
        <>
          {/* Stat cards */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard
              label="Reel views"
              value={data.tracked.reels ? formatNumber(data.summary.views) : "—"}
              icon={<Eye className="h-4 w-4" aria-hidden />}
              delta={<Delta current={data.summary.views} previous={data.prev.views} />}
              sub={data.tracked.reels ? `${data.summary.reels} reels posted` : "view tracking not set up yet"}
            />
            <StatCard
              label="Likes"
              value={formatNumber(data.totals.likes)}
              icon={<Heart className="h-4 w-4" aria-hidden />}
              delta={<Delta current={data.summary.likes} previous={data.prev.likes} />}
              sub="all-time on your posts"
            />
            <StatCard
              label="Comments"
              value={formatNumber(data.totals.comments)}
              icon={<MessageCircle className="h-4 w-4" aria-hidden />}
              delta={<Delta current={data.summary.comments} previous={data.prev.comments} />}
              sub="all-time on your posts"
            />
            <StatCard
              label="New followers"
              value={data.tracked.follows ? formatNumber(data.summary.follows) : "—"}
              icon={<UserPlus className="h-4 w-4" aria-hidden />}
              delta={<Delta current={data.summary.follows} previous={data.prev.follows} />}
              sub="in this period"
            />
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard
              label="Reactions"
              value={formatNumber(data.totals.reactions)}
              icon={<Sparkles className="h-4 w-4" aria-hidden />}
              delta={<Delta current={data.summary.reactions} previous={data.prev.reactions} />}
              sub="all-time on your posts"
            />
            <StatCard
              label="Saves"
              value={data.tracked.saves ? formatNumber(data.summary.saves) : "—"}
              icon={<Bookmark className="h-4 w-4" aria-hidden />}
              delta={<Delta current={data.summary.saves} previous={data.prev.saves} />}
              sub="people saved your posts"
            />
            <StatCard
              label="Story views"
              value={data.tracked.storyViews ? formatNumber(data.storyViewsTotal) : "—"}
              icon={<Eye className="h-4 w-4" aria-hidden />}
              delta={<span className="text-[11px] text-muted-foreground">all stories</span>}
              sub="stored view counter"
            />
            <StatCard
              label="Engagement"
              value={formatNumber(data.summary.engagement)}
              icon={<BarChart3 className="h-4 w-4" aria-hidden />}
              delta={<Delta current={data.summary.engagement} previous={data.prev.engagement} />}
              sub="likes + comments + reactions + saves"
            />
          </div>

          {!data.tracked.reels && (
            <p className="mt-3 flex items-start gap-1.5 rounded-xl border border-divider bg-card px-3 py-2.5 text-xs text-muted-foreground" role="status">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              <span>
                Reel views light up once the <strong className="text-foreground">reel view tracking</strong> update
                is applied to the database. Until then this page shows your real likes, comments, reactions,
                saves, followers and story views — no made-up numbers.
              </span>
            </p>
          )}

          {/* Reel views */}
          <section className="mt-4 rounded-2xl border border-divider bg-card p-4" aria-label="Reel views">
            <div className="flex items-center gap-2">
              <Eye className="h-5 w-5 text-primary" aria-hidden />
              <h2 className="font-display text-lg font-bold text-foreground">Reel views</h2>
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                {data.tracked.reels
                  ? `${formatNumber(data.summary.views)} views · avg ${formatNumber(data.avgViews)}/day`
                  : "not tracked yet"}
              </span>
            </div>
            {data.tracked.reels ? (
              <div className="mt-3">
                <ReelViewsChart data={data.buckets} avg={data.avgViews} />
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                Views are counted once per person per day when a reel opens in the feed. This graph
                starts filling as soon as tracking is live.
              </p>
            )}
          </section>

          {/* Engagement */}
          <section className="mt-3 rounded-2xl border border-divider bg-card p-4" aria-label="Daily engagement">
            <div className="flex items-center gap-2">
              <Heart className="h-5 w-5 text-primary" aria-hidden />
              <h2 className="font-display text-lg font-bold text-foreground">Engagement per day</h2>
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                {formatNumber(data.summary.engagement)} events
              </span>
            </div>
            <div className="mt-3">
              <EngagementChart data={data.buckets} />
            </div>
            {!data.tracked.likes && !data.tracked.comments && (
              <p className="mt-2 text-xs text-muted-foreground">
                Engagement events couldn&apos;t be read right now — totals above still come from your post counters.
              </p>
            )}
          </section>

          {/* Audience */}
          <section className="mt-3 rounded-2xl border border-divider bg-card p-4" aria-label="Audience growth">
            <div className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" aria-hidden />
              <h2 className="font-display text-lg font-bold text-foreground">Audience growth</h2>
            </div>
            <div className="mt-3">
              <AudienceChart data={data.buckets} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              New followers per day, plus story views grouped by the day each story was posted.
            </p>
          </section>

          {/* Heatmap */}
          <section className="mt-3 rounded-2xl border border-divider bg-card p-4" aria-label="When people engage">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" aria-hidden />
              <h2 className="font-display text-lg font-bold text-foreground">When people engage</h2>
            </div>
            <div className="mt-3">
              <Heatmap cells={data.heatmap} />
            </div>
          </section>

          {/* Top reels */}
          <section className="mt-3 rounded-2xl border border-divider bg-card p-4" aria-label="Top reels">
            <div className="flex items-center gap-2">
              <Film className="h-5 w-5 text-primary" aria-hidden />
              <h2 className="font-display text-lg font-bold text-foreground">Top reels</h2>
              <Link
                to="/reels"
                className="ml-auto min-h-[44px] text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Open Reels
              </Link>
            </div>
            {data.topReels.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                No reels yet. Post your first reel and it will show up here with its real numbers.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-divider">
                {data.topReels.map((reel, index) => (
                  <li key={reel.id} className="flex min-h-[44px] items-center gap-3 py-2.5">
                    <span className="w-6 shrink-0 text-center font-display text-base font-bold text-muted-foreground tabular-nums">
                      {index + 1}
                    </span>
                    <Link
                      to="/p/$postId"
                      params={{ postId: reel.id }}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      aria-label={`Open reel: ${reel.caption || "Untitled reel"}`}
                    >
                      {reel.mediaUrl ? (
                        <img
                          src={reel.mediaUrl}
                          alt=""
                          className="h-12 w-9 shrink-0 rounded-md object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <span className="grid h-12 w-9 shrink-0 place-items-center rounded-md bg-surface-2 text-muted-foreground">
                          <Film className="h-4 w-4" aria-hidden />
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground">
                          {reel.caption || "Untitled reel"}
                        </span>
                        <span className="block text-xs tabular-nums text-muted-foreground">
                          {reel.views !== null ? `${formatNumber(reel.views)} views · ` : ""}
                          {formatNumber(reel.likes)} likes · {formatNumber(reel.comments)} comments ·{" "}
                          {formatNumber(reel.reactions)} reactions
                        </span>
                      </span>
                    </Link>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {new Date(reel.createdAt).toLocaleDateString([], { month: "short", day: "numeric" })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  delta,
  sub,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  delta: React.ReactNode;
  sub: string;
}) {
  return (
    <div className="rounded-2xl border border-divider bg-card p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <span className="text-primary">{icon}</span>
        {label}
      </p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums text-foreground">{value}</p>
      <div className="mt-0.5 flex min-h-4 items-center gap-1.5">
        {delta}
        <span className="truncate text-[11px] text-muted-foreground">{sub}</span>
      </div>
    </div>
  );
}
