import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  backRealmPage,
  backThroughHistory,
  hasInAppHistory,
  prefersReducedMotion,
  supportsViewTransitions,
} from "@/lib/realm-page-transition";

/**
 * The one full-screen shell every realm flow uses.
 *
 * Discord does the same thing: a realm flow is its own screen, not a sheet
 * dragged over the app. The header is pinned (back arrow first, then the
 * title), the body is the only scroll container, and the bottom keeps the
 * safe-area padding so the last field is never under the home indicator.
 *
 * The back arrow prefers real history — browser/phone back and this button
 * land on the screen you came from, with its scroll position — and falls back
 * to the parent route on a deep link. `backTo`/`backParams` describe that
 * parent.
 *
 * The old sheets could hide inputs behind the keyboard. A full-screen page
 * must not: when a field gains focus we scroll it into the middle of the
 * scroller once the keyboard has resized the viewport (the app already sends
 * `interactive-widget=resizes-content` on Android).
 */

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * The back action every realm flow page shares.
 *
 * Real history wins, so browser/phone back and the header arrow return to the
 * screen you came from (with its scroll position). A deep-linked page has no
 * in-app history, so it falls back to its parent route. Either way the slide
 * plays in reverse.
 */
export function useRealmPageBack(backTo: string, backParams?: Record<string, string>) {
  const router = useRouter();
  const navigate = useNavigate();
  return () => {
    if (hasInAppHistory()) {
      backRealmPage(() => backThroughHistory(() => router.history.back()));
      return;
    }
    const fallback = { to: backTo, params: backParams };
    backRealmPage(() =>
      (navigate as unknown as (options: typeof fallback) => Promise<void>)(fallback),
    );
  };
}

export function RealmPageShell({
  title,
  subtitle,
  children,
  backTo,
  backParams,
  action,
  width = "narrow",
  className,
  contentClassName,
}: {
  /** The screen title, after the back arrow. */
  title: ReactNode;
  /** A quiet second line under the title (realm name, room name). */
  subtitle?: ReactNode;
  children: ReactNode;
  /** Where the back arrow goes when the page was opened from a deep link. */
  backTo: string;
  backParams?: Record<string, string>;
  /** Optional control pinned to the right of the header. Never a close X. */
  action?: ReactNode;
  width?: "narrow" | "wide";
  className?: string;
  contentClassName?: string;
}) {
  const shellRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const goBack = useRealmPageBack(backTo, backParams);

  // Browsers without the View Transitions API still get the slide, as a plain
  // CSS entrance. When the API exists the document transition owns it, so the
  // class is not added (the two would play on top of each other).
  useIsomorphicLayoutEffect(() => {
    if (supportsViewTransitions() || prefersReducedMotion()) return;
    const node = shellRef.current;
    if (!node) return;
    node.classList.add("realm-page-enter");
    return () => node.classList.remove("realm-page-enter");
  }, []);

  // Keep the focused field in view once the keyboard has resized the screen.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      window.setTimeout(() => {
        if (!scroller.contains(target)) return;
        target.scrollIntoView({
          block: "center",
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
      }, 280);
    };
    scroller.addEventListener("focusin", onFocusIn);
    return () => scroller.removeEventListener("focusin", onFocusIn);
  }, []);

  return (
    <div
      ref={shellRef}
      className={cn(
        "realm-page flex h-full min-h-0 w-full flex-col overflow-hidden bg-background",
        className,
      )}
    >
      <header className="z-20 flex shrink-0 items-center gap-1 border-b border-divider bg-background px-2 pb-2 pt-[max(env(safe-area-inset-top),0.5rem)]">
        <button
          type="button"
          onClick={goBack}
          aria-label="Back"
          title="Back"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground transition-colors hover:bg-surface-2 active:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 py-0.5">
          <h1 className="truncate font-display text-[17px] font-bold leading-tight tracking-[-0.02em]">
            {title}
          </h1>
          {subtitle ? (
            <p className="truncate text-[11px] font-medium leading-4 text-muted-foreground">
              {subtitle}
            </p>
          ) : null}
        </div>
        {action ? <div className="shrink-0 pr-1">{action}</div> : null}
      </header>

      <div
        ref={scrollRef}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom,0px)+2rem)] pt-4 sm:px-6",
          contentClassName,
        )}
      >
        <div
          className={cn(
            "mx-auto w-full",
            width === "wide" ? "max-w-4xl" : "max-w-2xl",
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
