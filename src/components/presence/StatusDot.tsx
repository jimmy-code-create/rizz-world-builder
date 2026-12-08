import { type ReactNode, useId, useState } from "react";
import { Plus } from "lucide-react";
import { CatEmoji } from "@/components/emoji/CatEmoji";
import { FluentEmoji } from "@/components/emoji/FluentEmoji";
import { catNameForShortcode } from "@/components/emoji/cat-emoji-manifest";
import { statusLabel, usePresence, type PublicPresence } from "@/lib/presence";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Discord-style status icons:
 * - Online: solid vibrant emerald/green dot
 * - Idle: amber crescent moon 🌙 cutout
 * - Do Not Disturb: red circle with horizontal white minus sign (-)
 * - Invisible/Offline: grey ring with hollow centre
 */
export function StatusIcon({
  status,
  size = 12,
  className = "",
}: {
  status: PublicPresence;
  size?: number;
  className?: string;
}) {
  const rawId = useId();
  const cutoutId = `status-cutout-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const svgProps = {
    width: size,
    height: size,
    viewBox: "0 0 16 16",
    fill: "none",
    xmlns: "http://www.w3.org/2000/svg",
    className: `shrink-0 ${className}`,
  } as const;
  const maskProps = {
    id: cutoutId,
    maskUnits: "userSpaceOnUse",
    maskContentUnits: "userSpaceOnUse",
    x: 0,
    y: 0,
    width: 16,
    height: 16,
  } as const;

  switch (status) {
    case "online":
      return (
        <svg {...svgProps} aria-label="Online">
          <circle cx="8" cy="8" r="8" style={{ fill: "var(--presence-online)" }} />
        </svg>
      );
    case "idle":
      return (
        <svg {...svgProps} aria-label="Idle">
          {/* Crescent moon punched out of the amber disc */}
          <mask {...maskProps}>
            <rect width="16" height="16" fill="#ffffff" />
            <path d="M13.6 10.35A5.4 5.4 0 0 1 6.1 2.9a6.3 6.3 0 1 0 7.5 7.45Z" fill="#000000" />
          </mask>
          <circle cx="8" cy="8" r="8" style={{ fill: "var(--presence-idle)" }} mask={`url(#${cutoutId})`} />
        </svg>
      );
    case "dnd":
      return (
        <svg {...svgProps} aria-label="Do Not Disturb">
          {/* Minus bar punched out of the red disc */}
          <mask {...maskProps}>
            <rect width="16" height="16" fill="#ffffff" />
            <rect x="3" y="7" width="10" height="2" rx="1" fill="#000000" />
          </mask>
          <circle cx="8" cy="8" r="8" style={{ fill: "var(--presence-dnd)" }} mask={`url(#${cutoutId})`} />
        </svg>
      );
    case "invisible":
    case "offline":
    default:
      return (
        <svg {...svgProps} aria-label="Offline">
          <circle cx="8" cy="8" r="7" style={{ stroke: "var(--presence-offline)" }} strokeWidth="2" fill="none" />
        </svg>
      );
  }
}

/**
 * Dot + word, the one shape presence takes everywhere it is shown: DM rows, the
 * DM header, profiles and member lists. Colours come from the presence tokens,
 * so light and dark both stay legible and nothing invents a new hex.
 */
