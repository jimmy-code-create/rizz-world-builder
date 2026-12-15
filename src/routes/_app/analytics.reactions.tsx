import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { SignInGate, useAnalytics } from "@/routes/_app/analytics.index";
import { AnalyticsSubShell, ErrorBlock, LoadingBlocks } from "@/components/analytics/PageShell";
import { DailyChart } from "@/components/analytics/MultiChart";
import { EmptyNote, Section, StatCard, fmt } from "@/components/analytics/shared";
import { buildDayBuckets, countEmojis } from "@/lib/analytics";
import type { AnalyticsRange } from "@/lib/analytics-data";

export const Route = createFileRoute("/_app/analytics/reactions")({
  head: () => ({ meta: [{ title: "Reactions analytics · RIZZ" }] }),
  component: ReactionsAnalytics,
});

function ReactionsAnalytics() {
  const [rangeDays, setRangeDays] = useState<AnalyticsRange>(28);
  const { user, query, data } = useAnalytics(rangeDays);
  const daily = useMemo(() => {
    if (!data) return null;
    const buckets = buildDayBuckets(rangeDays);
    const byDay = new Map(buckets.map(b => [b.day, b]));
    const keyOf = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    for (const r of data.reactionsRows) { const b = byDay.get(keyOf((r as any).created_at ?? "")); if (b) b.reactions += 1; }
    for (const r of data.storyReactionsRows) { const b = byDay.get(keyOf((r as any).created_at ?? "")); if (b) b.reactions += 1; }
    return buckets;
  }, [data, rangeDays]);

  if (!user) return <SignInGate />;
  const postEmojis = data ? countEmojis(data.reactionsRows as any) : [];
  const storyEmojis = data ? countEmojis(data.storyReactionsRows as any) : [];
  const all = data ? countEmojis([...(data.reactionsRows as any), ...(data.storyReactionsRows as any)], 20) : [];
  const max = Math.max(1, ...all.map(a => a.count));
  return (
    <AnalyticsSubShell title="Reactions" rangeDays={rangeDays} setRangeDays={setRangeDays} onRefresh={() => void query.refetch()} isFetching={query.isFetching}>
      {query.isLoading && <LoadingBlocks />}
      {query.isError && <ErrorBlock onRetry={() => void query.refetch()} />}
      {data && daily && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <StatCard label="Post reactions" value={fmt(data.totals.reactions)} icon={<Sparkles className="h-4 w-4" aria-hidden />} sub="all-time" />
            <StatCard label="Story reactions" value={fmt(data.totals.storyReactions)} icon={<Sparkles className="h-4 w-4" aria-hidden />} sub="all stories" />
            <StatCard label="Super reactions" value={fmt((data.reactionsRows as any[]).filter((r: any) => r.kind === "super").length)} sub="in window" />
          </div>

          <Section title="Reactions per day" icon={<Sparkles className="h-5 w-5" aria-hidden />} right={`${fmt(data.totals.reactions + data.totals.storyReactions)} total`}>
            <div className="mt-3"><DailyChart data={daily} mode="bar" series={[{ key: "reactions", label: "Reactions", color: "var(--chart-3)" }]} /></div>
          </Section>

          <Section title="Most used emoji" icon={<Sparkles className="h-5 w-5" aria-hidden />}>
            {all.length === 0 ? <EmptyNote>No emoji reactions yet.</EmptyNote> : (
              <ul className="mt-3 space-y-2">
                {all.map((e) => (
                  <li key={e.emoji} className="flex items-center gap-3">
                    <span className="text-xl leading-none" aria-hidden>{e.emoji}</span>
                    <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-foreground/[0.08]"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(4, Math.round((e.count / max) * 100))}%` }} /></span>
                    <span className="w-12 shrink-0 text-right text-sm font-bold tabular-nums text-foreground">{fmt(e.count)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <div className="grid gap-3 sm:grid-cols-2">
            <Section title="On posts">
              {postEmojis.length === 0 ? <EmptyNote>No post reactions in this window.</EmptyNote> : (
                <div className="mt-3 flex flex-wrap gap-2">{postEmojis.map(e => <span key={e.emoji} className="inline-flex items-center gap-1.5 rounded-full bg-foreground/[0.06] px-3 py-1.5 text-sm"><span aria-hidden>{e.emoji}</span><span className="font-bold tabular-nums">{fmt(e.count)}</span></span>)}</div>
              )}
            </Section>
            <Section title="On stories">
              {storyEmojis.length === 0 ? <EmptyNote>No story reactions in this window.</EmptyNote> : (
                <div className="mt-3 flex flex-wrap gap-2">{storyEmojis.map(e => <span key={e.emoji} className="inline-flex items-center gap-1.5 rounded-full bg-foreground/[0.06] px-3 py-1.5 text-sm"><span aria-hidden>{e.emoji}</span><span className="font-bold tabular-nums">{fmt(e.count)}</span></span>)}</div>
              )}
            </Section>
          </div>
        </>
      )}
    </AnalyticsSubShell>
  );
}
