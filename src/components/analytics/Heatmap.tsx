import { type HeatCell } from "@/lib/analytics";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function Heatmap({ cells }: { cells: HeatCell[] }) {
  const max = Math.max(1, ...cells.map((cell) => cell.count));
  const byKey = new Map(cells.map((cell) => [`${cell.dow}-${cell.hour}`, cell.count]));

  return (
    <div>
      <div className="overflow-x-auto no-scrollbar">
        <table className="w-full border-separate" style={{ borderSpacing: 2 }} aria-label="Engagement by day and hour">
          <thead>
            <tr>
              <th className="w-10" aria-hidden />
              {Array.from({ length: 24 }, (_, hour) => (
                <th key={hour} className="text-[9px] font-medium text-muted-foreground">
                  {hour % 3 === 0 ? hour : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((label, dow) => (
              <tr key={label}>
                <th className="pr-1 text-right text-[10px] font-medium text-muted-foreground">{label}</th>
                {Array.from({ length: 24 }, (_, hour) => {
                  const count = byKey.get(`${dow}-${hour}`) ?? 0;
                  const intensity = count === 0 ? 0 : 0.18 + (count / max) * 0.82;
                  return (
                    <td
                      key={hour}
                      title={`${label} ${hour}:00 — ${count} events`}
                      className="h-5 min-w-5 rounded-[5px]"
                      style={{
                        background:
                          count === 0
                            ? "color-mix(in srgb, var(--foreground) 5%, transparent)"
                            : `color-mix(in srgb, var(--primary) ${Math.round(intensity * 100)}%, transparent)`,
                      }}
                    />
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
        Less
        {[0.08, 0.35, 0.6, 0.85, 1].map((step) => (
          <span
            key={step}
            aria-hidden
            className="h-3 w-3 rounded-[4px]"
            style={{
              background: `color-mix(in srgb, var(--primary) ${Math.round(step * 100)}%, transparent)`,
            }}
          />
        ))}
        More
      </div>
    </div>
  );
}
