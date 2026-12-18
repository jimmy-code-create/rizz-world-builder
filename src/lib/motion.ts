import type { Transition } from "framer-motion";

/**
 * RIZZ motion tokens — one source of truth for every sheet, push, and micro
 * interaction.
 *
 * Rules:
 * - Only transform and opacity are animated.
 * - No UI transition is longer than 300ms.
 * - Three spring presets cover sheets, page pushes, and micro interactions.
 * - Haptics fire once when a gesture crosses its armed threshold.
 */
export const MOTION_DURATIONS = {
  micro: 120,
  reply: 220,
  sheet: 240,
  pushIn: 280,
  pushOut: 240,
  exit: 200,
  max: 300,
} as const;

export const MOTION_EASE = {
  push: "cubic-bezier(0.32, 0.72, 0, 1)",
  out: "cubic-bezier(0.22, 1, 0.36, 1)",
  micro: "cubic-bezier(0.2, 0.7, 0.2, 1)",
} as const;

export const MOTION_SPRINGS = {
  sheet: { type: "spring", stiffness: 520, damping: 42, mass: 0.7 },
  push: { type: "spring", stiffness: 430, damping: 38, mass: 0.8 },
  micro: { type: "spring", stiffness: 620, damping: 30, mass: 0.45 },
} as const satisfies Record<string, Transition>;

export const MOTION_THRESHOLDS = {
  sheetDismissPx: 64,
  sheetDismissVelocity: 480,
  pushCloseFraction: 0.35,
  pushCloseVelocity: 0.4,
  replyArmPx: 62,
  replyFlickPx: 28,
  replyFlickVelocity: 0.45,
} as const;

export type MotionPreset = keyof typeof MOTION_SPRINGS;

/** True for the OS setting and for Rizz's own reduced-motion switch. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (document.documentElement?.dataset?.reducedMotion === "true") return true;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

export function motionTransition(
  preset: MotionPreset,
  reduced = prefersReducedMotion(),
): Transition {
  return reduced ? { duration: 0 } : MOTION_SPRINGS[preset];
}

export function motionDuration(ms: number, reduced = prefersReducedMotion()): number {
  return reduced ? 0 : Math.min(ms, MOTION_DURATIONS.max);
}

type ViewTransitionUpdate = () => void | Promise<void>;
type ViewTransitionLike = {
  finished: Promise<void>;
  ready?: Promise<void>;
  updateCallbackDone?: Promise<void>;
};
type ViewTransitionDocument = Document & {
  startViewTransition?: (
    options: ViewTransitionUpdate | { update: ViewTransitionUpdate; types?: string[] },
  ) => ViewTransitionLike;
};

/**
 * Shared-element navigation with the View Transitions API.
 *
 * When the browser has no View Transitions (or the user asked for reduced
 * motion), the update runs directly in the same tick. The caller never needs a
 * second code path. Use `sharedViewTransitionName` on the source and target
 * elements to morph an avatar, post image, or reel thumbnail.
 */
export function runViewTransition(
  update: ViewTransitionUpdate,
  options: { types?: string[]; reduced?: boolean } = {},
): Promise<void> {
  let ran = false;
  const runOnce = async () => {
    if (ran) return;
    ran = true;
    await update();
  };

  if (typeof document === "undefined") return runOnce();

  const doc = document as ViewTransitionDocument;
  const reduced = options.reduced ?? prefersReducedMotion();
  if (reduced || typeof doc.startViewTransition !== "function") {
    return runOnce();
  }

  try {
    const updateCallback = () => runOnce();
    const transition =
      options.types && options.types.length > 0
        ? doc.startViewTransition({ update: updateCallback, types: options.types })
        : doc.startViewTransition(updateCallback);
    // Navigation must not hang if the browser skips the transition.
    return Promise.resolve(transition.finished).catch(() => {});
  } catch {
    return runOnce();
  }
}

/** Stable CSS view-transition-name for a shared element. */
export function sharedViewTransitionName(kind: string, id: string | number): string {
  const clean = String(id).replace(/[^a-zA-Z0-9_-]/g, "-");
  return `rizz-${kind}-${clean}`;
}

/** Fires only on the tick a growing gesture crosses a threshold. */
export function crossedThreshold(previous: number, next: number, threshold: number): boolean {
  return previous < threshold && next >= threshold;
}
