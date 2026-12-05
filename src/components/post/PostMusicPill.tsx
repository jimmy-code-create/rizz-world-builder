import { useEffect, useRef, useState } from "react";
import { Music2, Pause, Play, X } from "lucide-react";
import type { PostMusic } from "@/lib/post-music";
import { cn } from "@/lib/utils";

const PLAY_EVENT = "rizz:post-music-play";

/** Compact now-playing card; only one pill plays at a time across the app. */
export function PostMusicPill({ music, onRemove, className }: { music: PostMusic; onRemove?: () => void; className?: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onOther = (e: Event) => {
      if ((e as CustomEvent).detail !== music.previewUrl) audioRef.current?.pause();
    };
    window.addEventListener(PLAY_EVENT, onOther);
    return () => { window.removeEventListener(PLAY_EVENT, onOther); audioRef.current?.pause(); };
  }, [music.previewUrl]);

  const toggle = async () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: music.previewUrl }));
      try { await a.play(); } catch { setPlaying(false); }
    } else a.pause();
  };

  return (
    <div data-no-post-open className={cn("flex items-center gap-3 rounded-2xl border border-divider bg-surface-2/70 p-2 pr-3", className)}>
      <audio
        ref={audioRef}
        src={music.previewUrl}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setProgress(0); }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          setProgress(el.duration ? el.currentTime / el.duration : 0);
        }}
      />
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); void toggle(); }}
        aria-label={playing ? `Pause ${music.title}` : `Play ${music.title}`}
        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-surface-2"
      >
        {music.artworkUrl
          ? <img src={music.artworkUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
          : <Music2 className="m-auto h-5 w-5 text-primary" />}
        <span className="absolute inset-0 grid place-items-center bg-background/40">
          {playing ? <Pause className="h-5 w-5 text-foreground" /> : <Play className="h-5 w-5 text-foreground" />}
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {playing && (
            <span className="flex h-3 items-end gap-0.5" aria-hidden>
              {[0, 1, 2].map((i) => (
                <span key={i} className="w-0.5 animate-pulse rounded-full bg-primary" style={{ height: `${6 + i * 3}px`, animationDelay: `${i * 120}ms` }} />
              ))}
            </span>
          )}
          <p className="truncate text-sm font-semibold">{music.title}</p>
        </div>
        <p className="truncate text-xs text-muted-foreground">{music.artist}</p>
        <div className="mt-1.5 h-0.5 overflow-hidden rounded-full bg-foreground/10">
          <div className="h-full bg-primary transition-[width]" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label="Remove song" className="grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-foreground/10">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
