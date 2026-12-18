import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";
import { haptic } from "@/lib/haptics";
import {
  MOTION_DURATIONS,
  MOTION_EASE,
  MOTION_THRESHOLDS,
  prefersReducedMotion,
} from "@/lib/motion";

/**
 * The chat push transition, shared by DMs, groups and realm channels.
 *
 * A conversation is a screen, not a page reload: it slides in from the right
 * (280ms, transform only, so it stays on the compositor), follows the finger
 * while you swipe it back, and springs back if the gesture was a false alarm.
 * Closing always plays the same smooth slide, with or without a list under
 * the chat, so it never feels like the screen just vanished.
 *
 * When the screen has a `underlay` — the list it was opened from — that list is
 * not hidden behind a flat page: it shifts left as the chat arrives, so the
 * chat reads as a layer pushed over the list rather than a new blank page.
 * Swiping back drives the same values in reverse, so the list slides home under
 * your finger. No dim is drawn over the list: the push alone marks the layer.
 *
 * Only touch gestures are intercepted. Vertical scrolling, text selection and
 * anything marked `data-chat-slide-ignore` (inputs, carousels, message
 * actions) keep their own gestures. With reduced motion the screen fades.
 *
 * A chat with nothing underneath still slides out the same way, over the
 * app's own background. The slide starts from where the screen already is,
 * so no black frame flashes between the two screens.
 */

const ChatSlideContext = createContext<(() => void) | null>(null);

/** The animated exit for the screen you are inside; a no-op off a chat screen. */
export function useChatSlideClose(): () => void {
  return useContext(ChatSlideContext) ?? noop;
}

/**
 * A back button that plays the same slide-out as the swipe. It has to sit
 * inside the provider, which is why it lives here instead of in each header.
 */
