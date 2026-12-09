"use client";

import { useRouter } from "@tanstack/react-router";
import { useCallback } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/i18n";
import type { AggregatedCard } from "@/lib/notifications-aggregation";
import { EmojiText } from "@/components/emoji/EmojiText";

const CTA_LABEL: Record<string, string> = {
  dm: "Reply",
  message: "Reply",
  voice_room: "Join",
  call: "Join",
  mention: "Open",
  group_mention: "Open",
};

type NotificationRowProps = {
  card: AggregatedCard;
  /** Where tapping the row goes (newest event's target). */
  target_url: string | null;
  /** Mark the underlying events read without navigating. */
  onTap?: (card: AggregatedCard) => void;
};

/** Summary with the @names picked out in the foreground, Discord-style. */
function SummaryText({ summary, unread }: { summary: string; unread: boolean }) {
  const parts = summary.split(/(@[\w.]+)/g);
  return (
    <p className="text-[13.5px] leading-snug">
      {parts.map((part, i) =>
        part.startsWith("@") ? (
          <span key={i} className="font-bold text-foreground">
            {part}
          </span>
        ) : (
          <span
            key={i}
            className={unread ? "font-medium text-foreground/80" : "text-muted-foreground"}
          >
            {part}
          </span>
        ),
      )}
    </p>
  );
}

export function NotificationRow({ card, target_url, onTap }: NotificationRowProps) {
  const router = useRouter();

  const handleTap = useCallback(() => {
    onTap?.(card);
    if (target_url && typeof target_url === "string" && target_url.startsWith("/")) {
      // `push` keeps query-string deep links intact (message ids, comments).
      router.history.push(target_url);
    }
    try {
      navigator.vibrate?.([25]);
    } catch {
      // Vibration is best-effort.
    }
  }, [card, target_url, router, onTap]);

  const cta = CTA_LABEL[card.type] ?? "View";
  const showBody =
    card.body &&
    card.body.trim().length > 0 &&
    !["reaction", "story_reaction", "like"].includes(card.type);
  const avatarCount = card.actorAvatars.length;
  const visibleActors = avatarCount > 0 ? card.actors.slice(0, 2) : [null];
  const extraActors = Math.max(0, card.actors.length - 2);

  return (
    <div
      className={cn(
        "group relative flex w-full items-start gap-3 px-3 py-3 text-left transition-colors duration-150",
        card.unread ? "bg-primary/[0.05]" : "hover:bg-foreground/[0.04]",
        target_url ? "cursor-pointer" : "",
      )}
      onClick={handleTap}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          handleTap();
        }
      }}
    >
      <div className="flex shrink-0 items-center -space-x-2.5 pt-0.5">
        {visibleActors.map((actor, index) => {
          const src = card.actorAvatars[index] ?? null;
          const name = card.actorNames[index] || actor || "?";
          return (
            <Avatar key={actor ?? `unknown-${index}`} className="h-10 w-10 ring-2 ring-background">
              <AvatarImage src={src ?? undefined} alt="" />
              <AvatarFallback className="bg-surface-2 text-[12px] font-bold text-muted-foreground">
                {name.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          );
        })}
        {extraActors > 0 && (
          <span className="relative grid h-10 w-10 place-items-center rounded-full bg-surface-2 text-[11px] font-extrabold text-muted-foreground ring-2 ring-background">
            +{extraActors}
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <SummaryText summary={card.summary} unread={card.unread} />
        {showBody && card.body && (
          <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-muted-foreground">
            <EmojiText text={card.body} />
          </p>
        )}
        <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
          {card.unread && (
            <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
          )}
          {formatRelativeTime(card.newestAt)}
        </p>
      </div>

      <span className="mt-0.5 shrink-0 rounded-full border border-divider px-3 py-1.5 text-[11px] font-bold text-foreground transition-colors group-hover:border-primary/50 group-hover:text-primary">
        {cta}
      </span>
    </div>
  );
}
