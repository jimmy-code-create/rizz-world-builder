import { useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MediaViewer } from "@/components/media/MediaViewer";

export function PostGallery({ urls }: { urls: string[] }) {
  const [ref, api] = useEmblaCarousel({ loop: false });
  const [index, setIndex] = useState(0);
  const [viewing, setViewing] = useState<number | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  useEffect(() => {
    if (!api) return;
    const select = () => setIndex(api.selectedScrollSnap());
    api.on("select", select);
    return () => { api.off("select", select); };
  }, [api]);
  return (
    <div data-no-post-open className="relative mb-2 bg-muted">
      <div ref={ref} className="overflow-hidden">
        <div className="flex touch-pan-y">
          {urls.map((url, i) => (
            <div key={`${url}-${i}`} className="relative min-w-0 flex-[0_0_100%] aspect-[4/5] max-h-[480px]">
              {failed.includes(url) ? <div className="grid h-full place-items-center text-muted-foreground"><ImageOff aria-label="Photo unavailable" /></div> :
                <Button variant="ghost" className="h-full w-full rounded-none p-0 hover:bg-transparent" aria-label={`Open photo ${i + 1}`} onClick={() => setViewing(i)}>
                  <img src={url} alt={`Post photo ${i + 1}`} loading="lazy" decoding="async" className="h-full w-full object-contain" onError={() => setFailed((current) => [...current, url])} />
                </Button>}
            </div>
          ))}
        </div>
      </div>
      {urls.length > 1 && <>
        <span className="absolute right-3 top-3 rounded-md bg-background/90 px-2 py-1 text-xs tabular-nums">{index + 1}/{urls.length}</span>
        <Button size="icon" variant="secondary" aria-label="Previous photo" disabled={index === 0} onClick={() => api?.scrollPrev()} className="absolute left-2 top-1/2 h-8 w-8"><ChevronLeft /></Button>
        <Button size="icon" variant="secondary" aria-label="Next photo" disabled={index === urls.length - 1} onClick={() => api?.scrollNext()} className="absolute right-2 top-1/2 h-8 w-8"><ChevronRight /></Button>
        <div className="flex justify-center gap-1 py-2">{urls.map((_, i) => <Button key={i} variant="ghost" size="icon" className="h-5 w-5" aria-label={`Show photo ${i + 1}`} aria-current={index === i} onClick={() => api?.scrollTo(i)}><span className={`h-1.5 w-1.5 rounded-full ${index === i ? "bg-primary" : "bg-muted-foreground/40"}`} /></Button>)}</div>
      </>}
      <MediaViewer open={viewing !== null} src={viewing !== null ? urls[viewing] ?? "" : ""} alt={`Post photo ${(viewing ?? 0) + 1}`} onClose={() => setViewing(null)} />
    </div>
  );
}