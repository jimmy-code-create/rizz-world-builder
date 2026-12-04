import { useEffect, useState, type ReactNode } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, ImageOff, Images } from "lucide-react";
import { MediaViewer } from "@/components/media/MediaViewer";
import { cn } from "@/lib/utils";

/**
 * Post photos.
 *
 * One photo keeps its own shape (clamped so a panorama never becomes a strip
 * and a portrait never becomes a tower). Two to four photos become a collage,
 * so the set reads at a glance without swiping. Five or six become a carousel
 * with a counter and dots. Tapping any photo opens the viewer on that photo,
 * and the viewer can swipe the rest of the set.
 */

type PhotoState = "loading" | "ready" | "error";

function GalleryTile({
  url,
  index,
  total,
  className,
  onOpen,
}: {
  url: string;
  index: number;
  total: number;
  className?: string;
  onOpen: (index: number) => void;
}) {
  const [state, setState] = useState<PhotoState>("loading");

  return (
    <button
      type="button"
      onClick={() => onOpen(index)}
      aria-label={`Open photo ${index + 1} of ${total}`}
      className={cn(
        "group relative block overflow-hidden bg-surface-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
        className,
      )}
    >
      {state === "loading" ? (
        <span aria-hidden className="skeleton-shimmer absolute inset-0 block" />
      ) : null}
      <img
        src={url}
        alt={`Post photo ${index + 1}`}
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={() => setState("ready")}
        onError={() => setState("error")}
        className={cn(
          "h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out",
          state === "ready" ? "opacity-100" : "opacity-0",
          state === "ready" && "group-hover:scale-[1.015]",
        )}
      />
      {state === "error" ? (
        <span className="absolute inset-0 grid place-items-center bg-surface-2 text-muted-foreground">
          <ImageOff aria-hidden className="h-5 w-5" />
        </span>
      ) : null}
    </button>
  );
}

/** A single photo: reserve 4:5, then adopt the photo's own shape once it loads. */
function SinglePhoto({ url, onOpen }: { url: string; onOpen: () => void }) {
  const [state, setState] = useState<PhotoState>("loading");
  const [ratio, setRatio] = useState(0.8);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open photo"
      className="group relative block w-full max-h-[min(40dvh,340px)] overflow-hidden rounded-xl bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
      style={{ aspectRatio: ratio }}
    >
      {state === "loading" ? (
        <span aria-hidden className="skeleton-shimmer absolute inset-0 block" />
      ) : null}
      <img
        src={url}
        alt="Post photo"
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={(event) => {
          const img = event.currentTarget;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            // 0.72 ≈ tall portrait, 1.91 ≈ wide landscape. The feed stays even.
            setRatio(
              Math.min(1.91, Math.max(0.72, img.naturalWidth / img.naturalHeight)),
            );
          }
          setState("ready");
        }}
        onError={() => setState("error")}
        className={cn(
          "absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out",
          state === "ready" ? "opacity-100" : "opacity-0",
          state === "ready" && "group-hover:scale-[1.012]",
        )}
      />
      {state === "error" ? (
        <span className="absolute inset-0 grid place-items-center bg-surface-2 text-muted-foreground">
          <ImageOff aria-hidden className="h-5 w-5" />
        </span>
      ) : null}
    </button>
  );
}

