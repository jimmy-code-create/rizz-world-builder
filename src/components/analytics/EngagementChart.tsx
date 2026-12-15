import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber } from "@/lib/formatters";
import { formatAxis, type DayBucket } from "@/lib/analytics";

const SERIES = [
  { key: "likes", label: "Likes", color: "var(--chart-1)" },
  { key: "comments", label: "Comments", color: "var(--chart-2)" },
  { key: "reactions", label: "Reactions", color: "var(--chart-3)" },
  { key: "saves", label: "Saves", color: "var(--chart-4)" },
] as const;

type TooltipEntry = { name?: string; value?: number | string; color?: string };
type TooltipProps = { active?: boolean; payload?: TooltipEntry[]; label?: string | number };

function EngagementTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((sum, entry) => sum + Number(entry.value ?? 0), 0);
  return (
    <div className="rounded-xl border border-divider bg-surface-2 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-foreground">{label}</p>
      <ul className="mt-1 space-y-0.5">
        {payload.map((entry) => (
          <li key={entry.name} className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2 w-2 rounded-full" style={{ background: entry.color }} aria-hidden />
            {entry.name}: <span className="font-bold text-foreground">{formatNumber(Number(entry.value ?? 0))}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 border-t border-divider pt-1 text-muted-foreground">
        Total <span className="font-bold text-foreground">{formatNumber(total)}</span>
      </p>
    </div>
  );
}

export function EngagementChart({ data }: { data: DayBucket[] }) {
  return (
    <div className="h-64 w-full" role="img" aria-label="Daily engagement chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap="28%">
          <CartesianGrid stroke="var(--divider)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "var(--divider)" }}
            minTickGap={24}
          />
          <YAxis
            tickFormatter={formatAxis}
            tick={{ fill: "var(--text-muted)", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
          />
          <Tooltip content={<EngagementTooltip />} cursor={{ fill: "var(--foreground)", fillOpacity: 0.04 }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {SERIES.map((series, index) => (
            <Bar
              key={series.key}
              dataKey={series.key}
              name={series.label}
              stackId="engagement"
              fill={series.color}
              radius={index === SERIES.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
              maxBarSize={28}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
