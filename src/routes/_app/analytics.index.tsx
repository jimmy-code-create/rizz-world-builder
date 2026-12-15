import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Bookmark, ChevronRight, Eye, Film, Heart, Info, LayoutGrid, MessageCircle, RefreshCw, Sparkles, User, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { loadAnalytics, type AnalyticsRange } from "@/lib/analytics-data";
import { DailyChart } from "@/components/analytics/MultiChart";
import { Delta, Section, StatCard, fmt } from "@/components/analytics/shared";
import { sumBuckets, buildHeatmap, percentChange } from "@/lib/analytics";
import { Heatmap } from "@/components/analytics/Heatmap";

export const Route = createFileRoute("/_app/analytics/")({
  head: () => ({ meta: [{ title: "Analytics · RIZZ" }] }),
  component: OverviewPage,
});

const RANGES: Array<{ value: AnalyticsRange; label: string }> = [
  { value: 7, label: "7 days" }, { value: 28, label: "28 days" }, { value: 90, label: "90 days" },
];

export function RangeTabs({ value, onChange }: { value: AnalyticsRange; onChange: (v: AnalyticsRange) => void }) {
  return (
    <div className="mt-4 flex gap-1.5" role="tablist" aria-label="Analytics period">
      {RANGES.map((r) => {
        const sel = value === r.value;
        return (
          <button key={r.value} type="button" role="tab" aria-selected={sel} onClick={() => onChange(r.value)}
            className={`flex min-h-[44px] flex-1 items-center justify-center rounded-xl border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${sel ? "border-primary bg-primary/15 text-primary" : "border-divider text-muted-foreground hover:text-foreground"}`}>
            {r.label}
          </button>
        );
      })}
    </div>
  );
}

export function useAnalytics(rangeDays: AnalyticsRange) {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ["analytics-v2", user?.id ?? "anon", rangeDays], enabled: !!user, staleTime: 30_000, queryFn: () => loadAnalytics(user!.id, rangeDays) });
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
      <h1 className="mt-3 font-display text-2xl font-bold text-foreground">Analytics</h1>
      <p className="mt-1 text-sm text-muted-foreground">Sign in to see how your reels, posts, stories and profile are doing.</p>
      <Button asChild className="mt-4 h-11"><Link to="/login">Sign in</Link></Button>
    </div>
  );
}

const HUB = [
  { to: "/analytics/reels", icon: Film, title: "Reels", desc: "Views, likes, comments and saves for every reel, with covers." },
  { to: "/analytics/posts", icon: LayoutGrid, title: "Posts", desc: "Every post with cover photo, likes, comments and reactions." },
  { to: "/analytics/stories", icon: Eye, title: "Stories", desc: "Story views, likes and emoji reactions." },
  { to: "/analytics/reactions", icon: Sparkles, title: "Reactions", desc: "Which emoji people use most on your posts and stories." },
  { to: "/analytics/audience", icon: UserPlus, title: "Audience", desc: "New followers, profile views and when people are active." },
] as const;

