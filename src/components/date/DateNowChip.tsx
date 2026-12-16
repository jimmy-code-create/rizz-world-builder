import { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { RizzPixelCat } from "@/components/date/RizzPixelCat";
// @ts-expect-error -- plain JS mascot rig, types live in its JSDoc.
import { createRizzDateCat } from "./rizz-date-cat.js";
import "./date.css";

/**
 * The Date discovery pill that replaced the Live chip on Reels.
 * One tap opens Rizz Date. On Reels the animated black kitten perches on the
 * pill's top edge in a sibling layer, so it never shifts the pill and a tap on
 * the cat plays with it instead of navigating.
 */
export function DateNowChip({
  className = "",
  variant = "surface",
}: {
  className?: string;
  variant?: "surface" | "video";
}) {
  const isVideo = variant === "video";
  const mascotHostRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!isVideo || !mascotHostRef.current) return;
    const cat = createRizzDateCat();
    cat.mount(mascotHostRef.current);
    return () => cat.destroy();
  }, [isVideo]);

  if (!isVideo) {
    return (
      <Link to="/date" aria-label="Open Rizz Date" className={`date-chip ${className}`}>
        <span className="date-chip__cat" aria-hidden="true">
          <RizzPixelCat mood="blush" size={24} />
        </span>
        <span className="date-chip__label">Date</span>
        <span className="date-chip__spark" aria-hidden="true" />
      </Link>
    );
  }

  return (
    <span className={`date-chip-wrap ${className}`}>
      <Link to="/date" aria-label="Open Rizz Date" className="date-chip date-chip--video">
        <span className="date-chip__label">Date</span>
        <span className="date-chip__spark" aria-hidden="true" />
      </Link>
      <span ref={mascotHostRef} className="date-chip__mascot" />
    </span>
  );
}

export default DateNowChip;
