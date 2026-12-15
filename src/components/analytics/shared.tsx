import type { ReactNode } from "react";
import { Film, ImageIcon } from "lucide-react";
import { formatNumber } from "@/lib/formatters";
import { percentChange } from "@/lib/analytics";

export function Delta({ current, previous }: { current: number; previous: number }) {
  const change = percentChange(current, previous);
  if (change === null) return <span className="text-[11px] text-muted-foreground">no last period yet</span>;
  const up = change >= 0;
  return (
    <span className={`text-[11px] font-bold tabular-nums ${up ? "text-primary" : "text-danger"}`} aria-label={`${up ? "Up" : "Down"} ${Math.abs(change)}% from last period`}>
      {up ? "↑ +" : "↓ "}{change}%
    </span>
  );
}

export function StatCard({ label, value, icon, delta, sub }: { label: string; value: string; icon?: ReactNode; delta?: ReactNode; sub?: string }) {
  return (
    <div className="rounded-2xl border border-divider bg-card p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {icon ? <span className="text-primary">{icon}</span> : null}{label}
      </p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums text-foreground">{value}</p>
      {(delta || sub) && <div className="mt-0.5 flex min-h-4 items-center gap-1.5">{delta}<span className="truncate text-[11px] text-muted-foreground">{sub}</span></div>}
    </div>
  );
}

export function Section({ title, icon, right, children, label }: { title: string; icon?: ReactNode; right?: ReactNode; children: ReactNode; label?: string }) {
  return (
    <section className="mt-3 rounded-2xl border border-divider bg-card p-4" aria-label={label ?? title}>
      <div className="flex items-center gap-2">
        {icon ? <span className="text-primary">{icon}</span> : null}
        <h2 className="font-display text-lg font-bold text-foreground">{title}</h2>
        {right ? <span className="ml-auto text-xs tabular-nums text-muted-foreground">{right}</span> : null}
      </div>
      {children}
    </section>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-sm text-muted-foreground">{children}</p>;
}

export function MediaThumb({ url, type, tall }: { url: string | null; type: "video" | "image"; tall?: boolean }) {
  if (!url) {
    return (
      <span className={`grid ${tall ? "h-16 w-12" : "h-12 w-12"} shrink-0 place-items-center rounded-lg bg-surface-2 text-muted-foreground`} aria-hidden>
        {type === "video" ? <Film className="h-5 w-5" /> : <ImageIcon className="h-5 w-5" />}
      </span>
    );
  }
  if (type === "video") {
    return (
      <span className={`relative ${tall ? "h-16 w-12" : "h-12 w-12"} shrink-0 overflow-hidden rounded-lg bg-black`} aria-hidden>
        <video src={url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
        <span className="absolute inset-0 grid place-items-center"><Film className="h-4 w-4 text-white drop-shadow" /></span>
      </span>
    );
  }
  return <img src={url} alt="" loading="lazy" className={`${tall ? "h-16 w-12" : "h-12 w-12"} shrink-0 rounded-lg object-cover`} />;
}

export function fmt(n: number) { return formatNumber(n); }
export function fmtDate(iso: string) { return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }); }
