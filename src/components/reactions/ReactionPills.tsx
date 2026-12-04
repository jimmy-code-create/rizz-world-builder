import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { reactionHaptic, triggerReactionBurst } from "@/components/chat/ReactionBurst";
import { customReactionId, emojiMapOf, emojiReactionKey, useEmojiLookup } from "@/lib/emoji-shared";
import { EmojiGlyph, UnicodeGlyph } from "@/components/emoji/EmojiGlyph";
import { EmojiPicker, type EmojiPick } from "@/components/emoji/EmojiPicker";
import { AnimatedCount } from "@/components/ui/animated-count";
import { toast } from "@/lib/toast";
import type { SharedEmoji } from "@/lib/emoji-shared";

export type SharedReactionGroup = {
  /** A unicode glyph, or `ce:<emoji id>`. */
  key: string;
  count: number;
  mine: boolean;
  /** How many of the count were sent as Purify super reactions. */
  superCount?: number;
  mineSuper?: boolean;
};

/**
 * Every super reaction wears its own colour.
 *
 * The hue comes from the reaction key, so one cat is always aqua and another
 * always rose — the same way a chat tag keeps its colour — and a row of two
 * supers reads as two different reactions instead of one violet block.
 */
function superHue(key: string) {
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) % 360;
  }
  return hash;
}

/**
 * One pill row for the whole app.
 *
 * Posts, comments, chats and reels all end up here: a unicode pill draws its
 * glyph, a `ce:<id>` pill draws the custom image, and both show the same count
 * and the same "mine" fill. The row is a single line that scrolls sideways
 * instead of wrapping, so a popular post never pushes its own caption down.
 *
 * Order is fixed: supers first, then the biggest reaction, then the rest.
 * A super pill is still just a pill — its glyph, its count and its own colour.
 * No sparkle, no label, no trailing plus: reactions are added from the picker
 * that each surface already owns. Long-press opens who reacted.
 */
export function ReactionPills({
  groups,
  onToggle,
  onShowReactors,
  className,
  compact = false,
}: {
  groups: SharedReactionGroup[];
  onToggle: (key: string) => void;
  onShowReactors?: (key: string) => void;
  className?: string;
  compact?: boolean;
}) {
  const ids = useMemo(
    () => groups.map((group) => customReactionId(group.key)).filter(Boolean) as string[],
    [groups],
  );
  const lookup = useEmojiLookup(ids);
  const map = useMemo(() => emojiMapOf(lookup.data), [lookup.data]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The pill that just landed. Tapping a reaction used to swap the number with
  // no acknowledgement at all, which read as the app jumping the gun; the pop
  // plus the shared burst make the tap feel like it landed. Removing is quiet.
  const [pulse, setPulse] = useState<string | null>(null);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (pulseTimer.current) clearTimeout(pulseTimer.current);
    },
    [],
  );

  const celebrate = (event: React.MouseEvent<HTMLButtonElement>, group: SharedReactionGroup) => {
    if (group.mine) return;
    const rect = event.currentTarget.getBoundingClientRect();
    reactionHaptic();
    // Only a glyph can be thrown: a `ce:` key is an uploaded image and a cat
    // shortcode is a sticker, so those get the pill pop alone.
    if (!group.key.startsWith("ce:") && !group.key.startsWith(":")) {
      triggerReactionBurst({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        emoji: group.key,
      });
    }
    setPulse(group.key);
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    pulseTimer.current = setTimeout(() => setPulse(null), 480);
  };

  /**
   * The row keeps its order while it is on screen.
   *
   * It used to re-sort on every count change, so tapping a reaction made the
   * pills under the finger swap places — the "too fast, buggy" feeling. New
   * reactions are appended where an eye is not already looking: supers first,
   * then the loudest among the ones that just arrived.
   */
  const orderRef = useRef<string[]>([]);
  const ordered = useMemo(() => {
    const remaining = new Map(groups.map((group) => [group.key, group]));
    const next: SharedReactionGroup[] = [];
    for (const key of orderRef.current) {
      const group = remaining.get(key);
      if (group) {
        next.push(group);
        remaining.delete(key);
      }
    }
    const fresh = [...remaining.values()].sort(
      (a, b) =>
        Number((b.superCount ?? 0) > 0) - Number((a.superCount ?? 0) > 0) || b.count - a.count,
    );
    const result = [...next, ...fresh];
    orderRef.current = result.map((group) => group.key);
    return result;
  }, [groups]);

  // A reaction can arrive without a tap on this row: the picker above sends
  // one, and someone else's reaction is echoed live. The pill that turned mine
  // pops once, so the row acknowledges it even when the finger was elsewhere.
  const mineRef = useRef<Set<string>>(new Set());
  const mineReady = useRef(false);
  useEffect(() => {
    const mine = new Set(groups.filter((group) => group.mine).map((group) => group.key));
    const became = mineReady.current ? [...mine].filter((key) => !mineRef.current.has(key)) : [];
    mineRef.current = mine;
    mineReady.current = true;
    if (!became.length) return;
    setPulse(became[became.length - 1]);
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    pulseTimer.current = setTimeout(() => setPulse(null), 480);
  }, [groups]);

  if (!groups.length) return null;

  const start = (key: string) => {
    if (!onShowReactors) return;
    timer.current = setTimeout(() => onShowReactors(key), 450);
  };
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  return (
    <div
      className={cn(
        "reaction-pill-row -mx-1 flex items-center gap-1 overflow-x-auto px-1 py-1",
        className,
      )}
    >
      {ordered.map((group) => {
        const id = customReactionId(group.key);
        const emoji = id ? map.get(id) : undefined;
        const isSuper = (group.superCount ?? 0) > 0;
        const hue = isSuper ? superHue(group.key) : 0;
        return (
          <button
            key={group.key}
            type="button"
            onClick={(event) => {
              celebrate(event, group);
              onToggle(group.key);
            }}
            onPointerDown={() => start(group.key)}
            onPointerUp={stop}
            onPointerLeave={stop}
            onContextMenu={(event) => {
              event.preventDefault();
              onShowReactors?.(group.key);
            }}
            aria-pressed={group.mine}
            aria-label={`${group.count} ${group.key}${isSuper ? " super" : ""} reaction${group.mine ? ", yours" : ""}`}
            title={
              isSuper
                ? `Super reaction · ${group.count} · hold to see who reacted`
                : "Hold to see who reacted"
            }
            style={
              isSuper
                ? {
                    borderColor: `hsl(${hue} 85% 66% / ${group.mine ? 0.92 : 0.68})`,
                    backgroundColor: `hsl(${hue} 72% ${group.mine ? 24 : 17}%)`,
                    color: `hsl(${hue} 92% 84%)`,
                    boxShadow: `inset 0 0 0 1px hsl(${hue} 85% 80% / 0.14), 0 0 12px hsl(${hue} 90% 60% / 0.16)`,
                  }
                : undefined
            }
            className={cn(
              "reaction-chip inline-flex shrink-0 items-center rounded-[10px] border bg-clip-padding transition-[transform,background-color,border-color,color] duration-[220ms] ease-out active:scale-[0.96] motion-reduce:transition-none",
              pulse === group.key && "reaction-chip--pop",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              compact ? "h-[23px] gap-1 pl-1.5 pr-1.5 text-[10.5px]" : "h-[27px] gap-1.5 pl-2 pr-2 text-[11.5px]",
              isSuper
                ? "font-bold super-reaction-in"
                : group.mine
                  ? "border-primary/45 bg-primary/[0.10] font-semibold text-primary hover:bg-primary/[0.16]"
                  : "border-divider bg-foreground/[0.05] font-semibold text-[#e6e6e6] hover:border-divider hover:bg-foreground/[0.08]",
            )}
          >
            {id ? (
              <EmojiGlyph
                emoji={emoji}
                shortcode={emoji?.shortcode ?? "emoji"}
                className={compact ? "h-3.5 w-3.5" : "h-4 w-4"}
              />
            ) : (
              <UnicodeGlyph
                value={group.key}
                className={compact ? "text-[13px]" : "text-[15px]"}
                size={compact ? 13 : 15}
              />
            )}
            <span aria-hidden="true" className="h-2.5 w-px shrink-0 bg-current opacity-20" />
            <AnimatedCount
              value={group.count}
              format={(next) => formatReactionCount(next)}
              className="text-[10.5px] font-bold leading-none tabular-nums"
            />
          </button>
        );
      })}
    </div>
  );
}

