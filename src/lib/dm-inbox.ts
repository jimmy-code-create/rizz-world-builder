import { useCallback, useEffect, useState } from "react";

/**
 * DM-only organisation lives here.
 *
 * Folders, a chat's nickname, its header colour and its vanishing timer are
 * preferences, not messages: they are kept per signed-in user and per chat in
 * localStorage so no migration is needed and a Realm, a group or the Knock
 * consent flow can never read them by accident.
 */
export type DmFolder = {
  id: string;
  name: string;
  chatIds: string[];
  collapsed: boolean;
};

export type DmBubbleStyle = "rounded" | "square" | "discord" | "tiktok";

export const DM_BUBBLE_STYLES: Array<{ id: DmBubbleStyle; label: string }> = [
  { id: "rounded", label: "Rounded" },
  { id: "square", label: "Square" },
  { id: "discord", label: "Discord" },
  { id: "tiktok", label: "TikTok" },
];

export type DmChatPrefs = {
  nickname: string;
  themeId: string | null;
  /** Bubble chrome for this chat: Instagram bubbles, square, or flat Discord rows. */
  bubbleStyle: DmBubbleStyle;
  /** Seconds a new message stays visible; null means vanishing is off. */
  vanishSeconds: number | null;
  pinned: string[];
  saved: string[];
};

export const DM_THEMES = [
  { id: "peach", label: "Peach", color: "#ff8a6b" },
  { id: "lilac", label: "Lilac", color: "#a78bfa" },
  { id: "mint", label: "Mint", color: "#5eead4" },
  { id: "sky", label: "Sky", color: "#60a5fa" },
  { id: "rose", label: "Rose", color: "#fb7185" },
  { id: "butter", label: "Butter", color: "#facc15" },
] as const;

export const DM_VANISH_PRESETS = [
  { label: "Off", seconds: null },
  { label: "1 hour", seconds: 60 * 60 },
  { label: "24 hours", seconds: 24 * 60 * 60 },
  { label: "7 days", seconds: 7 * 24 * 60 * 60 },
] as const;

export function dmTheme(themeId: string | null | undefined) {
  return DM_THEMES.find((theme) => theme.id === themeId) ?? null;
}

export function vanishLabel(seconds: number | null | undefined) {
  if (!seconds) return null;
  const preset = DM_VANISH_PRESETS.find((item) => item.seconds === seconds);
  if (preset) return preset.label;
  if (seconds % 86_400 === 0) return `${seconds / 86_400}d`;
  if (seconds % 3_600 === 0) return `${seconds / 3_600}h`;
  return `${Math.round(seconds / 60)}m`;
}

const EMPTY_PREFS: DmChatPrefs = {
  nickname: "",
  themeId: null,
  bubbleStyle: "rounded",
  vanishSeconds: null,
  pinned: [],
  saved: [],
};

const foldersKey = (userId: string) => `rizz:dm-folders:${userId}`;
const chatKey = (userId: string, peerId: string) => `rizz:dm-chat:${userId}:${peerId}`;

function readJson<T>(key: string | null, fallback: T): T {
  if (!key || typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string | null, value: unknown) {
  if (!key || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be off (private mode). The session still works, it just
    // forgets the arrangement on reload.
  }
}

function cleanPrefs(value: Partial<DmChatPrefs> | null | undefined): DmChatPrefs {
  return {
    nickname: typeof value?.nickname === "string" ? value.nickname.slice(0, 32) : "",
    themeId: typeof value?.themeId === "string" ? value.themeId : null,
    bubbleStyle:
      value?.bubbleStyle === "square" ||
      value?.bubbleStyle === "discord" ||
      value?.bubbleStyle === "tiktok"
        ? value.bubbleStyle
        : "rounded",
    vanishSeconds:
      typeof value?.vanishSeconds === "number" && value.vanishSeconds > 0
        ? value.vanishSeconds
        : null,
    pinned: Array.isArray(value?.pinned) ? value.pinned.filter((id) => typeof id === "string") : [],
    saved: Array.isArray(value?.saved) ? value.saved.filter((id) => typeof id === "string") : [],
  };
}

export type DmInboxPrefs = {
  pinned: string[];
  muted: string[];
};

const EMPTY_INBOX_PREFS: DmInboxPrefs = { pinned: [], muted: [] };
const inboxKey = (userId: string) => `rizz:dm-inbox:${userId}`;

function cleanInboxPrefs(value: Partial<DmInboxPrefs> | null | undefined): DmInboxPrefs {
  return {
    pinned: Array.isArray(value?.pinned)
      ? Array.from(new Set(value.pinned.filter((id) => typeof id === "string")))
      : [],
    muted: Array.isArray(value?.muted)
      ? Array.from(new Set(value.muted.filter((id) => typeof id === "string")))
      : [],
  };
}

/**
 * Inbox-wide arrangements (pin and mute) live with the person, not the chat.
 * They are presentation state only, so they stay in localStorage: no migration
 * and no new endpoint, exactly like folders and chat themes.
 */
export function useDmInboxPrefs(userId: string | null | undefined) {
  const key = userId ? inboxKey(userId) : null;
  const [prefs, setPrefs] = useState<DmInboxPrefs>(() =>
    cleanInboxPrefs(readJson<Partial<DmInboxPrefs>>(key, EMPTY_INBOX_PREFS)),
  );

  useEffect(() => {
    setPrefs(cleanInboxPrefs(readJson<Partial<DmInboxPrefs>>(key, EMPTY_INBOX_PREFS)));
  }, [key]);

  const togglePinned = useCallback(
    (chatId: string) => {
      setPrefs((current) => {
        const pinned = current.pinned.includes(chatId)
          ? current.pinned.filter((id) => id !== chatId)
          : [...current.pinned, chatId];
        const next = cleanInboxPrefs({ ...current, pinned });
        writeJson(key, next);
        return next;
      });
    },
    [key],
  );

  const toggleMuted = useCallback(
    (chatId: string) => {
      setPrefs((current) => {
        const muted = current.muted.includes(chatId)
          ? current.muted.filter((id) => id !== chatId)
          : [...current.muted, chatId];
        const next = cleanInboxPrefs({ ...current, muted });
        writeJson(key, next);
        return next;
      });
    },
    [key],
  );

  return {
    pinned: prefs.pinned,
    muted: prefs.muted,
    isPinned: (chatId: string) => prefs.pinned.includes(chatId),
    isMuted: (chatId: string) => prefs.muted.includes(chatId),
    togglePinned,
    toggleMuted,
  };
}

export function useDmChatPrefs(
  userId: string | null | undefined,
  peerId: string | null | undefined,
) {
  const key = userId && peerId ? chatKey(userId, peerId) : null;
  const [prefs, setPrefs] = useState<DmChatPrefs>(() =>
    cleanPrefs(readJson<Partial<DmChatPrefs>>(key, EMPTY_PREFS)),
  );

  useEffect(() => {
    setPrefs(cleanPrefs(readJson<Partial<DmChatPrefs>>(key, EMPTY_PREFS)));
  }, [key]);

  const update = useCallback(
    (patch: Partial<DmChatPrefs>) => {
      setPrefs((current) => {
        const next = cleanPrefs({ ...current, ...patch });
        writeJson(key, next);
        return next;
      });
    },
    [key],
  );

  return { prefs, update };
}

export function loadDmChatPrefs(userId: string, peerId: string): DmChatPrefs {
  return cleanPrefs(readJson<Partial<DmChatPrefs>>(chatKey(userId, peerId), EMPTY_PREFS));
}

function cleanFolders(value: unknown): DmFolder[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is DmFolder => !!item && typeof item === "object")
    .map((item) => ({
      id: String(item.id ?? crypto.randomUUID()),
      name: String(item.name ?? "Folder").slice(0, 32),
      chatIds: Array.isArray(item.chatIds)
        ? Array.from(new Set(item.chatIds.filter((id) => typeof id === "string")))
        : [],
      collapsed: Boolean(item.collapsed),
    }));
}

