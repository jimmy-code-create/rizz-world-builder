import { useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  CalendarCheck,
  Flame,
  Guitar,
  Heart,
  MessageCircle,
  Music4,
  Timer,
  Trophy,
} from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { RizzPixelCat } from "@/components/date/RizzPixelCat";
import { cn } from "@/lib/utils";
// Numbers use tabular figures (font-variant-numeric: tabular-nums).
import type { DatePartner } from "@/lib/date-roulette";
import type { DateStats } from "@/lib/date-stats";

function useCountUp(target: number, durationMs = 900): number {
  const [value, setValue] = useState(0);
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (target === 0) {
      setValue(0);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);
  return value;
}

function formatAvg(sec: number): string {
  if (!sec) return "—";
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, "0")}s`;
}

function formatReply(sec: number | null): string {
  if (sec === null) return "—";
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m ${sec % 60}s`;
}

/** Full profile card plus the "Rizz stats" grid, built from real date data. */
export function DateProfileStats({
  self,
  stats,
  musicTag,
  className,
}: {
  self: DatePartner;
  stats: DateStats;
  musicTag?: string | null;
  className?: string;
}) {
  const dates = useCountUp(stats.datesDone);
  const avgSec = useCountUp(stats.avgChatSec);
  const streak = useCountUp(stats.streakDays);
  const xp = useCountUp(stats.xp);
  const cityLine = [self.flag, self.city].filter(Boolean).join(" ");
  const vibes = (self.vibes?.length ? self.vibes : self.interests ?? []).slice(0, 5);

  return (
    <section className={cn("date-profile-card", className)} aria-label="Your Date profile">
      <div className="date-profile-card__top">
        <UserAvatar src={self.avatarUrl ?? undefined} fallback={self.name} size={56} />
        <div className="date-profile-card__who">
          <p className="date-profile-card__name">
            {self.name}
            {self.age ? `, ${self.age}` : ""}
            <BadgeCheck className="h-4 w-4" aria-hidden="true" />
          </p>
          {cityLine && <p className="date-profile-card__place">{cityLine}</p>}
          {self.username && <p className="date-profile-card__handle">@{self.username}</p>}
        </div>
        <span className="date-profile-card__rank">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          {stats.rank}
        </span>
      </div>

      {vibes.length > 0 && (
        <div className="date-chip-row">
          {vibes.map((tag) => (
            <span key={tag} className="date-chip-tag">
              {tag}
            </span>
          ))}
          {musicTag && (
            <span className="date-chip-tag date-chip-tag--soft">
              <Music4 className="h-3 w-3" aria-hidden="true" />
              {musicTag}
            </span>
          )}
        </div>
      )}
      {self.bio && <p className="date-profile-card__bio">{self.bio}</p>}

      <div className="date-stats-grid date-stats-grid--profile">
        <div>
          <CalendarCheck className="h-4 w-4" aria-hidden="true" />
          <strong>{dates}</strong>
          <span>Dates done</span>
        </div>
        <div>
          <Timer className="h-4 w-4" aria-hidden="true" />
          <strong>{formatAvg(avgSec)}</strong>
          <span>Avg chat</span>
        </div>
        <div>
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <strong>{formatReply(stats.avgReplySec)}</strong>
          <span>Reply speed</span>
        </div>
        <div>
          <Flame className="h-4 w-4" aria-hidden="true" />
          <strong>{streak}d</strong>
          <span>Streak</span>
        </div>
        <div>
          <Heart className="h-4 w-4" aria-hidden="true" />
          <strong>{stats.matches}</strong>
          <span>Sparks</span>
        </div>
        <div>
          <Guitar className="h-4 w-4" aria-hidden="true" />
          <strong>{xp} XP</strong>
          <span>{stats.rank} progress {stats.rankProgress}%</span>
        </div>
      </div>

      <div className="date-vibe-bars">
        {(
          [
            ["Kindness", stats.kindness],
            ["Humor", stats.humor],
            ["Chemistry", stats.chemistry],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="date-vibe-bar">
            <span>{label}</span>
            <span className="date-vibe-bar__track" aria-hidden="true">
              <span style={{ width: `${value}%` }} />
            </span>
            <strong>{stats.datesDone ? value : "—"}</strong>
          </div>
        ))}
      </div>

      <div className="date-challenge">
        <RizzPixelCat mood="proud" size={44} />
        <p>
          <strong>Today&apos;s Rizz challenge</strong>
          <span>{stats.challenge.text}</span>
        </p>
        <span className={cn("date-challenge__state", stats.challenge.done && "is-done")}>
          {stats.challenge.done ? "Done" : "Open"}
        </span>
      </div>
    </section>
  );
}
