/**
 * Realm flow pages — a transform-only push transition.
 *
 * The seven realm flows (create, edit, permissions, server menu, bots, games,
 * music) are real routes. Moving between them slides the new screen in from the
 * right (back: in from the left) while the app background stays put. The
 * animation is a compositor-only transform with a short opacity fade: no
 * layout, no paint, no document snapshot.
 *
 * Why not document.startViewTransition? It captures the whole page before and
 * after every push. Measured on a phone-sized chat page (2,000 nodes, 3x DPR,
 * 4x CPU throttle) that capture alone cost ~20 ms per navigation and the
 * navigation waited behind it; on back into an 80-row chat the transition did
 * not start for 47–138 ms. The slide below reaches its first frame in ~15 ms
 * and never reads the DOM. The cost that remains — mounting the destination —
 * is addressed in the screens themselves (row animation, realtime patching,
 * follow-the-bottom scrolling).
 */

export type RealmPageDirection = "forward" | "back";

const ENTER_CLASS: Record<RealmPageDirection, string> = {
  forward: "realm-page-enter-forward",
  back: "realm-page-enter-back",
};

const DEFAULT_ENTER_CLASS = ENTER_CLASS.forward;

let clearTimer: number | null = null;

/** The user asked the OS to keep motion calm: no slide, just the new screen. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function mark(direction: RealmPageDirection, change: () => unknown): void {
  if (typeof document === "undefined") {
    void change();
    return;
  }
  const root = document.documentElement;
  root.dataset.realmNav = direction;
  if (clearTimer !== null) window.clearTimeout(clearTimer);
  // The destination consumes the marker in its first render. This timer only
  // stops a marker leaking into an unrelated navigation the destination never
  // read (a back that lands on a surface with its own entrance animation).
  clearTimer = window.setTimeout(() => {
    clearTimer = null;
    delete root.dataset.realmNav;
  }, 450);

  void change();
}

/**
 * The entrance class for the screen being mounted, or "" for a normal load.
 *
 * Call once per destination, during its first render. Reading the marker
 * removes it, so a direct load or a later re-render never re-plays the slide.
 */
export function takeRealmEnterClass(): string {
  if (typeof document === "undefined" || prefersReducedMotion()) return "";
  const root = document.documentElement;
  const direction = root.dataset.realmNav;
  if (!direction) return "";
  delete root.dataset.realmNav;
  if (clearTimer !== null) {
    window.clearTimeout(clearTimer);
    clearTimer = null;
  }
  return ENTER_CLASS[direction as RealmPageDirection] ?? DEFAULT_ENTER_CLASS;
}

/** Push a realm screen: the new page slides in from the right. */
export function goRealmPage(change: () => unknown): void {
  mark("forward", change);
}

/** Leave a realm screen: the revealed page slides back in from the left. */
export function backRealmPage(change: () => unknown): void {
  mark("back", change);
}

/** Whether browser/phone back has an in-app entry to return to. */
export function hasInAppHistory(): boolean {
  if (typeof window === "undefined") return false;
  const state = window.history.state as { __TSR_index?: number } | null;
  return typeof state?.__TSR_index === "number" && state.__TSR_index > 0;
}

/**
 * Plays the back transition while the browser history moves.
 *
 * Waits for the popstate before resolving so the destination mounts with the
 * back marker still set, not the one we are leaving. The timeout is a safety
 * net for a refused history back (some in-app WebViews).
 */
export function backThroughHistory(back: () => void): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener("popstate", done);
      resolve();
    };
    window.addEventListener("popstate", done, { once: true });
    back();
    window.setTimeout(done, 420);
  });
}
