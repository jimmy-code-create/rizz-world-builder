import { supabase } from "@/integrations/supabase/client";

/**
 * RIZZ DATE — the pure rules behind random dates.
 *
 * A date lives in two ephemeral Realtime channels:
 *  - the lobby: everyone waiting is present with their mode, intent and
 *    recent partners; two clients with the same snapshot pick the same pair;
 *  - the room: `rizz:date:room:<offerId>` carries chat, typing, spark votes and
 *    presence for one pair. Closing the room throws everything away, so there
 *    is no table to clean up and no chat history left behind.
 */

export type DateMode = "video" | "text";
export type DateIntent = "serious" | "casual" | "friends" | "practice";
export type DateGender = "female" | "male" | "other";
/** Who a person wants to meet. "notsay" and "figuring" stay neutral in scoring. */
export type DateLookingFor = "men" | "women" | "everyone" | "figuring" | "notsay";

export type DatePartner = {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  interests: string[];
  bio: string | null;
  gender?: DateGender | null;
  age?: number | null;
  /** Onboarding answers. Sensitive ones (gender, into) only travel when shown. */
  city?: string | null;
  flag?: string | null;
  into?: DateLookingFor | null;
  vibes?: string[];
};

export type DatePresence = DatePartner & {
  mode: DateMode;
  intent: DateIntent;
  /** When this person entered the queue. The earliest waiter is the host. */
  since: number;
  /** Partners from the last few dates, so the lobby does not repeat them. */
  recent: string[];
  v: 1;
};

export type DateMatch = {
  offerId: string;
  partner: DatePartner;
  me: DatePartner;
  mode: DateMode;
  intent: DateIntent;
  isHost: boolean;
};

export const DATE_LOBBY_TOPIC = "rizz:date:lobby:v1";
export const DATE_ADULT_KEY = "rizz:date:adult-ok:v1";
export const DATE_PROFILE_KEY = "rizz:date:intro-profile:v1";
export const DATE_PREFS_KEY = "rizz:date:prefs:v1";
export const DATE_REPORTS_KEY = "rizz:date:reports:v1";

/** How long a passed partner stays out of the pairing pool. */
export const DATE_RECENT_COOLDOWN_MS = 30_000;

export const DATE_MODE_OPTIONS: ReadonlyArray<{
  id: DateMode;
  label: string;
  blurb: string;
}> = [
  {
    id: "video",
    label: "Video date",
    blurb: "Camera and mic on. Chat stays built in.",
  },
  {
    id: "text",
    label: "Text date",
    blurb: "Chat only. No camera or microphone.",
  },
];

export const DATE_INTENT_OPTIONS: ReadonlyArray<{
  id: DateIntent;
  label: string;
  blurb: string;
}> = [
  { id: "serious", label: "Something real", blurb: "Open to a real connection" },
  { id: "casual", label: "Casual", blurb: "Low pressure, see where it goes" },
  { id: "friends", label: "New friends", blurb: "Company first, no romance pressure" },
  { id: "practice", label: "Just practice", blurb: "Warm up your chatting" },
];

export const DATE_WAITING_TIPS: ReadonlyArray<string> = [
  "Ask about one thing on their profile.",
  "A question beats a perfect line.",
  "Keep it kind. You can leave anytime.",
  "Share a small opinion, then ask theirs.",
  "If the chat goes quiet, tap Lil Rizz for a rescue line.",
];

export type DateCity = { name: string; country: string; flag: string };

