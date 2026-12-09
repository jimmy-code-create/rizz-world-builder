import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  AvatarDecorationArt,
  ProfileEffectArt,
  artKind,
  isPageProfileEffect,
} from "@/components/effects/registry";
import { AvatarStatusBadge, StatusDotButton } from "@/components/presence/StatusDot";
import { Nameplate } from "@/components/profile/Nameplate";
import { getBanner } from "@/lib/banner";
import { defaultAvatarFor } from "@/lib/default-avatars";
import type { PublicPresence } from "@/lib/presence";
import { cn } from "@/lib/utils";

export type ProfileHeaderUser = {
  id?: string | null;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  bannerMode?: string | null;
  bannerGradient?: unknown;
  updatedAt?: string | null;
  accentColor?: string | null;
  verified?: boolean;
  reducedMotion?: boolean;
};

export type ProfileHeaderProps = {
  user: ProfileHeaderUser | null | undefined;
  status?: PublicPresence;
  /** Pass false for a surface that should not show a dot yet. */
  statusEnabled?: boolean;
  /** The viewer owns this profile (invisible statuses stay visible to them). */
  statusIsSelf?: boolean;
  customStatus?: { emoji?: string | null; text?: string | null } | null;
  /** Status pill / "Set status" line, rendered under the handle. */
  statusLine?: ReactNode;
  /** Extra handle-row detail (pronouns, realm role, …). */
  handleExtra?: ReactNode;
  /** Name-row trailing actions (Share / Edit profile / Follow …). */
  actions?: ReactNode;
  /** Banner-corner actions ("…" and close). */
  overlayActions?: ReactNode;
  /** Starts a sheet drag when a phone pulls down on the banner. */
  onBannerPointerDown?: (event: ReactPointerEvent) => void;
  /** The badge line beside the name (see BadgeLine): one non-wrapping row. */
  featuredBadge?: ReactNode;
  /** Worn avatar decoration slug — a frame drawn on transparency around the photo. */
  avatarDecoration?: string | null;
  /** Worn profile effect slug — a silk scene drawn over the banner and identity. */
  profileEffect?: string | null;
  /** Play the effect's entrance once per open instead of looping. */
  effectOnce?: boolean;
  /** Accent ring around the avatar; false hides it. */
  avatarRing?: string | false | null;
  /**
   * "solid" is the flat cutout ring (the full profile rings against its own
   * surface). "conic" is a slowly rotating gradient sweep — the premium
   * worn-decoration look used by the preview and hover card.
   */
  avatarRingStyle?: "solid" | "conic";
  /**
   * Soft accent halo behind the avatar — a glow rather than a hard ring. Kept
   * quiet enough to sit over a banner photo.
   */
  avatarGlow?: string | false | null;
  /**
   * Background behind the name row; also the status-dot cutout. Defaults to
   * the dark tone derived from the profile gradient, so every surface agrees.
   */
  surface?: string;
  /** Inline page gutter (matches the content below the header). */
  gutter?: string;
  /** Drop the 3:1 banner box entirely (full-profile Instagram layout). The
      avatar/name block then starts at the top of the header, and overlay
      actions move to the header's top-right corner. */
  hideBanner?: boolean;
  /**
   * Tighter banner/avatar/name rhythm for the profile preview sheet, where a
   * compact header leaves more room for the bio and activity below.
   */
  compact?: boolean;
  className?: string;
};

/**
 * ONE profile header for the settings preview, card, popup and full profile.
 *
 * The container owns the proportions; the banner is always 3:1 and the avatar
 * is a percentage of the container, so every surface keeps the same anatomy.
 */
