import { Eye } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatNumber } from "@/lib/formatters";
import { formatAxis, type DayBucket } from "@/lib/analytics";

type TooltipEntry = { value?: number | string; payload?: DayBucket };
type TooltipProps = { active?: boolean; payload?: TooltipEntry[]; label?: string | number };

function ReelViewsTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const bucket = payload[0]?.payload;
  return (
    <div className="rounded-xl border border-divider bg-surface-2 px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-foreground">{label}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
        <Eye className="h-3.5 w-3.5 text-primary" aria-hidden />
        <span className="font-bold text-foreground">{formatNumber(Number(payload[0]?.value ?? 0))}</span>
        views
      </p>
      {bucket && (
        <p className="mt-0.5 text-muted-foreground">
          {bucket.likes} likes · {bucket.comments} comments
        </p>
      )}
    </div>
  );
}

export function ReelViewsChart({ data, avg }: { data: DayBucket[]; avg: number }) {
  return (
    <div className="h-64 w-full" role="img" aria-label="Reel views per day chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id="reelViewsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.45} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.03} />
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
          <Tooltip content={<ReelViewsTooltip />} cursor={{ stroke: "var(--primary)", strokeOpacity: 0.35 }} />
          <Area
            type="monotone"
            dataKey="views"
            name="Reel views"
            stroke="var(--primary)"
            strokeWidth={2.5}
            fill="url(#reelViewsFill)"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
          {avg > 0 && (
            <ReferenceLine
              y={avg}
              stroke="var(--text-faint)"
              strokeDasharray="4 4"
              label={{
                value: `avg ${formatAxis(avg)}`,
                position: "insideTopRight",
                fill: "var(--text-faint)",
                fontSize: 10,
              }}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
