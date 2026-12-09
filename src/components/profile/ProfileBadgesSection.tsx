import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, Pin, X } from "lucide-react";
import type { Badge } from "@/lib/badges";
import { BadgeChip, BadgeRow } from "@/components/BadgeChip";
import { useNavigate } from "@tanstack/react-router";
import { Badge as BadgeMark } from "@/components/Badge";
import { canonBadges, MAX_SHOWCASE_BADGES, showcaseBadges } from "@/lib/badge-set";
import { saveShowcaseBadges } from "@/lib/featured-badge";
import { toast } from "@/lib/toast";

type ProfileBadgesSectionProps = {
  /** profiles.id whose showcase this section manages. */
  profileId: string;
  /** The signed-in member owns this profile — only they get equip controls. */
  isOwner: boolean;
  /** Raw profiles.badges column; undefined before its migration lands. */
  stored?: string[] | null;
  /** The member's earned badges: server truth for both display and equipping. */
  earned: Badge[];
  /** Earned list still loading, so the section never flashes an empty state. */
  loading?: boolean;
  /** Signed-in member id, so the badge popout can offer the wear action. */
  viewerId?: string | null;
  /** Slug worn beside the name, so the popout shows the right state. */
  featuredSlug?: string | null;
};

/**
 * The profile's badge section, where the member equips what the world sees:
 * "Equip badges" opens an inline editor, tapping a badge writes it to
 * `profiles.badges`, and the showcase row re-renders for every visitor.
 *
 * Two rules keep it honest: only badges in `earned` are ever offered or
 * displayed (showcaseBadges filters on read, so a hand-edited column cannot
 * show an unearned emblem), and until something is equipped the section falls
 * back to the full earned row — the display this page already had — so no
 * existing profile loses badges by this feature existing.
 */
