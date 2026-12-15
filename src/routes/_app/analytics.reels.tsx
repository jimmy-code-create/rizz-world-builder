import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Bookmark, Eye, Film, Heart, MessageCircle, Play, Sparkles } from "lucide-react";
import { SignInGate, useAnalytics } from "@/routes/_app/analytics.index";
import { AnalyticsSubShell, ErrorBlock, LoadingBlocks } from "@/components/analytics/PageShell";
import { DailyChart } from "@/components/analytics/MultiChart";
import { Delta, EmptyNote, MediaThumb, Section, StatCard, fmt, fmtDate } from "@/components/analytics/shared";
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
              <ul className="mt-2 divide-y divide-divider">
                {data.topReels.map((r, i) => (
                  <li key={r.id} className="flex items-center gap-3 py-3">
                    <span className="w-6 shrink-0 text-center font-display text-base font-bold text-muted-foreground tabular-nums">{i + 1}</span>
                    <Link to="/p/$postId" params={{ postId: r.id }} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={`Open reel ${r.caption || "Untitled reel"}`}>
                      <MediaThumb url={r.mediaUrl} type="video" tall />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-foreground">{r.caption || "Untitled reel"}</span>
                        <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
                          {r.views !== null && <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" aria-hidden />{fmt(r.views)}</span>}
                          <span className="inline-flex items-center gap-1"><Heart className="h-3.5 w-3.5" aria-hidden />{fmt(r.likes)}</span>
                          <span className="inline-flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" aria-hidden />{fmt(r.comments)}</span>
                          <span className="inline-flex items-center gap-1"><Sparkles className="h-3.5 w-3.5" aria-hidden />{fmt(r.reactions)}</span>
                        </span>
                        <span className="block text-[11px] text-muted-foreground">{fmtDate(r.createdAt)}</span>
                      </span>
                      <Play className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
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
