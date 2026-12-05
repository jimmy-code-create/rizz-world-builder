import { useEffect, useState } from "react";
import { Loader2, Music2, Search } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { searchMusic, type PostMusic } from "@/lib/post-music";

/** Bottom sheet to search songs and attach one to a post. */
export function MusicPicker({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; onPick: (m: PostMusic) => void }) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<PostMusic[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const q = term.trim() || "top hits 2026";
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      setLoading(true); setError(null);
      try { setResults(await searchMusic(q, ctrl.signal)); }
      catch (e) { if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : "Search failed"); }
      finally { if (!ctrl.signal.aborted) setLoading(false); }
    }, 300);
    return () => { clearTimeout(id); ctrl.abort(); };
  }, [term, open]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[80dvh] rounded-t-3xl border-divider bg-card p-0">
        <div className="flex h-full flex-col">
          <div className="p-4 pb-2">
            <SheetTitle className="font-display text-lg">Add music</SheetTitle>
            <label className="mt-3 flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2.5">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                autoFocus
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Search songs or artists"
                aria-label="Search songs or artists"
                className="w-full bg-transparent text-sm outline-hidden placeholder:text-muted-foreground"
              />
              {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            </label>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-6">
            {error && <p className="p-4 text-sm text-destructive">{error}</p>}
            {!error && !loading && results.length === 0 && <p className="p-4 text-sm text-muted-foreground">No songs found.</p>}
            {results.map((m) => (
              <button
                key={m.previewUrl}
                type="button"
                onClick={() => { onPick(m); onOpenChange(false); }}
                className="flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-foreground/5"
              >
                <span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                  {m.artworkUrl ? <img src={m.artworkUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Music2 className="m-3 h-6 w-6" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{m.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{m.artist}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
