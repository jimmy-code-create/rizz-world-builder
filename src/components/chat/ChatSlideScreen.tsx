import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";

/**
 * The chat push transition, shared by DMs, groups and realm channels.
 *
 * A conversation is a screen, not a page reload: it slides in from the right
 * (280ms, transform only, so it stays on the compositor), follows the finger
 * while you swipe it back, and springs back if the gesture was a false alarm.
 * The scrim behind it deepens as the screen leaves, so the surface underneath
 * reads as dimmed instead of vanished.
 *
 * Only touch gestures are intercepted. Vertical scrolling, text selection and
 * anything marked `data-chat-slide-ignore` (inputs, carousels, message
 * actions) keep their own gestures. With reduced motion the screen fades.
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

const CLOSE_MS = 240;
/** Past this share of the width, letting go closes instead of springing back. */
const CLOSE_FRACTION = 0.35;
/** A fast flick closes even if it did not travel far (px per ms). */
const CLOSE_VELOCITY = 0.4;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function isPhoneLayout() {
  return typeof window !== "undefined" && window.innerWidth < 768;
}

export function ChatSlideScreen({
  children,
  onExit,
  label = "Conversation",
}: {
  children: ReactNode;
  /** Where the screen goes once the slide-out finishes. */
  onExit: () => void;
  label?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    const panel = panelRef.current;
    const done = () => exitRef.current();

    // Reduced motion: a plain fade, no travel.
    if (!panel || prefersReducedMotion() || !isPhoneLayout()) {
      if (panel) {
        panel.style.transition = `opacity 160ms ease-out`;
        panel.style.opacity = "0";
      }
      window.setTimeout(done, panel ? 170 : 0);
      return;
    }

    // Cancel the open keyframe so the exit starts from where the screen is.
    panel.style.animation = "none";
    panel.style.transition = `transform ${CLOSE_MS}ms cubic-bezier(0.4, 0, 1, 1)`;
    panel.style.transform = "translate3d(100%, 0, 0)";
    if (scrimRef.current) scrimRef.current.style.opacity = "0";
    window.setTimeout(done, CLOSE_MS + 10);
  }, []);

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
        active = true;
        panel.style.animation = "none";
        panel.style.transition = "none";
      }
      if (!active) return;

      if (event.cancelable) event.preventDefault();
      dx = Math.max(0, moveX);
      const width = panel.clientWidth || window.innerWidth;
      panel.style.transform = `translate3d(${dx}px, 0, 0)`;
      if (scrimRef.current) {
        scrimRef.current.style.opacity = String(Math.min(1, dx / width) * 0.6);
      }
    };

    const onEnd = () => {
      const wasActive = active;
      tracking = false;
      active = false;
      if (!wasActive || closingRef.current) return;

      const width = panel.clientWidth || window.innerWidth;
      const elapsed = Math.max(1, performance.now() - startT);
      const velocity = dx / elapsed;

      if (dx > width * CLOSE_FRACTION || velocity > CLOSE_VELOCITY) {
        close();
        return;
      }

      panel.style.transition = "transform 240ms cubic-bezier(0.32, 1.35, 0.55, 1)";
      panel.style.transform = "translate3d(0, 0, 0)";
      if (scrimRef.current) scrimRef.current.style.opacity = "0";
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
  }, [close]);

  return (
    <ChatSlideContext.Provider value={close}>
      <div className="chat-slide-shell h-full" data-chat-slide={label}>
        <div
          ref={scrimRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 bg-overlay opacity-0 transition-opacity duration-150 md:hidden"
        />
        <div
          ref={panelRef}
          className="chat-slide-panel absolute inset-0 z-10 flex flex-col overflow-hidden bg-background will-change-transform md:static md:h-full md:w-full"
        >
          {children}
        </div>
      </div>
    </ChatSlideContext.Provider>
  );
}
