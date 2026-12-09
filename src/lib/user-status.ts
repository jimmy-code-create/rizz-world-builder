import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * The status record: one per user.
 *
 * Visibility and expiry are enforced by the database (see
 * supabase/migrations/20261208010000_user_statuses.sql), so every reader here
 * only ever receives records this viewer is allowed to see. When the migration
 * has not been applied yet, reads fail soft to "no status" and the rest of the
 * app keeps working.
 */
export type StatusVisibility = "everyone" | "followers" | "close_friends" | "nobody";

export type StatusTrack = {
  title: string;
  artist: string | null;
  artworkUrl: string | null;
  /** Directly playable 30s preview of the real song, when the picker found one. */
  previewUrl?: string | null;
  /** Playing right now rather than "listening to". */
  live: boolean;
};

export type UserStatus = {
  userId: string;
  body: string;
  location: string | null;
  track: StatusTrack | null;
  /** Chosen solid bubble colour for notes (#rrggbb), or null for automatic. */
  bubbleColor: string | null;
  gifUrl: string | null;
  visibility: StatusVisibility;
  live: boolean;
  expiresAt: string | null;
  updatedAt: string;
};

export const STATUS_MAX = 80;
export const STATUS_TTL_MS = 24 * 60 * 60 * 1000;

export const STATUS_VISIBILITIES: Array<{
  id: StatusVisibility;
  label: string;
  hint: string;
}> = [
  { id: "everyone", label: "Everyone", hint: "Anyone on RIZZ can see it." },
  { id: "followers", label: "Followers", hint: "Only people who follow you." },
  { id: "close_friends", label: "Close friends", hint: "Only your close friends list." },
  { id: "nobody", label: "Nobody", hint: "Only you can see it." },
];

export function statusVisibilityLabel(value: StatusVisibility) {
  return STATUS_VISIBILITIES.find((entry) => entry.id === value)?.label ?? "Everyone";
}

const STATUS_COLUMNS =
  "user_id, body, location, track_title, track_artist, track_artwork_url, track_live, gif_url, live, visibility, expires_at, updated_at";
/** Extended list for builds whose database has the notes migration applied. */
const STATUS_COLUMNS_EXTENDED = `${STATUS_COLUMNS}, bubble_color, track_preview_url`;

function isMissingNotesColumns(error: { message?: string; code?: string } | null) {
  if (!error) return false;
  return (
    error.code === "PGRST204" ||
    /bubble_color|track_preview_url|schema cache|Could not find the .* column/i.test(
      error.message ?? "",
    )
  );
}

type StatusRow = {
  user_id: string;
  body: string | null;
  location: string | null;
  track_title: string | null;
  track_artist: string | null;
  track_artwork_url: string | null;
  track_live: boolean | null;
  bubble_color?: string | null;
  track_preview_url?: string | null;
  gif_url: string | null;
  live: boolean | null;
  visibility: string | null;
  expires_at: string | null;
  updated_at: string | null;
};

/** Solid note-bubble presets offered in the status composer. */
export const NOTE_BUBBLE_COLORS = [
  "#ff8a00",
  "#ff2e7e",
  "#7c5cff",
  "#0bb8a6",
  "#3d8bff",
  "#ff4655",
  "#d946ef",
  "#f5b301",
  "#22c55e",
  "#111111",
] as const;

export function isValidBubbleColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
}

/** Readable ink (white or near-black) for text sitting on a bubble colour. */
export function noteBubbleForeground(color: string): "#ffffff" | "#111827" {
  const hex = color.replace("#", "");
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.62 ? "#111827" : "#ffffff";
}

const bubbleColorKey = (userId: string) => `rizz:note-bubble-color:${userId}`;

/** Last chosen bubble colour, kept on-device so it still applies before the
 *  notes migration is applied (friends then keep fallback colours). */
