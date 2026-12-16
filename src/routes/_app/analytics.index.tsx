import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, ChevronRight, Eye, Film, Info, LayoutGrid, RefreshCw, Sparkles, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { loadAnalytics, type AnalyticsRange } from "@/lib/analytics-data";
import { sumBuckets, buildHeatmap, percentChange } from "@/lib/analytics";
import { CHANNEL_METRICS, type MetricKey } from "@/lib/analytics-metrics";
import { MetricPicker } from "@/components/analytics/MetricPicker";
import { StudioChart } from "@/components/analytics/StudioChart";
import { ContentTable, type ContentRow } from "@/components/analytics/ContentTable";
import { Section, fmt } from "@/components/analytics/shared";
import { Heatmap } from "@/components/analytics/Heatmap";

export const Route = createFileRoute("/_app/analytics/")({
  head: () => ({ meta: [{ title: "Studio · RIZZ" }] }),
  component: StudioHome,
});

const RANGES: Array<{ value: AnalyticsRange; label: string }> = [
  { value: 7, label: "Last 7 days" }, { value: 28, label: "Last 28 days" }, { value: 90, label: "Last 90 days" }, { value: 365 as AnalyticsRange, label: "Last 365 days" },
];

export function RangeTabs({ value, onChange }: { value: AnalyticsRange; onChange: (v: AnalyticsRange) => void }) {
  return (
    <div className="mt-4 flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Analytics period">
      {RANGES.map((r) => {
        const sel = value === r.value;
        return (
          <button key={r.value} type="button" role="tab" aria-selected={sel} onClick={() => onChange(r.value)}
            className={`flex min-h-[44px] flex-1 shrink-0 items-center justify-center rounded-xl border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${sel ? "border-primary bg-primary/15 text-primary" : "border-divider text-muted-foreground hover:text-foreground"}`}>
            {r.label}
          </button>
        );
      })}
    </div>
  );
}

export function useAnalytics(rangeDays: AnalyticsRange) {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ["analytics-v3", user?.id ?? "anon", rangeDays], enabled: !!user, staleTime: 30_000, queryFn: () => loadAnalytics(user!.id, rangeDays) });
  const data = useMemo(() => {
    if (!q.data) return null;
    const summary = sumBuckets(q.data.buckets);
    const prev = sumBuckets(q.data.prevBuckets);
    const heatEvents = [...q.data.likesRows, ...q.data.commentsRows, ...q.data.reactionsRows, ...q.data.savesRows]
      .map((r: any) => ({ at: typeof r.created_at === "string" ? r.created_at : "" })).filter((r: any) => r.at);
    return { ...q.data, summary, prev, heatmap: buildHeatmap(heatEvents), rangeDays };
  }, [q.data, rangeDays]);
  return { user, query: q, data };
}

export function SignInGate() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 text-center">
      <BarChart3 className="mx-auto h-10 w-10 text-primary" aria-hidden />
      <h1 className="mt-3 font-display text-2xl font-bold text-foreground">Studio</h1>
      <p className="mt-1 text-sm text-muted-foreground">Sign in to see how your reels, posts, stories and profile are doing.</p>
      <Button asChild className="mt-4 h-11"><Link to="/login">Sign in</Link></Button>
    </div>
  );
}

const HUB = [
  { to: "/analytics/reels", icon: Film, title: "Reels", desc: "Views and engagement for every reel." },
  { to: "/analytics/posts", icon: LayoutGrid, title: "Posts", desc: "Every post with cover and numbers." },
  { to: "/analytics/stories", icon: Eye, title: "Stories", desc: "Story views, likes and emoji." },
  { to: "/analytics/reactions", icon: Sparkles, title: "Reactions", desc: "Emoji people use most." },
  { to: "/analytics/audience", icon: UserPlus, title: "Audience", desc: "Followers, profile views, active times." },
] as const;