/** The count never shows more than four digits inside a pill. */
function formatReactionCount(value: number) {
  if (value < 1000) return String(value);
  if (value < 10_000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return `${Math.round(value / 1000)}K`;
}

/**
 * The tray: the quick row plus the picker. `quick` is configurable per surface
 * (reels, chat, comments), which is the point of one component.
 */
export function ReactionTray({
  open,
  onOpenChange,
  quick,
  realmId,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quick: readonly string[];
  realmId?: string | null;
  onPick: (key: string) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);

  // Hover titles never appear on a phone, so the long-press reactors gesture
  // gets one visible hint the first time someone goes looking for more.
  const openPicker = () => {
    try {
      if (!localStorage.getItem("rizz:reaction-hint")) {
        localStorage.setItem("rizz:reaction-hint", "1");
        toast.info("Hold a reaction to see who reacted");
      }
    } catch {
      // Private mode: skip the hint rather than break the picker.
    }
    setPickerOpen(true);
  };

  const choosePick = (pick: EmojiPick) => {
    if (pick.kind === "unicode") onPick(pick.value);
    else onPick(emojiReactionKey(pick.emoji.id));
    onOpenChange(false);
  };

  return (
    <>
      {open ? (
        <div className="flex items-center gap-1 rounded-full border border-divider bg-card px-1.5 py-1 shadow-xl backdrop-blur">
          {quick.map((glyph) => (
            <button
              key={glyph}
              type="button"
              onClick={() => {
                onPick(glyph);
                onOpenChange(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full text-lg transition-transform hover:scale-110 active:scale-95"
              aria-label={glyph}
            >
              {glyph}
            </button>
          ))}
          <button
            type="button"
            onClick={openPicker}
            aria-label="More reactions"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-foreground/[0.08] text-muted-foreground hover:text-foreground"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <EmojiPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        realmId={realmId}
        title="React with"
        onPick={choosePick}
      />
    </>
  );
}

/** Groups raw rows into the shape the pills want. */
export function groupReactions(
  rows: Array<{ emoji: string; user_id: string; kind?: "normal" | "super" }>,
  userId?: string | null,
): SharedReactionGroup[] {
  const map = new Map<string, SharedReactionGroup>();
  for (const row of rows ?? []) {
    const group = map.get(row.emoji) ?? { key: row.emoji, count: 0, mine: false, superCount: 0 };
    const isSuper = row.kind === "super";
    group.count += 1;
    if (isSuper) group.superCount = (group.superCount ?? 0) + 1;
    if (userId && row.user_id === userId) {
      group.mine = true;
      if (isSuper) group.mineSuper = true;
    }
    map.set(row.emoji, group);
  }
  // A super reaction is the loudest thing on the row, so it leads.
  return [...map.values()].sort(
    (a, b) => Number((b.superCount ?? 0) > 0) - Number((a.superCount ?? 0) > 0) || b.count - a.count,
  );
}

export type { SharedEmoji };