/** Curated city list for the onboarding picker. Flags are data, not icons. */
export const DATE_CITIES: ReadonlyArray<DateCity> = [
  { name: "New York", country: "USA", flag: "🇺🇸" },
  { name: "Los Angeles", country: "USA", flag: "🇺🇸" },
  { name: "Chicago", country: "USA", flag: "🇺🇸" },
  { name: "Houston", country: "USA", flag: "🇺🇸" },
  { name: "Miami", country: "USA", flag: "🇺🇸" },
  { name: "Seattle", country: "USA", flag: "🇺🇸" },
  { name: "Austin", country: "USA", flag: "🇺🇸" },
  { name: "Denver", country: "USA", flag: "🇺🇸" },
  { name: "London", country: "UK", flag: "🇬🇧" },
  { name: "Manchester", country: "UK", flag: "🇬🇧" },
  { name: "Edinburgh", country: "UK", flag: "🇬🇧" },
  { name: "Toronto", country: "Canada", flag: "🇨🇦" },
  { name: "Vancouver", country: "Canada", flag: "🇨🇦" },
  { name: "Montreal", country: "Canada", flag: "🇨🇦" },
  { name: "Sydney", country: "Australia", flag: "🇦🇺" },
  { name: "Melbourne", country: "Australia", flag: "🇦🇺" },
  { name: "Auckland", country: "New Zealand", flag: "🇳🇿" },
  { name: "Berlin", country: "Germany", flag: "🇩🇪" },
  { name: "Munich", country: "Germany", flag: "🇩🇪" },
  { name: "Paris", country: "France", flag: "🇫🇷" },
  { name: "Madrid", country: "Spain", flag: "🇪🇸" },
  { name: "Barcelona", country: "Spain", flag: "🇪🇸" },
  { name: "Lisbon", country: "Portugal", flag: "🇵🇹" },
  { name: "Amsterdam", country: "Netherlands", flag: "🇳🇱" },
  { name: "Rome", country: "Italy", flag: "🇮🇹" },
  { name: "Stockholm", country: "Sweden", flag: "🇸🇪" },
  { name: "Oslo", country: "Norway", flag: "🇳🇴" },
  { name: "Copenhagen", country: "Denmark", flag: "🇩🇰" },
  { name: "Dublin", country: "Ireland", flag: "🇮🇪" },
  { name: "Warsaw", country: "Poland", flag: "🇵🇱" },
  { name: "Dubai", country: "UAE", flag: "🇦🇪" },
  { name: "Mumbai", country: "India", flag: "🇮🇳" },
  { name: "Delhi", country: "India", flag: "🇮🇳" },
  { name: "Bangalore", country: "India", flag: "🇮🇳" },
  { name: "Tokyo", country: "Japan", flag: "🇯🇵" },
  { name: "Seoul", country: "South Korea", flag: "🇰🇷" },
  { name: "Singapore", country: "Singapore", flag: "🇸🇬" },
  { name: "Jakarta", country: "Indonesia", flag: "🇮🇩" },
  { name: "Manila", country: "Philippines", flag: "🇵🇭" },
  { name: "Karachi", country: "Pakistan", flag: "🇵🇰" },
  { name: "Lahore", country: "Pakistan", flag: "🇵🇰" },
  { name: "Dhaka", country: "Bangladesh", flag: "🇧🇩" },
  { name: "Cairo", country: "Egypt", flag: "🇪🇬" },
  { name: "Lagos", country: "Nigeria", flag: "🇳🇬" },
  { name: "Nairobi", country: "Kenya", flag: "🇰🇪" },
  { name: "Johannesburg", country: "South Africa", flag: "🇿🇦" },
  { name: "São Paulo", country: "Brazil", flag: "🇧🇷" },
  { name: "Mexico City", country: "Mexico", flag: "🇲🇽" },
  { name: "Buenos Aires", country: "Argentina", flag: "🇦🇷" },
  { name: "Santiago", country: "Chile", flag: "🇨🇱" },
  { name: "Bogotá", country: "Colombia", flag: "🇨🇴" },
];

export const DATE_VIBE_OPTIONS: ReadonlyArray<string> = [
  "Music", "Movies", "Gaming", "Anime", "Books", "Art", "Foodie", "Coffee",
  "Gym", "Sports", "Travel", "Photography", "Memes", "Study", "Coding",
  "Fashion", "Cars", "Nature", "Night owl", "Chill", "Just chatting",
];

export const DATE_LOOKING_FOR_OPTIONS: ReadonlyArray<{
  id: DateLookingFor;
  label: string;
  blurb: string;
}> = [
  { id: "men", label: "Men", blurb: "I'm into meeting men" },
  { id: "women", label: "Women", blurb: "I'm into meeting women" },
  { id: "everyone", label: "Everyone", blurb: "Good people, whoever they are" },
  { id: "figuring", label: "Still figuring it out", blurb: "No label needed" },
  { id: "notsay", label: "Prefer not to say", blurb: "That's fine too" },
];