function OverviewPage() {
  const [rangeDays, setRangeDays] = useState<AnalyticsRange>(28);
  const { user, query, data } = useAnalytics(rangeDays);
  if (!user) return <SignInGate />;
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-28 pt-4">
      <header>
        <div className="flex items-center gap-2">
          <BarChart3 className="h-7 w-7 text-primary" aria-hidden />
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Analytics</h1>
          <Button type="button" variant="ghost" size="icon" onClick={() => void query.refetch()} disabled={query.isFetching} aria-label="Refresh analytics" className="ml-auto h-11 w-11">
            <RefreshCw className={`h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`} aria-hidden />
          </Button>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">Your reels, posts, stories, reactions and audience — real numbers only.</p>
      </header>
      <RangeTabs value={rangeDays} onChange={setRangeDays} />

      {query.isLoading && <div className="mt-6 space-y-3" role="status" aria-label="Loading analytics"><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton-shimmer h-24 rounded-2xl" />)}</div><div className="skeleton-shimmer h-72 rounded-2xl" /></div>}
      {query.isError && <div className="mt-6 rounded-2xl border border-divider bg-card p-6 text-center"><p className="text-sm text-muted-foreground">Couldn&apos;t load your analytics.</p><Button type="button" variant="outline" onClick={() => void query.refetch()} className="mt-3 h-11">Try again</Button></div>}

      {data && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard label="Reel views" value={data.tracked.reels ? fmt(data.summary.views) : "—"} icon={<Eye className="h-4 w-4" aria-hidden />} delta={<Delta current={data.summary.views} previous={data.prev.views} />} sub={data.tracked.reels ? `${data.summary.reels} reels posted` : "tracking not set up"} />
            <StatCard label="Posts" value={fmt(data.posts.filter(p => p.media_type !== "video").length)} icon={<LayoutGrid className="h-4 w-4" aria-hidden />} sub="all-time" />
            <StatCard label="Profile views" value={data.tracked.profileViews ? fmt(data.profileViewTotal ?? data.profileViewMarks.length) : "—"} icon={<User className="h-4 w-4" aria-hidden />} sub={data.tracked.profileViews ? "people opened your profile" : "tracking not set up"} />
            <StatCard label="New followers" value={data.tracked.follows ? fmt(data.summary.follows) : "—"} icon={<UserPlus className="h-4 w-4" aria-hidden />} delta={<Delta current={data.summary.follows} previous={data.prev.follows} />} sub="this period" />
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard label="Likes" value={fmt(data.totals.likes)} icon={<Heart className="h-4 w-4" aria-hidden />} delta={<Delta current={data.summary.likes} previous={data.prev.likes} />} sub="all-time" />
            <StatCard label="Comments" value={fmt(data.totals.comments)} icon={<MessageCircle className="h-4 w-4" aria-hidden />} delta={<Delta current={data.summary.comments} previous={data.prev.comments} />} sub="all-time" />
            <StatCard label="Reactions" value={fmt(data.totals.reactions + data.totals.storyReactions)} icon={<Sparkles className="h-4 w-4" aria-hidden />} delta={<Delta current={data.summary.reactions} previous={data.prev.reactions} />} sub="posts + stories" />
            <StatCard label="Story views" value={data.tracked.storyViews ? fmt(data.totals.storyViews) : "—"} icon={<Eye className="h-4 w-4" aria-hidden />} sub="all stories" />
          </div>

          {(!data.tracked.reels || !data.tracked.profileViews) && (
            <p className="mt-3 flex items-start gap-1.5 rounded-xl border border-divider bg-card px-3 py-2.5 text-xs text-muted-foreground" role="status">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              <span>Some counts light up after the database updates in <strong className="text-foreground">supabase/migrations</strong> are applied. Until then those cards show “—”. Everything else here is real.</span>
            </p>
          )}

          <Section title="Everything at a glance" icon={<BarChart3 className="h-5 w-5" aria-hidden />} right={`${fmt(data.summary.views + data.summary.likes + data.summary.comments)} total events`}>
            <div className="mt-3"><DailyChart data={data.buckets} mode="bar" series={[
              { key: "views", label: "Reel views", color: "var(--primary)" },
              { key: "likes", label: "Likes", color: "var(--chart-1)" },
              { key: "comments", label: "Comments", color: "var(--chart-2)" },
              { key: "reactions", label: "Reactions", color: "var(--chart-3)" },
              { key: "saves", label: "Saves", color: "var(--chart-4)" },
            ]} /></div>
          </Section>

          <nav className="mt-3 space-y-2" aria-label="Analytics sections">
            {HUB.map((h) => (
              <Link key={h.to} to={h.to} className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-divider bg-card px-4 py-3 transition-colors hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"><h.icon className="h-5 w-5" aria-hidden /></span>
                <span className="min-w-0 flex-1"><span className="block font-display text-base font-bold text-foreground">{h.title}</span><span className="block truncate text-xs text-muted-foreground">{h.desc}</span></span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            ))}
          </nav>

          <Section title="When people engage" icon={<BarChart3 className="h-5 w-5" aria-hidden />}>
            <div className="mt-3"><Heatmap cells={data.heatmap} /></div>
          </Section>

          <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1"><Bookmark className="h-3.5 w-3.5" aria-hidden /> {data.tracked.saves ? fmt(data.summary.saves) : "—"} saves</span>
            <span>·</span><span>{fmt(data.summary.engagement)} engagements this period</span>
            <span>·</span><span>{percentChange(data.summary.engagement, data.prev.engagement) ?? 0}% vs last period</span>
          </div>
        </>
      )}
    </div>
  );
}
