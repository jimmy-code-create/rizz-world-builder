import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Bookmark, Heart, LayoutGrid, MessageCircle, Sparkles } from "lucide-react";
import { SignInGate, useAnalytics } from "@/routes/_app/analytics.index";
import { AnalyticsSubShell, ErrorBlock, LoadingBlocks } from "@/components/analytics/PageShell";
import { DailyChart } from "@/components/analytics/MultiChart";
import { Delta, EmptyNote, MediaThumb, Section, StatCard, fmt, fmtDate } from "@/components/analytics/shared";
import type { AnalyticsRange } from "@/lib/analytics-data";
import { sumBuckets } from "@/lib/analytics";

export const Route = createFileRoute("/_app/analytics/posts")({
  head: () => ({ meta: [{ title: "Posts analytics · RIZZ" }] }),
  component: PostsAnalytics,
});

function PostsAnalytics() {
  const [rangeDays, setRangeDays] = useState<AnalyticsRange>(28);
  const { user, query, data } = useAnalytics(rangeDays);
  if (!user) return <SignInGate />;
  const summary = data ? sumBuckets(data.postBuckets) : null;
  const prev = data ? sumBuckets(data.prevPostBuckets) : null;
  const allPosts = data?.posts.filter(p => p.media_type !== "video") ?? [];
  return (
    <AnalyticsSubShell title="Posts" rangeDays={rangeDays} setRangeDays={setRangeDays} onRefresh={() => void query.refetch()} isFetching={query.isFetching}>
      {query.isLoading && <LoadingBlocks />}
      {query.isError && <ErrorBlock onRetry={() => void query.refetch()} />}
      {data && summary && prev && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard label="Posts" value={fmt(allPosts.length)} icon={<LayoutGrid className="h-4 w-4" aria-hidden />} sub="all-time" />
            <StatCard label="Likes" value={fmt(allPosts.reduce((s, p) => s + (p.like_count ?? 0), 0))} icon={<Heart className="h-4 w-4" aria-hidden />} delta={<Delta current={summary.likes} previous={prev.likes} />} sub="all-time total" />
            <StatCard label="Comments" value={fmt(allPosts.reduce((s, p) => s + (p.comment_count ?? 0), 0))} icon={<MessageCircle className="h-4 w-4" aria-hidden />} delta={<Delta current={summary.comments} previous={prev.comments} />} />
            <StatCard label="Saves" value={data.tracked.saves ? fmt(summary.saves) : "—"} icon={<Bookmark className="h-4 w-4" aria-hidden />} delta={<Delta current={summary.saves} previous={prev.saves} />} />
          </div>

          <Section title="Post engagement per day" icon={<Heart className="h-5 w-5" aria-hidden />} right={`${fmt(summary.likes + summary.comments + summary.reactions)} events`}>
            <div className="mt-3"><DailyChart data={data.postBuckets} mode="bar" series={[
              { key: "likes", label: "Likes", color: "var(--chart-1)" },
              { key: "comments", label: "Comments", color: "var(--chart-2)" },
              { key: "reactions", label: "Reactions", color: "var(--chart-3)" },
              { key: "saves", label: "Saves", color: "var(--chart-4)" },
            ]} /></div>
            <p className="mt-1 text-xs text-muted-foreground">Posts do not have a view counter yet, so this page shows likes, comments, reactions and saves per day.</p>
          </Section>

          <Section title="Posts per day" icon={<LayoutGrid className="h-5 w-5" aria-hidden />}>
            <div className="mt-3"><DailyChart data={data.postBuckets} mode="area" series={[{ key: "posts", label: "Posts published", color: "var(--chart-2)" }]} height={180} /></div>
          </Section>

          <Section title={`Every post (${data.topPosts.length})`} icon={<LayoutGrid className="h-5 w-5" aria-hidden />}>
            {data.topPosts.length === 0 ? <EmptyNote>No posts yet. Your posts will appear here with covers and real numbers.</EmptyNote> : (
              <ul className="mt-2 divide-y divide-divider">
                {data.topPosts.map((p, i) => {
                  const cover = p.mediaUrls?.[0] ?? p.mediaUrl;
                  return (
                    <li key={p.id} className="flex items-center gap-3 py-3">
                      <span className="w-6 shrink-0 text-center font-display text-base font-bold text-muted-foreground tabular-nums">{i + 1}</span>
                      <Link to="/p/$postId" params={{ postId: p.id }} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={`Open post ${p.caption || "Untitled post"}`}>
                        <MediaThumb url={cover} type="image" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-foreground">{p.caption || "Untitled post"}</span>
                          <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
                            <span className="inline-flex items-center gap-1"><Heart className="h-3.5 w-3.5" aria-hidden />{fmt(p.likes)}</span>
                            <span className="inline-flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" aria-hidden />{fmt(p.comments)}</span>
                            <span className="inline-flex items-center gap-1"><Sparkles className="h-3.5 w-3.5" aria-hidden />{fmt(p.reactions)}</span>
                          </span>
                          <span className="block text-[11px] text-muted-foreground">{fmtDate(p.createdAt)}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        </>
      )}
    </AnalyticsSubShell>
  );
}