/** True when person's stated preference includes the other's gender. */
export function lookingForIncludes(
  lookingFor: DateLookingFor | null | undefined,
  gender: DateGender | null | undefined,
): boolean | null {
  if (!lookingFor || lookingFor === "notsay" || lookingFor === "figuring") return null;
  if (lookingFor === "everyone") return true;
  if (!gender) return null;
  if (lookingFor === "men") return gender === "male";
  if (lookingFor === "women") return gender === "female";
  return null;
}

export function isDateMode(value: unknown): value is DateMode {
  return value === "video" || value === "text";
}

export function isDateIntent(value: unknown): value is DateIntent {
  return value === "serious" || value === "casual" || value === "friends" || value === "practice";
}

export function dateModeLabel(mode: DateMode): string {
  return DATE_MODE_OPTIONS.find((option) => option.id === mode)?.label ?? "Date";
}

export function dateIntentLabel(intent: DateIntent): string {
  return DATE_INTENT_OPTIONS.find((option) => option.id === intent)?.label ?? "Open";
}

export function isDateGender(value: unknown): value is DateGender {
  return value === "female" || value === "male" || value === "other";
}

export function isDateLookingFor(value: unknown): value is DateLookingFor {
  return value === "men" || value === "women" || value === "everyone" || value === "figuring" || value === "notsay";
}

export function cleanDateCity(value: unknown): DateCity | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const name = typeof row.name === "string" ? row.name.trim().slice(0, 40) : "";
  const country = typeof row.country === "string" ? row.country.trim().slice(0, 40) : "";
  const flag = typeof row.flag === "string" ? row.flag.trim().slice(0, 8) : "";
  if (!name || !country) return null;
  return { name, country, flag };
}

export function isDateAge(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 18 &&
    value <= 120
  );
}

/** Keeps only the public parts of a presence row, so a bad payload can't leak in. */
export function normalizeDatePresence(raw: unknown): DatePresence | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.id !== "string" || !row.id) return null;
  if (!isDateMode(row.mode) || !isDateIntent(row.intent)) return null;
  if (typeof row.since !== "number" || !Number.isFinite(row.since)) return null;
  const name =
    typeof row.name === "string" && row.name.trim()
      ? row.name.trim().slice(0, 40)
      : "Someone";
  const username =
    typeof row.username === "string" && row.username.trim()
      ? row.username.trim().slice(0, 40)
      : null;
  const avatarUrl = typeof row.avatarUrl === "string" ? row.avatarUrl : null;
  const bio = typeof row.bio === "string" ? row.bio.slice(0, 240) : null;
  const interests = Array.isArray(row.interests)
    ? row.interests
        .filter((item): item is string => typeof item === "string" && !!item.trim())
        .map((item) => item.trim().slice(0, 32))
        .slice(0, 10)
    : [];
  const recent = Array.isArray(row.recent)
    ? row.recent.filter((item): item is string => typeof item === "string").slice(0, 12)
    : [];
  const gender = isDateGender(row.gender) ? row.gender : null;
  const age = isDateAge(row.age) ? row.age : null;
  const city = typeof row.city === "string" ? row.city.trim().slice(0, 40) || null : null;
  const flag = typeof row.flag === "string" && row.flag.trim() ? row.flag.trim().slice(0, 8) : null;
  const into = isDateLookingFor(row.into) ? row.into : null;
  const vibes = Array.isArray(row.vibes)
    ? row.vibes
        .filter((item): item is string => typeof item === "string" && !!item.trim())
        .map((item) => item.trim().slice(0, 32))
        .slice(0, 8)
    : [];
  return {
    id: row.id,
    name,
    username,
    avatarUrl,
    interests,
    bio,
    gender,
    age,
    city,
    flag,
    into,
    vibes,
    mode: row.mode,
    intent: row.intent,
    since: row.since,
    recent,
    v: 1,
  };
}

export function toDatePartner(presence: DatePartner): DatePartner {
  return {
    id: presence.id,
    name: presence.name,
    username: presence.username,
    avatarUrl: presence.avatarUrl,
    interests: presence.interests ?? [],
    bio: presence.bio ?? null,
    gender: presence.gender ?? null,
    age: presence.age ?? null,
    city: presence.city ?? null,
    flag: presence.flag ?? null,
    into: presence.into ?? null,
    vibes: presence.vibes ?? [],
  };
}

