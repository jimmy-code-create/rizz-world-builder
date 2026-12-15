import { Link } from "@tanstack/react-router";
import { RizzPixelCat } from "@/components/date/RizzPixelCat";
import "./date.css";

/**
 * The Date discovery pill that replaced the Live chip on Reels.
 * One tap opens Rizz Date; the pixel cat keeps it in the mascot's voice.
 */
export function DateNowChip({
  className = "",
  variant = "surface",
}: {
  className?: string;
  variant?: "surface" | "video";
}) {
  return (
    <Link
      to="/date"
      aria-label="Open Rizz Date"
      className={`date-chip ${variant === "video" ? "date-chip--video" : ""} ${className}`}
    >
      <span className="date-chip__cat" aria-hidden="true">
        <RizzPixelCat mood="blush" size={24} />
      </span>
      <span className="date-chip__label">Date</span>
      <span className="date-chip__spark" aria-hidden="true" />
    </Link>
  );
}

export default DateNowChip;