export function loadMyBubbleColor(userId: string | null | undefined): string | null {
  if (!userId) return null;
  try {
    const stored = window.localStorage.getItem(bubbleColorKey(userId));
    return isValidBubbleColor(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function saveMyBubbleColor(userId: string, color: string | null) {
  try {
    if (color && isValidBubbleColor(color)) {
      window.localStorage.setItem(bubbleColorKey(userId), color);
    } else {
      window.localStorage.removeItem(bubbleColorKey(userId));
    }
  } catch {
    /* private mode: the server copy (when migrated) still carries it */
  }
}

function rowToStatus(row: StatusRow): UserStatus | null {
  const track = row.track_title
    ? {
        title: row.track_title,
        artist: row.track_artist || null,
        artworkUrl: row.track_artwork_url || null,
        previewUrl: row.track_preview_url || null,
        live: Boolean(row.track_live),
      }
    : null;
  const status: UserStatus = {
    userId: row.user_id,
    body: row.body ?? "",
    location: row.location || null,
    track,
    bubbleColor: isValidBubbleColor(row.bubble_color) ? row.bubble_color : null,
    gifUrl: row.gif_url || null,
    visibility: (row.visibility as StatusVisibility) || "everyone",
    live: Boolean(row.live),
    expiresAt: row.expires_at,
    updatedAt: row.updated_at ?? new Date().toISOString(),
  };
  // An empty shell is not a status; it should render nowhere.
  if (!status.body.trim() && !status.location && !track && !status.gifUrl) return null;
  if (status.expiresAt && new Date(status.expiresAt).getTime() <= Date.now()) return null;
  return status;
}

export async function fetchUserStatuses(userIds: string[]): Promise<Record<string, UserStatus>> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return {};
  try {
    let { data, error } = await (supabase as any)
      .from("user_statuses")
      .select(STATUS_COLUMNS_EXTENDED)
      .in("user_id", ids);
    if (error && isMissingNotesColumns(error)) {
      ({ data, error } = await (supabase as any)
        .from("user_statuses")
        .select(STATUS_COLUMNS)
        .in("user_id", ids));
    }
    if (error) return {};
    const map: Record<string, UserStatus> = {};
    for (const row of (data ?? []) as StatusRow[]) {
      const status = rowToStatus(row);
      if (status) map[status.userId] = status;
    }
    return map;
  } catch {
    return {};
  }
}

export function useUserStatuses(userIds: string[]) {
  const ids = useMemo(
    () => [...new Set(userIds.filter(Boolean))].sort(),
    // The array itself is usually rebuilt each render; key on its contents.
    [userIds.join("|")],
  );
  return useQuery({
    queryKey: ["user-statuses", ids.join("|")],
    queryFn: () => fetchUserStatuses(ids),
    enabled: ids.length > 0,
    staleTime: 30_000,
  });
}

export function useUserStatus(userId: string | null | undefined) {
  const query = useUserStatuses(userId ? [userId] : []);
  return userId ? (query.data?.[userId] ?? null) : null;
}

export type StatusDraft = {
  body: string;
  location: string | null;
  track: StatusTrack | null;
  bubbleColor?: string | null;
  gifUrl: string | null;
  visibility: StatusVisibility;
  live: boolean;
};

export async function saveMyStatus(userId: string, draft: StatusDraft) {
  const now = new Date();
  const expiresAt = draft.live ? null : new Date(now.getTime() + STATUS_TTL_MS).toISOString();
  const baseRow = {
    user_id: userId,
    body: draft.body.trim().slice(0, STATUS_MAX),
    location: draft.location?.trim() || null,
    track_title: draft.track?.title.trim() || null,
    track_artist: draft.track?.artist?.trim() || null,
    track_artwork_url: draft.track?.artworkUrl || null,
    track_live: Boolean(draft.track?.live),
    gif_url: draft.gifUrl || null,
    live: draft.live,
    visibility: draft.visibility,
    expires_at: expiresAt,
    updated_at: now.toISOString(),
  };
  let { error } = await (supabase as any).from("user_statuses").upsert(
    {
      ...baseRow,
      bubble_color: isValidBubbleColor(draft.bubbleColor) ? draft.bubbleColor : null,
      track_preview_url: draft.track?.previewUrl || null,
    },
    { onConflict: "user_id" },
  );
  if (error && isMissingNotesColumns(error)) {
    // Pre-migration database: save without the new columns. The bubble colour
    // survives on-device and previews resolve live by title/artist.
    ({ error } = await (supabase as any)
      .from("user_statuses")
      .upsert(baseRow, { onConflict: "user_id" }));
  }
  if (error) {
    const missing = /relation|does not exist|schema cache/i.test(error.message ?? "");
    throw new Error(
      missing
        ? "Status needs the user_statuses migration applied first."
        : error.message || "Couldn't save your status.",
    );
  }
}

export async function clearMyStatus(userId: string) {
  const { error } = await (supabase as any).from("user_statuses").delete().eq("user_id", userId);
  if (error) throw new Error(error.message || "Couldn't clear your status.");
}

/** "clears in 7h" copy for the composer. */
export function clearsInLabel(expiresAt: string | null, now = Date.now()) {
  if (!expiresAt) return "Stays live until you clear it";
  const remaining = new Date(expiresAt).getTime() - now;
  if (remaining <= 0) return "Clears now";
  const hours = Math.floor(remaining / 3_600_000);
  if (hours >= 1) return `Clears in ${hours}h`;
  const minutes = Math.max(1, Math.ceil(remaining / 60_000));
  return `Clears in ${minutes}m`;
}

/** Remaining lifetime as 0..1, for the thin now-playing bar in the pill. */
export function statusProgress(
  status: Pick<UserStatus, "expiresAt" | "updatedAt">,
  now = Date.now(),
) {
  if (!status.expiresAt) return null;
  const end = new Date(status.expiresAt).getTime();
  const start = new Date(status.updatedAt).getTime() || end - STATUS_TTL_MS;
  if (end <= start) return 0;
  return Math.max(0, Math.min(1, (end - now) / (end - start)));
}