export function sharedInterests(a: DatePartner, b: DatePartner): string[] {
  const mine = new Set((a.interests ?? []).map((item) => item.trim().toLowerCase()));
  const seen = new Set<string>();
  const result: string[] = [];
  for (const interest of b.interests ?? []) {
    const key = interest.trim().toLowerCase();
    if (!key || seen.has(key) || !mine.has(key)) continue;
    seen.add(key);
    result.push(interest.trim());
  }
  return result;
}

export type DatePairOptions = {
  blocked?: ReadonlySet<string>;
  now?: number;
};

/**
 * Picks the first valid pair from the people currently waiting.
 *
 * Every client receives the same presence rows, so sorting and scoring the
 * same way makes the earliest waiter (pair[0]) the host for both sides. That
 * removes the "both people invite different partners" deadlock without a
 * matchmaking server. A handshake on the offer still protects against a
 * slightly stale snapshot.
 */
export function pickDatePair(
  candidates: DatePresence[],
  options: DatePairOptions = {},
): [DatePresence, DatePresence] | null {
  const now = options.now ?? Date.now();
  const blocked = options.blocked ?? new Set<string>();
  const unique = new Map<string, DatePresence>();
  for (const candidate of candidates) {
    if (!unique.has(candidate.id)) unique.set(candidate.id, candidate);
  }
  const sorted = [...unique.values()].sort(
    (a, b) => a.since - b.since || a.id.localeCompare(b.id),
  );

  type ScoredPair = {
    pair: [DatePresence, DatePresence];
    score: number;
    relaxed: boolean;
  };
  const pairs: ScoredPair[] = [];

  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const a = sorted[i];
      const b = sorted[j];
      if (a.id === b.id || a.mode !== b.mode) continue;
      if (blocked.has(a.id) || blocked.has(b.id)) continue;

      const recentConflict = a.recent.includes(b.id) || b.recent.includes(a.id);
      // With only two people waiting, waiting forever is worse than a repeat.
      // Both must have waited out the cooldown before a repeat is allowed.
      const waited =
        now - Math.max(a.since, b.since) >= DATE_RECENT_COOLDOWN_MS;
      if (recentConflict && !waited) continue;

      let score = 0;
      if (a.intent === b.intent) score += 60;
      // People who answered the intro questions match better with a little
      // variety: two different genders get a small boost, others stay neutral.
      if (a.gender && b.gender && a.gender !== b.gender) score += 25;
      score += sharedInterests(a, b).length * 12;
      // Vibe tags picked in onboarding count like interests.
      const vibeOverlap = (a.vibes ?? []).filter((tag) =>
        (b.vibes ?? []).some((other) => other.toLowerCase() === tag.toLowerCase()),
      ).length;
      score += vibeOverlap * 10;
      if (a.city && b.city && a.city.toLowerCase() === b.city.toLowerCase()) score += 20;
      // Respect stated preferences: mutual fits get a real boost, clashes lose.
      const aFitsB = lookingForIncludes(a.into, b.gender);
      const bFitsA = lookingForIncludes(b.into, a.gender);
      if (aFitsB === true && bFitsA === true) score += 45;
      else if (aFitsB === false || bFitsA === false) score -= 40;
      pairs.push({ pair: [a, b], score, relaxed: recentConflict });
    }
  }

  pairs.sort(
    (x, y) =>
      Number(x.relaxed) - Number(y.relaxed) ||
      y.score - x.score ||
      x.pair[0].since - y.pair[0].since ||
      x.pair[1].since - y.pair[1].since ||
      x.pair[0].id.localeCompare(y.pair[0].id) ||
      x.pair[1].id.localeCompare(y.pair[1].id),
  );
  return pairs[0]?.pair ?? null;
}

/** Both directions count: blocking someone hides them for you and for them. */
export async function fetchBlockedUserIds(userId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("blocks")
    .select("blocker_id, blocked_id")
    .or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);
  if (error) throw error;
  const ids = new Set<string>();
  for (const row of data ?? []) {
    ids.add(row.blocker_id === userId ? row.blocked_id : row.blocker_id);
  }
  return ids;
}

