/**
 * The channel hub remembers two things per realm, on this device: which channel
 * the reader was last in, and which category groups they collapsed.
 *
 * Both are presentation state, not data: they never leave the phone, they are
 * allowed to be wrong (a deleted channel simply drops out), and a private-mode
 * browser that refuses localStorage just gets the default behaviour.
 */

/**
 * On: tapping a realm jumps straight back into the channel you last had open,
 * skipping the sheet. Off (the default): every realm opens on its channel list.
 * The last channel is recorded either way, so flipping this on works at once.
 */
export const REMEMBER_LAST_CHANNEL = false;

/** Category rows remember their collapsed state across sheet opens. */
export const REMEMBER_COLLAPSED_CATEGORIES = true;

const LAST_KEY = "rizz:realm-hub:last-channel";
const COLLAPSED_KEY = "rizz:realm-hub:collapsed";

type LastChannelMap = Record<string, string>;
type CollapsedMap = Record<string, string[]>;

function readJson<T extends object>(key: string): T {
  if (typeof window === "undefined") return {} as T;
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? "{}");
    return raw && typeof raw === "object" ? (raw as T) : ({} as T);
  } catch {
    return {} as T;
  }
}

function writeJson(key: string, value: object) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode: the sheet still works, it just forgets between visits.
  }
}

/**
 * The remembered channel for a realm, but only while that channel still exists:
 * a room that was deleted since the last visit must not be reopened.
 */
export function rememberedChannel(
  realmId: string | null | undefined,
  rooms: ReadonlyArray<{ id: string }>,
): string | null {
  if (!REMEMBER_LAST_CHANNEL || !realmId) return null;
  const roomId = readJson<LastChannelMap>(LAST_KEY)[realmId];
  if (!roomId) return null;
  return rooms.some((room) => room.id === roomId) ? roomId : null;
}

export function rememberChannel(realmId: string | null | undefined, roomId: string | null) {
  if (!realmId || !roomId) return;
  const map = readJson<LastChannelMap>(LAST_KEY);
  if (map[realmId] === roomId) return;
  map[realmId] = roomId;
  writeJson(LAST_KEY, map);
}

export function rememberedCollapsed(realmId: string | null | undefined): Set<string> {
  if (!REMEMBER_COLLAPSED_CATEGORIES || !realmId) return new Set();
  const stored = readJson<CollapsedMap>(COLLAPSED_KEY)[realmId];
  return new Set(Array.isArray(stored) ? stored.filter((key) => typeof key === "string") : []);
}

export function rememberCollapsed(realmId: string | null | undefined, keys: Iterable<string>) {
  if (!REMEMBER_COLLAPSED_CATEGORIES || !realmId) return;
  const map = readJson<CollapsedMap>(COLLAPSED_KEY);
  map[realmId] = [...keys];
  writeJson(COLLAPSED_KEY, map);
}
