import { useEffect, useRef, useState } from "react";
import { Loader2, Music2, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { resolveAppleSearch } from "@/lib/music-resolve";
import { noteBubbleForeground, statusProgress, type UserStatus } from "@/lib/user-status";

const STOP_EVENT = "rizz:music-status-stop";

/** One preview at a time across every music bar on screen. */
let activeAudio: HTMLAudioElement | null = null;
let activeKey: string | null = null;
const previewCache = new Map<string, string | null>();

/**
 * The profile music status, redesigned as a proper now-playing bar:
 * artwork tile (equalizer while it plays), song title over artist/status
 * line, a live pulse for "playing now", the status lifetime bar, and a
 * real play/pause button for the track's preview. Used on the full
 * profile and in profile previews so a song reads the same everywhere.
 */
export function MusicStatusBar({
  status,
  compact = false,
  onEdit,
  className,
}: {
  status: UserStatus;
  /** Preview surfaces: slightly smaller artwork and type. */
  compact?: boolean;
  /** Self view: tapping the words opens the status composer. */
  onEdit?: () => void;
  className?: string;
}) {
  const track = status.track;
  const [playing, setPlaying] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const key = track ? `${status.userId}:${track.title}:${track.artist ?? ""}` : "";

  // Another bar took over playback: stand down quietly.
  useEffect(() => {
    const onStop = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail !== key) setPlaying(false);
    };
    window.addEventListener(STOP_EVENT, onStop);
    return () => window.removeEventListener(STOP_EVENT, onStop);
  }, [key]);

  // Leaving the surface stops this bar's preview.
  useEffect(
    () => () => {
      if (audioRef.current) {
        audioRef.current.pause();
        if (activeKey === key) {
          activeAudio = null;
          activeKey = null;
        }
        audioRef.current = null;
      }
    },
    [key],
  );

  if (!track) return null;

  const stopMine = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (activeKey === key) {
      activeAudio = null;
      activeKey = null;
    }
    setPlaying(false);
  };

  const togglePlay = async () => {
    if (playing) {
      stopMine();
      return;
    }
    // Stop whichever bar is playing elsewhere on the page.
    activeAudio?.pause();
    activeAudio = null;
    activeKey = null;
    window.dispatchEvent(new CustomEvent(STOP_EVENT, { detail: key }));

    const cacheKey = `${track.title}|${track.artist ?? ""}`.toLowerCase();
    let url: string | null | undefined = track.previewUrl || undefined;
    if (!url) {
      url = previewCache.get(cacheKey);
      if (url === undefined) {
        setLoadingPreview(true);
        const result = await resolveAppleSearch(
          `${track.title} ${track.artist ?? ""}`.trim(),
        );
        url = result.ok ? result.track.preview : null;
        previewCache.set(cacheKey, url);
        setLoadingPreview(false);
      }
    }
    if (!url) return;
    const audio = new Audio(url);
    audio.volume = 0.7;
    audio.onended = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
        if (activeKey === key) {
          activeAudio = null;
          activeKey = null;
        }
      }
      setPlaying(false);
    };
    audioRef.current = audio;
    activeAudio = audio;
    activeKey = key;
    try {
      await audio.play();
      setPlaying(true);
    } catch {
      stopMine();
    }
  };

  const progress = statusProgress(status);
  const bodyLine = status.body.trim().split("\n")[0]?.trim() || null;
  const subline =
    [bodyLine, track.artist, bodyLine || track.artist ? null : status.location]
      .filter(Boolean)
      .join(" · ") || (track.live ? "Playing now" : "Listening");
  const tint = status.bubbleColor ?? "var(--primary)";

  const words = (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        {track.live && (
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-70" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
          </span>
        )}
        <span
          className={cn(
            "truncate font-bold leading-tight text-foreground",
            compact ? "text-[12px]" : "text-[13px]",
          )}
          title={track.title}
        >
          {track.title}
        </span>
      </span>
      <span
        className={cn(
          "mt-px block truncate leading-tight text-muted-foreground",
          compact ? "text-[10px]" : "text-[10.5px]",
        )}
        title={subline}
      >
        {subline}
      </span>
    </>
  );

  return (
    <div
      className={cn(
        "relative inline-flex max-w-full items-center gap-2.5 overflow-hidden rounded-full border border-divider bg-surface-2/80 py-1.5 pl-1.5 pr-1.5",
        className,
      )}
    >
      <span
        className={cn(
          "relative grid shrink-0 place-items-center overflow-hidden rounded-[10px]",
          compact ? "h-8 w-8" : "h-9 w-9",
        )}
        style={
          track.artworkUrl
            ? undefined
            : {
                backgroundColor: tint,
                color: status.bubbleColor
                  ? noteBubbleForeground(status.bubbleColor)
                  : "var(--primary-foreground)",
              }
        }
        aria-hidden="true"
      >
        {track.artworkUrl ? (
          <img src={track.artworkUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <Music2 className={compact ? "h-4 w-4" : "h-[18px] w-[18px]"} />
        )}
        {playing && (
          <span className="absolute inset-0 grid place-items-center bg-black/45">
            <span className="flex h-3 items-end gap-[2px]">
              {[0, 1, 2].map((bar) => (
                <span
                  key={bar}
                  className="note-eq-bar block h-3 w-[3px] rounded-full bg-white"
                  style={{ animationDelay: `${bar * 0.18}s` }}
                />
              ))}
            </span>
          </span>
        )}
      </span>

      {onEdit ? (
        <button
          type="button"
          onClick={onEdit}
          className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label="Edit your status"
        >
          {words}
        </button>
      ) : (
        <span className="min-w-0 flex-1">{words}</span>
      )}

      <button
        type="button"
        onClick={() => void togglePlay()}
        disabled={loadingPreview}
        aria-label={playing ? `Pause preview of ${track.title}` : `Play preview of ${track.title}`}
        aria-pressed={playing}
        className={cn(
          "grid shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-md shadow-primary/25 transition-all hover:brightness-110 active:scale-90 disabled:opacity-60",
          compact ? "h-7 w-7" : "h-8 w-8",
        )}
      >
        {loadingPreview ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : playing ? (
          <Pause className="h-4 w-4" fill="currentColor" aria-hidden="true" />
        ) : (
          <Play className="ml-0.5 h-4 w-4" fill="currentColor" aria-hidden="true" />
        )}
      </button>

      {progress != null && (
        <span
          className="pointer-events-none absolute inset-x-3 bottom-[3px] h-[2.5px] overflow-hidden rounded-full bg-foreground/10"
          aria-hidden="true"
        >
          <span
            className="block h-full rounded-full"
            style={{ width: `${Math.round(progress * 100)}%`, backgroundColor: tint }}
          />
        </span>
      )}
    </div>
  );
}
