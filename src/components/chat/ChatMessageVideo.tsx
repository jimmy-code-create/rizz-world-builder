import { useEffect, useRef, useState } from "react";
import { Play, Volume2, VolumeX } from "lucide-react";
import { FullScreenLayer } from "@/components/FullScreenLayer";
import { CloseButton } from "@/components/ui/close-button";
import { cn } from "@/lib/utils";

/**
 * A video in the transcript.
 *
 * It reads as media, not as a player chrome: the first frame, one play badge,
 * the same frame/radius as a photo. Tapping opens a black full-screen player,
 * muted on open so a chat scroll never blasts sound; controls can unmute.
 *
 * The `<video>` is only a poster here (preload metadata, no controls). Playback
 * lives in the full-screen layer, which keeps every row cheap to scroll.
 */
export function ChatMessageVideo({
  src,
  alt,
  className,
}: {
  src: string;
  alt?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(true);
  const [failed, setFailed] = useState(false);
  const playerRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!open) setMuted(true);
  }, [open]);

  // React does not reliably push `muted` after mount; set the property so the
  // sound toggle actually changes what the player does.
  useEffect(() => {
    if (playerRef.current) playerRef.current.muted = muted;
  }, [muted, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div className={cn("chat-video-frame", className)}>
        {failed ? (
          <div className="chat-media-failed">
            <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0">Video didn’t load</span>
            <button
              type="button"
              data-interactive="true"
              onClick={(event) => {
                event.stopPropagation();
                setFailed(false);
              }}
            >
              Retry
            </button>
          </div>
        ) : (
          <button
            type="button"
            data-interactive="true"
            className="chat-video-poster"
            aria-label={alt ? `Play ${alt}` : "Play video"}
            onClick={(event) => {
              event.stopPropagation();
              setOpen(true);
            }}
          >
            {/* #t=0.1 makes the browser paint a frame instead of a black box. */}
            <video
              src={`${src}#t=0.1`}
              muted
              playsInline
              preload="metadata"
              tabIndex={-1}
              aria-hidden="true"
              className="chat-video-poster__media"
              onError={() => setFailed(true)}
            />
            <span className="chat-video-poster__badge" aria-hidden="true">
              <Play className="h-4 w-4 translate-x-[1px]" fill="currentColor" strokeWidth={0} />
            </span>
          </button>
        )}
      </div>

      <FullScreenLayer open={open}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Video player"
          data-immersive="true"
          className="fixed inset-0 z-[95] flex flex-col bg-media-bg text-media-text"
        >
          <div
            className="flex shrink-0 items-center justify-end px-3 pb-2"
            style={{ paddingTop: "max(env(safe-area-inset-top, 0px), 0.75rem)" }}
          >
            <CloseButton
              onClick={() => setOpen(false)}
              aria-label="Close video"
              className="bg-media-text/10 text-media-text backdrop-blur-md hover:bg-media-text/25"
            />
          </div>

          <div className="flex min-h-0 flex-1 items-center justify-center px-2">
            <video
              ref={playerRef}
              src={src}
              controls
              autoPlay
              playsInline
              muted={muted}
              className="max-h-full max-w-full object-contain"
            />
          </div>

          <div
            className="flex shrink-0 items-center justify-center pb-[max(env(safe-area-inset-bottom,0px),1rem)] pt-2"
          >
            <button
              type="button"
              onClick={() => setMuted((value) => !value)}
              className="flex h-10 items-center gap-2 rounded-full bg-media-text/10 px-4 text-[12px] font-semibold text-media-text backdrop-blur-md transition-colors hover:bg-media-text/20"
              aria-pressed={!muted}
            >
              {muted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
              {muted ? "Tap for sound" : "Mute"}
            </button>
          </div>
        </div>
      </FullScreenLayer>
    </>
  );
}
