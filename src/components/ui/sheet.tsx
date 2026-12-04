"use client";

import * as React from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils";
import { CloseButton } from "@/components/ui/close-button";

/* ============================================================================
   ONE SHEET FOR THE WHOLE APP

   Every panel that rises from the bottom of a phone — action menus, forms,
   previews, confirmation dialogs — renders through `SheetContent`. The surface
   itself (geometry, radius, grabber, safe areas, scroll and motion) lives in
   `styles.css` under `.rizz-sheet`, so a feature file cannot invent its own
   height, padding or handle.

   Variants:
     full     — edge to edge, 100dvh, square corners, scrollable body.
     compact  — auto height, capped at 85dvh, rounded top, still flush.
     center   — bottom sheet on phones, compact centered card on desktop.
     bare     — no chrome at all; a component owns the visible card
                (SwipeSheet paints its own draggable surface).

   Behaviour baked in here:
     - portal at the document root, above the bottom nav;
     - swipe-down from the grabber or header only;
     - Android back closes it (one history entry per open sheet);
     - the on-screen keyboard lifts the sheet via `visualViewport`;
     - focus is trapped by Radix and returns to the trigger on close.
   ========================================================================== */

interface SheetContextValue {
  open: boolean;
  setOpen: (next: boolean) => void;
}

const SheetContext = React.createContext<SheetContextValue | null>(null);

let sheetTokenSeq = 0;

function Sheet({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof SheetPrimitive.Root>) {
  const isControlled = openProp !== undefined;
  const [uncontrolled, setUncontrolled] = React.useState<boolean>(defaultOpen);
  const open = isControlled ? Boolean(openProp) : uncontrolled;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolled(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  /* One history entry per open sheet, so the Android back gesture closes the
     sheet instead of leaving the screen. Closing by any other path removes the
     entry again — but only when ours is still the top one, so a route change
     during the open can never be undone by the sheet. */
  React.useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const token = `rizz-sheet-${++sheetTokenSeq}`;
    try {
      window.history.pushState(
        { ...(window.history.state ?? {}), __rizzSheet: token },
        "",
      );
    } catch {
      return;
    }
    let active = true;
    const onPop = () => {
      if (!active) return;
      active = false;
      setOpen(false);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!active) return;
      active = false;
      const state = window.history.state as { __rizzSheet?: string } | null;
      if (state?.__rizzSheet === token) window.history.back();
    };
  }, [open, setOpen]);

  const value = React.useMemo(() => ({ open, setOpen }), [open, setOpen]);

  return (
    <SheetContext.Provider value={value}>
      <SheetPrimitive.Root open={open} onOpenChange={setOpen} {...props}>
        {children}
      </SheetPrimitive.Root>
    </SheetContext.Provider>
  );
}

const SheetTrigger = SheetPrimitive.Trigger;

const SheetClose = SheetPrimitive.Close;

const SheetPortal = SheetPrimitive.Portal;

const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Overlay ref={ref} className={cn("rizz-sheet-overlay", className)} {...props} />
));
SheetOverlay.displayName = SheetPrimitive.Overlay.displayName;

/* Side panels (desktop drawer, voice call rail) keep their own geometry: they
   are not bottom sheets and nothing here changes their shape. */
const sideVariants = cva(
  "fixed z-[calc(var(--z-overlay,100)+1)] gap-4 bg-background p-6 shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out",
  {
    variants: {
      side: {
        top: "inset-x-0 top-0 border-b data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top",
        left: "inset-y-0 left-0 h-full w-3/4 border-r data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left sm:max-w-sm",
        right:
          "inset-y-0 right-0 h-full w-3/4 border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-sm",
      },
    },
  },
);

type SheetSide = "top" | "bottom" | "left" | "right";
type SheetVariant = "full" | "compact" | "center" | "bare";

