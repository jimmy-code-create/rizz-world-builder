import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Bookmark, Eye, Film, Heart } from "lucide-react";
import { SignInGate, useAnalytics } from "@/routes/_app/analytics.index";
import { AnalyticsSubShell, ErrorBlock, LoadingBlocks } from "@/components/analytics/PageShell";
import { DailyChart } from "@/components/analytics/MultiChart";
import { Delta, EmptyNote, Section, StatCard, fmt } from "@/components/analytics/shared";
import { ContentTable } from "@/components/analytics/ContentTable";
import type { AnalyticsRange } from "@/lib/analytics-data";
import { sumBuckets as sumB } from "@/lib/analytics";

export const Route = createFileRoute("/_app/analytics/reels")({
  head: () => ({ meta: [{ title: "Reels analytics · RIZZ" }] }),
  component: ReelsAnalytics,
});

function ReelsAnalytics() {
  const [rangeDays, setRangeDays] = useState<AnalyticsRange>(28);
  const { user, query, data } = useAnalytics(rangeDays);
  if (!user) return <SignInGate />;
  const summary = data ? sumB(data.reelBuckets) : null;
  const prev = data ? sumB(data.prevReelBuckets) : null;
  const totalReels = data?.posts.filter(p => p.media_type === "video").length ?? 0;
  return (
    <AnalyticsSubShell title="Reels" rangeDays={rangeDays} setRangeDays={setRangeDays} onRefresh={() => void query.refetch()} isFetching={query.isFetching}>
      {query.isLoading && <LoadingBlocks />}
      {query.isError && <ErrorBlock onRetry={() => void query.refetch()} />}
      {data && summary && prev && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard label="Reel views" value={data.tracked.reels ? fmt(summary.views) : "—"} icon={<Eye className="h-4 w-4" aria-hidden />} delta={<Delta current={summary.views} previous={prev.views} />} sub={data.tracked.reels ? "this period" : "tracking not set up"} />
            <StatCard label="Reels posted" value={fmt(totalReels)} icon={<Film className="h-4 w-4" aria-hidden />} sub="all-time" />
            <StatCard label="Likes" value={fmt(data.posts.filter(p => p.media_type === "video").reduce((s, p) => s + (p.like_count ?? 0), 0))} icon={<Heart className="h-4 w-4" aria-hidden />} delta={<Delta current={summary.likes} previous={prev.likes} />} sub="this period below" />
            <StatCard label="Saves" value={data.tracked.saves ? fmt(summary.saves) : "—"} icon={<Bookmark className="h-4 w-4" aria-hidden />} delta={<Delta current={summary.saves} previous={prev.saves} />} />
          </div>

          <Section title="Reel views per day" icon={<Eye className="h-5 w-5" aria-hidden />} right={data.tracked.reels ? `${fmt(summary.views)} views` : "not tracked yet"}>
            {data.tracked.reels ? <div className="mt-3"><DailyChart data={data.reelBuckets} mode="area" series={[{ key: "views", label: "Views", color: "var(--primary)" }]} /></div>
              : <EmptyNote>Views count once per person per day when a reel opens. This graph starts after the reel view database update is applied.</EmptyNote>}
          </Section>

          <Section title="Reel engagement per day" icon={<Heart className="h-5 w-5" aria-hidden />} right={`${fmt(summary.likes + summary.comments + summary.reactions)} events`}>
            <div className="mt-3"><DailyChart data={data.reelBuckets} mode="bar" series={[
              { key: "likes", label: "Likes", color: "var(--chart-1)" },
              { key: "comments", label: "Comments", color: "var(--chart-2)" },
              { key: "reactions", label: "Reactions", color: "var(--chart-3)" },
              { key: "saves", label: "Saves", color: "var(--chart-4)" },
            ]} /></div>
          </Section>

          <Section title={`Every reel (${data.topReels.length})`} icon={<Film className="h-5 w-5" aria-hidden />} right={<Link to="/reels" className="font-semibold text-primary">Open Reels</Link>}>
            {data.topReels.length === 0 ? <EmptyNote>No reels yet. Post a reel and it will appear here with its real numbers.</EmptyNote> : (
              <div className="mt-2"><ContentTable rows={data.topReels.map((r) => ({ id: r.id, kind: "reel" as const, caption: r.caption, coverUrl: r.mediaUrl, createdAt: r.createdAt, views: r.views, likes: r.likes, comments: r.comments, reactions: r.reactions, saves: data.savesByPost[r.id] ?? null }))} detailBase="/analytics/content" allLabel="Every reel" /></div>
            )}
          </Section>
        </>
      )}
    </AnalyticsSubShell>
  );
}