export function PresenceWord({
  status,
  className = "",
  size = 11,
}: {
  status: PublicPresence;
  className?: string;
  size?: number;
}) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 text-[12px] font-medium text-muted-foreground ${className}`}>
      <StatusIcon status={status} size={size} />
      <span className="truncate">{statusLabel(status)}</span>
    </span>
  );
}

/**
 * Small presence indicator. Rendered with Discord-standard custom vector icons.
 * `size` and `ring` exist for headers and avatar badges.
 */
export function StatusDot({
  status,
  className = "",
  size = 12,
  ring = true,
}: {
  status: PublicPresence;
  className?: string;
  size?: number;
  ring?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={`inline-grid place-items-center shrink-0 rounded-full ${
        ring ? "ring-2 ring-background" : ""
      } ${className}`}
      style={{ width: size, height: size }}
    >
      <StatusIcon status={status} size={size} />
    </span>
  );
}

/**
 * A tappable presence dot: tap (or long-press, which resolves to a tap on
 * release) opens a small popover with the status, the custom status and
 * when it clears. Nothing renders broken when no status is set.
 */
export function StatusDotButton({
  userId,
  username,
  status,
  isSelf,
  size = 12,
  className = "",
}: {
  userId: string;
  username?: string | null;
  status: PublicPresence;
  isSelf?: boolean;
  size?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  // Lazy: a closed dot subscribes to nothing. Voice tiles render one dot
  // per member, so eager queries here multiplied into a fan-out storm.
  const row = usePresence(open ? userId : undefined);
  // Invisible users read as offline to everyone but themselves.
  const hidden = !!row && !isSelf && row.status === "invisible";
  const expired =
    !!row?.custom_status_expires_at &&
    new Date(row.custom_status_expires_at).getTime() <= Date.now();
  const custom =
    !row || hidden || expired
      ? null
      : row.custom_status_emoji || row.custom_status_text
        ? {
            emoji: row.custom_status_emoji,
            text: row.custom_status_text,
            expiresAt: row.custom_status_expires_at,
          }
        : null;

  const who = username ? `@${username}` : "This user";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${who} is ${statusLabel(status)}. Show status`}
          aria-expanded={open}
          onClick={(event) => event.stopPropagation()}
          className={`grid place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${className}`}
        >
          <StatusIcon status={status} size={size} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="center"
        className="w-60 rounded-2xl border-divider bg-surface-2 p-3"
      >
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <StatusIcon status={status} size={14} />
          {who} · {statusLabel(status)}
        </p>
        {custom ? (
          <>
            <div className="mt-1.5 text-[13px]">
              <CustomStatusLine status={custom} className="text-muted-foreground" />
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {expiryLabel(custom.expiresAt)}
            </p>
          </>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">No custom status set.</p>
        )}
      </PopoverContent>
    </Popover>
  );
}

