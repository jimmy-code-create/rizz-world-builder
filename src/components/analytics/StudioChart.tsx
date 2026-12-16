import { useId, useMemo } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber } from "@/lib/formatters";
import { formatAxis, type DayBucket } from "@/lib/analytics";
import type { MetricDef } from "@/lib/analytics-metrics";

function StudioTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-divider bg-surface-2 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-foreground">{label}</p>
      <ul className="mt-1 space-y-0.5">
        {payload.map((e: any) => (
          <li key={String(e.dataKey)} className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2 w-2 rounded-full" style={{ background: e.color || e.stroke }} aria-hidden />
            {e.name}: <span className="font-bold text-foreground">{formatNumber(Number(e.value ?? 0))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * One big graph, YouTube Studio style. Tap a metric above to change the line,
 * measure how much that metric changed in the chosen period.
 */
export function StudioChart({ buckets, metric, height = 280 }: { buckets: DayBucket[]; metric: MetricDef; height?: number }) {
  const gid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const data = useMemo(
    () => buckets.map((b) => {
      const engagement = b.likes + b.comments + b.reactions + b.saves;
      const profileViews = ((b as any).profileViews as number) ?? 0;
      const value = metric.key === "engagement" ? engagement : metric.key === "profileViews" ? profileViews : (b[metric.key as keyof DayBucket] as number) ?? 0;
      return { ...b, value };
    }),
    [buckets, metric.key],
  );
  const total = data.reduce((s, d) => s + d.value, 0);
  const peak = data.reduce((m, d) => Math.max(m, d.value), 0);
  return (
    <div>
      <div style={{ height }} className="w-full" role="img" aria-label={`${metric.label} per day. Total ${formatNumber(total)}. Peak day ${formatNumber(peak)}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 8, bottom: 0, left: -12 }}>
            <defs>
              <linearGradient id={`studio-${gid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={metric.color} stopOpacity={0.5} />
                <stop offset="100%" stopColor={metric.color} stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--divider)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: "var(--text-muted)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--divider)" }} minTickGap={24} />
            <YAxis tickFormatter={formatAxis} tick={{ fill: "var(--text-muted)", fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip content={<StudioTooltip />} cursor={{ stroke: metric.color, strokeOpacity: 0.4 }} />
            <Area type="monotone" dataKey="value" name={metric.label} stroke={metric.color} strokeWidth={2.5} fill={`url(#studio-${gid})`} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums text-muted-foreground">
        <span>Total <strong className="text-foreground">{formatNumber(total)}</strong></span>
        <span>Best day <strong className="text-foreground">{formatNumber(peak)}</strong></span>
        <span>Per day <strong className="text-foreground">{formatNumber(Math.round(total / Math.max(1, data.length)))}</strong></span>
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{metric.hint}</p>
    </div>
  );
}
