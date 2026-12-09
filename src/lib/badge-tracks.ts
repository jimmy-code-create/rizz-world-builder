/**
 * Badge tracks — badge families with tier ladders, Discord style.
 *
 * Each track measures one number (days subscribed, hours played, bounties
 * completed, years on RIZZ) and owns a ladder of badges. Passing a tier's
 * threshold earns that tier; the highest earned tier is the one a profile can
 * wear. The tier list is hand-written content, and the server sync in
 * `20261209000000_badge_tracks.sql` awards exactly the slugs defined here.
 */
import { readArcadePlays } from "@/lib/games/arcade-record";

export type TrackId = "purify" | "gametime" | "variety" | "bounty" | "age";

export type TrackTier = {
  /** Badge slug, unique across the whole collection. */
  slug: string;
  name: string;
  /** Value needed to unlock, in the track's unit. */
  threshold: number;
  color: string;
};

export type BadgeTrack = {
  id: TrackId;
  name: string;
  /** What the number means, e.g. "hours played". */
  unit: string;
  /** Sprite symbol in /badges/badges.svg for this family. */
  symbol: string;
  /** The track family's own colour, distinct from every tier colour. */
  accent: string;
  /** Short line for the ladder header. */
  blurb: string;
  /** Which value from `TrackValues` this track reads. */
  measure: keyof TrackValues;
  tiers: TrackTier[];
};

export type TrackValues = {
  /** Days of active Purify subscription. */
  purifyDays: number;
  /** Hours of arcade play across every game. */
  gameHours: number;
  /** Different arcade games played, at least 20 seconds each. */
  gameVariety: number;
  /** Bounties completed (drop claims). */
  bounties: number;
  /** Days since the account was created. */
  accountDays: number;
};

const RAMP = [
  "#8A94A6",
  "#4ADE80",
  "#2EE6C5",
  "#39B7FF",
  "#4F7CFF",
  "#8B5CF6",
  "#B47CFF",
  "#FF5FA2",
  "#FFB020",
];

/** Build a ladder from names and thresholds, colouring it top to bottom. */
function ladder(prefix: string, unit: (value: string) => string, rows: [string, number][]): TrackTier[] {
  return rows.map(([name, threshold], index) => ({
    slug: `${prefix}-${index + 1}`,
    name,
    threshold,
    color: RAMP[Math.min(index, RAMP.length - 1)]!,
  }));
}

/** months → days, so the ladder and the server agree on a month. */
const MONTH = 30;

export const BADGE_TRACKS: BadgeTrack[] = [
  {
    id: "purify",
    name: "Purify",
    unit: "days subscribed",
    symbol: "purify",
    accent: "#A78BFA",
    blurb: "Every month you stay Pure climbs the ladder.",
    measure: "purifyDays",
    tiers: ladder("purify", String, [
      ["Starter", 0],
      ["Bronze", MONTH],
      ["Silver", 3 * MONTH],
      ["Gold", 6 * MONTH],
      ["Platinum", 365],
      ["Diamond", 2 * 365],
      ["Emerald", 3 * 365],
      ["Ruby", 5 * 365],
      ["Opal", 6 * 365],
    ]),
  },
  {
    id: "gametime",
    name: "Game Time",
    unit: "hours played",
    symbol: "game-champ",
    accent: "#22D3EE",
    blurb: "Hours in the RIZZ arcade, counted while the game is on screen.",
    measure: "gameHours",
    tiers: ladder("gametime", String, [
      ["Casual", 1],
      ["Recreational", 5],
      ["Dedicated", 20],
      ["Committed", 75],
      ["Serious", 150],
      ["Devoted", 300],
      ["Seasoned", 500],
      ["Ironclad", 1_000],
      ["Eternal", 5_000],
    ]),
  },
  {
    id: "variety",
    name: "Game Variety",
    unit: "games played",
    symbol: "streamer",
    accent: "#F472B6",
    blurb: "Different arcade games you have played.",
    measure: "gameVariety",
    tiers: ladder("variety", String, [
      ["Sampler", 2],
      ["Dabbler", 5],
      ["Enthusiast", 10],
      ["Ranger", 15],
      ["Explorer", 20],
      ["Adventurer", 30],
      ["Voyager", 40],
      ["Polymath", 80],
      ["Universalist", 100],
    ]),
  },
  {
    id: "bounty",
    name: "Bounties",
    unit: "bounties completed",
    symbol: "bounty-hunter",
    accent: "#FBBF24",
    blurb: "Finished jobs, from your first claim to a legend's ledger.",
    measure: "bounties",
    tiers: ladder("bounty", String, [
      ["Rookie", 1],
      ["Hunter", 10],
      ["Veteran", 25],
      ["Elite", 50],
      ["Champion", 100],
      ["Legend", 250],
    ]),
  },
  {
    id: "age",
    name: "Account Age",
    unit: "years on RIZZ",
    symbol: "og",
    accent: "#34D399",
    blurb: "Time since you joined. It only grows.",
    measure: "accountDays",
    tiers: ladder("age", String, [
      ["Seed", 365],
      ["Sprout", 2 * 365],
      ["Sapling", 3 * 365],
      ["Bud", 4 * 365],
      ["Blossom", 5 * 365],
      ["Sequoia", 7 * 365],
      ["Primordial", 10 * 365],
    ]),
  },
];

/** Flat lookup: tier slug → its track and position. */
export const TRACK_TIER_BY_SLUG = new Map(
  BADGE_TRACKS.flatMap((track) =>
    track.tiers.map((tier, index) => [
      tier.slug,
      { track, tier, index } as { track: BadgeTrack; tier: TrackTier; index: number },
    ]),
  ),
);

export function trackForSlug(slug: string | null | undefined) {
  return slug ? (TRACK_TIER_BY_SLUG.get(slug) ?? null) : null;
}

/** The highest tier the value has reached, or null before the first tier. */
export function earnedTier(track: BadgeTrack, value: number): TrackTier | null {
  let earned: TrackTier | null = null;
  for (const tier of track.tiers) {
    if (value >= tier.threshold) earned = tier;
    else break;
  }
  return earned;
}

/** How far the value is from the next tier, 0-100. */
export function trackPct(track: BadgeTrack, value: number): number {
  const next = track.tiers.find((tier) => value < tier.threshold);
  if (!next) return 100;
  const previous = earnedTier(track, value)?.threshold ?? 0;
  const span = next.threshold - previous;
  if (span <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round(((value - previous) / span) * 100)));
}

/** Days from a timestamp until now, never negative. */
export function daysSince(value: string | null | undefined): number {
  if (!value) return 0;
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return 0;
  return Math.max(0, Math.floor((Date.now() - time) / 86_400_000));
}

/** Device-measured values: arcade time and variety live on this device. */
export function localTrackValues(): Pick<TrackValues, "gameHours" | "gameVariety"> {
  const plays = readArcadePlays();
  const games = new Set<string>();
  let ms = 0;
  for (const play of plays) {
    ms += play.ms;
    if (play.ms >= 20_000) games.add(play.game);
  }
  return { gameHours: Math.floor(ms / 3_600_000), gameVariety: games.size };
}

/** The tier list for a track, with the earned ones marked. */
export function trackTiers(track: BadgeTrack, value: number) {
  return track.tiers.map((tier) => ({ ...tier, earned: value >= tier.threshold }));
}
