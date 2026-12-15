import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber } from "@/lib/formatters";
import { formatAxis } from "@/lib/analytics";

export type SeriesDef = { key: string; label: string; color: string };
const SERIES_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--primary)"];

export function seriesColor(i: number) { return SERIES_COLORS[i % SERIES_COLORS.length]; }

function GenericTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((s: number, e: any) => s + Number(e.value ?? 0), 0);
  return (
    <div className="rounded-xl border border-divider bg-surface-2 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-foreground">{label}</p>
      <ul className="mt-1 space-y-0.5">
        {payload.map((e: any) => (
          <li key={String(e.dataKey)} className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2 w-2 rounded-full" style={{ background: e.color || e.stroke || e.fill }} aria-hidden />
            {e.name}: <span className="font-bold text-foreground">{formatNumber(Number(e.value ?? 0))}</span>
          </li>
        ))}
      </ul>
      {payload.length > 1 && <p className="mt-1 border-t border-divider pt-1 text-muted-foreground">Total <span className="font-bold text-foreground">{formatNumber(total)}</span></p>}
    </div>
  );
}

export function DailyChart({ data, series, mode = "area", height = 256 }: { data: any[]; series: SeriesDef[]; mode?: "area" | "bar" | "line"; height?: number }) {
  if (!data?.length) return <p className="text-sm text-muted-foreground">No data for this period yet.</p>;
  const first = series[0]?.key ?? "";
  return (
    <div style={{ height }} className="w-full" role="img" aria-label={`${series.map(s => s.label).join(", ")} per day chart`}>
      <ResponsiveContainer width="100%" height="100%">
        {mode === "bar" ? (
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap="28%">
            <CartesianGrid stroke="var(--divider)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: "var(--text-muted)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--divider)" }} minTickGap={24} />
            <YAxis tickFormatter={formatAxis} tick={{ fill: "var(--text-muted)", fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip content={<GenericTooltip />} cursor={{ fill: "var(--foreground)", fillOpacity: 0.04 }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} stackId={series.length > 1 ? "stack" : undefined} radius={series.length > 1 && i === series.length - 1 ? [4, 4, 0, 0] : series.length === 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]} maxBarSize={32} />)}
          </BarChart>
        ) : mode === "line" ? (
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="var(--divider)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: "var(--text-muted)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--divider)" }} minTickGap={24} />
            <YAxis tickFormatter={formatAxis} tick={{ fill: "var(--text-muted)", fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip content={<GenericTooltip />} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {series.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2.5} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />)}
          </AreaChart>
        ) : (
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <defs>
              {series.map((s, i) => (
                <linearGradient key={s.key} id={`g-${s.key}-${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.45} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0.03} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid stroke="var(--divider)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: "var(--text-muted)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--divider)" }} minTickGap={24} />
            <YAxis tickFormatter={formatAxis} tick={{ fill: "var(--text-muted)", fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip content={<GenericTooltip />} cursor={{ stroke: "var(--primary)", strokeOpacity: 0.35 }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {series.map((s, i) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2.5} fill={`url(#g-${s.key}-${i})`} fillOpacity={series.length > 1 && i !== 0 ? 0.5 : 1} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />)}
            {series.length === 1 && first ? null : null}
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
