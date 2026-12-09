import { MapPin, Music2, Radio } from "lucide-react";
import { cn } from "@/lib/utils";
import { statusProgress, type StatusTrack, type UserStatus } from "@/lib/user-status";

/**
 * The status pill: one accent dot, the line, then the place or song inline.
 * A playing track adds a thin life bar along the bottom. When the record is
 * hidden by visibility there is no component at all — never a lock.
 */
export function UserStatusPill({
  status,
  onActivate,
  className,
  emptyLabel,
}: {
  status: UserStatus | null | undefined;
  onActivate?: () => void;
  className?: string;
  /** Owner-only affordance when no status is set. */
  emptyLabel?: string;
}) {
  if (!status) {
    if (!emptyLabel || !onActivate) return null;
    return (
      <button
        type="button"
        onClick={onActivate}
        className={cn(
          "inline-flex min-h-8 max-w-full items-center gap-2 rounded-full border border-dashed border-divider px-3 py-1.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          className,
        )}
      >
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground/60"
          aria-hidden="true"
        />
        <span className="truncate">{emptyLabel}</span>
      </button>
    );
  }

  const progress = status.track ? statusProgress(status) : null;
  const meta = status.location || status.track?.title || null;

  const inner = (
    <>
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
        style={status.bubbleColor ? { backgroundColor: status.bubbleColor } : undefined}
        aria-hidden="true"
      />
      {status.body ? (
        <span className="min-w-0 truncate text-[12.5px] font-medium leading-tight text-foreground">
          {status.body}
        </span>
      ) : null}
      {status.location ? (
        <span className="inline-flex min-w-0 shrink items-center gap-1 text-[11px] text-muted-foreground">
          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{status.location}</span>
        </span>
      ) : null}
      {status.track ? (
        <span className="inline-flex min-w-0 shrink items-center gap-1 text-[11px] text-muted-foreground">
          <Music2 className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{status.track.title}</span>
          {status.track.live ? (
            <Radio className="h-3 w-3 shrink-0 text-primary" aria-label="Live" />
          ) : null}
        </span>
      ) : null}
      {status.gifUrl ? (
        <img
          src={status.gifUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-5 w-7 shrink-0 rounded object-cover"
        />
      ) : null}
    </>
  );

  const shell = cn(
    "relative inline-flex min-h-8 max-w-full items-center gap-2 overflow-hidden rounded-full border border-divider bg-surface-2/80 px-3 py-1.5 text-left",
    onActivate &&
      "transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
    className,
  );

  const content = (
    <>
      {inner}
      {progress != null ? (
        <span
          className="pointer-events-none absolute inset-x-2 bottom-0.5 h-[2px] overflow-hidden rounded-full bg-foreground/10"
          aria-hidden="true"
        >
          <span
            className="block h-full rounded-full bg-primary"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </span>
      ) : null}
    </>
  );

  if (onActivate) {
    return (
      <button
        type="button"
        onClick={onActivate}
        className={shell}
        aria-label={meta ? `Status: ${status.body || meta}` : "Edit status"}
      >
        {content}
      </button>
    );
  }

  return (
    <span className={shell} title={status.body || undefined}>
      {content}
    </span>
  );
}

/** The bigger now-playing block shown in the composer's live preview. */
export function NowPlayingCard({ track }: { track: StatusTrack | null }) {
  if (!track) return null;
  return (
    <div className="flex items-center gap-3 border-t border-divider pt-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-2 text-muted-foreground">
        {track.artworkUrl ? (
          <img src={track.artworkUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <Music2 className="h-5 w-5" aria-hidden="true" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold text-foreground">{track.title}</p>
        <p className="truncate text-[11.5px] text-muted-foreground">
          {track.artist || "Unknown artist"}
        </p>
      </div>
      {track.live ? (
        <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.08em] text-primary">
          <Radio className="h-3 w-3" aria-hidden="true" /> Live
        </span>
      ) : null}
    </div>
  );
}
