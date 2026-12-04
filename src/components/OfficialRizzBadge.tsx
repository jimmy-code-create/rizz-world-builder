import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The house account's mark: a filled check beside the name plus a SYSTEM tag,
 * the way Discord marks a bot. One badge, one meaning — it is only ever drawn
 * for RIZZ HQ, so the tag cannot be earned, bought or worn by a person.
 */
export function OfficialRizzBadge({
  withTag = true,
  className,
}: {
  /** Drop the SYSTEM pill where the row is already tight (e.g. a message bubble). */
  withTag?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-[5px] whitespace-nowrap align-middle",
        className,
      )}
    >
      <span className="official-check" role="img" aria-label="Verified RIZZ HQ">
        <BadgeCheck aria-hidden="true" />
      </span>
      {withTag ? <span className="official-system-tag">SYSTEM</span> : null}
    </span>
  );
}
