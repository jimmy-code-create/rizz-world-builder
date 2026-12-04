import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { FullScreenLayer } from "@/components/FullScreenLayer";
import { CloseButton } from "@/components/ui/close-button";
import { cn } from "@/lib/utils";

const MIN_SCALE = 1;
const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_WINDOW = 300;
const DISMISS_DRAG = 96;
const SWIPE_DISTANCE = 64;

type Point = { x: number; y: number };

/**
 * Full-screen photo / GIF viewer: black backdrop, pinch to zoom, double tap to
 * zoom in and out, drag to pan, swipe down to dismiss.
 *
 * It also takes the whole gallery (`srcs`): at fit zoom, a horizontal swipe or
 * the arrow keys move through the set, with a counter and dots. Everything is
 * plain pointer events, so it behaves the same on touch and with a mouse.
 */
export function MediaViewer({
  open,
  src,
  alt = "",
  onClose,
  srcs,
  startIndex = 0,
}: {
  open: boolean;
  src: string;
  alt?: string;
  onClose: () => void;
  /** The whole photo set, when this viewer was opened from a gallery. */
  srcs?: string[];
  startIndex?: number;
}) {
  const images = srcs && srcs.length > 0 ? srcs : [src];
  const safeStart = Math.min(Math.max(0, startIndex), Math.max(0, images.length - 1));

  const [index, setIndex] = useState(safeStart);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [dragX, setDragX] = useState(0);
  const [dragY, setDragY] = useState(0);
  const [interacting, setInteracting] = useState(false);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef({
    mode: "none" as "none" | "pan" | "pinch",
    startPoint: { x: 0, y: 0 },
    startOffset: { x: 0, y: 0 },
    startDistance: 0,
    startScale: 1,
    startMid: { x: 0, y: 0 },
  });
  const lastTap = useRef(0);
  const surfaceRef = useRef<HTMLDivElement>(null);

  const current = images[index] ?? src;

  const reset = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setDragX(0);
    setDragY(0);
    setInteracting(false);
    pointers.current.clear();
    gesture.current.mode = "none";
  }, []);

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  // Opening a gallery lands on the photo that was tapped.
  useEffect(() => {
    if (open) setIndex(safeStart);
  }, [open, safeStart]);

  // Each photo starts fitted, even if the last one was zoomed in.
  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setDragX(0);
    setDragY(0);
  }, [index]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key === "ArrowRight") {
        setIndex((value) => Math.min(images.length - 1, value + 1));
      }
      if (event.key === "ArrowLeft") {
        setIndex((value) => Math.max(0, value - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, images.length]);

  // Lock the screen while viewing: the page behind can't scroll, so the
  // whole viewport stays a black photo stage.
  useEffect(() => {
    if (!open) return;
    const body = document.body;
    const prevOverflow = body.style.overflow;
    const prevOverscroll = body.style.overscrollBehavior;
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    return () => {
      body.style.overflow = prevOverflow;
      body.style.overscrollBehavior = prevOverscroll;
    };
  }, [open]);

  const toggleZoom = useCallback(() => {
    setInteracting(false);
    setScale((currentScale) => (currentScale > 1.05 ? 1 : DOUBLE_TAP_SCALE));
    setOffset((currentOffset) => (scale > 1.05 ? { x: 0, y: 0 } : currentOffset));
  }, [scale]);

  const midpoint = (points: Point[]): Point => ({
    x: (points[0].x + points[1].x) / 2,
    y: (points[0].y + points[1].y) / 2,
  });

  const step = (delta: number) => {
    setIndex((value) => Math.max(0, Math.min(images.length - 1, value + delta)));
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    setInteracting(true);

    const points = [...pointers.current.values()];
    if (points.length === 2) {
      const rect = surfaceRef.current?.getBoundingClientRect();
      const mid = midpoint(points);
      gesture.current = {
        mode: "pinch",
        startPoint: { x: 0, y: 0 },
        startOffset: offset,
        startScale: scale,
        startDistance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y),
        startMid: rect ? { x: mid.x - (rect.left + rect.width / 2), y: mid.y - (rect.top + rect.height / 2) } : { x: 0, y: 0 },
      };
      return;
    }

    // Double tap toggles zoom; a single tap that never moves closes nothing.
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_WINDOW) {
      lastTap.current = 0;
      toggleZoom();
      return;
    }
    lastTap.current = now;

    gesture.current = {
      ...gesture.current,
      mode: "pan",
      startPoint: { x: event.clientX, y: event.clientY },
      startOffset: offset,
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...pointers.current.values()];

    if (gesture.current.mode === "pinch" && points.length === 2) {
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      if (!gesture.current.startDistance) return;
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, gesture.current.startScale * (distance / gesture.current.startDistance)));
      const k = next / gesture.current.startScale;
      const mid = midpoint(points);
      const rect = surfaceRef.current?.getBoundingClientRect();
      const localMid = rect
        ? { x: mid.x - (rect.left + rect.width / 2), y: mid.y - (rect.top + rect.height / 2) }
        : { x: 0, y: 0 };
      setScale(next);
      // Keep the point between the fingers anchored while scaling.
      setOffset({
        x: localMid.x - (gesture.current.startMid.x - gesture.current.startOffset.x) * k,
        y: localMid.y - (gesture.current.startMid.y - gesture.current.startOffset.y) * k,
      });
      return;
    }

    if (gesture.current.mode === "pan") {
      const dx = event.clientX - gesture.current.startPoint.x;
      const dy = event.clientY - gesture.current.startPoint.y;
      if (scale > 1.05) {
        setOffset({ x: gesture.current.startOffset.x + dx, y: gesture.current.startOffset.y + dy });
      } else {
        // Fit zoom: horizontal drag pages the gallery, vertical drag dismisses.
        setDragX(Math.abs(dx) > Math.abs(dy) ? dx : 0);
        setDragY(Math.abs(dx) > Math.abs(dy) ? 0 : Math.max(0, dy));
      }
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    const remaining = [...pointers.current.values()];
    const wasPan = gesture.current.mode === "pan";
    if (remaining.length === 1 && wasPan) {
      // Continue panning from the remaining finger.
      gesture.current.startPoint = { x: remaining[0].x, y: remaining[0].y };
      gesture.current.startOffset = offset;
    } else if (!remaining.length) {
      gesture.current.mode = "none";
      setInteracting(false);
      if (wasPan && scale <= 1.05) {
        if (Math.abs(dragX) > SWIPE_DISTANCE && Math.abs(dragX) > Math.abs(dragY)) {
          step(dragX < 0 ? 1 : -1);
          setDragX(0);
          setDragY(0);
          return;
        }
        if (dragY > DISMISS_DRAG) {
          onClose();
          return;
        }
      }
      setDragX(0);
      setDragY(0);
    } else {
      setInteracting(false);
    }
  };

  if (!open || !current) return null;

  const hasGallery = images.length > 1;

  return (
    <FullScreenLayer open={open}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Media viewer"
        data-immersive="true"
        className="fixed inset-0 z-[95] flex items-center justify-center bg-media-bg text-media-text transition-colors"
        style={{ opacity: dragY > 0 && Math.abs(dragY) >= Math.abs(dragX) ? Math.max(0.4, 1 - dragY / 400) : 1 }}
      >
        <div
          ref={surfaceRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={onPointerUp}
          className="absolute inset-0 flex items-center justify-center overflow-hidden"
          style={{ touchAction: "none" }}
        >
          <img
            key={index}
            src={current}
            alt={hasGallery ? `${alt || "Photo"} (${index + 1} of ${images.length})` : alt}
            draggable={false}
            className="media-viewer-image max-h-full max-w-full select-none object-contain shadow-2xl"
            style={{
              transform: `translate3d(${offset.x + dragX}px, ${offset.y + dragY}px, 0) scale(${scale})`,
              transition: interacting ? "none" : "transform 200ms cubic-bezier(0.2, 0.7, 0.2, 1)",
            }}
          />
        </div>

        <CloseButton
          onClick={onClose}
          aria-label="Close media viewer"
          className="absolute right-3 z-10 bg-media-text/10 text-media-text backdrop-blur-md hover:bg-media-text/25"
          style={{ top: "max(env(safe-area-inset-top, 0px), 0.75rem)" }}
        />

        {hasGallery ? (
          <>
            <span className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 rounded-full bg-media-text/10 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-media-text backdrop-blur-md" style={{ top: "max(env(safe-area-inset-top, 0px), 0.85rem)" }}>
              {index + 1} / {images.length}
            </span>

            <button
              type="button"
              onClick={() => step(-1)}
              disabled={index === 0}
              aria-label="Previous photo"
              className="absolute left-3 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-media-text/10 text-media-text backdrop-blur-md transition hover:bg-media-text/20 disabled:pointer-events-none disabled:opacity-25"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              disabled={index === images.length - 1}
              aria-label="Next photo"
              className="absolute right-3 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-media-text/10 text-media-text backdrop-blur-md transition hover:bg-media-text/20 disabled:pointer-events-none disabled:opacity-25"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            <div className="absolute inset-x-0 z-10 flex justify-center gap-1.5" style={{ bottom: "max(env(safe-area-inset-bottom, 0px), 1rem)" }}>
              {images.map((image, i) => (
                <button
                  key={`${image}-viewer-dot-${i}`}
                  type="button"
                  aria-label={`Show photo ${i + 1}`}
                  aria-current={index === i}
                  onClick={() => setIndex(i)}
                  className="grid h-6 w-6 place-items-center"
                >
                  <span
                    className={cn(
                      "block h-1.5 rounded-full transition-all duration-200",
                      i === index ? "w-5 bg-media-text" : "w-1.5 bg-media-text/50",
                    )}
                  />
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </FullScreenLayer>
  );
}