export function ProfileBadgesSection({
  profileId,
  isOwner,
  stored,
  earned,
  loading = false,
  viewerId = null,
  featuredSlug = null,
}: ProfileBadgesSectionProps) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const nav = useNavigate();
  // A badge is a link, not a popout: the whole shelf lives on /badges.
  const openBadgesPage = () => nav({ to: "/badges" });

  const equipped = showcaseBadges(stored, earned);
  const equippedSet = new Set(equipped);
  const showcase = equipped
    .map((slug) => earned.find((badge) => badge.slug === slug))
    .filter((badge): badge is Badge => !!badge);
  const orderedEarned = canonBadges(earned);

  // Visitors with nothing to show (earned and equipped both empty) get no
  // section at all, exactly like the bare badge row this replaces.
  if (!isOwner && !loading && earned.length === 0) return null;

  const toggleEquipped = async (badge: Badge) => {
    if (saving) return;
    const on = equippedSet.has(badge.slug);
    const next = on ? equipped.filter((slug) => slug !== badge.slug) : [...equipped, badge.slug];
    if (!on && next.length > MAX_SHOWCASE_BADGES) {
      toast.error(`You can showcase up to ${MAX_SHOWCASE_BADGES} badges — unequip one first.`);
      return;
    }
    setSaving(true);
    try {
      await saveShowcaseBadges(profileId, next);
      toast.success(
        on ? `${badge.name} removed from your profile` : `${badge.name} is now on your profile`,
      );
      await qc.invalidateQueries({ queryKey: ["profile"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't update your showcase");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="px-1 md:px-2 mt-4" aria-label="Profile badges">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Badges
        </h2>
        {isOwner && !loading && (
          <button
            type="button"
            onClick={() => setEditing((open) => !open)}
            aria-expanded={editing}
            className="inline-flex items-center gap-1 rounded-full border border-divider bg-foreground/[0.03] px-2.5 py-1 text-[11px] font-semibold text-muted-foreground transition hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {editing ? (
              <>
                <Check className="h-3 w-3" /> Done
              </>
            ) : (
              <>
                <Pin className="h-3 w-3" /> {equipped.length ? "Change badges" : "Equip badges"}
              </>
            )}
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-8 w-48 animate-pulse rounded-full bg-foreground/5" aria-hidden="true" />
      ) : showcase.length ? (
        <div
          className="inline-flex max-w-full shrink-0 flex-nowrap items-center gap-1 whitespace-nowrap rounded-full border border-divider bg-foreground/[0.055] px-1.5 py-0.5"
          role="group"
          aria-label="Showcased badges"
        >
          {showcase.map((badge) => (
            <BadgeChip key={badge.id} badge={badge} size="md" onSelect={openBadgesPage} />
          ))}
        </div>
      ) : isOwner ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {orderedEarned.length ? (
            <>
              Showcase the badges you&apos;re proud of — they&apos;ll appear here on your profile
              for everyone who visits.
            </>
          ) : (
            <>
              No badges yet —{" "}
              <Link to="/badges" className="font-medium text-primary hover:underline">
                collect them in the badge gallery
              </Link>
              .
            </>
          )}
        </p>
      ) : (
        <BadgeRow badges={earned} max={5} onSelect={openBadgesPage} tray />
      )}

      {isOwner && editing && (
        <div className="glass mt-2.5 space-y-2.5 rounded-2xl border border-divider p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
              Pinned tray
            </p>
            <span className="font-mono text-[11px] font-bold text-primary">
              {equipped.length}/{MAX_SHOWCASE_BADGES}
            </span>
          </div>

          {/* The tray: pinned badges in order, empty slots dashed. Removing
              here is the same toggle as the grid below. */}
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Pinned badges">
            {Array.from({ length: MAX_SHOWCASE_BADGES }).map((_, slot) => {
              const slug = equipped[slot];
              const badge = slug ? orderedEarned.find((entry) => entry.slug === slug) : undefined;
              return badge ? (
                <span
                  key={slug}
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary/45 bg-primary/12 py-1 pl-1.5 pr-1"
                >
                  <BadgeMark slug={badge.slug} size={22} />
                  <span className="max-w-24 truncate text-[11.5px] font-bold text-foreground">
                    {badge.name}
                  </span>
                  <button
                    type="button"
                    aria-label={`Unpin ${badge.name}`}
                    disabled={saving}
                    onClick={() => void toggleEquipped(badge)}
                    className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </span>
              ) : (
                <span
                  key={`slot-${slot}`}
                  aria-hidden="true"
                  className="grid h-[38px] w-[38px] place-items-center rounded-full border border-dashed border-divider text-muted-foreground/50"
                >
                  <Pin className="h-4 w-4" />
                </span>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {orderedEarned.map((badge) => {
              const on = equippedSet.has(badge.slug);
              const atCap = equipped.length >= MAX_SHOWCASE_BADGES && !on;
              return (
                <button
                  key={badge.id}
                  type="button"
                  onClick={() => void toggleEquipped(badge)}
                  disabled={saving}
                  aria-pressed={on}
                  aria-label={on ? `Unequip ${badge.name}` : `Equip ${badge.name}`}
                  className={`group relative flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60 ${
                    on
                      ? "border-primary/60 bg-primary/10"
                      : "border-divider bg-foreground/[0.03] hover:border-divider hover:bg-foreground/[0.06]"
                  } ${atCap ? "opacity-70" : ""}`}
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-divider bg-surface-2">
                    <BadgeMark slug={badge.slug} size={24} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-foreground">
                      {badge.name}
                    </span>
                    <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
                      {badge.rarity}
                    </span>
                  </span>
                  {on && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-primary-foreground">
                      <Check className="h-2.5 w-2.5" /> Pinned #{equipped.indexOf(badge.slug) + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <p className="text-[10.5px] leading-snug text-muted-foreground">
            Tap a badge to equip or unequip it. Only badges you&apos;ve earned can be showcased.
          </p>
        </div>
      )}
    </section>
  );
}
