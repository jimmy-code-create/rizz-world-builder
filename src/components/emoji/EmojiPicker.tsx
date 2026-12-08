import { useEffect, useMemo, useState } from "react";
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
import { SMILEY_EMOJI, type Smiley } from "@/lib/smiley-data";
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
 *
 * The unicode tab is 118 glyphs — small enough to mount whole. It used to be a
 * virtual window of Fluent SVG images, one request per cell, and that is what
 * made the grid feel heavy: a flick mounted rows faster than the CDN could
 * answer, so the reader scrolled a wall of placeholders. The tab is now one
 * plain grid of the device's own emoji: every cell paints in the first frame,
 * nothing is fetched, and the list scrolls at native speed. Fluent artwork is
 * still what messages, comments and reactions draw.
 */
const RIZZ_TAB = "rizz";

function SmileyGrid({ onPick }: { onPick: (char: string) => void }) {
  return (
    <div
      role="listbox"
      aria-label="Emoji"
      className="grid grid-cols-8 gap-0 px-1 pb-3 min-[440px]:grid-cols-9 min-[560px]:grid-cols-10"
    >
      {SMILEY_EMOJI.map((entry: Smiley) => (
        <button
          key={entry.char}
          type="button"
          role="option"
          aria-selected={false}
          onClick={() => onPick(entry.char)}
          aria-label={entry.name}
          title={entry.name}
          className="emoji-cell emoji-cell--smiley"
        >
          <span className="emoji-cell__glyph" aria-hidden="true">
            <span className="emoji-cell__char">{entry.char}</span>
          </span>
        </button>
      ))}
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
  // The Default smiley tab paints instantly from local data; realm emoji
  // (the network request) only load once someone leaves that tab or searches.
  const emoji = useJoinedEmoji(realmId, tab !== "default" || query.trim().length > 0);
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
        className="opaque-picker-sheet flex h-[min(82dvh,680px)] max-h-[min(82dvh,680px)] flex-col gap-0 overflow-hidden rounded-t-3xl border-divider p-0 sm:mx-auto sm:max-w-md"
      >
        <SheetHeader className="shrink-0 px-4 pr-10 pt-4 text-left">
          <SheetTitle className="flex items-center gap-2 font-display text-base">
            <Smile className="h-4 w-4 text-primary" /> {title}
            {accent ? (
              <span className="ml-auto flex items-center gap-1 rounded-full border border-[var(--super-edge-soft)] bg-[var(--super-wash)] px-2 py-0.5 text-[9px] font-semibold text-[var(--super-paper)]">
                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" /> Super
              </span>
            ) : null}
          </SheetTitle>
        </SheetHeader>

        <div className="mt-2 shrink-0 space-y-2 px-4">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search shortcodes"
              className="h-10 border-divider bg-foreground/[0.05] pl-9"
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
        </div>

        {/* One scroll region: the header, tabs and footer stay put, the cells
            move. Nothing here fetches while it scrolls. */}
        <div className="rizz-scroll mt-1.5 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2">
          {tab === RIZZ_TAB ? (
            <div className="grid grid-cols-8 gap-1 px-1 pb-3">
              {rizzEntries.length ? (
                rizzEntries.map((entry) => (
                  <button
                    key={entry.shortcode}
                    type="button"
                    onClick={() => chooseUnicode(entry.shortcode)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg transition-transform active:scale-95 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
            <div className="grid grid-cols-8 gap-1 px-1 pb-3">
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
            <SmileyGrid onPick={chooseUnicode} />
          ) : (
            <div className="grid grid-cols-8 gap-1 px-1 pb-3">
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
        </div>

        {footer ? (
          <div className="shrink-0 border-t border-divider px-4 py-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]">
            {footer}
          </div>
        ) : null}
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
          : "bg-foreground/[0.06] text-muted-foreground hover:text-foreground",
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
        className="flex h-10 w-10 items-center justify-center rounded-lg transition-transform active:scale-95 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
        className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-foreground/15 text-[9px] text-foreground group-hover:flex"
      >
        ⋯
      </button>
      {menu ? (
        <div className="absolute right-0 top-9 z-20 w-36 overflow-hidden rounded-xl border border-divider bg-card text-[11px] shadow-xl">
          <button
            type="button"
            onClick={() => {
              setMenu(false);
              onReport();
            }}
            className="block w-full px-3 py-2 text-left hover:bg-foreground/[0.06]"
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
              className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-danger hover:bg-foreground/[0.06]"
            >
              <Trash2 className="h-3 w-3" /> Remove
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
