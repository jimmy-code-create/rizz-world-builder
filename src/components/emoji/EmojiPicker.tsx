import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Search, Smile, Sparkles, Trash2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  groupByRealm,
  readRecentEmoji,
  rememberEmoji,
  searchEmoji,
  sharedEmojiKey,
  useJoinedEmoji,
  type SharedEmoji,
} from "@/lib/emoji-shared";
import { removeSharedEmoji, reportRealmEmoji } from "@/lib/realm-emoji-actions";
import { CatEmoji } from "@/components/emoji/CatEmoji";
import { CAT_EMOJI_MANIFEST } from "@/components/emoji/cat-emoji-manifest";
import { SMILEY_EMOJI } from "@/lib/smiley-data";
import { FluentEmoji } from "@/components/emoji/FluentEmoji";
import "./picker.css";

export type EmojiPick = { kind: "unicode"; value: string } | { kind: "custom"; emoji: SharedEmoji };

/**
 * The one emoji picker in the app.
 *
 * Tabs are Recent, Default, one per joined realm, and the RIZZ cat pack last,
 * with a shortcode search across all of them. It returns what was picked and
 * nothing else, so the same sheet serves a caption (`<:cat:id>`), a reaction
 * (`ce:<id>`) and a chat message without three copies of this UI.
 *
 * Super-reaction mode (`accent`) opens on the RIZZ pack, but every tab stays
 * available: a super can be a cat, a plain glyph or a realm upload. The mode
 * changes how a pick is sent, never which emoji are allowed.
 */
const RIZZ_TAB = "rizz";

/** One row of the default tab, measured in pixels for the virtual window. */
const SMILEY_ROW_H = 40;
const SMILEY_OVERSCAN = 40;

/**
 * The unicode set is ~750 glyphs. Mounting all of them made the sheet's first
 * frame do the work of a long scroll; this keeps only the rows around the
 * viewport in the tree, the same way the composer's picker does.
 */
