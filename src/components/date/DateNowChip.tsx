import { Link } from "@tanstack/react-router";
import { RizzPixelCat } from "@/components/date/RizzPixelCat";
import "./date.css";

/**
 * The Date discovery pill that replaced the Live chip on Reels.
 * One tap opens Rizz Date; on Reels the night cat dances on top of the pill.
 */
export function DateNowChip({
  className = "",
  variant = "surface",
}: {
  className?: string;
  variant?: "surface" | "video";
}) {
  const isVideo = variant === "video";
  return (
    <Link
      to="/date"
      aria-label="Open Rizz Date"
      className={`date-chip ${isVideo ? "date-chip--video" : ""} ${className}`}
    >
      <span className="date-chip__cat" aria-hidden="true">
        {isVideo ? (
          <RizzPixelCat mood="hype" size={36} dance />
        ) : (
          <RizzPixelCat mood="blush" size={24} />
        )}
      </span>
      <span className="date-chip__label">Date</span>
      <span className="date-chip__spark" aria-hidden="true" />
    </Link>
  );
}

export default DateNowChip;
