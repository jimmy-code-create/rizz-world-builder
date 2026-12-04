import { ExternalLink, Film, Play } from "lucide-react";
import { parseExternalReelLink, REDNOTE_UNAVAILABLE } from "@/lib/external-reels";

/**
 * A linked video inside the app.
 *
 * These are inline cards, not immersive screens, so they follow the active
 * theme (`card` / `surface-2` / `foreground`). The immersive media tokens stay
 * reserved for reels, the viewer and calls, which are always dark.
 */
export function ExternalVideoEmbed({
  sourceUrl,
  className = "",
  caption,
  creator,
  minimalControls = false,
}: {
  sourceUrl: string;
  className?: string;
  caption?: string | null;
  creator?: string | null;
  minimalControls?: boolean;
}) {
  const parsed = parseExternalReelLink(sourceUrl);
  if (!parsed.ok) return null;

  if (parsed.value.platform !== "youtube") {
    const source = new URL(parsed.value.sourceUrl).hostname.replace(/^www\./, "");
    const platformName = parsed.value.platform === "instagram" ? "Instagram" : "RedNote";
    return (
      <div
        className={`relative isolate flex items-center justify-center overflow-hidden bg-card px-4 py-6 text-foreground ${className}`}
        role="group"
        aria-label={`${platformName} video link`}
      >
        <div className="relative w-full max-w-sm overflow-hidden rounded-[1.75rem] border border-divider bg-surface-2 p-4 shadow-[var(--shadow-2)] sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary font-display text-sm font-bold text-primary-contrast">R</span>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold leading-tight">RIZZ</p>
                <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Linked reel</p>
              </div>
            </div>
            <span className="inline-flex max-w-[48%] shrink-0 items-center gap-1.5 truncate rounded-full border border-divider bg-foreground/[0.06] px-2.5 py-1.5 text-[10px] font-semibold text-muted-foreground">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <span className="truncate">{platformName} · {source}</span>
            </span>
          </div>

          <div className="relative mt-4 grid min-h-40 place-items-center overflow-hidden rounded-2xl border border-divider bg-background/70 px-4 py-5 text-center">
            <div className="relative flex flex-col items-center">
              <span className="relative grid h-14 w-14 place-items-center rounded-2xl border border-divider bg-foreground/[0.07]">
                <Film className="h-6 w-6 text-muted-foreground" strokeWidth={1.6} />
                <span className="absolute -bottom-2 -right-2 grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-contrast">
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                </span>
              </span>
              <p className="mt-4 text-xs font-semibold text-foreground/85">
                {creator ? `Shared by @${creator}` : `Shared from ${platformName}`}
              </p>
              <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-muted-foreground">
                {caption?.trim() ? <span className="line-clamp-3">{caption.trim()}</span> : `Continue to ${platformName} to watch the original video.`}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2">
            <a
              href={parsed.value.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
              <Play className="h-4 w-4 fill-current" />
              Continue on {platformName}
              <ExternalLink className="h-4 w-4" />
            </a>
            <p className="text-center text-[10px] leading-relaxed text-muted-foreground">{REDNOTE_UNAVAILABLE}</p>
          </div>
        </div>
      </div>
    );
  }

  const youtubeEmbedUrl = new URL(parsed.value.embedUrl!);
  if (minimalControls) youtubeEmbedUrl.searchParams.set("controls", "0");

  return (
    <div className={`overflow-hidden bg-surface-2 ${className}`}>
      <iframe
        className="h-full w-full border-0"
        src={youtubeEmbedUrl.toString()}
        title="YouTube video player"
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}