export function useDmFolders(userId: string | null | undefined) {
  const key = userId ? foldersKey(userId) : null;
  const [folders, setFolders] = useState<DmFolder[]>(() => cleanFolders(readJson(key, [])));

  useEffect(() => {
    setFolders(cleanFolders(readJson(key, [])));
  }, [key]);

  const commit = useCallback(
    (next: DmFolder[]) => {
      setFolders(next);
      writeJson(key, next);
    },
    [key],
  );

  const create = useCallback(
    (name: string, firstChatId?: string | null) => {
      const trimmed = name.trim().slice(0, 32);
      if (!trimmed) return null;
      const folder: DmFolder = {
        id: crypto.randomUUID(),
        name: trimmed,
        chatIds: firstChatId ? [firstChatId] : [],
        collapsed: false,
      };
      commit([...folders, folder]);
      return folder.id;
    },
    [commit, folders],
  );

  const rename = useCallback(
    (id: string, name: string) => {
      const trimmed = name.trim().slice(0, 32);
      if (!trimmed) return;
      commit(folders.map((folder) => (folder.id === id ? { ...folder, name: trimmed } : folder)));
    },
    [commit, folders],
  );

  const remove = useCallback(
    (id: string) => commit(folders.filter((folder) => folder.id !== id)),
    [commit, folders],
  );

  const toggle = useCallback(
    (id: string) =>
      commit(
        folders.map((folder) =>
          folder.id === id ? { ...folder, collapsed: !folder.collapsed } : folder,
        ),
      ),
    [commit, folders],
  );

  /** A chat lives in at most one folder, so this moves it rather than copies it. */
  const assign = useCallback(
    (chatId: string, folderId: string | null) =>
      commit(
        folders.map((folder) => {
          const without = folder.chatIds.filter((id) => id !== chatId);
          if (folder.id !== folderId || !folderId) return { ...folder, chatIds: without };
          return { ...folder, chatIds: [...without, chatId] };
        }),
      ),
    [commit, folders],
  );

  const reorder = useCallback(
    (from: number, to: number) => {
      if (from === to || from < 0 || to < 0 || from >= folders.length || to >= folders.length)
        return;
      const next = [...folders];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      commit(next);
    },
    [commit, folders],
  );

  return { folders, create, rename, remove, toggle, assign, reorder };
}

/**
 * A two-note chime for a group mention. It is deliberately quiet, short, and
 * guarded: autoplay policies can suspend the audio context, and a browser with
 * no Web Audio must not break message delivery.
 */
let audioContext: AudioContext | null = null;

export function playMentionPing() {
  if (typeof window === "undefined") return;
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audioContext ??= new Ctor();
    if (audioContext.state === "suspended") void audioContext.resume();
    const now = audioContext.currentTime;
    const gain = audioContext.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    gain.connect(audioContext.destination);
    const first = audioContext.createOscillator();
    first.type = "sine";
    first.frequency.setValueAtTime(880, now);
    first.connect(gain);
    first.start(now);
    first.stop(now + 0.12);
    const second = audioContext.createOscillator();
    second.type = "sine";
    second.frequency.setValueAtTime(1320, now + 0.09);
    second.connect(gain);
    second.start(now + 0.09);
    second.stop(now + 0.32);
  } catch {
    // Sound is a nicety; never let it block the message.
  }
}
