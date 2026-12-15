import { Link } from "@tanstack/react-router";
import { ChevronLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RangeTabs } from "@/routes/_app/analytics.index";
import type { AnalyticsRange } from "@/lib/analytics-data";
import type { ReactNode } from "react";

export function AnalyticsSubShell({ title, rangeDays, setRangeDays, onRefresh, isFetching, children }: {
  title: string; rangeDays: AnalyticsRange; setRangeDays: (v: AnalyticsRange) => void; onRefresh: () => void; isFetching: boolean; children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-28 pt-4">
      <div className="flex items-center gap-1">
        <Link to="/analytics" aria-label="Back to analytics" className="grid h-11 w-11 place-items-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <ChevronLeft className="h-6 w-6" aria-hidden />
        </Link>
        <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        <Button type="button" variant="ghost" size="icon" onClick={onRefresh} disabled={isFetching} aria-label="Refresh" className="ml-auto h-11 w-11">
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} aria-hidden />
        </Button>
      </div>
      <RangeTabs value={rangeDays} onChange={setRangeDays} />
      {children}
    </div>
  );
}

export function LoadingBlocks() {
  return <div className="mt-6 space-y-3" role="status" aria-label="Loading"><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton-shimmer h-24 rounded-2xl" />)}</div><div className="skeleton-shimmer h-64 rounded-2xl" /><div className="skeleton-shimmer h-72 rounded-2xl" /></div>;
}

export function ErrorBlock({ onRetry }: { onRetry: () => void }) {
  return <div className="mt-6 rounded-2xl border border-divider bg-card p-6 text-center"><p className="text-sm text-muted-foreground">Couldn&apos;t load this analytics page.</p><Button type="button" variant="outline" onClick={onRetry} className="mt-3 h-11">Try again</Button></div>;
}
