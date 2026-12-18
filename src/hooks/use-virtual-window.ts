import { useCallback, useEffect, useRef, useState } from "react";

type VirtualWindowOptions = {
  count: number;
  rowHeight: number;
  overscan?: number;
};

type VirtualRange = { start: number; end: number };

/**
 * Windowed rendering for a long list of fixed-height rows (the Messages inbox).
 *
 * It finds the nearest scrolling ancestor, so the same list works on the page
 * and inside the chat underlay. Only the rows near the viewport are mounted;
 * two spacers keep the scroll height exact, so the scrollbar never jumps.
 */
export function useVirtualWindow<T extends HTMLElement>({
  count,
  rowHeight,
  overscan = 4,
}: VirtualWindowOptions) {
  const ref = useRef<T>(null);
  const [range, setRange] = useState<VirtualRange>(() => ({
    start: 0,
    end: Math.min(count, 12),
  }));

  const findScroller = useCallback((el: HTMLElement): HTMLElement | null => {
    let node = el.parentElement;
    while (node && node !== document.body) {
      const overflowY = getComputedStyle(node).overflowY;
      if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
        return node;
      }
      node = node.parentElement;
    }
    return null;
  }, []);

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const scroller = findScroller(el);
    const listRect = el.getBoundingClientRect();
    const viewTop = scroller ? scroller.getBoundingClientRect().top : 0;
    const viewBottom = scroller ? scroller.getBoundingClientRect().bottom : window.innerHeight;
    const visibleStart = Math.max(0, viewTop - listRect.top);
    const visibleEnd = Math.max(0, viewBottom - listRect.top);
    const start = Math.min(
      Math.max(0, count - 1),
      Math.max(0, Math.floor(visibleStart / rowHeight) - overscan),
    );
    const end = Math.min(
      count,
      Math.max(start, Math.ceil(visibleEnd / rowHeight) + overscan),
    );
    setRange((current) =>
      current.start === start && current.end === end ? current : { start, end },
    );
  }, [count, rowHeight, overscan, findScroller]);

  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(schedule);
      observer.observe(el);
      const scroller = findScroller(el);
      if (scroller) observer.observe(scroller);
    }
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
    };
  }, [update, findScroller]);

  return {
    ref,
    start: range.start,
    end: range.end,
    topPad: range.start * rowHeight,
    bottomPad: Math.max(0, (count - range.end) * rowHeight),
  };
}