export function ChatSlideBackButton({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const close = useChatSlideClose();
  return (
    <button type="button" onClick={close} aria-label={label} title={label} className={className}>
      {children}
    </button>
  );
}

function noop() {}

const OPEN_MS = MOTION_DURATIONS.pushIn;
const CLOSE_MS = MOTION_DURATIONS.pushOut;
/** Shared push easing: fast start, gentle settle. */
const SLIDE_EASE = MOTION_EASE.push;
/** A fast flick closes even if it did not travel far (px per ms). */
const CLOSE_VELOCITY = MOTION_THRESHOLDS.pushCloseVelocity;
/** Past this share of the width, letting go closes instead of springing back. */
const CLOSE_FRACTION = MOTION_THRESHOLDS.pushCloseFraction;
/** How far the list behind travels, as a share of its own width. */
const UNDERLAY_SHIFT = 22;

function isPhoneLayout() {
  return typeof window !== "undefined" && window.innerWidth < 768;
}

export function ChatSlideScreen({
  children,
  onExit,
  label = "Conversation",
  underlay,
  underlayLabel,
  open = true,
}: {
  children: ReactNode;
  /** Where the screen goes once the slide-out finishes. */
  onExit: () => void;
  label?: string;
  /**
   * The list this chat is pushed over. It stays mounted underneath, shifts left
   * and dims a touch while the chat is open (never blurred), and
   * comes back as the chat leaves.
   */
  underlay?: ReactNode;
  underlayLabel?: string;
  /**
   * True while the chat covers the list. Flipping this to false lets the same
   * transition run in reverse, which is how a channel list reopens without a
   * page load.
   */
  open?: boolean;
}) {
  const shellRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const underlayRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  const openRef = useRef(open);
  openRef.current = open;

  /** Put the list at `t` (0 = rest, 1 = fully pushed back) with an optional ease.
   *  While the chat slides, the list behind softens instead of cutting to
   *  black: it shifts, blurs a touch, dims and fades — driven by the same
   *  progress during the finger drag and the animated open/close. */
  const placeUnderlay = useCallback(
    (t: number, animate: boolean, duration: number = OPEN_MS) => {
    const list = underlayRef.current;
    if (!list) return;
    // Desktop has no sideways push, and reduced motion keeps the list still.
    const active = !prefersReducedMotion() && isPhoneLayout();
    const travel = active ? -UNDERLAY_SHIFT * t : 0;
    const fx = active ? Math.min(1, Math.max(0, t)) : 0;
    list.style.transition = animate
      ? `transform ${duration}ms ${SLIDE_EASE}, opacity ${duration}ms ${SLIDE_EASE}`
      : "none";
    list.style.transform = travel === 0 ? "translate3d(0, 0, 0)" : `translate3d(${travel}%, 0, 0)`;
    // No blur, ever: the list stays sharp and readable while the chat slides
    // over it. A light dim alone marks the pushed layer.
    list.style.filter = "";
    list.style.opacity = String(1 - 0.22 * fx);
    },
    [],
  );

  const close = useCallback(() => {
    if (closingRef.current || !openRef.current) return;
    closingRef.current = true;
    const panel = panelRef.current;
    const done = () => exitRef.current();

    // There is always something to slide over now: the list under the chat,
    // or the app background itself. Closing never cuts straight to the next
    // screen — the slide-out is the close, exactly like the swipe.

    // Reduced motion and desktop: a plain fade, no travel.
    if (!panel || prefersReducedMotion() || !isPhoneLayout()) {
      if (panel) {
        panel.style.animation = "none";
        panel.style.transition = "opacity 220ms ease-out";
        panel.style.opacity = "0";
        panel.style.transform = "";
      }
      placeUnderlay(0, true, MOTION_DURATIONS.exit);
      window.setTimeout(done, panel ? MOTION_DURATIONS.exit + 10 : 0);
      return;
    }

    // Cancel the open keyframe so the exit starts from where the screen is.
    panel.style.animation = "none";
    panel.style.transition = `transform ${CLOSE_MS}ms ${SLIDE_EASE}`;
    panel.style.transform = "translate3d(100%, 0, 0)";
    placeUnderlay(0, true, CLOSE_MS);
    window.setTimeout(done, CLOSE_MS + 10);
  }, [placeUnderlay]);

  // A closed panel is parked off the right edge and made unreachable. It stays
  // mounted on purpose: its drafts, scroll and the sheets it owns survive a
  // trip to the list, which is what makes reopening instant.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    if (!open) {
      panel.style.animation = "none";
      panel.style.transition = "none";
      panel.style.transform = "translate3d(100%, 0, 0)";
      panel.style.pointerEvents = "none";
      panel.setAttribute("inert", "");
      panel.setAttribute("aria-hidden", "true");
    } else {
      panel.style.pointerEvents = "";
      panel.removeAttribute("inert");
      panel.removeAttribute("aria-hidden");
    }
  }, [open]);

  // Arrive: the list moves back and dims while the chat slides in over it.
  useEffect(() => {
    closingRef.current = false;
    const panel = panelRef.current;
    if (!open) {
      placeUnderlay(0, true);
      return;
    }
    if (panel) {
      panel.style.opacity = "";
      panel.style.transition = "none";
      panel.style.transform = "translate3d(0, 0, 0)";
      // The keyframe is what makes the arrival read as a push. It plays the
      // same way with or without a list under the chat, so opening and
      // closing feel like one motion. Reduced motion fades instead.
      panel.style.animation = prefersReducedMotion()
        ? "chat-slide-fade-in 220ms ease-out both"
        : `chat-slide-in ${OPEN_MS}ms ${SLIDE_EASE} both`;
    }
    placeUnderlay(1, true, OPEN_MS);
    // Re-run when an underlay arrives after the first paint (the phone layout
    // mounts it after mount), so it starts pushed back, not at rest.
  }, [open, placeUnderlay, underlay]);

  // Keyboard: the shell fills the visual viewport, not the layout viewport.
  // Android resizes the layout viewport itself (`interactive-widget=`),
  // while iOS keeps it tall and shrinks only the visual viewport — without
  // this the composer hides behind the keyboard on iOS.
  useEffect(() => {
    if (typeof window === "undefined" || !isPhoneLayout()) return;
    const shell = shellRef.current;
    const viewport = window.visualViewport;
    if (!shell || !viewport) return;
    let frame = 0;
    const sync = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const keyboardOpen = window.innerHeight - viewport.height > 80;
        if (keyboardOpen) {
          shell.style.height = `${Math.round(viewport.height)}px`;
          shell.style.top = `${Math.round(viewport.offsetTop)}px`;
          shell.style.bottom = "auto";
        } else {
          shell.style.height = "";
          shell.style.top = "";
          shell.style.bottom = "";
        }
      });
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  // The list under an open chat is a picture, not a target: no taps behind the
  // screen and nothing for a screen reader to wander into.
  useEffect(() => {
    const list = underlayRef.current;
    if (!list) return;
    if (open) {
      list.setAttribute("inert", "");
      list.setAttribute("aria-hidden", "true");
    } else {
      list.removeAttribute("inert");
      list.removeAttribute("aria-hidden");
    }
  }, [open, underlay]);

  // Interactive swipe-to-close. Native listeners so we can preventDefault the
  // horizontal move once (and only once) the gesture is clearly horizontal.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || typeof window === "undefined") return;
    if (!isPhoneLayout() || prefersReducedMotion()) return;

    let startX = 0;
    let startY = 0;
    let startT = 0;
    let dx = 0;
    let decided = false;
    let active = false;
    let tracking = false;
    let armed = false;

    const blockedTarget = (target: EventTarget | null) => {
      const node = target as HTMLElement | null;
      if (!node || typeof node.closest !== "function") return true;
      if (
        node.closest(
          'input, textarea, select, [contenteditable="true"], [data-chat-slide-ignore], [role="slider"], [data-swipe-active="true"]',
        )
      ) {
        return true;
      }
      const selection = window.getSelection?.();
      return !!selection && selection.toString().length > 0;
    };

    const onStart = (event: TouchEvent) => {
      tracking = false;
      active = false;
      decided = false;
      armed = false;
      if (closingRef.current || event.touches.length !== 1) return;
      if (blockedTarget(event.target)) return;
      const touch = event.touches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      startT = performance.now();
      dx = 0;
      tracking = true;
    };

    const onMove = (event: TouchEvent) => {
      if (!tracking || closingRef.current) return;
      const touch = event.touches[0];
      if (!touch) return;
      const moveX = touch.clientX - startX;
      const moveY = touch.clientY - startY;

      if (!decided) {
        if (Math.abs(moveX) < 10 && Math.abs(moveY) < 10) return;
        decided = true;
        // Mostly vertical, or not a rightward swipe: hand the gesture back to
        // the scroller and stop considering this touch.
        if (moveX <= 0 || Math.abs(moveX) < Math.abs(moveY) * 1.2) {
          tracking = false;
          return;
        }
        // A message row claimed this drag for reply (both directions now):
        // the screen stands down so the two gestures never fight.
        if ((event.target as HTMLElement | null)?.closest?.('[data-swipe-active="true"]')) {
          tracking = false;
          return;
        }
        active = true;
        panel.style.animation = "none";
        panel.style.transition = "none";
      }
      if (!active) return;

      if (event.cancelable) event.preventDefault();
      dx = Math.max(0, moveX);
      const width = panel.clientWidth || window.innerWidth;
      panel.style.transform = `translate3d(${dx}px, 0, 0)`;
      // The list comes home at the same rate the chat leaves.
      placeUnderlay(Math.max(0, 1 - dx / width), false);
      if (!armed && dx >= width * CLOSE_FRACTION) {
        armed = true;
        haptic("light");
      }
    };

    const onEnd = () => {
      const wasActive = active;
      const travelled = dx;
      const elapsed = Math.max(1, performance.now() - startT);
      tracking = false;
      active = false;
      if (!wasActive || closingRef.current) return;

      const width = panel.clientWidth || window.innerWidth;
      const velocity = travelled / elapsed;

      if (travelled > width * CLOSE_FRACTION || velocity > CLOSE_VELOCITY) {
        if (!armed) haptic("light");
        close();
        return;
      }

      panel.style.transition = `transform ${MOTION_DURATIONS.pushOut}ms ${SLIDE_EASE}`;
      panel.style.transform = "translate3d(0, 0, 0)";
      placeUnderlay(1, true, MOTION_DURATIONS.pushOut);
    };

    panel.addEventListener("touchstart", onStart, { passive: true });
    panel.addEventListener("touchmove", onMove, { passive: false });
    panel.addEventListener("touchend", onEnd);
    panel.addEventListener("touchcancel", onEnd);
    return () => {
      panel.removeEventListener("touchstart", onStart);
      panel.removeEventListener("touchmove", onMove);
      panel.removeEventListener("touchend", onEnd);
      panel.removeEventListener("touchcancel", onEnd);
    };
  }, [close, placeUnderlay, open]);

  return (
    <ChatSlideContext.Provider value={close}>
      <div
        ref={shellRef}
        className="chat-slide-shell h-full"
        data-chat-slide={label}
        data-chat-slide-open={open ? "true" : "false"}
      >
        {underlay ? (
          <div
            ref={underlayRef}
            className="chat-slide-underlay absolute inset-0 z-0 overflow-hidden bg-background will-change-transform"
            aria-label={underlayLabel}
          >
            {underlay}
          </div>
        ) : null}
        <div
          ref={panelRef}
          className="chat-slide-panel absolute inset-0 z-10 flex flex-col overflow-hidden bg-background border-l border-divider md:border-l-0 will-change-transform md:relative md:h-full md:w-full"
        >
          {children}
        </div>
      </div>
    </ChatSlideContext.Provider>
  );
}
