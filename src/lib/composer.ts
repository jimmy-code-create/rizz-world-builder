/** Which tool the composer should open with. */
export type ComposerIntent = "photo" | "music" | "poll" | "thread" | null;

/**
 * Where a tap on the feed's composer row started, in viewport pixels.
 *
 * The composer reads these once when it opens and flies its avatar and identity
 * block from the row into the header, so the feed row appears to become the
 * composer instead of being replaced by it.
 */
export type ComposerOrigin = {
  avatar: { left: number; top: number; width: number; height: number };
  text: { left: number; top: number; width: number; height: number };
};

export type ComposerOpenDetail = {
  intent: ComposerIntent;
  quoteId: string | null;
  origin: ComposerOrigin | null;
};

/**
 * Opens the one post composer from anywhere in the app.
 *
 * The event is handled in AppShell, so the composer can stay a lazily loaded
 * chunk and every surface — the feed doorway, a quote action, the keyboard
 * shortcut — opens the same instance with the same draft underneath it.
 */
export function openPostComposer(
  intent: ComposerIntent = null,
  quoteId?: string,
  origin?: ComposerOrigin | null,
) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<ComposerOpenDetail>("rizz:new-post", {
      detail: { intent, quoteId: quoteId ?? null, origin: origin ?? null },
    }),
  );
}
