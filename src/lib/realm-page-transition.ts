/**
 * Realm flow pages — Discord-style screen transitions.
 *
 * The seven realm flows (create, edit, permissions, server menu, bots, games,
 * music) are real routes now. Moving between them plays the native View
 * Transitions API: the new screen slides in from the right while the old one
 * drifts slightly left, so the previous page stays visible underneath instead
 * of a black sweep or a fade. The CSS owns the timing (styles.css), and this
 * module only wires a TanStack Router navigation into the browser transition.
 *
 * Back reverses the slide. Browsers without the API, and anyone who asked for
 * reduced motion, get the plain navigation — the shell adds a lightweight CSS
 * slide for the first case.
 */

type ViewTransitionHandle = { finished: Promise<void> };

type ViewTransitionDocument = Document & {
  startViewTransition?: (
    callback: () => void | Promise<void>,
  ) => ViewTransitionHandle;
};

export type RealmPageDirection = "forward" | "back";

/** The user asked the OS to keep motion calm: no slide, just the new screen. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Whether this browser can run document.startViewTransition. */
export function supportsViewTransitions(): boolean {
  return (
    typeof document !== "undefined" &&
    typeof (document as ViewTransitionDocument).startViewTransition === "function"
  );
}

/**
 * Runs one navigation inside a native view transition.
 *
 * The callback must actually change the route before it resolves; TanStack
 * Router's navigate returns a promise, so awaiting it plus two animation
 * frames lets React commit the new screen before the browser takes its
 * "after" snapshot. Without the frames the transition would capture the old
 * screen twice and nothing would move.
 */
export function withRealmPageTransition(
  direction: RealmPageDirection,
  change: () => unknown,
): void {
  if (typeof document === "undefined") {
    void change();
    return;
  }

  const doc = document as ViewTransitionDocument;
  if (!doc.startViewTransition || prefersReducedMotion()) {
    void change();
    return;
  }

  const root = document.documentElement;
  root.dataset.realmNav = direction;

  let transition: ViewTransitionHandle;
  try {
    transition = doc.startViewTransition(async () => {
      await change();
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
    });
  } catch {
    delete root.dataset.realmNav;
    void change();
    return;
  }

  void Promise.resolve(transition.finished).finally(() => {
    delete root.dataset.realmNav;
  });
}

/** Push a realm screen: the new page slides in from the right. */
export function goRealmPage(change: () => unknown): void {
  withRealmPageTransition("forward", change);
}

/** Leave a realm screen: the page slides back out to the right. */
export function backRealmPage(change: () => unknown): void {
  withRealmPageTransition("back", change);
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
 * Waits for the popstate before resolving so the transition captures the
 * screen we land on, not the one we are leaving. The timeout is a safety net
 * for a refused history back (some in-app WebViews).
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
