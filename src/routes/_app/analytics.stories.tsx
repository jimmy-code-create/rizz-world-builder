import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Eye, Heart, Sparkles } from "lucide-react";
import { SignInGate, useAnalytics } from "@/routes/_app/analytics.index";
import { AnalyticsSubShell, ErrorBlock, LoadingBlocks } from "@/components/analytics/PageShell";
import { DailyChart } from "@/components/analytics/MultiChart";
import { EmptyNote, MediaThumb, Section, StatCard, fmt, fmtDate } from "@/components/analytics/shared";
import { buildDayBuckets, countEmojis } from "@/lib/analytics";
import type { AnalyticsRange } from "@/lib/analytics-data";
import type { FeedPost } from "@/lib/posts";

export const Route = createFileRoute("/_app/analytics/stories")({
  head: () => ({ meta: [{ title: "Stories analytics · RIZZ" }] }),
  component: StoriesAnalytics,
});

function StoriesAnalytics() {
  const [rangeDays, setRangeDays] = useState<AnalyticsRange>(28);
  const { user, query, data } = useAnalytics(rangeDays);
  const daily = useMemo(() => {
    if (!data) return null;
    const buckets = buildDayBuckets(rangeDays);
    const byDay = new Map(buckets.map(b => [b.day, b]));
    const keyOf = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const hasViews = data.storyViewsRows.length > 0;
    if (hasViews) for (const r of data.storyViewsRows) { const b = byDay.get(keyOf(r.viewed_at)); if (b) b.storyViews += 1; }
    else for (const s of data.storyRows) { const b = byDay.get(keyOf(s.created_at)); if (b) b.storyViews += (s.view_count ?? 0); }
    for (const r of data.storyLikesRows) { const b = byDay.get(keyOf(r.created_at ?? data.storyRows.find((s: any) => s.id === r.story_id)?.created_at ?? "")); if (b) b.likes += 1; }
    for (const r of data.storyReactionsRows) { const b = byDay.get(keyOf(r.created_at ?? "")); if (b) b.reactions += 1; }
    return buckets;
  }, [data, rangeDays]);

  if (!user) return <SignInGate />;
  const emojiCounts = data ? countEmojis(data.storyReactionsRows as any) : [];
  return (
    <AnalyticsSubShell title="Stories" rangeDays={rangeDays} setRangeDays={setRangeDays} onRefresh={() => void query.refetch()} isFetching={query.isFetching}>
      {query.isLoading && <LoadingBlocks />}
      {query.isError && <ErrorBlock onRetry={() => void query.refetch()} />}
      {data && daily && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard label="Story views" value={data.tracked.storyViews ? fmt(data.totals.storyViews) : "—"} icon={<Eye className="h-4 w-4" aria-hidden />} sub="all stories" />
            <StatCard label="Stories" value={fmt(data.storyRows.length)} sub="in selected window + before" />
            <StatCard label="Likes" value={fmt(data.totals.storyLikes)} icon={<Heart className="h-4 w-4" aria-hidden />} sub="story likes" />
            <StatCard label="Reactions" value={fmt(data.totals.storyReactions)} icon={<Sparkles className="h-4 w-4" aria-hidden />} sub="emoji reactions" />
          </div>

          <Section title="Story views per day" icon={<Eye className="h-5 w-5" aria-hidden />} right={data.storyViewsRows.length ? "by view time" : "by story post day"}>
            {data.storyRows.length || data.storyViewsRows.length ? <div className="mt-3"><DailyChart data={daily} mode="area" series={[{ key: "storyViews", label: "Story views", color: "var(--chart-4)" }]} /></div>
              : <EmptyNote>No stories in this period yet.</EmptyNote>}
            <p className="mt-1 text-xs text-muted-foreground">{data.storyViewsRows.length ? "Counted from real story view records." : "Story views grouped by the day each story was posted."}</p>
          </Section>

          <Section title="Story likes and reactions per day" icon={<Heart className="h-5 w-5" aria-hidden />}>
            <div className="mt-3"><DailyChart data={daily} mode="bar" series={[{ key: "likes", label: "Likes", color: "var(--chart-1)" }, { key: "reactions", label: "Reactions", color: "var(--chart-3)" }]} /></div>
          </Section>

          {emojiCounts.length > 0 && (
            <Section title="Top story reactions">
              <div className="mt-3 flex flex-wrap gap-2">
                {emojiCounts.map(e => <span key={e.emoji} className="inline-flex items-center gap-1.5 rounded-full bg-foreground/[0.06] px-3 py-1.5 text-sm"><span aria-hidden>{e.emoji}</span><span className="font-bold tabular-nums">{fmt(e.count)}</span></span>)}
              </div>
            </Section>
          )}

          <Section title={`Every story (${data.topStories.length})`} icon={<Eye className="h-5 w-5" aria-hidden />}>
            {data.topStories.length === 0 ? <EmptyNote>No stories yet. Post a story and it will show here.</EmptyNote> : (
              <ul className="mt-2 divide-y divide-divider">
                {data.topStories.map((s: any, i: number) => (
                  <li key={s.id} className="flex items-center gap-3 py-3">
                    <span className="w-6 shrink-0 text-center font-display text-base font-bold text-muted-foreground tabular-nums">{i + 1}</span>
                    <MediaThumb url={s.mediaUrl} type={s.mediaType === "video" ? "video" : "image"} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-foreground">{s.caption || "Untitled story"}</span>
                      <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
                        <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" aria-hidden />{fmt(s.views)} views</span>
                        <span className="inline-flex items-center gap-1"><Heart className="h-3.5 w-3.5" aria-hidden />{fmt(s.likes)}</span>
                        <span className="inline-flex items-center gap-1"><Sparkles className="h-3.5 w-3.5" aria-hidden />{fmt(s.reactions)}</span>
                      </span>
                      <span className="block text-[11px] text-muted-foreground">{fmtDate(s.createdAt)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}
    </AnalyticsSubShell>
  );
}