function expiryLabel(expiresAt: string | null): string {
  if (!expiresAt) return "Stays on until cleared.";
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return "Clearing…";
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `Clears in ${minutes}m.`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Clears in ${hours}h.`;
  return "Clears today.";
}

function PillEmoji({ emoji, size = 16 }: { emoji: string; size?: number }) {
  const catName = catNameForShortcode(emoji);
  if (catName) return <CatEmoji name={catName} size={size} animate={false} />;
  return <FluentEmoji glyph={emoji} size={size} fallbackGlyph />;
}

/**
 * <StatusPill>: the status line under @handle. Rounded-full pill, emoji +
 * truncated text, no thought-bubble tail. The owner taps to edit (opens the
 * status sheet); everyone else gets a popover with the full text + expiry.
 * Empty + owner = dashed "+ Set status" pill. Renders nothing otherwise.
 */
export function StatusPill({
  emoji,
  text,
  expiresAt,
  onActivate,
  emptyLabel,
  className = "",
}: {
  emoji?: string | null;
  text?: string | null;
  expiresAt?: string | null;
  onActivate?: () => void;
  emptyLabel?: string | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  if (!emoji && !text) {
    if (emptyLabel == null || !onActivate) return null;
    return (
      <button
        type="button"
        onClick={onActivate}
        aria-label={emptyLabel}
        className={`status-bubble-in inline-flex max-w-[min(70vw,20rem)] items-center gap-1.5 rounded-full border border-dashed border-divider bg-transparent px-2.5 py-1.5 text-left text-[13px] text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${className}`}
      >
        <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="truncate">{emptyLabel}</span>
      </button>
    );
  }
  const inner = (
    <>
      {emoji && <PillEmoji emoji={emoji} />}
      {text && (
        <span className="min-w-0 truncate text-[13px] leading-tight text-foreground">{text}</span>
      )}
    </>
  );
  const pillCls = `status-bubble-in inline-flex max-w-[min(70vw,20rem)] items-center gap-1.5 rounded-full border border-divider bg-surface-2 px-2.5 py-1.5 text-left ${className}`;
  if (onActivate) {
    return (
      <button
        type="button"
        onClick={onActivate}
        aria-label={text ? `Edit status: ${text}` : "Edit status"}
        className={`${pillCls} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
      >
        {inner}
      </button>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={text ? `Show full status: ${text}` : "Show full status"}
          aria-expanded={open}
          className={`${pillCls} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
        >
          {inner}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        className="w-64 rounded-2xl border-divider bg-surface-2 p-3"
      >
        <span className="flex items-start gap-2 text-sm">
          {emoji && <PillEmoji emoji={emoji} size={20} />}
          {text && (
            <span className="min-w-0 flex-1 whitespace-pre-wrap break-words leading-snug text-foreground">
              {text}
            </span>
          )}
        </span>
        <span className="mt-1 block text-[11px] text-muted-foreground">
          {expiryLabel(expiresAt ?? null)}
        </span>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The status emoji badge pinned to the avatar's bottom-left corner.
 * Display-only (the dot on the bottom-right handles taps).
 */
export function AvatarStatusBadge({ emoji, size = 16 }: { emoji?: string | null; size?: number }) {
  if (!emoji) return null;
  return (
    <span
      aria-hidden
      className="absolute -bottom-0.5 -left-0.5 z-[2] grid place-items-center rounded-full border border-divider bg-surface-2 p-1"
    >
      <PillEmoji emoji={emoji} size={size} />
    </span>
  );
}

/**
 * The Discord avatar cutout: an SVG mask paints a background-coloured annulus
 * over the bottom-right corner, so the avatar is notched back around the dot
 * instead of being covered by a padded ring that clips against the photo.
 */
export function AvatarStatusCutout({
  size = 12,
  gap = 1.5,
  className = "",
}: {
  size?: number;
  gap?: number;
  className?: string;
}) {
  const rawId = useId();
  const maskId = `status-avatar-cutout-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const box = size + gap * 2;
  const centre = box / 2;
  return (
    <svg
      aria-hidden="true"
      width={box}
      height={box}
      viewBox={`0 0 ${box} ${box}`}
      className={`pointer-events-none absolute inset-0 ${className}`}
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={box} height={box}>
          <rect width={box} height={box} fill="#000000" />
          <circle cx={centre} cy={centre} r={centre} fill="#ffffff" />
          <circle cx={centre} cy={centre} r={size / 2 + 0.75} fill="#000000" />
        </mask>
      </defs>
      <rect width={box} height={box} fill="var(--background, #0a0a0b)" mask={`url(#${maskId})`} />
    </svg>
  );
}

/**
 * An avatar with its presence dot tucked into the corner. Pass the Avatar as
 * children so every call site keeps the sizing and ring it already uses. The
 * SVG cutout notches the avatar around the dot so the badge never clips.
 */
export function AvatarWithStatus({
  status,
  children,
  className = "",
  dotSize = 12,
  label,
}: {
  status: PublicPresence;
  children: ReactNode;
  className?: string;
  dotSize?: number;
  label?: string;
}) {
  const box = dotSize + 3;
  return (
    <span
      className={`relative inline-flex shrink-0 ${className}`}
      title={label ?? statusLabel(status)}
    >
      {children}
      <span
        className="absolute -bottom-0.5 -right-0.5 z-[2] grid place-items-center"
        style={{ width: box, height: box }}
      >
        <AvatarStatusCutout size={dotSize} />
        <StatusIcon status={status} size={dotSize} />
      </span>
    </span>
  );
}

/** The custom status line: emoji plus short text, clamped to one line. */
export function CustomStatusLine({
  status,
  className = "",
}: {
  status: { emoji: string | null; text: string | null } | null;
  className?: string;
}) {
  if (!status || (!status.emoji && !status.text)) return null;
  const catName = status.emoji ? catNameForShortcode(status.emoji) : null;
  return (
    <span className={`flex min-w-0 items-center gap-1.5 ${className}`}>
      {status.emoji &&
        (catName ? (
          <CatEmoji name={catName} size={16} animate={false} />
        ) : (
          <FluentEmoji glyph={status.emoji} size={16} fallbackGlyph />
        ))}
      {status.text && <span className="truncate">{status.text}</span>}
    </span>
  );
}

/**
 * <StatusBubble>: Discord thought bubble for a mood/custom status.
 * Rounded pill (radius 16, surface-2, 1px border), emoji 20px, one-line 13px
 * text with ellipsis (max ~60% of the screen, capped for wide layouts), plus
 * two small trailing circles at the bottom-left leading toward the avatar.
 * Pops in under 250ms with a subtle idle float (both honor reduced-motion).
 * Tap behavior: the owner passes onActivate to open the status sheet (or
 * sees a dashed "Set status" placeholder when empty); everyone else gets a
 * read-only bubble that opens a small popover with the full text.
 * Cat emoji loops (at most one loop on screen via CatEmoji budget);
 * Unicode emoji is static.
 */
export function StatusBubble({
  emoji,
  text,
  className = "",
  onActivate,
  emptyLabel,
}: {
  emoji?: string | null;
  text?: string | null;
  className?: string;
  onActivate?: () => void;
  emptyLabel?: string | null;
}) {
  const [open, setOpen] = useState(false);
  if (!emoji && !text) {
    if (emptyLabel == null || !onActivate) return null;
    return (
      <span className={`relative inline-flex ${className}`}>
        <button
          type="button"
          onClick={onActivate}
          aria-label={emptyLabel}
          className="status-bubble-in inline-flex max-w-[min(60vw,20rem)] items-center gap-1.5 rounded-2xl border border-dashed border-divider bg-transparent px-2.5 py-1.5 text-left text-[13px] text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          style={{ borderRadius: 16 }}
        >
          <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">{emptyLabel}</span>
        </button>
      </span>
    );
  }
  const pill = (
    <span className="status-bubble-float inline-flex max-w-[min(60vw,20rem)] items-center gap-1.5 rounded-2xl border border-divider bg-surface-2 px-2.5 py-1.5 text-left">
      {emoji && <StatusBubbleEmoji emoji={emoji} />}
      {text && (
        <span className="min-w-0 truncate text-[13px] leading-tight text-foreground">{text}</span>
      )}
    </span>
  );
  const dots = (
    <>
      {/* two trailing circles leading to the avatar */}
      <span
        aria-hidden
        className="absolute -bottom-1.5 left-4 h-2 w-2 rounded-full border border-divider bg-surface-2"
      />
      <span
        aria-hidden
        className="absolute -bottom-3 left-2.5 h-[5px] w-[5px] rounded-full border border-divider bg-surface-2"
      />
    </>
  );
  if (onActivate) {
    const label = text ? `Edit status: ${text}` : "Edit status";
    return (
      <span className={`relative inline-flex ${className}`}>
        <button
          type="button"
          onClick={onActivate}
          aria-label={label}
          title={text ?? undefined}
          className="status-bubble-in rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          style={{ borderRadius: 16 }}
        >
          {pill}
        </button>
        {dots}
      </span>
    );
  }
  return (
    <span className={`relative inline-flex ${className}`}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={text ? `Show full status: ${text}` : "Show full status"}
            aria-expanded={open}
            className="status-bubble-in rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            style={{ borderRadius: 16 }}
          >
            {pill}
          </button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="start"
          className="w-64 rounded-2xl border-divider bg-surface-2 p-3 text-foreground"
        >
          <span className="flex items-start gap-2 text-sm">
            {emoji && <StatusBubbleEmoji emoji={emoji} />}
            {text && (
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words leading-snug">
                {text}
              </span>
            )}
          </span>
        </PopoverContent>
      </Popover>
      {dots}
    </span>
  );
}

function StatusBubbleEmoji({ emoji }: { emoji: string }) {
  const catName = catNameForShortcode(emoji);
  if (catName) return <CatEmoji name={catName} size={20} animate="loop" />;
  return <FluentEmoji glyph={emoji} size={20} fallbackGlyph />;
}

/**
 * Discord-style Thought / Imagination bubble for custom status on profiles and previews.
 * Kept as an alias of StatusBubble so existing call sites keep working.
 */
export function ThoughtBubble({
  emoji,
  text,
  className = "",
  onActivate,
  emptyLabel,
}: {
  emoji?: string | null;
  text?: string | null;
  className?: string;
  onActivate?: () => void;
  emptyLabel?: string | null;
}) {
  return (
    <StatusBubble
      emoji={emoji}
      text={text}
      className={className}
      onActivate={onActivate}
      emptyLabel={emptyLabel}
    />
  );
}
