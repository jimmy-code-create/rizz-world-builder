import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, CornerUpLeft, MoreHorizontal, SmilePlus } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SwipeableMessage } from "@/components/chat/SwipeToReply";
import { nameColorFor } from "@/lib/chat-appearance";

export type MessageRowAuthor = {
  /** Author user id — only used to pick a stable, readable name colour. */
  id?: string | null;
  name: string;
  /** The @handle shown above the first incoming message in a DM group. */
  username?: string | null;
  avatarUrl?: string | null;
  accentColor?: string | null;
};

export type MessageRowProps = {
  id: string;
  author: MessageRowAuthor;
  /** Local clock label, e.g. "5:25 PM". Shown when the bubble is tapped. */
  time: string;
  /** First message of an author burst: shows the @handle above the bubble. */
  startsGroup: boolean;
  /**
   * Last message of an author burst. In the DM transcript the avatar belongs
   * to this row, not the first one — the face sits at the bottom of the pile.
   */
  endsGroup?: boolean;
  /**
   * `flat` is the Discord-style row realms and groups use. `dm` is the
   * TikTok/Instagram-style transcript: both sides are bubbles, incoming bubbles
   * are charcoal and outgoing bubbles are solid lime.
   */
  variant?: "flat" | "dm";
  /** In the DM variant: draw the bubble on the right and fill it with accent. */
  mine?: boolean;
  /** A media/card-only message: the card owns its own charcoal frame. */
  card?: boolean;
  /**
   * The message is only emoji (count of them): no bubble at all, the glyphs
   * render large on the plain background, Discord-style.
   */
  emojiOnlyCount?: number | null;
  /**
   * The content is a picture, GIF, video or reel. It renders as the media
   * itself on the plain background — no bubble fill, padding or radius — with
   * the caption and time tucked underneath on the sender's side.
   */
  media?: boolean;
  /** An unsent message. Consecutive unsent rows are collapsed by the route. */
  unsent?: boolean;
  /** How many consecutive unsent messages the collapsed row represents. */
  unsentCount?: number;
  /** Read receipt shown under the newest outgoing message. */
  receipt?: "Sending" | "Sent" | "Seen" | null;
  /** A failed optimistic send: red ! beside the bubble, tap to retry. */
  failed?: boolean;
  onRetry?: () => void;
  /**
   * The quoted message this one answers, drawn above the bubble. In DMs the
   * composer's reply strip and the row's quote are the same sliver of context,
   * so it lives outside the bubble instead of repeating inside it.
   */
  quote?: ReactNode;
  /** Renders under the body, outside the bubble (reaction chips, receipts). */
  below?: ReactNode;
  /**
   * Play the arrival fade. Off for every row except the newest one, so opening
   * a long thread does not start one animation per message.
   */
  animateIn?: boolean;
  /** A drawer/menu is open for this row — raise it above its neighbours. */
  lifted?: boolean;
  /** Notification deep link or jump-to landed here. */
  highlighted?: boolean;
  /** The message mentions the signed-in user (lime wash + lime rail). */
  mentionsMe?: boolean;
  /** Tap on the avatar or name opens the profile card. */
  onAuthorClick?: (event: React.MouseEvent) => void;
  /**
   * Long-press anywhere in the row opens this message's actions — the same
   * whole-row gesture realm chat has, so pressing the avatar, the name, a photo
   * or the empty space beside a short line all work.
   */
  onLongPress?: () => void;
  /** Swipe right on a message to quote it in the composer. */
  onSwipeReply?: () => void;
  /**
   * Mouse-only hover toolbar, like Discord's: a smiley that opens the reaction
   * picker and a “more” button that opens the actions. Both fall back to the
   * long-press sheet on touch, where there is nothing to hover.
   */
  onQuickReact?: () => void;
  onMoreActions?: () => void;
  /** Small badges beside the name (BOT, PINNED…). */
  badges?: ReactNode;
  className?: string;
  children: ReactNode;
};

/**
 * One chat row — avatar, name and time in a gutter, then the message body.
 * The two variants share everything else: the whole-row long press, the swipe
 * reply, the hover toolbar and the lift/highlight states.
 */
