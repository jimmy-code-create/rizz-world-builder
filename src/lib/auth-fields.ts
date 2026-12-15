import { supabase } from "@/integrations/supabase/client";

/** The one username rule. Sign-up, claim and the live check all use it. */
export const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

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
 * Plain strength of a password. Counts distinct character types and length.
 * This is a guide for the person typing, not a security promise.
 */
export function passwordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, label: "", ok: false, hint: "" };
  let types = 0;
  if (/[a-z]/.test(password)) types += 1;
  if (/[A-Z]/.test(password)) types += 1;
  if (/\d/.test(password)) types += 1;
  if (/[^a-zA-Z\d]/.test(password)) types += 1;
  const len = password.length;
  let score = 0;
  if (len >= 8) score += 1;
  if (len >= 12) score += 1;
  if (types >= 2) score += 1;
  if (types >= 3) score += 1;
  if (score === 1) return { score: 1, label: "Weak", ok: false, hint: "Add uppercase letters, numbers or symbols." };
  if (score === 2) return { score: 2, label: "Fair", ok: false, hint: "Make it longer — 12 characters is better." };
  if (score === 3) return { score: 3, label: "Good", ok: true, hint: "Add one more kind of character to make it strong." };
  return { score: 4, label: "Strong", ok: true, hint: "Strong. Good password." };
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
  if (!USERNAME_PATTERN.test(normalized) || RESERVED_USERNAMES.has(normalized)) {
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
  if (!USERNAME_PATTERN.test(normalized) || RESERVED_USERNAMES.has(normalized)) {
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

