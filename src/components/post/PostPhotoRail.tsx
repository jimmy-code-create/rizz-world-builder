import { useState } from "react";
import { ImageOff, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type PhotoRailItem = {
  id?: string;
  src: string;
  alt?: string;
};

/**
 * The one photo shape in RIZZ.
 *
 * A Threads-style rail: one swipeable row, each photo a fixed-height tile whose
 * width follows its own aspect ratio. The row starts on the text's left edge and
 * bleeds off the right edge so the next photo peeks in. The feed and the
 * composer use this same component, so what you attach is what gets posted.
 */
export function PostPhotoRail({
  items,
  onOpen,
  onRemove,
  className,
  label = "Post photos",
}: {
  items: PhotoRailItem[];
  onOpen?: (index: number) => void;
  onRemove?: (item: PhotoRailItem, index: number) => void;
  className?: string;
  label?: string;
}) {
  if (!items.length) return null;

  return (
    <div
      data-no-post-open
      role="group"
      aria-label={label}
      className={cn(
        "-mr-3 flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pb-1 pl-3 pr-4",
        "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {items.map((item, index) => (
        <RailPhoto
          key={item.id ?? `${item.src}-${index}`}
          item={item}
          index={index}
          total={items.length}
          onOpen={onOpen}
          onRemove={onRemove}
        />
      ))}
    </div>
  );
}

function RailPhoto({
  item,
  index,
  total,
  onOpen,
  onRemove,
}: {
  item: PhotoRailItem;
  index: number;
  total: number;
  onOpen?: (index: number) => void;
  onRemove?: (item: PhotoRailItem, index: number) => void;
}) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [ratio, setRatio] = useState(1);

  const image = (
    <img
      src={item.src}
      alt={item.alt ?? `Photo ${index + 1}`}
      loading="lazy"
      decoding="async"
      draggable={false}
      onLoad={(event) => {
        const img = event.currentTarget;
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          // Very tall strips and very wide panoramas still read as photos.
          setRatio(Math.min(1.91, Math.max(0.58, img.naturalWidth / img.naturalHeight)));
        }
        setState("ready");
      }}
      onError={() => setState("error")}
      className="h-full w-full object-cover"
    />
  );

  return (
    <div
      className={cn(
        "relative h-[min(320px,42dvh)] max-w-[85vw] shrink-0 snap-start overflow-hidden rounded-[20px] bg-surface-2",
        state === "error" && "grid place-items-center",
      )}
      style={{ aspectRatio: ratio }}
    >
      {onOpen ? (
        <button
          type="button"
          onClick={() => onOpen(index)}
          aria-label={`Open photo ${index + 1} of ${total}`}
          className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        >
          {image}
        </button>
      ) : (
        image
      )}

      {state === "error" && (
        <span className="pointer-events-none absolute inset-0 grid place-items-center text-muted-foreground">
          <ImageOff aria-hidden className="h-5 w-5" />
        </span>
      )}

      {onRemove && (
        <button
          type="button"
          onClick={() => onRemove(item, index)}
          aria-label={`Remove photo ${index + 1}`}
          className="absolute right-0 top-0 grid h-11 w-11 place-items-center rounded-bl-[16px] text-media-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        >
          <span className="grid h-6 w-6 place-items-center rounded-full bg-overlay/75">
            <X aria-hidden className="h-3.5 w-3.5" />
          </span>
        </button>
      )}
    </div>
  );
}