export type DatePrefs = {
  mode: DateMode;
  intent: DateIntent;
};

const DEFAULT_DATE_PREFS: DatePrefs = { mode: "video", intent: "casual" };

export function loadDatePrefs(): DatePrefs {
  if (typeof window === "undefined") return { ...DEFAULT_DATE_PREFS };
  try {
    const parsed = JSON.parse(window.localStorage.getItem(DATE_PREFS_KEY) || "{}") as Record<
      string,
      unknown
    >;
    return {
      mode: isDateMode(parsed.mode) ? parsed.mode : DEFAULT_DATE_PREFS.mode,
      intent: isDateIntent(parsed.intent) ? parsed.intent : DEFAULT_DATE_PREFS.intent,
    };
  } catch {
    return { ...DEFAULT_DATE_PREFS };
  }
}

export function saveDatePrefs(prefs: DatePrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DATE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* storage can be blocked — defaults still work */
  }
}

export function isAdultConfirmed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(DATE_ADULT_KEY) === "1";
  } catch {
    return false;
  }
}

export function confirmAdult(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DATE_ADULT_KEY, "1");
  } catch {
    /* storage can be blocked — the check still applies for this visit */
  }
}

export type DateIntroProfile = {
  gender: DateGender | null;
  genderSelf: string | null;
  age: number | null;
  adultOk: boolean;
  city: string | null;
  country: string | null;
  flag: string | null;
  into: DateLookingFor | null;
  vibes: string[];
  bio: string | null;
  /** Who can see the sensitive answers. Hidden from other people by default. */
  showGender: boolean;
  showInto: boolean;
  completed: boolean;
};

const EMPTY_INTRO_PROFILE: DateIntroProfile = {
  gender: null,
  genderSelf: null,
  age: null,
  adultOk: false,
  city: null,
  country: null,
  flag: null,
  into: null,
  vibes: [],
  bio: null,
  showGender: false,
  showInto: false,
  completed: false,
};

/**
 * The answers from the Date onboarding. Saved on this device only.
 * A returning adult with a finished profile skips the questions.
 * An under-18 age never counts as adult.
 */
export function loadDateIntroProfile(): DateIntroProfile {
  if (typeof window === "undefined") return { ...EMPTY_INTRO_PROFILE };
  try {
    const parsed = JSON.parse(window.localStorage.getItem(DATE_PROFILE_KEY) || "{}") as Record<
      string,
      unknown
    >;
    const gender = isDateGender(parsed.gender) ? parsed.gender : null;
    const age = isDateAge(parsed.age) ? parsed.age : null;
    const cityData = cleanDateCity(
      parsed.city ? { name: parsed.city, country: parsed.country, flag: parsed.flag } : null,
    );
    const vibes = Array.isArray(parsed.vibes)
      ? parsed.vibes
          .filter((item): item is string => typeof item === "string" && !!item.trim())
          .map((item) => item.trim().slice(0, 32))
          .slice(0, 8)
      : [];
    return {
      gender,
      genderSelf:
        typeof parsed.genderSelf === "string" && parsed.genderSelf.trim()
          ? parsed.genderSelf.trim().slice(0, 40)
          : null,
      age,
      adultOk: parsed.adultOk === true && age !== null,
      city: cityData?.name ?? null,
      country: cityData?.country ?? null,
      flag: cityData?.flag || null,
      into: isDateLookingFor(parsed.into) ? parsed.into : null,
      vibes,
      bio: typeof parsed.bio === "string" && parsed.bio.trim() ? parsed.bio.trim().slice(0, 160) : null,
      showGender: parsed.showGender === true,
      showInto: parsed.showInto === true,
      completed: parsed.completed === true,
    };
  } catch {
    return { ...EMPTY_INTRO_PROFILE };
  }
}

export function saveDateIntroProfile(patch: Partial<DateIntroProfile>): void {
  if (typeof window === "undefined") return;
  try {
    const next: DateIntroProfile = { ...loadDateIntroProfile(), ...patch };
    if (!isDateAge(next.age)) next.adultOk = false;
    window.localStorage.setItem(DATE_PROFILE_KEY, JSON.stringify(next));
  } catch {
    /* storage can be blocked — the questions simply show again next visit */
  }
}

