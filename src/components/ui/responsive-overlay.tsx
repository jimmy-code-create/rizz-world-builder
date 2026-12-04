import type { ReactNode } from "react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export interface ResponsiveOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Padding / spacing for the scrolling body. */
  className?: string;
  triggerRef?: React.RefObject<HTMLElement | null>;
  showClose?: boolean;
  /**
   * Stack order for the overlay. Defaults to the app's `--z-overlay` (100);
   * pass a higher number when the sheet opens over a full-screen layer that
   * sits above the app — the voice call renders at z-130, so its sheets pass
   * 150. Without this the sheet mounted behind the call and looked dead.
   */
  zIndex?: number;
}

/**
 * Shared Responsive Overlay — now a thin wrapper over the one Sheet.
 * - Bottom sheet on touch or <=640px (grabber, 85dvh cap, safe-area bottom)
 * - Compact centered card on fine pointers / desktop
 * - One header (title + X in the same place everywhere), one body, one motion
 * - Outside click & Esc close, focus trap, returns focus to the trigger
 */
export function ResponsiveOverlay({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
  triggerRef,
  showClose = true,
  zIndex,
}: ResponsiveOverlayProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        variant="center"
        title={title}
        description={description}
        hideClose={!showClose}
        triggerRef={triggerRef}
        zIndex={zIndex}
        bodyClassName={cn("rizz-responsive-overlay", className)}
      >
        {children}
      </SheetContent>
    </Sheet>
  );
}
