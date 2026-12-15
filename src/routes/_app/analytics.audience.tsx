import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { BarChart3, Eye, User, UserPlus } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { SignInGate, useAnalytics } from "@/routes/_app/analytics.index";
import { AnalyticsSubShell, ErrorBlock, LoadingBlocks } from "@/components/analytics/PageShell";
import { DailyChart } from "@/components/analytics/MultiChart";
import { Delta, EmptyNote, Section, StatCard, fmt } from "@/components/analytics/shared";
import { buildDayBuckets, buildHeatmap } from "@/lib/analytics";
import { Heatmap } from "@/components/analytics/Heatmap";
import type { AnalyticsRange } from "@/lib/analytics-data";
import { sumBuckets } from "@/lib/analytics";

export const Route = createFileRoute("/_app/analytics/audience")({
  head: () => ({ meta: [{ title: "Audience analytics · RIZZ" }] }),
  component: AudienceAnalytics,
});

function AudienceAnalytics() {
  const [rangeDays, setRangeDays] = useState<AnalyticsRange>(28);
  const { user, query, data } = useAnalytics(rangeDays);
  const daily = useMemo(() => {
    if (!data) return null;
    const buckets = buildDayBuckets(rangeDays);
    const byDay = new Map(buckets.map(b => [b.day, b]));
    const keyOf = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    for (const r of data.followsRows) { const b = byDay.get(keyOf((r as any).created_at ?? "")); if (b) b.follows += 1; }
    for (const m of data.profileViewMarks as any[]) { const b = byDay.get(keyOf(m.viewed_at ?? "")); if (b) (b as any).profileViews = ((b as any).profileViews ?? 0) + 1; }
    let running = 0;
    // cumulative followers from all follows in window is not total audience; growth line only
    for (const b of buckets) { running += b.follows; (b as any).followersTotal = running; }
    return buckets;
  }, [data, rangeDays]);

  if (!user) return <SignInGate />;
  const summary = data ? sumBuckets(data.buckets) : null;
  const prev = data ? sumBuckets(data.prevBuckets) : null;
  const heat = useMemo(() => {
    if (!data) return null;
    const events = [...data.likesRows, ...data.commentsRows, ...data.reactionsRows, ...data.savesRows, ...data.followsRows].map((r: any) => ({ at: typeof r.created_at === "string" ? r.created_at : "" })).filter(r => r.at);
    return buildHeatmap(events);
  }, [data]);

  return (
    <AnalyticsSubShell title="Audience" rangeDays={rangeDays} setRangeDays={setRangeDays} onRefresh={() => void query.refetch()} isFetching={query.isFetching}>
      {query.isLoading && <LoadingBlocks />}
      {query.isError && <ErrorBlock onRetry={() => void query.refetch()} />}
      {data && daily && summary && prev && heat && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <StatCard label="Profile views" value={data.tracked.profileViews ? fmt(data.profileViewTotal ?? data.profileViewMarks.length) : "—"} icon={<User className="h-4 w-4" aria-hidden />} sub={data.tracked.profileViews ? "all-time people" : "tracking not set up"} />
            <StatCard label="New followers" value={data.tracked.follows ? fmt(summary.follows) : "—"} icon={<UserPlus className="h-4 w-4" aria-hidden />} delta={<Delta current={summary.follows} previous={prev.follows} />} sub="this period" />
            <StatCard label="Profile views now" value={data.tracked.profileViews ? fmt(data.profileViewMarks.length) : "—"} icon={<Eye className="h-4 w-4" aria-hidden />} sub="this period" />
          </div>

          {!data.tracked.profileViews && (
            <p className="mt-3 rounded-xl border border-divider bg-card px-3 py-2.5 text-xs text-muted-foreground" role="status">Profile views start after the database update <strong className="text-foreground">20261216000000_profile_view_marks.sql</strong> is applied. Until then this card shows “—”, not zero.</p>
          )}

          <Section title="New followers per day" icon={<UserPlus className="h-5 w-5" aria-hidden />} right={`${fmt(summary.follows)} this period`}>
            <div className="mt-3"><DailyChart data={daily} mode="area" series={[{ key: "follows", label: "New followers", color: "var(--chart-1)" }]} /></div>
          </Section>

          <Section title="Profile views per day" icon={<Eye className="h-5 w-5" aria-hidden />} right={data.tracked.profileViews ? `${fmt(data.profileViewMarks.length)} this period` : "not tracked yet"}>
            {data.tracked.profileViews ? <div className="mt-3"><DailyChart data={daily as any} mode="area" series={[{ key: "profileViews", label: "Profile views", color: "var(--chart-4)" }]} /></div>
              : <EmptyNote>Profile views will graph here once tracking is live.</EmptyNote>}
          </Section>

          <Section title="Recent profile viewers" icon={<User className="h-5 w-5" aria-hidden />}>
            {!data.tracked.profileViews ? <EmptyNote>Not tracked yet.</EmptyNote> : data.recentViewers.length === 0 ? <EmptyNote>No profile views in this period yet.</EmptyNote> : (
              <ul className="mt-2 divide-y divide-divider">
                {data.recentViewers.map((v: any, i: number) => {
                  const name = v.profile?.display_name || (v.profile?.username ? `@${v.profile.username}` : "Member");
                  const when = v.viewed_at ? new Date(v.viewed_at).toLocaleDateString([], { month: "short", day: "numeric" }) : "";
                  const inner = (
                    <>
                      <UserAvatar src={v.profile?.avatar_url ?? undefined} fallback={name.charAt(0).toUpperCase()} size={40} />
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-foreground">{name}</span>{v.profile?.username && <span className="block truncate text-xs text-muted-foreground">@{v.profile.username}</span>}</span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{when}</span>
                    </>
                  );
                  return <li key={`${v.viewer_id}-${i}`} className="flex min-h-[56px] items-center gap-3 py-2">{v.profile?.username ? <Link to="/u/$username" params={{ username: v.profile.username }} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{inner}</Link> : <span className="flex min-w-0 flex-1 items-center gap-3">{inner}</span>}</li>;
                })}
              </ul>
            )}
          </Section>

          <Section title="When people engage" icon={<BarChart3 className="h-5 w-5" aria-hidden />}>
            <div className="mt-3"><Heatmap cells={heat} /></div>
          </Section>
        </>
      )}
    </AnalyticsSubShell>
  );
}