export function ProfileHeader({
  user,
  status = "offline",
  statusEnabled = true,
  statusIsSelf = false,
  customStatus,
  statusLine,
  handleExtra,
  actions,
  overlayActions,
  onBannerPointerDown,
  featuredBadge,
  avatarDecoration,
  profileEffect,
  effectOnce,
  avatarRing,
  avatarRingStyle = "solid",
  avatarGlow,
  surface,
  gutter,
  hideBanner = false,
  compact = false,
  className,
}: ProfileHeaderProps) {
  if (!user) return null;

  const username = user.username ?? "member";
  const displayName = user.displayName || user.username || "Member";
  const initial = displayName.charAt(0).toUpperCase();
  // The picture is always the person's own photo: a cat is a Flex on the profile
  // tab, never the avatar. Cat Studio once wrote its poster into avatar_url, so
  // those URLs count as "no photo" and the letter avatar shows instead.
  const photoSrc =
    user.avatarUrl && !/\/cat-\d{10,}\.png$/.test(user.avatarUrl) ? user.avatarUrl : null;
  const avatarSrc = photoSrc ?? defaultAvatarFor(username);
  const banner = getBanner(user);
  const headerSurface = surface ?? banner.surface;
  // A cut-out frame (Ivory Filigree) is drawn at 1.5× the avatar box, so 25%
  // of that box hangs past the photo on every side. The identity block has to
  // reserve the bottom overhang: without it the frame's lower edge paints on
  // top of the display name.
  const frameDecoration = artKind(avatarDecoration) === "avatar-image";

  return (
    <div
      className={cn("relative isolate w-full", className)}
      style={
        {
          containerType: "inline-size",
          "--avatar-size": compact ? "clamp(52px, 16cqw, 84px)" : "clamp(60px, 20cqw, 116px)",
          "--avatar-overhang": frameDecoration ? "calc(var(--avatar-size) * 0.25)" : "0px",
          "--header-gutter": gutter ?? "clamp(12px, 2.6cqw, 24px)",
          "--header-bg": headerSurface,
        } as CSSProperties
      }
    >
      {/* 1. Banner photo. The box never changes height, even when empty — and
             when the profile has neither a photo nor a gradient it paints the
             branded fallback cover, so an unfinished profile never shows up as
             a black void above the avatar. */}
      {!hideBanner && (
        <div
          className="relative w-full touch-none overflow-hidden rounded-3xl sm:touch-auto"
          style={{
            // The compact sheet (profile preview) gets a flatter cover so the
            // identity row and its Message / Follow actions stay on screen.
            aspectRatio: compact ? "4 / 1" : "3 / 1",
            background: banner.background ?? "var(--profile-banner-fallback, var(--surface-2))",
          }}
          onPointerDown={onBannerPointerDown}
        >
          {/* 1b. Edge vignette: light falls from the top centre and the corners
                roll into the theme, so the cover reads as a surface rather than
                a flat rectangle pasted on the page. Four edges, one faint
                inner rim, and nothing that shifts when the photo loads. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-10 rounded-3xl"
            style={{
              background: [
                "linear-gradient(180deg, color-mix(in srgb, var(--overlay) 34%, transparent) 0%, transparent 26%)",
                "linear-gradient(180deg, transparent 40%, color-mix(in srgb, var(--overlay) 60%, transparent) 100%)",
              ].join(", "),
              boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--media-text) 6%, transparent)",
            }}
          />

          {/* 2. Soft scrim for the avatar/name overlap. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-1/2"
            style={{
              background:
                "linear-gradient(to top, var(--header-bg) 0%, color-mix(in srgb, var(--header-bg) 55%, transparent) 48%, transparent 100%)",
            }}
          />

          {/* Buttons always sit above the banner and remain tappable. */}
          {overlayActions && (
            <div className="absolute right-2.5 top-2.5 z-40 flex items-center gap-1.5">
              {overlayActions}
            </div>
          )}
        </div>
      )}

      {/* With no banner box, overlay actions (banner editor, close) sit in
          the header's top-right corner instead of on the cover. */}
      {hideBanner && overlayActions && (
        <div className="absolute right-2.5 top-2.5 z-40 flex items-center gap-1.5">
          {overlayActions}
        </div>
      )}

      {/* Profile effect: the scene is anchored to the banner box (3:1, exactly
          like the cover) so the corner webs never drift off a narrow or wide
          header. It paints over the banner but under the identity row, and the
          silk below the fold spills out of the box without covering the name. */}
      {profileEffect && !isPageProfileEffect(profileEffect) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20"
          style={{ height: compact ? "calc(100cqw / 4)" : "calc(100cqw / 3)" }}
        >
          <ProfileEffectArt
            slug={profileEffect}
            animated={!user.reducedMotion}
            once={effectOnce}
            className="overflow-visible"
          />
        </div>
      )}

      <div className="relative z-30" style={{ paddingInline: "var(--header-gutter)" }}>
        {/* Avatar overlaps the banner; the gutter keeps the small collar off the edge. */}
        <div
          className="flex items-end justify-between gap-3"
          style={{ marginTop: hideBanner ? "0px" : "calc(var(--avatar-size) * -0.5)" }}
        >
          <div
            className="relative inline-flex shrink-0"
            style={{
              width: "var(--avatar-size)",
              height: "var(--avatar-size)",
              // Flush left with the name row and the cards below; the small
              // offset only keeps a decoration's overhang on screen.
              marginLeft: "calc(var(--avatar-size) * 0.08)",
            }}
          >
            {avatarDecoration && (
              <AvatarDecorationArt
                slug={avatarDecoration}
                animated={!user.reducedMotion}
                // Vector rings sit on top of the photo edge. A cut-out frame is
                // drawn behind it instead, so the avatar masks the frame's inner
                // edge cleanly and never covers the face.
                className={artKind(avatarDecoration) === "avatar-image" ? "z-0" : "z-[2]"}
              />
            )}
            {avatarGlow && (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 z-0 rounded-full"
                style={{
                  boxShadow: `0 0 22px 2px color-mix(in srgb, ${avatarGlow} 45%, transparent), 0 0 64px 12px color-mix(in srgb, ${avatarGlow} 18%, transparent)`,
                }}
              />
            )}
            <Avatar className="relative z-[1] h-full w-full">
              <AvatarImage src={avatarSrc} />
              <AvatarFallback className="bg-surface-2 font-semibold text-foreground">
                {initial}
              </AvatarFallback>
            </Avatar>
            {avatarRing &&
              (avatarRingStyle === "conic" ? (
                <span
                  aria-hidden
                  className="avatar-ring-conic pointer-events-none absolute inset-0 z-30 rounded-full"
                  style={{ "--avatar-ring-color": avatarRing } as CSSProperties}
                />
              ) : (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 z-30 rounded-full"
                  style={{ boxShadow: `0 0 0 2px ${avatarRing}` }}
                />
              ))}
            <AvatarStatusBadge emoji={customStatus?.emoji} />
            {statusEnabled && (
              <span
                className="absolute z-40 grid place-items-center rounded-full"
                style={{
                  width: "22%",
                  height: "22%",
                  right: "-1%",
                  bottom: "-1%",
                  background: "var(--header-bg)",
                  boxShadow: "0 0 0 3.5px var(--header-bg)",
                }}
                title={status}
              >
                <StatusDotButton
                  userId={user.id ?? ""}
                  username={username}
                  status={status}
                  isSelf={statusIsSelf}
                  size={22}
                  className="h-full w-full [&_svg]:h-full [&_svg]:w-full"
                />
              </span>
            )}
          </div>
        </div>

        {/* 4. Name row: just clear of the avatar in the compact preview, and a
               little more breathing room on the roomy profile surfaces. */}
        <div
          style={{
            // The overhang term is 0 for vector rings (they hug the photo) and
            // the frame's true 25% reach when a cut-out frame is worn, so the
            // name clears the art on every surface without growing the header
            // for everybody else.
            marginTop: compact
              ? "calc(var(--avatar-size) * 0.02 + 5px + var(--avatar-overhang))"
              : "calc(var(--avatar-size) * 0.1 + 8px + var(--avatar-overhang))",
          }}
        >
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-nowrap items-center gap-1.5">
                <h1 className="min-w-0 truncate font-display text-[clamp(20px,5.4cqw,28px)] font-bold leading-tight tracking-tight text-foreground">
                  <Nameplate name={displayName} className="block truncate" />
                </h1>
                {featuredBadge && (
                  <span className="flex shrink-0 items-center">{featuredBadge}</span>
                )}
              </div>
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
                <p className="truncate text-sm text-muted-foreground">@{username}</p>
                {handleExtra}
              </div>
              {statusLine}
            </div>
            {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
