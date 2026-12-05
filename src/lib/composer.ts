/** Which tool the composer should open with. */
export type ComposerIntent = "photo" | "music" | "poll" | "thread" | null;

/**
 * Opens the one post composer from anywhere in the app.
 *
 * The event is handled in AppShell, so the composer can stay a lazily loaded
 * chunk and every surface — the feed doorway, a quote action, the keyboard
 * shortcut — opens the same instance with the same draft underneath it.
 */
export function openPostComposer(intent: ComposerIntent = null, quoteId?: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("rizz:new-post", { detail: { intent, quoteId: quoteId ?? null } }),
  );
}
