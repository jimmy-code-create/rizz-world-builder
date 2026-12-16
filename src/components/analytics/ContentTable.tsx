import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDownWideNarrow, ChevronDown, ChevronUp, Heart, MessageCircle, Sparkles, Eye, Bookmark } from "lucide-react";
import { formatNumber } from "@/lib/formatters";
import { MediaThumb, fmtDate } from "@/components/analytics/shared";

export type ContentRow = {
  id: string;
  kind: "reel" | "post" | "story";
  caption: string;
  coverUrl: string | null;
  createdAt: string;
  views: number | null;
  likes: number;
  comments: number;
  reactions: number;
  saves: number | null;
};

type SortKey = "date" | "views" | "likes" | "comments" | "reactions" | "saves" | "score";

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: "date", label: "Newest" },
  { key: "views", label: "Views" },
  { key: "likes", label: "Likes" },
  { key: "comments", label: "Comments" },
  { key: "reactions", label: "Reactions" },
  { key: "saves", label: "Saves" },
  { key: "score", label: "Top overall" },
];

function scoreOf(r: ContentRow) {
  return (r.views ?? 0) + r.likes * 3 + r.comments * 5 + r.reactions * 2 + (r.saves ?? 0) * 3;
}

export function ContentTable({ rows, detailBase, allLabel }: { rows: ContentRow[]; detailBase: string; allLabel: string }) {
  const [sort, setSort] = useState<SortKey>("score");
  const [dir, setDir] = useState<"desc" | "asc">("desc");
  const [showAll, setShowAll] = useState(false);
  const sorted = useMemo(() => {
    const arr = [...rows];
    const val = (r: ContentRow): number => {
      switch (sort) {
        case "date": return new Date(r.createdAt).getTime();
        case "views": return r.views ?? -1;
        case "likes": return r.likes;
        case "comments": return r.comments;
        case "reactions": return r.reactions;
        case "saves": return r.saves ?? -1;
        default: return scoreOf(r);
      }
    };
    arr.sort((a, b) => (dir === "desc" ? val(b) - val(a) : val(a) - val(b)));
    return arr;
  }, [rows, sort, dir]);
  const visible = showAll ? sorted : sorted.slice(0, 10);

  const sortButton = (key: SortKey, label: string) => (
    <button key={key} type="button" onClick={() => { if (sort === key) setDir((d) => (d === "desc" ? "asc" : "desc")); else { setSort(key); setDir("desc"); } }}
      aria-pressed={sort === key}
      className={`inline-flex min-h-[44px] items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${sort === key ? "border-primary bg-primary/15 text-primary" : "border-divider text-muted-foreground hover:text-foreground"}`}>
      {label}{sort === key ? (dir === "desc" ? <ChevronDown className="h-3.5 w-3.5" aria-hidden /> : <ChevronUp className="h-3.5 w-3.5" aria-hidden />) : null}
    </button>
  );

  const stat = (icon: ReactNode, n: number | null, label: string) => (
    <span className="inline-flex items-center gap-1 tabular-nums" aria-label={label}>{icon}{n === null ? "—" : formatNumber(n)}</span>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sort content">
        <ArrowDownWideNarrow className="h-4 w-4 text-muted-foreground" aria-hidden />
        {SORTS.map((s) => sortButton(s.key, s.label))}
      </div>

      <ul className="mt-1 divide-y divide-divider" aria-label={allLabel}>
        {visible.map((r) => (
          <li key={`${r.kind}-${r.id}`}>
            <Link to="/analytics/content/$itemId" params={{ itemId: r.id }}
              className="flex min-h-[64px] items-center gap-3 py-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`${r.kind === "reel" ? "Reel" : r.kind === "post" ? "Post" : "Story"} detail: ${r.caption || "Untitled"}`}>
              <MediaThumb url={r.coverUrl} type={r.kind === "reel" ? "video" : "image"} tall={r.kind !== "post"} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-foreground">{r.caption || "Untitled"}</span>
                <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                  {stat(<Eye className="h-3.5 w-3.5" aria-hidden />, r.views, "Views")}
                  {stat(<Heart className="h-3.5 w-3.5" aria-hidden />, r.likes, "Likes")}
                  {stat(<MessageCircle className="h-3.5 w-3.5" aria-hidden />, r.comments, "Comments")}
                  {stat(<Sparkles className="h-3.5 w-3.5" aria-hidden />, r.reactions, "Reactions")}
                  {stat(<Bookmark className="h-3.5 w-3.5" aria-hidden />, r.saves, "Saves")}
                </span>
                <span className="block text-[11px] tabular-nums text-muted-foreground">{fmtDate(r.createdAt)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {sorted.length > 10 && (
        <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}
          className="mt-1 min-h-[44px] w-full rounded-xl border border-divider text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          {showAll ? "Show less" : `Show all ${sorted.length} items`}
        </button>
      )}
    </div>
  );
}
