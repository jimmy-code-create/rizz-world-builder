import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Volume2, VolumeX, X } from "lucide-react";
import type { PostMusic } from "@/lib/post-music";
import { cn } from "@/lib/utils";

const SOUND_KEY = "rizz:post-music-sound";

let soundSnapshot: boolean | null = null;
const soundListeners = new Set<() => void>();

function readSoundPreference(): boolean {
  if (soundSnapshot !== null) return soundSnapshot;
  if (typeof window === "undefined") return false;
  try {
    soundSnapshot = window.sessionStorage.getItem(SOUND_KEY) === "on";
  } catch {
    soundSnapshot = false;
  }
  return soundSnapshot;
}

function subscribeSound(listener: () => void): () => void {
  soundListeners.add(listener);
  return () => {
    soundListeners.delete(listener);
  };
}

function setSoundPreference(next: boolean) {
  soundSnapshot = next;
  try {
    window.sessionStorage.setItem(SOUND_KEY, next ? "on" : "off");
  } catch {
    // Private mode: the choice still lasts for this page.
  }
  for (const listener of soundListeners) listener();
}

function useSoundPreference(): boolean {
  return useSyncExternalStore(subscribeSound, readSoundPreference, () => false);
}

/** Only one preview may play at a time, across every post and the composer. */
let activeAudio: HTMLAudioElement | null = null;

function claimPlayback(audio: HTMLAudioElement) {
  if (activeAudio && activeAudio !== audio) activeAudio.pause();
  activeAudio = audio;
}

function releasePlayback(audio: HTMLAudioElement) {
  if (activeAudio === audio) activeAudio = null;
}

/**
 * The slim song line under a post.
 *
 * It starts muted so every browser can autoplay it when the post is mostly in
 * view. A tap on any speaker turns sound on for the rest of the session, and
 * pauses the moment the post scrolls away. There is no play button, no
 * progress bar and no artwork — just the mute control, title · artist and an
 * optional remove chip in the composer.
 */
export function PostMusicPill({
  music,
  onRemove,
  className,
}: {
  music: PostMusic;
  onRemove?: () => void;
  className?: string;
}) {
  const soundEnabled = useSoundPreference();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [mostlyVisible, setMostlyVisible] = useState(false);
  const [playing, setPlaying] = useState(false);

  // Watch the whole post when this row is in the feed, and the row itself in
  // the composer (where there is no article around it). A long post may never
  // cover 55% of the screen, so the row is also a cue: if the label is mostly
  // visible, the song is in the reader's view.
  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setMostlyVisible(true);
      return;
    }
    const targets = new Set<Element>([node]);
    const article = node.closest("article");
    if (article) targets.add(article);
    const visible = new Map<Element, boolean>();
    const update = () => setMostlyVisible([...visible.values()].some(Boolean));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visible.set(
            entry.target,
            Boolean(entry.isIntersecting && entry.intersectionRatio >= 0.55),
          );
        }
        update();
      },
      { threshold: [0, 0.55, 1] },
    );
    for (const target of targets) {
      visible.set(target, false);
      observer.observe(target);
    }
    return () => observer.disconnect();
  }, [music.previewUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !soundEnabled;
    if (!mostlyVisible || document.hidden) {
      audio.pause();
      return;
    }
    claimPlayback(audio);
    void audio.play().catch(() => {
      // Autoplay may still require a gesture for sound. The mute state and the
      // session preference are kept; the next tap unlocks playback.
    });
  }, [mostlyVisible, soundEnabled, music.previewUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onVisibility = () => {
      if (document.hidden) {
        audio.pause();
      } else if (mostlyVisible) {
        claimPlayback(audio);
        void audio.play().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      audio.pause();
      releasePlayback(audio);
    };
  }, [mostlyVisible]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundPreference(next);
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !next;
    if (next && mostlyVisible && !document.hidden) {
      claimPlayback(audio);
      void audio.play().catch(() => {});
    }
  };

  return (
    <div
      ref={rootRef}
      data-no-post-open
      className={cn("flex min-h-11 items-center gap-2", className)}
    >
      <audio
        ref={audioRef}
        src={music.previewUrl}
        preload="auto"
        muted={!soundEnabled}
        onPlay={() => {
          const audio = audioRef.current;
          if (audio) claimPlayback(audio);
          setPlaying(true);
        }}
        onPause={() => {
          const audio = audioRef.current;
          if (audio) releasePlayback(audio);
          setPlaying(false);
        }}
        onEnded={() => setPlaying(false)}
      />
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          toggleSound();
        }}
        aria-label={soundEnabled ? `Mute ${music.title}` : `Unmute ${music.title}`}
        aria-pressed={soundEnabled}
        className={cn(
          "relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 before:absolute before:-inset-1 before:content-['']",
          soundEnabled && playing ? "text-primary" : "text-muted-foreground hover:text-foreground",
        )}
      >
        {soundEnabled ? (
          <Volume2 aria-hidden className="h-[18px] w-[18px]" />
        ) : (
          <VolumeX aria-hidden className="h-[18px] w-[18px]" />
        )}
      </button>

      <p className="min-w-0 flex-1 truncate text-[14px] leading-none">
        <span className="font-semibold text-foreground">{music.title}</span>
        <span aria-hidden className="mx-1.5 text-muted-foreground">
          ·
        </span>
        <span className="text-muted-foreground">{music.artist}</span>
      </p>

      {onRemove && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
          aria-label="Remove song"
          className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground before:absolute before:-inset-1 before:content-[''] hover:text-foreground"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