function MessageRowBase({
  id,
  author,
  time,
  startsGroup,
  endsGroup,
  variant = "flat",
  mine = false,
  card = false,
  emojiOnlyCount = null,
  media = false,
  unsent = false,
  unsentCount = 1,
  receipt = null,
  failed = false,
  onRetry,
  quote,
  below,
  animateIn = false,
  lifted = false,
  highlighted = false,
  mentionsMe = false,
  onAuthorClick,
  onLongPress,
  onSwipeReply,
  onQuickReact,
  onMoreActions,
  badges,
  className = "",
  children,
}: MessageRowProps) {
  const initial = (author.name || "?").charAt(0).toUpperCase();
  const color = nameColorFor(author.id ?? null, author.accentColor ?? null);
  const isDm = variant === "dm";
  const groupEnds = endsGroup ?? startsGroup;
  const [showTime, setShowTime] = useState(false);
  const timeTimer = useRef<number | null>(null);
  const suppressTap = useRef(false);

  useEffect(
    () => () => {
      if (timeTimer.current !== null) window.clearTimeout(timeTimer.current);
    },
    [],
  );

  // Whole-row long press. A 320ms hold with a 20px movement allowance: finger
  // jitter on a phone is well under that, while a scroll drag always crosses it
  // and cancels — so scrolling a conversation never pops a menu open.
  const pressTimer = useRef<number | null>(null);
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);
  const clearPress = () => {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
    pressOrigin.current = null;
  };
  const startPress = (event: React.PointerEvent) => {
    if (!onLongPress) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    // Controls inside the row own their presses (profile links, media, the
    // reaction bar, an embed button…).
    if ((event.target as HTMLElement).closest("button, a, input, textarea, [data-interactive]"))
      return;
    clearPress();
    suppressTap.current = false;
    const target = event.target as HTMLElement;
    pressOrigin.current = { x: event.clientX, y: event.clientY };
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = null;
      // A horizontal swipe cancels the hold even when it started slowly.
      if (target.closest('[data-swipe-active="true"]')) return;
      // The release after a long press must not also toggle the timestamp.
      suppressTap.current = true;
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        try {
          navigator.vibrate(35);
        } catch {
          // Vibration is a nicety; a device without it must not break the tap.
        }
      }
      onLongPress();
    }, 320);
  };
  const movePress = (event: React.PointerEvent) => {
    const origin = pressOrigin.current;
    if (!origin) return;
    if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 20) clearPress();
  };

  const toggleTime = () => {
    if (suppressTap.current) {
      suppressTap.current = false;
      return;
    }
    if (timeTimer.current !== null) window.clearTimeout(timeTimer.current);
    setShowTime((visible) => {
      if (visible) return false;
      timeTimer.current = window.setTimeout(() => setShowTime(false), 2200);
      return true;
    });
  };

  const onBubbleClick = (event: React.MouseEvent) => {
    // Links, buttons, media and cards keep their own tap behaviour.
    if (
      (event.target as HTMLElement).closest(
        "a, button, input, textarea, select, [data-interactive], [contenteditable='true'], .chat-media-frame, .chat-file-card, .chat-poll-card",
      )
    )
      return;
    if (unsent) return;
    toggleTime();
  };

  const hoverActions = (onQuickReact || onMoreActions || onSwipeReply) && (
    <div className="chat-hover-actions">
      {onSwipeReply && (
        <button
          type="button"
          data-interactive="true"
          onClick={(event) => {
            event.stopPropagation();
            onSwipeReply();
          }}
          aria-label="Reply"
          title="Reply"
        >
          <CornerUpLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {onQuickReact && (
        <button
          type="button"
          data-interactive="true"
          onClick={(event) => {
            event.stopPropagation();
            onQuickReact();
          }}
          aria-label="Add reaction"
          title="Add reaction"
        >
          <SmilePlus className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {onMoreActions && (
        <button
          type="button"
          data-interactive="true"
          onClick={(event) => {
            event.stopPropagation();
            onMoreActions();
          }}
          aria-label="More message actions"
          title="More"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );

  const pressProps = {
    onPointerDown: startPress,
    onPointerMove: movePress,
    onPointerUp: clearPress,
    onPointerCancel: clearPress,
    onContextMenu: onLongPress
      ? (event: React.MouseEvent) => {
          if ((event.target as HTMLElement).closest("a, input, textarea, button")) return;
          event.preventDefault();
          onLongPress();
        }
      : undefined,
  };

  if (isDm) {
    const authorHandle = author.username?.replace(/^@/, "").trim();
    const unsentLabel =
      unsentCount > 1 ? `${unsentCount} messages unsent` : "This message was unsent";

    return (
      <SwipeableMessage onReply={onSwipeReply ?? (() => {})} disabled={!onSwipeReply}>
        <div
          id={`msg-${id}`}
          {...pressProps}
          className={`dm-row relative ${mine ? "dm-row--mine" : "dm-row--theirs"} ${
            startsGroup ? "dm-row--group-start" : "dm-row--continues"
          } ${groupEnds ? "dm-row--group-end" : "dm-row--has-next"} ${
            lifted ? "z-[41]" : ""
          } ${highlighted ? "chat-jump-highlight" : ""} ${
            mentionsMe ? "realm-message--mentions-me" : ""
          } ${animateIn ? "chat-row-enter" : ""} ${className}`}
        >
          {hoverActions}

          {!mine ? (
            groupEnds ? (
              <button
                type="button"
                data-interactive="true"
                onClick={onAuthorClick}
                className="dm-row__avatar shrink-0 rounded-full active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label={`View ${author.name}'s profile`}
              >
                <Avatar className="h-7 w-7">
                  <AvatarImage src={author.avatarUrl ?? undefined} />
                  <AvatarFallback className="bg-surface-2 text-[11px] font-semibold text-foreground">
                    {initial}
                  </AvatarFallback>
                </Avatar>
              </button>
            ) : (
              <span aria-hidden="true" className="dm-row__avatar-spacer" />
            )
          ) : null}

          {mine && failed ? (
            <button
              type="button"
              data-interactive="true"
              onClick={(event) => {
                event.stopPropagation();
                onRetry?.();
              }}
              className="dm-row__failed shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
              aria-label="Message failed to send. Tap to retry."
              title="Tap to retry"
            >
              <AlertCircle aria-hidden="true" />
            </button>
          ) : null}

          <div
            className={`dm-stack ${mine ? "dm-stack--mine" : ""} ${media ? "dm-stack--media" : ""}`}
          >
            {!mine && startsGroup && authorHandle ? (
              <span className="dm-row__handle">@{authorHandle}</span>
            ) : null}

            {quote && !unsent ? quote : null}

            {media && !unsent ? (
              <div className="dm-media" onClick={onBubbleClick}>
                {children}
                <span className="dm-media__time">{time}</span>
              </div>
            ) : (
              <div
                className={`dm-bubble ${mine ? "dm-bubble--mine" : "dm-bubble--in"} ${
                  card ? "dm-bubble--card" : ""
                } ${unsent ? "dm-bubble--unsent" : ""} ${
                  emojiOnlyCount ? "dm-bubble--emoji-only" : ""
                }`}
                data-emoji-count={emojiOnlyCount ?? undefined}
                onClick={onBubbleClick}
              >
                {unsent ? (
                  <span className="dm-unsent">{unsentLabel}</span>
                ) : (
                  <>
                    {showTime ? (
                      <span className="dm-bubble__time" role="status">
                        {time}
                      </span>
                    ) : null}
                    {children}
                  </>
                )}
              </div>
            )}

            {below ? <div className="dm-below">{below}</div> : null}
            {receipt && !unsent ? (
              <span className={`dm-receipt dm-receipt--${receipt.toLowerCase()}`}>{receipt}</span>
            ) : null}
          </div>
        </div>
      </SwipeableMessage>
    );
  }

  return (
    <SwipeableMessage onReply={onSwipeReply ?? (() => {})} disabled={!onSwipeReply}>
      <div
        id={`msg-${id}`}
        {...pressProps}
        className={`realm-message relative ${startsGroup ? "realm-message--group-start" : ""} ${
          lifted ? "z-[41]" : ""
        } ${highlighted ? "chat-jump-highlight" : ""} ${
          mentionsMe ? "realm-message--mentions-me" : ""
        } ${animateIn ? "chat-row-enter" : ""} ${className}`}
      >
        {hoverActions}
        {startsGroup ? (
          <button
            type="button"
            data-interactive="true"
            onClick={onAuthorClick}
            className="shrink-0 rounded-full transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-95"
            aria-label={`View ${author.name}'s profile`}
          >
            <Avatar className="h-10 w-10 shrink-0 cursor-pointer hover:opacity-90">
              <AvatarImage src={author.avatarUrl ?? undefined} />
              <AvatarFallback className="bg-primary text-xs font-bold text-primary-foreground">
                {initial}
              </AvatarFallback>
            </Avatar>
          </button>
        ) : (
          // Same author: the gutter carries the time on hover instead of an avatar.
          <span aria-hidden="true" className="realm-message__time">
            {time}
          </span>
        )}
        <div className="min-w-0 flex-1">
          {startsGroup && (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              {onAuthorClick ? (
                <button
                  type="button"
                  data-interactive="true"
                  onClick={onAuthorClick}
                  className="cursor-pointer text-left text-[15px] font-bold hover:underline"
                  style={{ color }}
                >
                  {author.name}
                </button>
              ) : (
                <span className="text-[15px] font-bold" style={{ color }}>
                  {author.name}
                </span>
              )}
              {badges}
              <span className="text-[11px] text-muted-foreground">{time}</span>
            </div>
          )}
          {children}
        </div>
      </div>
    </SwipeableMessage>
  );
}

/**
 * Memoized on purpose: the composer's draft lives one level up, so a keystroke
 * re-renders the screen. With this wrapper the rows bail out on equal props, and
 * typing costs nothing in the message list.
 */
export const MessageRow = memo(MessageRowBase);
