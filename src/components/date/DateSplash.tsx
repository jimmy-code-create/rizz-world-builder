import { useEffect, useRef, useState } from "react";
import { Mars, Venus } from "lucide-react";
import { cn } from "@/lib/utils";

const TITLE = "RIZZ DATE";

/**
 * Entry splash shown after tapping the heart icon.
 *
 * White letters ride a gentle sine wave. A pink Venus icon and a blue Mars
 * icon float in a slow orbit beside the title and glow where they cross.
 * After about 1.6s the letters fade out one by one and the splash hands over
 * to onboarding. Tap anywhere to skip. Reduced motion shows it still.
 */
export function DateSplash({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);
  const doneRef = useRef(false);
  const skipTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (skipTimerRef.current !== null) window.clearTimeout(skipTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      const timer = window.setTimeout(onDone, 500);
      return () => window.clearTimeout(timer);
    }
    const leaveTimer = window.setTimeout(() => setLeaving(true), 1600);
    const doneTimer = window.setTimeout(() => {
      setGone(true);
      onDone();
    }, 2300);
    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  if (gone) return null;

  const skip = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    setGone(true);
    setLeaving(true);
    skipTimerRef.current = window.setTimeout(onDone, 180);
  };

  return (
    <button
      type="button"
      className={cn("date-splash", leaving && "is-leaving")}
      onClick={skip}
      aria-label="Rizz Date. Tap to skip."
    >
      <span className="date-splash__orbit" aria-hidden="true">
        <span className="date-orbit-dot date-orbit-dot--venus">
          <Venus className="h-7 w-7" strokeWidth={2} />
        </span>
        <span className="date-orbit-dot date-orbit-dot--mars">
          <Mars className="h-7 w-7" strokeWidth={2} />
        </span>
        <span className="date-orbit-dot date-orbit-dot--star" />
      </span>
      <span className="date-splash__title" aria-hidden="true">
        {TITLE.split("").map((char, index) => (
          <span
            key={index}
            className={cn("date-splash__letter", char === " " && "is-space")}
            style={{ animationDelay: `${index * 60}ms` }}
          >
            {char === " " ? "\u00A0" : char}
          </span>
        ))}
      </span>
      <span className="date-splash__sub">Random dates, real people</span>
      <span className="date-splash__skip">Tap to skip</span>
    </button>
  );
}
