import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatAxis, type DayBucket } from "@/lib/analytics";

type TooltipEntry = { name?: string; value?: number | string; color?: string };
type TooltipProps = { active?: boolean; payload?: TooltipEntry[]; label?: string | number };

function AudienceTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-divider bg-surface-2 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-foreground">{label}</p>
      <ul className="mt-1 space-y-0.5">
        {payload.map((entry) => (
          <li key={entry.name} className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2 w-2 rounded-full" style={{ background: entry.color }} aria-hidden />
            {entry.name}: <span className="font-bold text-foreground">{entry.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AudienceChart({ data }: { data: DayBucket[] }) {
  return (
    <div className="h-56 w-full" role="img" aria-label="Audience growth chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id="followersFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.4} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.04} />
            </linearGradient>
            <linearGradient id="storyViewsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-4)" stopOpacity={0.4} />
              <stop offset="100%" stopColor="var(--chart-4)" stopOpacity={0.04} />
            </linearGradient>
          </defs>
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
          <Tooltip content={<AudienceTooltip />} cursor={{ stroke: "var(--divider)" }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Area
            type="monotone"
            dataKey="follows"
            name="New followers"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="url(#followersFill)"
            dot={false}
            activeDot={{ r: 3.5, strokeWidth: 0 }}
          />
          <Area
            type="monotone"
            dataKey="storyViews"
            name="Story views"
            stroke="var(--chart-4)"
            strokeWidth={2}
            fill="url(#storyViewsFill)"
            dot={false}
            activeDot={{ r: 3.5, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