function VirtualSmileyGrid({ onPick }: { onPick: (char: string) => void }) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef(0);
  const artTimer = useRef(0);
  const [viewport, setViewport] = useState({ top: 0, height: 320, width: 0 });
  // Same rule as the composer grid: a cell is its system glyph while the list
  // moves, and gets its Fluent artwork back when the scroll settles. A flick
  // then never waits on a CDN request per row.
  const [art, setArt] = useState(false);

  useEffect(() => {
    artTimer.current = window.setTimeout(() => setArt(true), 220);
    return () => {
      window.clearTimeout(artTimer.current);
      if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
    };
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const measure = () => {
      setViewport((current) => {
        const top = Math.floor(element.scrollTop / SMILEY_ROW_H) * SMILEY_ROW_H;
        const height = element.clientHeight || current.height;
        const width = element.clientWidth || current.width;
        return current.top === top && current.height === height && current.width === width
          ? current
          : { top, height, width };
      });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const columns = viewport.width >= 560 ? 10 : viewport.width >= 440 ? 9 : 8;
  const rows = useMemo(() => {
    const out: Array<Array<(typeof SMILEY_EMOJI)[number]>> = [];
    for (let index = 0; index < SMILEY_EMOJI.length; index += columns) {
      out.push(SMILEY_EMOJI.slice(index, index + columns));
    }
    return out;
  }, [columns]);

  const start = Math.max(0, Math.floor((viewport.top - SMILEY_OVERSCAN) / SMILEY_ROW_H));
  const end = Math.min(
    rows.length,
    Math.ceil((viewport.top + viewport.height + SMILEY_OVERSCAN) / SMILEY_ROW_H),
  );

  return (
    <div
      ref={scrollRef}
      className="rizz-scroll h-[38dvh] overflow-y-auto overscroll-contain pb-2"
      onScroll={(event) => {
        const element = event.currentTarget;
        const top = Math.floor(element.scrollTop / SMILEY_ROW_H) * SMILEY_ROW_H;
        // Artwork off for the movement, back after it has been still for a
        // moment; the row window itself is measured once per frame.
        setArt((ready) => (ready ? false : ready));
        window.clearTimeout(artTimer.current);
        artTimer.current = window.setTimeout(() => setArt(true), 160);
        if (frameRef.current) return;
        frameRef.current = window.requestAnimationFrame(() => {
          frameRef.current = 0;
          setViewport((current) => (current.top === top ? current : { ...current, top }));
        });
      }}
    >
      <div className="relative" style={{ height: rows.length * SMILEY_ROW_H }}>
        {rows.slice(start, end).map((row, rowIndex) => {
          const rowIndexAbsolute = start + rowIndex;
          return (
            <div
              key={rowIndexAbsolute}
              className="rizz-emoji-grid absolute inset-x-0"
              style={{
                top: rowIndexAbsolute * SMILEY_ROW_H,
                height: SMILEY_ROW_H,
                gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              }}
            >
              {row.map((entry) => (
                <button
                  key={entry.char}
                  type="button"
                  onClick={() => onPick(entry.char)}
                  className="emoji-cell emoji-cell--smiley"
                  aria-label={entry.name}
                  title={entry.name}
                >
                  <span className="emoji-cell__glyph" aria-hidden="true">
                    {art ? <FluentEmoji glyph={entry.char} size={28} /> : null}
                    <span className="emoji-cell__char">{entry.char}</span>
                  </span>
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EmojiPicker({
  open,
  onOpenChange,
  realmId = null,
  onPick,
  canManage = false,
  title = "Emojis",
  footer,
  accent = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The realm being viewed; its emoji are offered even if not shared. */
  realmId?: string | null;
  onPick: (pick: EmojiPick) => void;
  /** Owners and admins see remove; everyone sees report. */
  canManage?: boolean;
  title?: string;
  /** Optional row under the grid — e.g. the post card's super-reaction switch. */
  footer?: React.ReactNode;
  /** Marks a mode that changes what a pick means, e.g. super reactions. */
  accent?: boolean;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const emoji = useJoinedEmoji(realmId);
  const rows = emoji.data ?? [];
  const groups = useMemo(() => groupByRealm(rows), [rows]);
  const [tab, setTab] = useState<string>("default");
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    if (open) setRecent(readRecentEmoji());
    else setQuery("");
  }, [open]);

  // Super mode opens on the cat pack, but the other tabs stay selectable.
  useEffect(() => {
    if (accent) setTab(RIZZ_TAB);
  }, [accent]);

  const rizzEntries = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return CAT_EMOJI_MANIFEST;
    return CAT_EMOJI_MANIFEST.filter((entry) =>
      `${entry.name} ${entry.label} ${entry.tags.join(" ")} ${entry.shortcode}`
        .toLowerCase()
        .includes(term),
    );
  }, [query]);

  const recentRows = useMemo(
    () => recent.map((id) => rows.find((row) => row.id === id)).filter(Boolean) as SharedEmoji[],
    [recent, rows],
  );

  const showing = useMemo(() => {
    if (query.trim()) return searchEmoji(rows, query);
    if (tab === "recent") return recentRows;
    if (tab === "default") return [];
    return groups.find((group) => group.id === tab)?.emoji ?? [];
  }, [groups, query, recentRows, rows, tab]);

  const chooseUnicode = (value: string) => {
    onPick({ kind: "unicode", value });
    onOpenChange(false);
  };

  const chooseCustom = (row: SharedEmoji) => {
    if (!user) return;
    rememberEmoji(row.id);
    onPick({ kind: "custom", emoji: row });
    onOpenChange(false);
  };

  const remove = async (row: SharedEmoji) => {
    try {
      await removeSharedEmoji(row.id);
      await qc.invalidateQueries({ queryKey: sharedEmojiKey(realmId) });
      toast.success(`:${row.shortcode}: removed`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't remove that emoji");
    }
  };

  const report = async (row: SharedEmoji) => {
    try {
      await reportRealmEmoji(row.id, "Reported from the picker");
      toast.success("Reported — a moderator will look at it");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't report that emoji");
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="glass-strong max-h-[76dvh] rounded-t-3xl border-white/10 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] sm:mx-auto sm:max-w-md"
      >
        <SheetHeader className="px-1 text-left">
          <SheetTitle className="flex items-center gap-2 font-display text-base">
            <Smile className="h-4 w-4 text-primary" /> {title}
            {accent ? (
              <span className="ml-auto flex items-center gap-1 rounded-full border border-[var(--super-edge-soft)] bg-[var(--super-wash)] px-2 py-0.5 text-[9px] font-semibold text-[var(--super-paper)]">
                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" /> Super
              </span>
            ) : null}
          </SheetTitle>
        </SheetHeader>

        <div className="mt-2 space-y-3">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search shortcodes"
              className="glass h-10 border-white/10 pl-9"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>

          <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <TabChip
              active={tab === "recent" && !query}
              onClick={() => {
                setTab("recent");
                setQuery("");
              }}
            >
              Recent
            </TabChip>
            <TabChip
              active={tab === "default" && !query}
              onClick={() => {
                setTab("default");
                setQuery("");
              }}
            >
              Default
            </TabChip>
            {groups.map((group) => (
              <TabChip
                key={group.id}
                active={tab === group.id && !query}
                onClick={() => {
                  setTab(group.id);
                  setQuery("");
                }}
                title={group.name}
              >
                {group.name}
              </TabChip>
            ))}
            {/* The RIZZ pack is a tab like any other; in super mode it is simply
                the one selected first. */}
            <TabChip
              active={tab === RIZZ_TAB && !query}
              onClick={() => {
                setTab(RIZZ_TAB);
                setQuery("");
              }}
            >
              RIZZ
            </TabChip>
          </div>

          {tab === RIZZ_TAB ? (
            <div className="grid max-h-[38dvh] grid-cols-8 gap-1 overflow-y-auto pb-2">
              {rizzEntries.length ? (
                rizzEntries.map((entry) => (
                  <button
                    key={entry.shortcode}
                    type="button"
                    onClick={() => chooseUnicode(entry.shortcode)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg transition-transform hover:scale-110 active:scale-95 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    title={`${entry.label} ${entry.shortcode}`}
                    aria-label={`${entry.label} ${entry.shortcode}`}
                  >
                    <CatEmoji name={entry.name} size={30} animate="hover" />
                  </button>
                ))
              ) : (
                <p className="col-span-8 py-8 text-center text-sm text-muted-foreground">
                  No cat matches “{query.trim()}”.
                </p>
              )}
            </div>
          ) : emoji.isLoading && (query.trim() || tab !== "default") ? (
            <div className="flex h-40 items-center justify-center text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : query || tab === "recent" ? (
            <div className="grid max-h-[38dvh] grid-cols-8 gap-1 overflow-y-auto pb-2">
              {showing.length === 0 ? (
                <p className="col-span-8 py-8 text-center text-sm text-muted-foreground">
                  {query ? `No emoji match “${query}”` : "Emoji you use will show up here."}
                </p>
              ) : (
                showing.map((row) => (
                  <CustomTile
                    key={row.id}
                    row={row}
                    canManage={canManage}
                    onPick={() => chooseCustom(row)}
                    onRemove={() => void remove(row)}
                    onReport={() => void report(row)}
                  />
                ))
              )}
            </div>
          ) : tab === "default" ? (
            <VirtualSmileyGrid onPick={chooseUnicode} />
          ) : (
            <div className="grid max-h-[38dvh] grid-cols-8 gap-1 overflow-y-auto pb-2">
              {(groups.find((group) => group.id === tab)?.emoji ?? []).map((row) => (
                <CustomTile
                  key={row.id}
                  row={row}
                  canManage={canManage}
                  onPick={() => chooseCustom(row)}
                  onRemove={() => void remove(row)}
                  onReport={() => void report(row)}
                />
              ))}
            </div>
          )}

          {footer ? <div className="pt-1">{footer}</div> : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function TabChip({
  active,
  onClick,
  children,
  title,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={cn(
        "shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
        active
          ? "bg-primary text-primary-foreground"
          : "bg-white/[0.06] text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function CustomTile({
  row,
  canManage,
  onPick,
  onRemove,
  onReport,
}: {
  row: SharedEmoji;
  canManage: boolean;
  onPick: () => void;
  onRemove: () => void;
  onReport: () => void;
}) {
  const [menu, setMenu] = useState(false);
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onPick}
        onContextMenu={(event) => {
          event.preventDefault();
          setMenu((value) => !value);
        }}
        className="flex h-10 w-10 items-center justify-center rounded-lg transition-transform hover:scale-110 active:scale-95 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        title={`:${row.shortcode}:`}
        aria-label={`:${row.shortcode}:`}
      >
        <img
          src={row.url}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-7 w-7 object-contain"
        />
      </button>
      <button
        type="button"
        onClick={() => setMenu((value) => !value)}
        aria-label={`More for :${row.shortcode}:`}
        className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-white/15 text-[9px] text-white group-hover:flex"
      >
        ⋯
      </button>
      {menu ? (
        <div className="absolute right-0 top-9 z-20 w-36 overflow-hidden rounded-xl border border-white/10 bg-card text-[11px] shadow-xl">
          <button
            type="button"
            onClick={() => {
              setMenu(false);
              onReport();
            }}
            className="block w-full px-3 py-2 text-left hover:bg-white/[0.06]"
          >
            Report
          </button>
          {canManage ? (
            <button
              type="button"
              onClick={() => {
                setMenu(false);
                onRemove();
              }}
              className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-red-300 hover:bg-white/[0.06]"
            >
              <Trash2 className="h-3 w-3" /> Remove
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
