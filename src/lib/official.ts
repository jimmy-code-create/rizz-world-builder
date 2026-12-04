import { RIZZ_OFFICIAL_ID } from "@/lib/post-quality";

/**
 * RIZZ HQ — the house account.
 *
 * The official identity is not a person and must not behave like one: no
 * replies, no calls, no knocks, no presence. It is the building talking.
 * One name and one voice are shared by the DM thread, the inbox and every
 * profile surface so the account cannot drift into looking like a user.
 */
export const OFFICIAL_HQ = {
  id: RIZZ_OFFICIAL_ID,
  name: "RIZZ HQ",
  username: "rizz",
  tagline: "The house account",
  blurb: "Broadcasts from the building. No replies, no calls, no knocks.",
  /** What the account is allowed to send, in the order the footer shows it. */
  channels: ["Updates", "Drops", "Safety", "Post reviews"] as const,
  accent: "#c9ff3d",
} as const;

export function isOfficialId(id: string | null | undefined) {
  return id === RIZZ_OFFICIAL_ID;
}

export type OfficialUpdateKind = "update" | "drop" | "safety" | "review" | "event";

export const OFFICIAL_UPDATE_KINDS: Record<
  OfficialUpdateKind,
  { label: string; note: string }
> = {
  update: { label: "UPDATE", note: "Something in the app changed" },
  drop: { label: "DROP", note: "New thing, live now" },
  safety: { label: "SAFETY", note: "Read this once" },
  review: { label: "AUTOMOD", note: "AutoMod reviewed your post" },
  event: { label: "EVENT", note: "Happening on RIZZ" },
};

export type OfficialUpdateCard = {
  type: "official_update";
  updateId?: string;
  kind: OfficialUpdateKind;
  title: string;
  body?: string;
  url?: string;
  /** AutoMod rule code carried by a post-review card. */
  rule?: string;
};

function isKind(value: unknown): value is OfficialUpdateKind {
  return typeof value === "string" && value in OFFICIAL_UPDATE_KINDS;
}

/** Reads an update card off a DM row, ignoring anything malformed. */
/** One-line inbox preview for a broadcast, so a column of cards never reads
 *  as raw DM text. */
export function officialPreviewText(card: unknown): string | null {
  const update = asOfficialUpdateCard(card);
  if (!update) return null;
  return `${OFFICIAL_UPDATE_KINDS[update.kind].label} · ${update.title}`;
}

export function asOfficialUpdateCard(card: unknown): OfficialUpdateCard | null {
  if (!card || typeof card !== "object") return null;
  const raw = card as Record<string, unknown>;
  if (raw.type !== "official_update" || !isKind(raw.kind)) return null;
  if (typeof raw.title !== "string" || !raw.title.trim()) return null;
  return {
    type: "official_update",
    updateId: typeof raw.update_id === "string" ? raw.update_id : undefined,
    kind: raw.kind,
    title: raw.title.slice(0, 140),
    body: typeof raw.body === "string" ? raw.body.slice(0, 4000) : undefined,
    url: typeof raw.url === "string" ? raw.url.slice(0, 2048) : undefined,
    rule: typeof raw.rule === "string" ? raw.rule.slice(0, 40) : undefined,
  };
}