/** The part of the onboarding profile that is safe to share in the lobby. */
export function publicDateProfile(profile: DateIntroProfile): {
  gender: DateGender | null;
  age: number | null;
  city: string | null;
  flag: string | null;
  into: DateLookingFor | null;
  vibes: string[];
} {
  return {
    gender: profile.showGender ? profile.gender : null,
    age: profile.age,
    city: profile.city,
    flag: profile.flag,
    into: profile.showInto ? profile.into : null,
    vibes: profile.vibes,
  };
}

export function formatDateElapsed(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Reports are kept on this device because RIZZ has no user-report table yet.
 * Blocking is the real safety action and it is stored in Supabase. Keeping the
 * local record lets the safety sheet say truthfully what happened.
 */
export type LocalDateReport = {
  at: number;
  partnerId: string;
  partnerName: string;
  offerId: string;
  mode: DateMode;
  reason: string;
};

export function saveLocalDateReport(report: Omit<LocalDateReport, "at">): void {
  if (typeof window === "undefined") return;
  try {
    const previous = JSON.parse(window.localStorage.getItem(DATE_REPORTS_KEY) || "[]") as unknown;
    const rows = Array.isArray(previous) ? previous : [];
    const next = [...rows, { ...report, at: Date.now() }].slice(-50);
    window.localStorage.setItem(DATE_REPORTS_KEY, JSON.stringify(next));
  } catch {
    /* best effort — the block still stands in Supabase */
  }
}

/* -------------------------------------------------------------------------- */
/*  Lil Rizz line packs                                                        */
/* -------------------------------------------------------------------------- */

export type RizzTone = "Playful" | "Warm" | "Bold";
export type RizzLine = { tone: RizzTone; text: string };

type LinePack = {
  id: string;
  playful: string;
  warm: string;
  bold: string;
};

const BASE_PACKS: LinePack[] = [
  {
    id: "base-1",
    playful: "Okay, first-date test: what's your most controversial food opinion?",
    warm: "Hey {name}, I'm glad we matched. What's been the best part of your day?",
    bold: "I'll be honest — your vibe caught my attention. What are you hoping to find on here?",
  },
  {
    id: "base-2",
    playful: "Quick one: what's a tiny thing that instantly makes your day better?",
    warm: "Hi {name}! Tell me something you're excited about this week.",
    bold: "Let's skip the small talk: what's one thing you'd never compromise on?",
  },
  {
    id: "base-3",
    playful:
      "Important research question: are you the planner or the 'let's see where the night goes' type?",
    warm: "Hey {name}, your profile made me smile. What's your idea of a perfect slow evening?",
    bold: "You look like trouble in the best way. What's your best random story?",
  },
];

const INTEREST_PACKS: Record<string, LinePack> = {
  music: {
    id: "music",
    playful: "If your life had a background song tonight, what's playing?",
    warm: "I love meeting people who are into music. What song has been on repeat for you?",
    bold: "Give me one song, and I'll tell you if I'd survive a road trip with you.",
  },
  gaming: {
    id: "gaming",
    playful:
      "Important question: are you a 'finish every side quest' gamer or a 'chaos in the lobby' gamer?",
    warm: "What's a game you could happily talk about for an hour?",
    bold: "Let's settle this early: co-op partner or rival?",
  },
  memes: {
    id: "memes",
    playful: "On a scale of 1 to 'sent 14 reels in a row', how dangerous are you in the DMs?",
    warm: "I have a feeling you have a great meme folder. What's one that always gets you?",
    bold: "Send me your best meme and I'll decide if you're friend or crush material.",
  },
  study: {
    id: "study",
    playful: "Be honest: did you actually highlight your notes or just make them look pretty?",
    warm: "What's something you're learning right now, inside or outside school?",
    bold: "Smart looks good on you. What's a topic you could teach me in two minutes?",
  },
  art: {
    id: "art",
    playful:
      "If we made something together tonight, are we painting, baking, or building something weird?",
    warm: "What's a piece of art or something you made that you're proud of?",
    bold: "You have creative energy. What's something you'd love to create just for yourself?",
  },
  chill: {
    id: "chill",
    playful:
      "Ideal night in: blanket burrito, late-night snack run, or staring at the ceiling talking?",
    warm: "You seem easy to talk to. What's your perfect way to unwind?",
    bold: "Low-key plans are underrated. What's your ideal cozy night with someone?",
  },
  sports: {
    id: "sports",
    playful: "Okay, serious question: are we cheering for the same team or is this a rivalry?",
    warm: "What's a sport or activity that always puts you in a good mood?",
    bold:
      "Competitive streak check: are you a graceful winner or a rematch-until-I-win type?",
  },
  ideas: {
    id: "ideas",
    playful: "Give me your most random 'what if' idea. I'll rate it out of ten.",
    warm: "What's an idea you've had lately that you can't stop thinking about?",
    bold: "I like the way you think. What's something you'd build if nothing could fail?",
  },
  movies: {
    id: "movies",
    playful: "Quick: pick our movie night — horror, rom-com, or something so bad it's funny?",
    warm: "What's a movie or show that stayed with you after it ended?",
    bold: "Let's test our taste: name one movie you'd defend with your whole life.",
  },
  "just chatting": {
    id: "just chatting",
    playful: "No agenda tonight — what's the most random thing you've thought about this week?",
    warm: "Hi {name}, I'm glad we got matched. How's your day actually going?",
    bold: "I'm skipping the small talk. What's something you wish more people asked you?",
  },
};

const INTENT_PACKS: Record<DateIntent, LinePack> = {
  serious: {
    id: "serious",
    playful: "Let's make this easy: what's something small that made you smile today?",
    warm: "I'm here for something real. What does a good relationship look like to you?",
    bold: "I'll be direct: what's one thing you want someone to understand about you?",
  },
  casual: {
    id: "casual",
    playful: "No big agenda tonight. What's your idea of a perfect random Tuesday?",
    warm: "Hey {name}, how's your week treating you so far?",
    bold: "Let's keep it fun and honest — what's your love language in one sentence?",
  },
  friends: {
    id: "friends",
    playful: "New-friend interview time: what's a hobby you think I should try?",
    warm: "Always nice to meet new people. What's been the highlight of your week?",
    bold: "Let's be friends first: what's something you're weirdly passionate about?",
  },
  practice: {
    id: "practice",
    playful: "Okay, practice round: ask me something easy and I'll ask you one back.",
    warm: "No pressure here — what's a topic you could talk about for hours?",
    bold: "Let's make this fun: what's one question you wish people asked you more?",
  },
};

function firstName(name: string): string {
  const cleaned = name.replace(/[{}<>]/g, "").trim().split(/\s+/)[0] ?? "";
  return cleaned ? cleaned.slice(0, 24) : "there";
}

function fillName(text: string, partnerName: string): string {
  return text.replace(/\{name\}/g, firstName(partnerName));
}

/**
 * Returns three fresh lines for the current partner. Refreshing bumps
 * `variant`, which rotates through the shared-interest pack, intent pack and
 * general packs. No network call and no stored conversation is needed.
 */
export function buildRizzLines(
  partner: DatePartner,
  me: DatePartner,
  intent: DateIntent,
  variant = 0,
): RizzLine[] {
  const packs: LinePack[] = [];
  const seen = new Set<string>();
  const add = (pack: LinePack | undefined) => {
    if (!pack || seen.has(pack.id)) return;
    seen.add(pack.id);
    packs.push(pack);
  };

  const shared = sharedInterests(me, partner).map((item) => item.toLowerCase());
  for (const interest of shared) add(INTEREST_PACKS[interest]);
  for (const interest of partner.interests ?? []) {
    add(INTEREST_PACKS[interest.trim().toLowerCase()]);
  }
  add(INTENT_PACKS[intent]);
  for (const pack of BASE_PACKS) add(pack);
  if (!packs.length) packs.push(...BASE_PACKS);

  const index = ((variant % packs.length) + packs.length) % packs.length;
  const pack = packs[index];
  return [
    { tone: "Playful", text: fillName(pack.playful, partner.name) },
    { tone: "Warm", text: fillName(pack.warm, partner.name) },
    { tone: "Bold", text: fillName(pack.bold, partner.name) },
  ];
}

export const DATE_RIZZ_FALLBACK_LINES: RizzLine[] = [
  { tone: "Warm", text: "Hey! Random question to get us started: what's been the best part of your week?" },
];
