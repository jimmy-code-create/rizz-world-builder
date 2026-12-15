import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** The one back button for the whole Date flow: round, soft, springy press. */
export function DateBackButton({
  onBack,
  label = "Back",
  className,
}: {
  onBack: () => void;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={cn("date-back-btn", className)}
      onClick={onBack}
      aria-label={label}
    >
      <ChevronLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}