function StudioHome() {
  const [rangeDays, setRangeDays] = useState<AnalyticsRange>(28);
  const [metricKey, setMetricKey] = useState<MetricKey>("views");
  const { user, query, data } = useAnalytics(rangeDays);
  useEffect(() => {
    if (data && !data.tracked.reels && metricKey === "views") setMetricKey("likes");
  }, [data, metricKey]);
  const metric = CHANNEL_METRICS.find((m) => m.key === metricKey) ?? CHANNEL_METRICS[0];

  const topRows: ContentRow[] = useMemo(() => {
    if (!data) return [];
    const reels: ContentRow[] = data.topReels.map((r) => ({ id: r.id, kind: "reel", caption: r.caption, coverUrl: r.mediaUrl, createdAt: r.createdAt, views: r.views, likes: r.likes, comments: r.comments, reactions: r.reactions, saves: data.savesByPost[r.id] ?? null }));
    const posts: ContentRow[] = data.topPosts.map((p) => ({ id: p.id, kind: "post", caption: p.caption, coverUrl: p.mediaUrls?.[0] ?? p.mediaUrl, createdAt: p.createdAt, views: null, likes: p.likes, comments: p.comments, reactions: p.reactions, saves: data.savesByPost[p.id] ?? null }));
    const stories: ContentRow[] = data.topStories.map((s) => ({ id: s.id, kind: "story", caption: s.caption, coverUrl: s.mediaUrl, createdAt: s.createdAt, views: s.views, likes: s.likes, comments: 0, reactions: s.reactions, saves: null }));
    return [...reels, ...posts, ...stories].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [data]);

  if (!user) return <SignInGate />;
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-28 pt-4">
      <header>
        <div className="flex items-center gap-2">
          <BarChart3 className="h-7 w-7 text-primary" aria-hidden />
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Studio</h1>
          <Button type="button" variant="ghost" size="icon" onClick={() => void query.refetch()} disabled={query.isFetching} aria-label="Refresh analytics" className="ml-auto h-11 w-11">
            <RefreshCw className={`h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`} aria-hidden />
          </Button>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">Full detailed view of your reels, posts, stories, and audience. Tap a number to graph it.</p>
      </header>
      <RangeTabs value={rangeDays} onChange={setRangeDays} />

      {query.isLoading && <div className="mt-6 space-y-3" role="status" aria-label="Loading analytics"><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton-shimmer h-24 rounded-2xl" />)}</div><div className="skeleton-shimmer h-80 rounded-2xl" /></div>}
      {query.isError && <div className="mt-6 rounded-2xl border border-divider bg-card p-6 text-center"><p className="text-sm text-muted-foreground">Couldn&apos;t load your analytics.</p><Button type="button" variant="outline" onClick={() => void query.refetch()} className="mt-3 h-11">Try again</Button></div>}

      {data && (
        <>
          <div className="mt-4">
            <MetricPicker buckets={data.buckets} prevBuckets={data.prevBuckets} selected={metricKey} onSelect={setMetricKey} tracked={data.tracked} />
          </div>

          <Section title={metric.label} icon={<BarChart3 className="h-5 w-5" aria-hidden />} right={`${fmt(data.summary.engagement)} engagements`}>
            <div className="mt-3">
              {metric.needsTracking && ((metric.key === "views" && !data.tracked.reels) || (metric.key === "profileViews" && !data.tracked.profileViews))
                ? <p className="py-8 text-center text-sm text-muted-foreground" role="status">Not tracked yet. This line starts after the database update is applied in <strong className="text-foreground">supabase/migrations</strong>.</p>
                : <StudioChart buckets={data.buckets} metric={metric} />}
            </div>
          </Section>

          {(!data.tracked.reels || !data.tracked.profileViews) && (
            <p className="mt-3 flex items-start gap-1.5 rounded-xl border border-divider bg-card px-3 py-2.5 text-xs text-muted-foreground" role="status">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              <span>Reel views and profile views light up after the database updates in <strong className="text-foreground">supabase/migrations</strong> are applied. Until then they show “—”, never a fake number.</span>
            </p>
          )}

          <nav className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Analytics sections">
            {HUB.map((h) => (
              <Link key={h.to} to={h.to} className="flex min-h-[72px] flex-col justify-center gap-1 rounded-2xl border border-divider bg-card px-3 py-3 transition-colors hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <span className="flex items-center gap-2 font-display text-base font-bold text-foreground"><h.icon className="h-5 w-5 text-primary" aria-hidden />{h.title}<ChevronRight className="ml-auto h-4 w-4 text-muted-foreground" aria-hidden /></span>
                <span className="text-xs text-muted-foreground">{h.desc}</span>
              </Link>
            ))}
          </nav>

          <Section title="Top content" icon={<Film className="h-5 w-5" aria-hidden />} right={`${fmt(data.summary.views + data.summary.likes)} events`}>
            <p className="mt-1 text-xs text-muted-foreground">Your best reels, posts and stories. Tap one for its own page.</p>
            <div className="mt-2"><ContentTable rows={topRows} detailBase="/analytics/content" allLabel="Top content" /></div>
          </Section>

          <Section title="When people engage" icon={<BarChart3 className="h-5 w-5" aria-hidden />}>
            <div className="mt-3"><Heatmap cells={data.heatmap} /></div>
            <p className="mt-1 text-xs text-muted-foreground">Engagement vs last period: {percentChange(data.summary.engagement, data.prev.engagement) ?? 0}%.</p>
          </Section>
        </>
      )}
    </div>
  );
}
