import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Bookmark, ChevronLeft, Eye, Heart, MessageCircle, Sparkles } from "lucide-react";
import { SignInGate, useAnalytics } from "@/routes/_app/analytics.index";
import { AnalyticsSubShell, ErrorBlock, LoadingBlocks } from "@/components/analytics/PageShell";
import { DailyChart } from "@/components/analytics/MultiChart";
import { buildDayBuckets } from "@/lib/analytics";
import { EmptyNote, MediaThumb, Section, StatCard, fmt, fmtDate } from "@/components/analytics/shared";
import type { AnalyticsRange } from "@/lib/analytics-data";

export const Route = createFileRoute("/_app/analytics/content/$itemId")({
  head: () => ({ meta: [{ title: "Content analytics · RIZZ" }] }),
  component: ContentDetail,
});

function dayKeyOf(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function ContentDetail() {
  const { itemId } = useParams({ from: "/_app/analytics/content/$itemId" });
  const [rangeDays, setRangeDays] = useState<AnalyticsRange>(28);
  const { user, query, data } = useAnalytics(rangeDays);
  if (!user) return <SignInGate />;

  const found = useMemo(() => {
    if (!data) return null;
    const reel = data.posts.find((p) => p.id === itemId && p.media_type === "video");
    if (reel) {
      const marks = (data.reelMarksByPost?.[itemId] ?? []) as string[];
      const views = data.tracked.reels ? ((data.reelCounts?.[itemId] ?? 0) as number) : null;
      return { kind: "reel" as const, post: reel, caption: reel.caption ?? "", cover: reel.media_url ?? null, createdAt: reel.created_at, views, likes: reel.like_count ?? 0, comments: reel.comment_count ?? 0, reactions: reel.reaction_count ?? 0, saves: data.savesByPost[itemId] ?? null, marks };
    }
    const post = data.posts.find((p) => p.id === itemId);
    if (post) {
      return { kind: "post" as const, post, caption: post.caption ?? "", cover: (post as any).media_urls?.[0] ?? post.media_url ?? null, createdAt: post.created_at, views: null, likes: post.like_count ?? 0, comments: post.comment_count ?? 0, reactions: post.reaction_count ?? 0, saves: data.savesByPost[itemId] ?? null, marks: [] as string[] };
    }
    const story = data.storyRows.find((s: any) => s.id === itemId);
    if (story) {
      const top = data.topStories.find((s) => s.id === itemId);
      const views = data.storyViewsRows.length ? data.storyViewsRows.filter((r: any) => r.story_id === itemId).length : (story.view_count ?? 0);
      return { kind: "story" as const, post: null, caption: story.caption ?? "", cover: story.media_url ?? null, createdAt: story.created_at, views, likes: top?.likes ?? (typeof story.like_count === "number" ? story.like_count : 0), comments: 0, reactions: top?.reactions ?? 0, saves: null as number | null, marks: [] as string[] };
    }
    return null;
  }, [data, itemId]);

  const daily = useMemo(() => {
    if (!data || !found) return null;
    const buckets = buildDayBuckets(rangeDays);
    const byDay = new Map(buckets.map((b) => [b.day, b]));
    for (const at of found.marks) { const b = byDay.get(dayKeyOf(at)); if (b) (b as any).views = ((b as any).views ?? 0) + 1; }
    for (const r of data.likesRows as any[]) if (r.post_id === itemId) { const b = byDay.get(dayKeyOf(r.created_at ?? "")); if (b) b.likes += 1; }
    for (const r of data.commentsRows as any[]) if (r.post_id === itemId) { const b = byDay.get(dayKeyOf(r.created_at ?? "")); if (b) b.comments += 1; }
    for (const r of data.reactionsRows as any[]) if (r.post_id === itemId) { const b = byDay.get(dayKeyOf(r.created_at ?? "")); if (b) b.reactions += 1; }
    for (const r of data.savesRows as any[]) if (r.post_id === itemId) { const b = byDay.get(dayKeyOf(r.created_at ?? "")); if (b) b.saves += 1; }
    for (const r of data.storyViewsRows as any[]) if (r.story_id === itemId) { const b = byDay.get(dayKeyOf(r.viewed_at ?? "")); if (b) b.storyViews += 1; }
    for (const r of data.storyLikesRows as any[]) if (r.story_id === itemId) { const b = byDay.get(dayKeyOf(found.createdAt)); if (b) b.likes += 1; }
    for (const r of data.storyReactionsRows as any[]) if (r.story_id === itemId) { const b = byDay.get(dayKeyOf(r.created_at ?? "")); if (b) b.reactions += 1; }
    return buckets;
  }, [data, found, itemId, rangeDays]);

  const kindWord = found ? (found.kind === "reel" ? "Reel" : found.kind === "post" ? "Post" : "Story") : "Content";
  const exploreLink = found?.kind === "story" ? null : found ? `/p/${itemId}` : null;

  return (
    <AnalyticsSubShell title={`${kindWord} analytics`} rangeDays={rangeDays} setRangeDays={setRangeDays} onRefresh={() => void query.refetch()} isFetching={query.isFetching}>
      {query.isLoading && <LoadingBlocks />}
      {query.isError && <ErrorBlock onRetry={() => void query.refetch()} />}
      {data && !found && !query.isLoading && (
        <div className="mt-6 rounded-2xl border border-divider bg-card p-6 text-center">
          <p className="text-sm text-muted-foreground">This item is not in your last {rangeDays} days of data.</p>
          <p className="mt-1 text-xs text-muted-foreground">Try a longer period, or go back to the content list.</p>
          <Link to="/analytics" className="mt-3 inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-divider px-4 font-display text-sm font-bold text-primary"><ChevronLeft className="h-4 w-4" aria-hidden /> Back to analytics</Link>
        </div>
      )}
      {found && daily && (
        <>
          <div className="mt-4 flex items-start gap-3 rounded-2xl border border-divider bg-card p-4">
            <MediaThumb url={found.cover} type={found.kind === "reel" ? "video" : "image"} tall />
            <div className="min-w-0 flex-1">
              <h2 className="line-clamp-2 font-display text-lg font-bold text-foreground">{found.caption || "Untitled"}</h2>
              <p className="text-xs tabular-nums text-muted-foreground">{kindWord} · {fmtDate(found.createdAt)}</p>
              {exploreLink && <a href={exploreLink} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-[44px] items-center text-sm font-semibold text-primary">Open in feed</a>}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            <StatCard label="Views" value={found.views === null ? "—" : fmt(found.views)} icon={<Eye className="h-4 w-4" aria-hidden />} sub={found.views === null && found.kind === "reel" ? "tracking not set up" : found.kind === "post" ? "no post view counter" : "this item"} />
            <StatCard label="Likes" value={fmt(found.likes)} icon={<Heart className="h-4 w-4" aria-hidden />} />
            <StatCard label="Comments" value={found.kind === "story" ? "—" : fmt(found.comments)} icon={<MessageCircle className="h-4 w-4" aria-hidden />} sub={found.kind === "story" ? "stories have no comments" : undefined} />
            <StatCard label="Reactions" value={fmt(found.reactions)} icon={<Sparkles className="h-4 w-4" aria-hidden />} />
            <StatCard label="Saves" value={found.saves === null ? "—" : fmt(found.saves)} icon={<Bookmark className="h-4 w-4" aria-hidden />} sub={found.kind === "story" ? "stories cannot be saved" : undefined} />
          </div>

          <Section title={`${kindWord} views per day`} icon={<Eye className="h-5 w-5" aria-hidden />} right={found.views === null ? "—" : `${fmt(found.views)} total`}>
            {found.views === null
              ? <EmptyNote>{found.kind === "post" ? "Posts do not have a view counter yet, so there is no view graph for posts." : "Views start after the database update is applied."}</EmptyNote>
              : <div className="mt-3"><DailyChart data={daily} mode="area" series={[{ key: found.kind === "story" ? "storyViews" : "views", label: "Views", color: "var(--primary)" }]} /></div>}
          </Section>

          <Section title="Engagement per day" icon={<Heart className="h-5 w-5" aria-hidden />}>
            <div className="mt-3"><DailyChart data={daily} mode="bar" series={[
              { key: "likes", label: "Likes", color: "var(--chart-1)" },
              ...(found.kind === "story" ? [] : [{ key: "comments", label: "Comments", color: "var(--chart-2)" }]),
              { key: "reactions", label: "Reactions", color: "var(--chart-3)" },
              ...(found.kind === "story" ? [] : [{ key: "saves", label: "Saves", color: "var(--chart-4)" }]),
            ]} /></div>
          </Section>

          <p className="mt-3 text-xs text-muted-foreground">All-time counts come from the saved totals on this {kindWord.toLowerCase()}. Daily graphs use dated events in the selected period.</p>
        </>
      )}
    </AnalyticsSubShell>
  );
}