function PhotoCarousel({
  urls,
  onOpen,
}: {
  urls: string[];
  onOpen: (index: number) => void;
}) {
  const [ref, api] = useEmblaCarousel({ loop: false, containScroll: "trimSnaps" });
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!api) return;
    const select = () => setIndex(api.selectedScrollSnap());
    api.on("select", select);
    return () => {
      api.off("select", select);
    };
  }, [api]);

  return (
    <div className="relative">
      <div ref={ref} className="overflow-hidden">
        <div className="flex touch-pan-y">
          {urls.map((url, i) => (
            <div
              key={`${url}-${i}`}
              className="relative aspect-[4/5] max-h-[380px] min-w-0 flex-[0_0_100%] overflow-hidden rounded-xl bg-surface-2"
            >
              <GalleryTile
                url={url}
                index={i}
                total={urls.length}
                onOpen={onOpen}
                className="h-full w-full"
              />
            </div>
          ))}
        </div>
      </div>

      <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-overlay/60 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-media-text backdrop-blur-sm">
        {index + 1}/{urls.length}
      </span>

      <button
        type="button"
        aria-label="Previous photo"
        disabled={index === 0}
        onClick={() => api?.scrollPrev()}
        className="absolute left-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-overlay/45 text-media-text backdrop-blur-md transition hover:bg-overlay/65 disabled:pointer-events-none disabled:opacity-0 sm:grid"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        aria-label="Next photo"
        disabled={index === urls.length - 1}
        onClick={() => api?.scrollNext()}
        className="absolute right-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-overlay/45 text-media-text backdrop-blur-md transition hover:bg-overlay/65 disabled:pointer-events-none disabled:opacity-0 sm:grid"
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-overlay/45 px-2 py-1 backdrop-blur-sm">
          {urls.map((url, i) => (
            <span
              key={`${url}-dot-${i}`}
              className={cn(
                "block h-1.5 rounded-full transition-all duration-200",
                i === index ? "w-4 bg-media-text" : "w-1.5 bg-media-text/50",
              )}
            />
          ))}
        </span>
      </div>
    </div>
  );
}

export function PostGallery({ urls }: { urls: string[] }) {
  const [viewing, setViewing] = useState<number | null>(null);
  const total = urls.length;
  if (!total) return null;

  const openAt = (index: number) => setViewing(index);
  let body: ReactNode;

  if (total === 1) {
    body = <SinglePhoto url={urls[0]} onOpen={() => openAt(0)} />;
  } else if (total === 2) {
    body = (
      <div className="grid grid-cols-2 gap-0.5">
        {urls.map((url, i) => (
          <GalleryTile
            key={`${url}-${i}`}
            url={url}
            index={i}
            total={total}
            onOpen={openAt}
            className="aspect-[3/4]"
          />
        ))}
      </div>
    );
  } else if (total === 3) {
    body = (
      <div className="grid aspect-[4/3] grid-cols-2 grid-rows-2 gap-0.5">
        <GalleryTile
          url={urls[0]}
          index={0}
          total={total}
          onOpen={openAt}
          className="row-span-2 h-full"
        />
        <GalleryTile url={urls[1]} index={1} total={total} onOpen={openAt} className="h-full" />
        <GalleryTile url={urls[2]} index={2} total={total} onOpen={openAt} className="h-full" />
      </div>
    );
  } else if (total === 4) {
    body = (
      <div className="grid aspect-square grid-cols-2 grid-rows-2 gap-0.5">
        {urls.map((url, i) => (
          <GalleryTile
            key={`${url}-${i}`}
            url={url}
            index={i}
            total={total}
            onOpen={openAt}
            className="h-full"
          />
        ))}
      </div>
    );
  } else {
    body = <PhotoCarousel urls={urls} onOpen={openAt} />;
  }

  return (
    <div data-no-post-open className="relative mb-2 mx-3 overflow-hidden rounded-xl bg-surface-2">
      {body}
      {total > 1 && total <= 4 ? (
        <span className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-overlay/55 px-2 py-1 text-[11px] font-semibold text-media-text backdrop-blur-sm">
          <Images aria-hidden className="h-3 w-3" />
          {total}
        </span>
      ) : null}
      <MediaViewer
        open={viewing !== null}
        src={urls[viewing ?? 0] ?? ""}
        srcs={urls}
        startIndex={viewing ?? 0}
        alt={`Post photo ${(viewing ?? 0) + 1}`}
        onClose={() => setViewing(null)}
      />
    </div>
  );
}
