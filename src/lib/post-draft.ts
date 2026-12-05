import { parsePostMusic, type PostMusic } from "@/lib/post-music";

/**
 * The composer's draft, v2.
 *
 * v1 kept a single caption string. A draft now survives a thread, a poll and
 * an attached song too — everything except the chosen photo files, which a
 * browser cannot keep across a reload. Old string drafts are lifted into the
 * new shape so nothing written before this change is lost.
 */
export const POST_DRAFT_KEY = "rizz:post-draft";
export const POST_DRAFT_EVENT = "rizz:post-draft-changed";

export type PostDraftPoll = {
  question: string;
  options: string[];
  hours: number;
};

export type PostDraftPart = {
  caption: string;
  poll: PostDraftPoll | null;
  music: PostMusic | null;
};

export type PostDraft = {
  version: 2;
  parts: PostDraftPart[];
  visibility: "public" | "close_friends";
  quoteId: string | null;
  updatedAt: number;
};

const MAX_PARTS = 10;
const MAX_OPTIONS = 4;

function cleanString(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function cleanPoll(value: unknown): PostDraftPoll | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const options = Array.isArray(raw.options)
    ? raw.options
        .map((option) => cleanString(option, 80))
        .filter(Boolean)
        .slice(0, MAX_OPTIONS)
    : [];
  const hours = Number(raw.hours);
  return {
    question: cleanString(raw.question, 200),
    options: options.length ? options : ["", ""],
    hours: [6, 24, 72, 168].includes(hours) ? hours : 24,
  };
}

function cleanPart(value: unknown): PostDraftPart {
  if (!value || typeof value !== "object") {
    return { caption: "", poll: null, music: null };
  }
  const raw = value as Record<string, unknown>;
  return {
    caption: cleanString(raw.caption, 2000),
    poll: cleanPoll(raw.poll),
    music: parsePostMusic(raw.music),
  };
}

/** Reads the stored draft, tolerating the old caption-string format. */
export function loadPostDraft(): PostDraft | null {
  if (typeof window === "undefined") return null;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(POST_DRAFT_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  // v1: the key held the caption itself.
  let parsed: unknown = raw;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = raw;
  }
  if (typeof parsed === "string") {
    const caption = parsed.slice(0, 2000);
    if (!caption.trim()) return null;
    return {
      version: 2,
      parts: [{ caption, poll: null, music: null }],
      visibility: "public",
      quoteId: null,
      updatedAt: Date.now(),
    };
  }
  if (!parsed || typeof parsed !== "object") return null;

  const draft = parsed as Record<string, unknown>;
  if (draft.version !== 2) return null;
  const parts = Array.isArray(draft.parts) ? draft.parts.slice(0, MAX_PARTS).map(cleanPart) : [];
  if (!parts.length) return null;

  return {
    version: 2,
    parts,
    visibility: draft.visibility === "close_friends" ? "close_friends" : "public",
    quoteId: typeof draft.quoteId === "string" ? draft.quoteId : null,
    updatedAt: typeof draft.updatedAt === "number" ? draft.updatedAt : Date.now(),
  };
}

export function draftHasContent(draft: PostDraft | null): boolean {
  if (!draft) return false;
  if (draft.quoteId) return true;
  return draft.parts.some(
    (part) =>
      part.caption.trim().length > 0 ||
      !!part.music ||
      (!!part.poll &&
        (part.poll.question.trim().length > 0 ||
          part.poll.options.some((option) => option.trim().length > 0))),
  );
}

export function savePostDraft(draft: Omit<PostDraft, "version" | "updatedAt">): void {
  if (typeof window === "undefined") return;
  const next: PostDraft = { ...draft, version: 2, updatedAt: Date.now() };
  try {
    if (!draftHasContent(next)) localStorage.removeItem(POST_DRAFT_KEY);
    else localStorage.setItem(POST_DRAFT_KEY, JSON.stringify(next));
  } catch {
    // Private mode / storage full: posting still works, it just will not reload.
  }
  window.dispatchEvent(new CustomEvent(POST_DRAFT_EVENT));
}

export function clearPostDraft(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(POST_DRAFT_KEY);
  } catch {
    // Nothing to clean up when storage is unavailable.
  }
  window.dispatchEvent(new CustomEvent(POST_DRAFT_EVENT));
}

/** The one-line preview the feed's composer doorway shows for a saved draft. */
export function draftSnippet(draft: PostDraft | null): string | null {
  if (!draftHasContent(draft) || !draft) return null;
  const first = draft.parts.find((part) => part.caption.trim())?.caption.trim();
  if (first) return first.replace(/\s+/g, " ").slice(0, 120);
  const poll = draft.parts.find((part) => part.poll)?.poll;
  if (poll?.question.trim()) return poll.question.trim().slice(0, 120);
  if (draft.parts.some((part) => part.music)) return "Draft with a song attached";
  if (draft.parts.some((part) => part.poll)) return "Draft with a poll";
  if (draft.quoteId) return "Draft quoting a post";
  return null;
}
