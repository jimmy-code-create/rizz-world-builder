import { supabase } from "@/integrations/supabase/client";

/** The one username rule. Sign-up, claim and the live check all use it. */
export const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

/**
 * Short profanity core list. It joins with the normalizer below, so it
 * catches the same root word with numbers, `_`, leet, or repeats.
 * `saala`/`sala` is not blocked: it means brother-in-law.
 */
const PROFANITY_CORES: readonly string[] = [
  "fuck", "fuk", "fck", "fcuk", "fuq", "phuck", "phuk", "motherfucker",
  "shit", "bitch", "bastard", "asshole", "dickhead", "pussy", "slut",
  "whore", "retard", "nigger", "nigga", "faggot", "fagg", "porn", "xxx",
  "nude", "naked", "sex", "sexy", "sexual", "horny", "onlyfans",
  "blowjob", "handjob", "masturb", "dildo", "vibrator", "creampie",
  "molest", "rape", "rapist", "pedophile", "pedophilia", "childporn", "csam",
  "madarchod", "behenchod", "bhenchod", "bhosdi", "bhosd", "chutiya",
  "gandu", "gand", "lund", "randi", "randwa", "harami", "kaminey", "kutia",
  "kutta", "chood", "chod", "lawda", "lauda", "loda",
  "choot", "chut",
];

/**
 * Trims a name to a plain letter core for the profanity check. It maps
 * leet (`0→o`, `1→i/l`, `3→e`, `4→a`, `5→s`, `7→t`, `@→a`, `$→s`, `!→i`),
 * drops `_ . + -` and digits, and folds repeats (`fuuuck→fuck`,
 * `shiiit→shit`). The stored username is never changed by this.
 */
function normalizeForProfanityCheck(raw: string): string {
  const mapped = raw
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/@/g, "a")
    .replace(/4/g, "a")
    .replace(/[1|]/g, "i")
    .replace(/!/g, "i")
    .replace(/3/g, "e")
    .replace(/5/g, "s")
    .replace(/\$/g, "s")
    .replace(/7/g, "t")
    .replace(/[^a-z]/g, "");
  return mapped.replace(/(.)\1+/g, "$1");
}

/**
 * Whole-core match only. `scunthorpe` and `peacock` contain `cunt`-style
 * letters but are not blocked, because the full normalized name must
 * equal a core or contain one as a word part split at `_`/`+`/`-`/` `.`.
 */
export function hasProfanity(raw: string): boolean {
  const parts = raw
    .toLowerCase()
    .split(/[._+\-\s]+/)
    .map((part) => normalizeForProfanityCheck(part))
    .filter(Boolean);
  const whole = normalizeForProfanityCheck(raw);
  const candidates = [...parts, whole];
  return candidates.some((candidate) =>
    PROFANITY_CORES.some((core) =>
      // Short cores need an exact match, so `essex` (folds to `esex`)
      // is not blocked for containing `sex`. Long cores also match
      // inside a longer name, e.g. `fuckyou` and `motherfucker99`.
      core.length <= 4 ? candidate === core : candidate.includes(core),
    ),
  );
}

/** Handles nobody can impersonate or squat on. */
export const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "root", "support", "help", "rizz", "official",
  "system", "moderator", "mod", "staff", "api", "feed", "explore", "settings",
  "notifications", "login", "signup", "claim", "tutorial", "null", "undefined",
]);

export type UsernameState = "idle" | "invalid" | "checking" | "free" | "taken";


export type PasswordStrength = {
  /** 0 = empty or very weak, 4 = strongest. */
  score: number;
  label: string;
  /** True only when the password is long enough to use. */
  ok: boolean;
  /** One short, plain-English line: what to add next. */
  hint: string;
};

/**
 * Plain strength of a password. It counts length and character types,
 * and it never calls a short password strong. This is a guide for the
 * person typing, not a security promise.
 */
export function passwordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, label: "", ok: false, hint: "" };
  let types = 0;
  if (/[a-z]/.test(password)) types += 1;
  if (/[A-Z]/.test(password)) types += 1;
  if (/\d/.test(password)) types += 1;
  if (/[^a-zA-Z\d]/.test(password)) types += 1;
  const len = password.length;
  if (len < 8) {
    return {
      score: 1,
      label: "Too short",
      ok: false,
      hint: `Add ${8 - len} more character${8 - len === 1 ? "" : "s"} — 8 is the minimum, 12+ is better.`,
    };
  }
  if (len >= 16 && types >= 3) {
    return { score: 4, label: "Strong", ok: true, hint: "Long and mixed. Good password." };
  }
  if (len >= 12 && types >= 2) {
    return { score: 3, label: "Good", ok: true, hint: "Add one more kind of character to make it strong." };
  }
  if (len >= 12) {
    return { score: 2, label: "Fair", ok: true, hint: "Long, but one kind only. Mix in capitals, numbers or a symbol." };
  }
  return {
    score: 1,
    label: "Weak",
    ok: false,
    hint: types < 2 ? "8 chars is short. Make it 12+ and mix kinds." : "8 chars is short. Make it 12+ to be safe.",
  };
}

/**
 * Looks up a username in the public profiles table. Reads only the id, so
 * this never shows anyone's email or other private data.
 *
 * On error we return "idle" (unknown), never "free" or "taken". The real
 * safety net is the unique rule on profiles.username: if two people pick
 * the same name at the same time, the second one gets a clear error.
 */
export async function checkUsernameAvailable(raw: string): Promise<{
  state: UsernameState;
  normalized: string;
}> {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return { state: "idle", normalized };
  if (!USERNAME_PATTERN.test(normalized) || RESERVED_USERNAMES.has(normalized) || hasProfanity(normalized)) {
    return { state: "invalid", normalized };
  }
  try {
    const { data, error } = await supabase.from("profiles").select("id").ilike("username", normalized).limit(1);
    if (error) throw error;
    return { state: !data || data.length === 0 ? "free" : "taken", normalized };
  } catch {
    return { state: "idle", normalized };
  }
}

/**
 * Live username check with a 400ms pause while typing. Calls onState with
 * "checking", then the result. Safe to call on every key press; stale
 * results are dropped.
 */
export function watchUsername(
  raw: string,
  onState: (state: UsernameState, normalized: string) => void,
): { cancel: () => void } {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) { onState("idle", normalized); return { cancel: () => {} }; }
  if (!USERNAME_PATTERN.test(normalized) || RESERVED_USERNAMES.has(normalized) || hasProfanity(normalized)) {
    onState("invalid", normalized);
    return { cancel: () => {} };
  }
  onState("checking", normalized);
  let cancelled = false;
  const timer = setTimeout(async () => {
    const result = await checkUsernameAvailable(normalized);
    if (!cancelled) onState(result.state, result.normalized);
  }, 400);
  return {
    cancel: () => {
      cancelled = true;
      clearTimeout(timer);
    },
  };
}

