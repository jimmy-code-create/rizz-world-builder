import { useState } from "react";
import { formatNumber } from "@/lib/formatters";
import { percentChange, type DayBucket } from "@/lib/analytics";
import { CHANNEL_METRICS, type MetricDef, type MetricKey } from "@/lib/analytics-metrics";

/** YouTube-style metric cards above the graph. Tap one to graph it. */
export function MetricPicker({ buckets, prevBuckets, selected, onSelect, tracked }: {
  buckets: DayBucket[];
  prevBuckets: DayBucket[];
  selected: MetricKey;
  onSelect: (k: MetricKey) => void;
  tracked: { reels: boolean; profileViews: boolean };
}) {
  const [all, setAll] = useState(false);
  const shown = all ? CHANNEL_METRICS : CHANNEL_METRICS.slice(0, 4);
  const totalOf = (m: MetricDef) => (tracked.reels || !m.needsTracking ? m.total(buckets) : null);
  const prevOf = (m: MetricDef) => {
    if (m.needsTracking) return null;
    // previous total from prevBuckets via the same shape
    const asData = { prevBuckets } as any;
    try { return m.prevTotal(asData); } catch { return null; }
  };
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="Choose what the graph shows">
        {shown.map((m) => {
          const sel = selected === m.key;
          const total = m.key === "profileViews" && !tracked.profileViews ? null : totalOf(m);
          const prev = prevOf(m);
          const change = total !== null && prev !== null ? percentChange(total, prev) : null;
          return (
            <button key={m.key} type="button" role="tab" aria-selected={sel} onClick={() => onSelect(m.key)}
              className={`min-h-[76px] rounded-2xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${sel ? "border-primary bg-primary/10" : "border-divider bg-card hover:bg-foreground/[0.04]"}`}>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide" style={{ color: sel ? m.color : undefined }}>
                <span className="text-muted-foreground">{m.label}</span>
              </span>
              <span className="mt-1 block font-display text-2xl font-bold tabular-nums text-foreground">{total === null ? "—" : formatNumber(total)}</span>
              <span className="mt-0.5 block text-[11px] tabular-nums">
                {m.needsTracking && total === null
                  ? <span className="text-muted-foreground">not tracked yet</span>
                  : change === null
                    ? <span className="text-muted-foreground">no last period yet</span>
                    : <span className={change >= 0 ? "font-bold text-primary" : "font-bold text-danger"}>{change >= 0 ? "↑ +" : "↓ "}{change}% vs last period</span>}
              </span>
            </button>
          );
        })}
      </div>
      <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all}
        className="mt-2 min-h-[44px] text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg px-1">
        {all ? "Show fewer metrics" : "Show all metrics"}
      </button>
    </div>
  );
}