interface SheetContentProps
  extends Omit<React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content>, "title"> {
  /** Kept for the drawer-style panels; the phone sheets are all `bottom`. */
  side?: SheetSide;
  /** Bottom-sheet flavour. Defaults to the full, page-like sheet. */
  variant?: SheetVariant;
  hideClose?: boolean;
  hideHandle?: boolean;
  /** Sticky header content. Passing a title switches the sheet to the shared
   *  header + scrollable body structure. */
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Extra header row under the title (search field, avatar, tabs). */
  header?: React.ReactNode;
  /** Controls that sit beside the close button in the shared header. */
  actions?: React.ReactNode;
  /** Sticky footer that never scrolls away. */
  footer?: React.ReactNode;
  /** Padding/typography for the scrolling body. */
  bodyClassName?: string;
  /** Stack the whole sheet above a full-screen layer (e.g. the voice call). */
  zIndex?: number;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

const DRAG_CLOSE_PX = 120;
const DRAG_CLOSE_MS = 340;

const SheetContent = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Content>,
  SheetContentProps
>(
  (
    {
      side = "right",
      variant = "full",
      hideClose = false,
      hideHandle = false,
      title,
      description,
      header,
      actions,
      footer,
      bodyClassName,
      zIndex,
      triggerRef,
      className,
      style,
      children,
      onOpenAutoFocus,
      onCloseAutoFocus,
      ...props
    },
    forwardedRef,
  ) => {
    const context = React.useContext(SheetContext);
    const contentRef = React.useRef<HTMLDivElement | null>(null);
    const dragRef = React.useRef<{ startY: number; dy: number; pointerId: number } | null>(null);
    const closeTimer = React.useRef<number | null>(null);

    const setRefs = React.useCallback(
      (node: HTMLDivElement | null) => {
        contentRef.current = node;
        if (typeof forwardedRef === "function") forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
      },
      [forwardedRef],
    );

    const isBottom = side === "bottom";
    const isBare = variant === "bare";
    /* A title is what asks for the shared header, sticky body and footer. Until
       a sheet is migrated it keeps rendering its children directly, so the
       primitive can land without touching sixty call sites at once. */
    const structured = isBottom && !isBare && Boolean(title || description || header || footer);

    /* The keyboard shrinks the visual viewport but not the fixed layer, so the
       sheet would sit behind it. These two variables keep the last row and the
       footer above the keys. */
    React.useEffect(() => {
      const node = contentRef.current;
      const viewport = window.visualViewport;
      if (!isBottom || !node || !viewport) return;
      const apply = () => {
        const lifted = Math.max(
          0,
          window.innerHeight - viewport.height - viewport.offsetTop,
        );
        node.style.setProperty("--sheet-vvh", `${Math.round(viewport.height)}px`);
        node.style.setProperty("--sheet-kb", `${Math.round(lifted)}px`);
      };
      apply();
      viewport.addEventListener("resize", apply);
      viewport.addEventListener("scroll", apply);
      return () => {
        viewport.removeEventListener("resize", apply);
        viewport.removeEventListener("scroll", apply);
      };
    }, [isBottom]);

    React.useEffect(
      () => () => {
        if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
      },
      [],
    );

    const dragEnabled = () =>
      isBottom &&
      !isBare &&
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 640px), (pointer: coarse)").matches;

    const beginDrag = (event: React.PointerEvent<HTMLElement>) => {
      if (event.pointerType === "mouse" || !event.isPrimary) return;
      if ((event.target as HTMLElement).closest("button, a, input, textarea, select, [data-sheet-no-drag]"))
        return;
      if (!dragEnabled()) return;
      const node = contentRef.current;
      if (!node) return;
      dragRef.current = { startY: event.clientY, dy: 0, pointerId: event.pointerId };
      node.style.animation = "none";
      node.style.transition = "none";
      event.currentTarget.setPointerCapture?.(event.pointerId);
    };

    const moveDrag = (event: React.PointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const dy = Math.max(0, event.clientY - drag.startY);
      drag.dy = dy;
      const node = contentRef.current;
      if (node) node.style.transform = `translate3d(0, ${dy}px, 0)`;
    };

    const endDrag = (event: React.PointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      dragRef.current = null;
      const node = contentRef.current;
      if (!node) return;
      if (drag.dy < 4) {
        node.style.animation = "";
        node.style.transition = "";
        node.style.transform = "";
        return;
      }
      const shouldClose = drag.dy > DRAG_CLOSE_PX;

      const finish = () => {
        node.removeEventListener("transitionend", onTransitionEnd);
        if (closeTimer.current !== null) {
          window.clearTimeout(closeTimer.current);
          closeTimer.current = null;
        }
        if (shouldClose) {
          /* The card is already off screen; suppress the CSS exit so Radix can
             unmount it without sliding a second time. */
          node.style.transition = "";
          context?.setOpen(false);
          return;
        }
        node.style.transition = "";
        node.style.transform = "";
        node.style.animation = "";
      };

      const onTransitionEnd = (transition: TransitionEvent) => {
        if (transition.target !== node || transition.propertyName !== "transform") return;
        finish();
      };

      node.style.transition = `transform ${shouldClose ? "var(--sheet-dur-out)" : "var(--sheet-dur-in)"} var(--sheet-ease)`;
      node.addEventListener("transitionend", onTransitionEnd);
      closeTimer.current = window.setTimeout(finish, DRAG_CLOSE_MS);
      node.style.transform = shouldClose ? "translate3d(0, 100%, 0)" : "translate3d(0, 0, 0)";
    };

    const dragHandlers = {
      onPointerDown: beginDrag,
      onPointerMove: moveDrag,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
    };

    const layerStyle = {
      ...(zIndex ? ({ "--z-overlay": String(zIndex) } as React.CSSProperties) : null),
      ...style,
    } as React.CSSProperties;

    const closeButton = !hideClose ? (
      <SheetPrimitive.Close asChild>
        <CloseButton />
      </SheetPrimitive.Close>
    ) : null;

    return (
      <SheetPortal>
        <SheetPrimitive.Overlay className="rizz-sheet-overlay" style={layerStyle} />
        <SheetPrimitive.Content
          ref={setRefs}
          data-side={side}
          data-sheet-variant={isBottom ? variant : undefined}
          tabIndex={-1}
          className={cn(
            isBottom
              ? cn("rizz-sheet", `rizz-sheet--${variant}`, !structured && !isBare && "rizz-sheet--legacy")
              : sideVariants({ side }),
            className,
          )}
          style={layerStyle}
          onOpenAutoFocus={(event) => {
            /* Never land on the X: the sheet itself takes focus, so a screen
               reader announces the title first. */
            event.preventDefault();
            contentRef.current?.focus({ preventScroll: true });
            onOpenAutoFocus?.(event);
          }}
          onCloseAutoFocus={(event) => {
            if (triggerRef?.current) {
              event.preventDefault();
              triggerRef.current.focus();
            }
            onCloseAutoFocus?.(event);
          }}
          {...props}
        >
          {structured ? (
            <>
              {!hideHandle ? <div className="rizz-sheet__grab" aria-hidden="true" {...dragHandlers} /> : null}
              <div className="rizz-sheet__header" {...dragHandlers}>
                <div className="min-w-0 flex-1">
                  {title ? (
                    <SheetPrimitive.Title className="rizz-sheet__title">{title}</SheetPrimitive.Title>
                  ) : null}
                  {description ? (
                    <SheetPrimitive.Description className="rizz-sheet__desc">
                      {description}
                    </SheetPrimitive.Description>
                  ) : null}
                  {header}
                </div>
                {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
                {closeButton}
              </div>
              <div className={cn("rizz-sheet__body", bodyClassName)}>{children}</div>
              {footer ? <div className="rizz-sheet__footer">{footer}</div> : null}
            </>
          ) : (
            <>
              {isBottom && !isBare && !hideHandle ? (
                <div className="rizz-sheet__grab" aria-hidden="true" {...dragHandlers} />
              ) : null}
              {closeButton ? (
                <div className="pointer-events-none absolute right-2 top-2 z-30 [&>button]:pointer-events-auto">
                  {closeButton}
                </div>
              ) : null}
              {children}
            </>
          )}
        </SheetPrimitive.Content>
      </SheetPortal>
    );
  },
);
SheetContent.displayName = SheetPrimitive.Content.displayName;

const SheetHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-2 text-center sm:text-left", className)} {...props} />
);
SheetHeader.displayName = "SheetHeader";

const SheetBody = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("rizz-sheet__body", className)} {...props} />
);
SheetBody.displayName = "SheetBody";

const SheetFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)}
    {...props}
  />
);
SheetFooter.displayName = "SheetFooter";

const SheetTitle = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Title>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold text-foreground", className)}
    {...props}
  />
));
SheetTitle.displayName = SheetPrimitive.Title.displayName;

const SheetDescription = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Description>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
));
SheetDescription.displayName = SheetPrimitive.Description.displayName;

export {
  Sheet,
  SheetPortal,
  SheetOverlay,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetBody,
  SheetFooter,
  SheetTitle,
  SheetDescription,
};
