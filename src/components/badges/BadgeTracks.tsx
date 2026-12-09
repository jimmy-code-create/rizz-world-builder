import { useMemo, useState, type CSSProperties } from "react";
import { Sparkles, X, Lock } from "lucide-react";
import {
  BadgeStickerStudio,
  type StickerBadgeOption,
} from "@/components/badges/BadgeStickerStudio";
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
  ownerName,
  stickerBadges,
  stickerUsername,
}: {
  purifySince: string | null | undefined;
  accountCreatedAt: string | null | undefined;
  bounties: number;
  awardedAt: Map<string, string | null>;
  featuredSlug?: string | null;
  onWear?: (slug: string) => void;
  /** Display name for the "{name}'s Progress" heading in the sheet. */
  ownerName?: string | null;
  /** Collection badges offered in the sticker studio. */
  stickerBadges?: StickerBadgeOption[];
  stickerUsername?: string | null;
}) {
  const [open, setOpen] = useState<BadgeTrack | null>(null);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [stickerSlug, setStickerSlug] = useState<string | null>(null);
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

  /** Sticker picker: collection badges plus every earned track top. */
  const stickerOptions = useMemo<StickerBadgeOption[]>(() => {
    const seen = new Set<string>();
    const options: StickerBadgeOption[] = [];
    for (const badge of stickerBadges ?? []) {
      if (seen.has(badge.slug)) continue;
      seen.add(badge.slug);
      options.push(badge);
    }
    for (const track of BADGE_TRACKS) {
      const top = earnedTier(track, values[track.measure]);
      if (!top || seen.has(top.slug)) continue;
      seen.add(top.slug);
      options.push({
        slug: top.slug,
        name: top.name,
        symbol: track.symbol,
        glow: top.color,
        tier: top.name,
        owned: true,
      });
    }
    return options;
  }, [stickerBadges, values]);

  const openStickerStudio = (slug: string | null) => {
    setStickerSlug(slug);
    setStickerOpen(true);
  };

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-sm font-bold uppercase tracking-[0.14em] text-muted-foreground">
          Tracks
        </h2>
        <div className="flex items-center gap-3">
          <span className="hidden text-[11px] text-muted-foreground sm:inline">
            Swipe through tracks · tap for every tier
          </span>
          {stickerOptions.length > 0 && (
            <button
              type="button"
              onClick={() => openStickerStudio(null)}
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-[11.5px] font-extrabold text-primary-foreground shadow-md shadow-primary/25 transition-all hover:brightness-110 active:scale-95"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Make sticker
            </button>
          )}
        </div>
      </div>
      <div
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Badge tracks"
      >
        {BADGE_TRACKS.map((track) => {
          const value = values[track.measure];
          const top = earnedTier(track, value);
          const nextTier = track.tiers.find((tier) => value < tier.threshold) ?? null;
          return (
            <button
              key={track.id}
              type="button"
              onClick={() => setOpen(track)}
              className="glass group flex w-[172px] shrink-0 snap-start flex-col items-center gap-2 rounded-3xl border p-3 pt-2.5 text-center transition-all hover:-translate-y-0.5 active:scale-[0.99] sm:w-[196px]"
              style={{
                borderColor: `${track.accent}45`,
                backgroundImage: `linear-gradient(165deg, ${track.accent}24 0%, transparent 58%)`,
              }}
            >
              <span
                className="h-1 w-full rounded-full"
                style={{
                  background: `linear-gradient(90deg, transparent, ${track.accent}, transparent)`,
                }}
                aria-hidden="true"
              />
              <span
                className="grid h-14 w-14 place-items-center rounded-2xl border"
                style={{
                  borderColor: `${track.accent}59`,
                  backgroundColor: `${track.accent}14`,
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
                      style={{ backgroundColor: `${tier.color}59` }}
                    >
                      <span
                        className={isNext ? "track-seg-shimmer block h-full rounded-full" : "block h-full rounded-full"}
                        style={{
                          width: `${segPct}%`,
                          backgroundColor: tier.color,
                          ...(isNext
                            ? {
                                backgroundImage: `linear-gradient(110deg, ${tier.color} 0%, ${tier.color} 35%, #ffffffb3 50%, ${tier.color} 65%, ${tier.color} 100%)`,
                              }
                            : {}),
                        }}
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
          ownerName={ownerName ?? null}
          onMakeSticker={(slug) => {
            setOpen(null);
            openStickerStudio(slug);
          }}
          onClose={() => setOpen(null)}
        />
      )}

      <BadgeStickerStudio
        open={stickerOpen}
        onOpenChange={setStickerOpen}
        badges={stickerOptions}
        initialSlug={stickerSlug}
        displayName={ownerName ?? null}
        username={stickerUsername ?? null}
      />
    </section>
  );
}

function TrackSheet({
  track,
  value,
  awardedAt,
  featuredSlug,
  onWear,
  ownerName,
  onMakeSticker,
  onClose,
}: {
  track: BadgeTrack;
  value: number;
  awardedAt: Map<string, string | null>;
  featuredSlug: string | null;
  onWear?: (slug: string) => void;
  ownerName: string | null;
  onMakeSticker?: (slug: string) => void;
  onClose: () => void;
}) {
  const top = earnedTier(track, value);
  const next = track.tiers.find((tier) => value < tier.threshold);
  const unit = track.unit;
  const stat = Math.max(0, value);
  const heroColor = top?.color ?? next?.color ?? "#8A94A6";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${track.name} badge track`}
      onClick={onClose}
    >
      <div
        className="relative h-[94dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[28px] border-x border-t border-divider bg-[#0d0f13] px-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-3 shadow-2xl sm:h-auto sm:max-h-[90dvh] sm:max-w-lg sm:rounded-[28px] sm:border"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-center" aria-hidden="true">
          <span className="h-1 w-9 rounded-full bg-foreground/25" />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Hero: the mark freeform and big, glowing in its tier colour —
            track name small, tier huge, stats on one muted line. */}
        <div className="flex flex-col items-center gap-2 pb-2 pt-6 text-center">
          <span
            className="badge-track-hero block"
            style={{ "--hero-glow": `${heroColor}55` } as CSSProperties}
          >
            <Badge slug={track.symbol} size={118} locked={!top} title={track.name} />
          </span>
          <p className="mt-2 text-[15px] font-medium text-muted-foreground">{track.name}</p>
          <h3 className="font-display text-[34px] font-extrabold uppercase leading-none tracking-[0.02em] text-foreground">
            {top ? top.name : "Locked"}
          </h3>
          <p className="text-[13px] text-muted-foreground">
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
            className="mt-2 h-12 w-full rounded-2xl border font-extrabold transition-transform active:scale-[0.99]"
            style={{
              borderColor: `${heroColor}66`,
              backgroundColor: `${heroColor}1f`,
              color: heroColor,
            }}
          >
            {featuredSlug === top.slug ? "Worn · remove" : `Wear ${top.name}`}
          </button>
        )}

        {top && onMakeSticker && (
          <button
            type="button"
            onClick={() => onMakeSticker(top.slug)}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-divider bg-foreground/[0.04] font-extrabold text-foreground transition-all hover:bg-foreground/[0.08] active:scale-[0.99]"
          >
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            Make {top.name} sticker
          </button>
        )}

        {/* One progress card, Discord-sheet style: how to earn, hairline,
            then the whole ladder with colours showing (locked = dimmed). */}
        <div className="mt-4 rounded-[20px] bg-foreground/[0.045] p-4">
          <p className="text-[14px] leading-relaxed text-foreground/90">{track.blurb}</p>

          {/* Segmented ladder: every tier its own colour segment; earned
              segments full, the next one fills to your exact progress. */}
          <div className="mt-4 flex gap-1" aria-hidden="true">
            {track.tiers.map((tier, i) => {
              const earnedSeg = stat >= tier.threshold;
              const isNext = next?.slug === tier.slug;
              const prevThresh = i > 0 ? track.tiers[i - 1]!.threshold : 0;
              const span = Math.max(1, tier.threshold - prevThresh);
              const segPct = isNext
                ? Math.round(((stat - prevThresh) / span) * 100)
                : earnedSeg
                  ? 100
                  : 0;
              return (
                <span
                  key={tier.slug}
                  className="h-2 flex-1 overflow-hidden rounded-full"
                  style={{ backgroundColor: `${tier.color}4d` }}
                >
                  <span
                    className={
                      isNext
                        ? "track-seg-shimmer block h-full rounded-full transition-[width] duration-500"
                        : "block h-full rounded-full transition-[width] duration-500"
                    }
                    style={{
                      width: `${segPct}%`,
                      backgroundColor: tier.color,
                      ...(isNext
                        ? {
                            backgroundImage: `linear-gradient(110deg, ${tier.color} 0%, ${tier.color} 35%, #ffffffb3 50%, ${tier.color} 65%, ${tier.color} 100%)`,
                          }
                        : {}),
                    }}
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

          <div className="mt-4 border-t border-divider pt-4">
            <p className="text-[13px] font-semibold text-foreground">
              {ownerName ? `${ownerName}'s Progress` : "Progress"}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-y-5">
              {track.tiers.map((tier) => {
                const unlocked = value >= tier.threshold;
                const isNext = next?.slug === tier.slug;
                return (
                  <div key={tier.slug} className="flex flex-col items-center gap-1.5 text-center">
                    <Badge slug={track.symbol} size={42} locked={!unlocked} title={tier.name} />
                    <span
                      className={
                        unlocked
                          ? "text-[12px] font-bold text-foreground"
                          : "text-[12px] font-medium text-muted-foreground"
                      }
                    >
                      {tier.name}
                    </span>
                    <span
                      className={`flex items-center gap-1 text-[11px] ${
                        unlocked ? "text-muted-foreground" : "font-medium text-muted-foreground/70"
                      }`}
                    >
                      {!unlocked && <Lock className="h-3 w-3" aria-hidden="true" />}
                      {tier.threshold.toLocaleString()} {unit}
                    </span>
                    {isNext && (
                      <span
                        className="h-1 w-12 overflow-hidden rounded-full bg-foreground/10"
                        aria-hidden="true"
                      >
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${Math.round(((stat - (track.tiers[track.tiers.indexOf(tier) - 1]?.threshold ?? 0)) / Math.max(1, tier.threshold - (track.tiers[track.tiers.indexOf(tier) - 1]?.threshold ?? 0))) * 100)}%`,
                            backgroundColor: tier.color,
                          }}
                        />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
