import { useMemo, useState } from "react";
import { X, Lock, Check } from "lucide-react";
import { Badge } from "@/components/Badge";
import {
  BADGE_TRACKS,
  daysSince,
  earnedTier,
  localTrackValues,
  type BadgeTrack,
  type TrackValues,
} from "@/lib/badge-tracks";

/**
 * The five badge tracks, drawn like Discord's badge sheet: a family card per
 * track, then a ladder of every tier with earned ones in colour and locked
 * ones behind a padlock.
 */
export function BadgeTracks({
  purifySince,
  accountCreatedAt,
  bounties,
  awardedAt,
  featuredSlug,
  onWear,
}: {
  purifySince: string | null | undefined;
  accountCreatedAt: string | null | undefined;
  bounties: number;
  awardedAt: Map<string, string | null>;
  featuredSlug?: string | null;
  onWear?: (slug: string) => void;
}) {
  const [open, setOpen] = useState<BadgeTrack | null>(null);
  const local = localTrackValues();

  const values: TrackValues = useMemo(
    () => ({
      // -1 means "not subscribed": no Purify tier is earned.
      purifyDays: purifySince ? daysSince(purifySince) : -1,
      gameHours: local.gameHours,
      gameVariety: local.gameVariety,
      bounties,
      accountDays: daysSince(accountCreatedAt),
    }),
    [purifySince, accountCreatedAt, bounties, local.gameHours, local.gameVariety],
  );

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-sm font-bold uppercase tracking-[0.14em] text-muted-foreground">
          Tracks
        </h2>
        <span className="text-[11px] text-muted-foreground">Tap a track to see every tier</span>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {BADGE_TRACKS.map((track) => {
          const value = values[track.measure];
          const top = earnedTier(track, value);
          const nextTier = track.tiers.find((tier) => value < tier.threshold) ?? null;
          return (
            <button
              key={track.id}
              type="button"
              onClick={() => setOpen(track)}
              className="glass group flex flex-col items-center gap-2 rounded-2xl border border-divider p-3 text-center transition-colors hover:border-primary/35 hover:bg-foreground/[0.04]"
            >
              <span
                className="grid h-14 w-14 place-items-center rounded-2xl border"
                style={{
                  borderColor: `${top?.color ?? "#8A94A6"}45`,
                  backgroundColor: `${top?.color ?? "#8A94A6"}12`,
                }}
              >
                <Badge slug={track.symbol} size={38} locked={!top} title={track.name} />
              </span>
              <span className="text-[11px] font-semibold leading-tight text-foreground">
                {track.name}
              </span>
              <span className="text-[10.5px] leading-tight text-muted-foreground">
                {top ? top.name : "Locked"}
              </span>
              <span className="mt-1 flex w-full gap-[3px]" aria-hidden="true">
                {track.tiers.map((tier, i) => {
                  const earned = Math.max(0, value) >= tier.threshold;
                  const isNext = nextTier?.slug === tier.slug;
                  const prev = i > 0 ? track.tiers[i - 1]!.threshold : 0;
                  const span = Math.max(1, tier.threshold - prev);
                  const segPct = isNext
                    ? Math.round(((Math.max(0, value) - prev) / span) * 100)
                    : earned
                      ? 100
                      : 0;
                  return (
                    <span
                      key={tier.slug}
                      className="h-1.5 flex-1 overflow-hidden rounded-full"
                      style={{ backgroundColor: `${tier.color}2e` }}
                    >
                      <span
                        className="block h-full rounded-full"
                        style={{ width: `${segPct}%`, backgroundColor: tier.color }}
                      />
                    </span>
                  );
                })}
              </span>
              {nextTier && (
                <span
                  className="text-[10px] font-semibold leading-tight"
                  style={{ color: nextTier.color }}
                >
                  {Math.max(0, nextTier.threshold - Math.max(0, value)).toLocaleString()}{" "}
                  {track.unit} to {nextTier.name}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {open && (
        <TrackSheet
          track={open}
          value={values[open.measure]}
          awardedAt={awardedAt}
          featuredSlug={featuredSlug ?? null}
          onWear={onWear}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}

function TrackSheet({
  track,
  value,
  awardedAt,
  featuredSlug,
  onWear,
  onClose,
}: {
  track: BadgeTrack;
  value: number;
  awardedAt: Map<string, string | null>;
  featuredSlug: string | null;
  onWear?: (slug: string) => void;
  onClose: () => void;
}) {
  const top = earnedTier(track, value);
  const next = track.tiers.find((tier) => value < tier.threshold);
  const unit = track.unit;
  const stat = Math.max(0, value);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={`${track.name} badge track`}
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-divider bg-[#0d0f13] p-5 pb-8 shadow-2xl sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            {track.name}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-2 py-2 text-center">
          <span
            className="grid h-24 w-24 place-items-center rounded-3xl border"
            style={{
              borderColor: `${top?.color ?? "#8A94A6"}40`,
              backgroundColor: `${top?.color ?? "#8A94A6"}10`,
            }}
          >
            <Badge slug={track.symbol} size={72} locked={!top} title={track.name} />
          </span>
          <p className="mt-1 text-sm text-muted-foreground">{track.name}</p>
          <h3 className="font-display text-2xl font-extrabold uppercase tracking-[0.08em]">
            {top ? top.name : "Locked"}
          </h3>
          <p className="text-xs text-muted-foreground">
            {stat.toLocaleString()} {unit}
            {top
              ? (() => {
                  const at = awardedAt.get(top.slug);
                  return at
                    ? ` · Unlocked ${new Date(at).toLocaleDateString([], {
                        month: "numeric",
                        day: "numeric",
                        year: "2-digit",
                      })}`
                    : "";
                })()
              : ""}
          </p>
        </div>

        {top && onWear && (
          <button
            type="button"
            onClick={() => onWear(top.slug)}
            className="mt-3 h-10 w-full rounded-xl border border-primary/40 bg-primary/10 text-xs font-semibold text-primary hover:bg-primary/15"
          >
            {featuredSlug === top.slug ? "Worn · remove" : `Wear ${top.name}`}
          </button>
        )}

        <div className="mt-4 rounded-2xl border border-divider bg-foreground/[0.02] p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            Your progress
          </p>
          <div className="mt-2.5 flex gap-1" aria-hidden="true">
            {track.tiers.map((tier, i) => {
              const earnedSeg = stat >= tier.threshold;
              const isNext = next?.slug === tier.slug;
              const prev = i > 0 ? track.tiers[i - 1]!.threshold : 0;
              const span = Math.max(1, tier.threshold - prev);
              const segPct = isNext
                ? Math.round(((stat - prev) / span) * 100)
                : earnedSeg
                  ? 100
                  : 0;
              return (
                <span
                  key={tier.slug}
                  className="h-2.5 flex-1 overflow-hidden rounded-full"
                  style={{ backgroundColor: `${tier.color}26` }}
                >
                  <span
                    className="block h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${segPct}%`, backgroundColor: tier.color }}
                  />
                </span>
              );
            })}
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-bold" style={{ color: top?.color ?? "#8A94A6" }}>
              {top ? top.name : "None yet"}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {next ? (
                <>
                  <span
                    className="font-display text-[15px] font-extrabold"
                    style={{ color: next.color }}
                  >
                    {Math.max(0, next.threshold - stat).toLocaleString()}
                  </span>{" "}
                  {unit} to {next.name}
                </>
              ) : (
                "Every tier earned"
              )}
            </span>
          </div>
        </div>

        <div className="mt-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          {track.blurb}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-y-5">
          {track.tiers.map((tier) => {
            const unlocked = value >= tier.threshold;
            return (
              <div key={tier.slug} className="flex flex-col items-center gap-1.5 text-center">
                <span
                  className="grid h-12 w-12 place-items-center rounded-2xl"
                  style={{
                    backgroundColor: unlocked ? `${tier.color}18` : "transparent",
                  }}
                >
                  <Badge slug={track.symbol} size={38} locked={!unlocked} title={tier.name} />
                </span>
                <span
                  className={
                    unlocked
                      ? "text-[11px] font-semibold text-foreground"
                      : "text-[11px] text-muted-foreground/60"
                  }
                >
                  {tier.name}
                </span>
                <span className="flex items-center gap-1 text-[10px] text-muted-foreground/70">
                  {unlocked ? <Check className="h-2.5 w-2.5" /> : <Lock className="h-2.5 w-2.5" />}
                  {tier.threshold.toLocaleString()} {unit}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
