import { cn } from "@/lib/utils";
import { AvatarDecorationSvg, type AvatarFxVariant } from "./AvatarEffects";
import { ProfileEffectSvg, type ProfileFxVariant } from "./ProfileEffects";
import "./effects.css";

/**
 * The single map between a database slug and the art that draws it — the new
 * Discord-style set that replaced the retired catalogue (chubby frames, web
 * scenes, the petal video and the ivory PNG are all gone).
 *
 * The catalogue lives in the database, the drawings live in code, and this
 * table is the contract between them: a slug that isn't listed here simply
 * renders nothing, so a half-seeded catalogue can never paint a broken box on
 * a profile.
 *
 * Everything is code-only SVG on transparency: no bitmaps, no clips, no
 * plates. Ten effects total — eight avatar decorations and two profile
 * scenes.
 */
type EffectArt =
  | { kind: "avatar"; variant: AvatarFxVariant }
  | { kind: "profile"; variant: ProfileFxVariant };

export const EFFECT_ART: Record<string, EffectArt> = {
  "fx-crt-static": { kind: "avatar", variant: "crt" },
  "fx-ember-crown": { kind: "avatar", variant: "ember-crown" },
  "fx-aura-ring": { kind: "avatar", variant: "aura-ring" },
  "fx-neon-grid": { kind: "avatar", variant: "neon-grid" },
  "fx-lunar-eclipse": { kind: "avatar", variant: "lunar-eclipse" },
  "fx-storm-violet": { kind: "avatar", variant: "storm-violet" },
  "fx-golden-hour": { kind: "avatar", variant: "golden-hour" },
  "fx-yeah-dude": { kind: "avatar", variant: "yeah-dude" },
  "fx-crt-room": { kind: "profile", variant: "crt-room" },
  "fx-aurora-night": { kind: "profile", variant: "aurora" },
};

export function hasEffectArt(slug: string | null | undefined): boolean {
  return !!slug && Object.prototype.hasOwnProperty.call(EFFECT_ART, slug);
}

export function artKind(slug: string | null | undefined) {
  return slug ? EFFECT_ART[slug]?.kind : undefined;
}

/** Effects drawn across the whole profile page, not just the banner. */
export function isPageProfileEffect(slug: string | null | undefined): boolean {
  return false;
}

/** The frame worn around an avatar, or nothing when the slug has no art. */
export function AvatarDecorationArt({
  slug,
  animated = true,
  className,
}: {
  slug: string | null | undefined;
  animated?: boolean;
  className?: string;
}) {
  const art = slug ? EFFECT_ART[slug] : undefined;
  if (!art || art.kind !== "avatar") return null;
  return (
    <span aria-hidden="true" className={cn("pointer-events-none absolute -inset-[20%] block", className)}>
      <AvatarDecorationSvg variant={art.variant} animated={animated} />
    </span>
  );
}

/** The scene laid over a profile, or nothing when the slug has no art. */
export function ProfileEffectArt({
  slug,
  animated = true,
  once = false,
  className,
}: {
  slug: string | null | undefined;
  animated?: boolean;
  /** Play the entrance a single time per open instead of looping forever. */
  once?: boolean;
  className?: string;
}) {
  const art = slug ? EFFECT_ART[slug] : undefined;
  if (!art || art.kind !== "profile") return null;
  return <ProfileEffectSvg variant={art.variant} animated={animated} once={once} className={className} />;
}
