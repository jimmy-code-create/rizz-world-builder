import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Image as ImageIcon, Plus, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CloseButton } from "@/components/ui/close-button";
import { FullScreenLayer } from "@/components/FullScreenLayer";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

type HighlightItem = {
  id: string;
  media_url: string;
  media_type: string;
  caption: string | null;
  position: number;
  created_at: string;
};

type StoryHighlight = {
  id: string;
  title: string;
  cover_url: string | null;
  position: number;
  created_at: string;
  items: HighlightItem[];
};

type StoryOption = {
  id: string;
  media_url: string;
  media_type: string;
  caption: string | null;
  created_at: string;
};

type ProfileHighlightsProps = {
  profileId: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  isMe: boolean;
};

/**
 * Instagram-style saved highlights for a profile.
 *
 * Data stays on the existing `story_highlights` / `story_highlight_items`
 * tables. The fallback chain is deliberately boring: cover, then the first
 * image item, then the video's poster frame, then a title-initial gradient.
 * A missing table or an RLS read failure leaves the row out instead of taking
 * the whole profile down.
 */
export function ProfileHighlights({
  profileId,
  username,
  displayName,
  avatarUrl,
  isMe,
}: ProfileHighlightsProps) {
  const qc = useQueryClient();
  const [viewing, setViewing] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [selectedStory, setSelectedStory] = useState<StoryOption | null>(null);
  const [saving, setSaving] = useState(false);
  const [brokenCovers, setBrokenCovers] = useState<Set<string>>(() => new Set());

  const highlightsQ = useQuery({
    queryKey: ["profile-highlights", profileId],
    enabled: !!profileId,
    queryFn: async (): Promise<StoryHighlight[]> => {
      const { data, error } = await (supabase.from("story_highlights") as any)
        .select(
          "id,title,cover_url,position,created_at,items:story_highlight_items(id,media_url,media_type,caption,position,created_at)",
        )
        .eq("owner_id", profileId)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) {
        // An older deployment may not have the table yet. That is an empty
        // shelf, not a broken profile.
        if (/relation|schema cache|does not exist|permission/i.test(error.message ?? "")) {
          return [];
        }
        throw error;
      }
      return ((data ?? []) as any[]).map((row) => ({
        ...row,
        items: [...(row.items ?? [])].sort(
          (a: HighlightItem, b: HighlightItem) => a.position - b.position,
        ),
      }));
    },
  });

  // A new highlight is made from a story that is still inside its 24h window.
  // The picker is a plain grid; multi-item editing can come later.
  const storyOptionsQ = useQuery({
    queryKey: ["highlight-story-options", profileId],
    enabled: isMe && createOpen,
    queryFn: async (): Promise<StoryOption[]> => {
      const { data, error } = await (supabase.from("stories") as any)
        .select("id,media_url,media_type,caption,created_at")
        .eq("author_id", profileId)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(24);
      if (error) throw error;
      return (data ?? []) as StoryOption[];
    },
  });

  const highlights = highlightsQ.data ?? [];
  const activeHighlight = viewing !== null ? highlights[viewing] ?? null : null;

  useEffect(() => {
    // The viewer belongs to one highlight at a time.
    setViewing(null);
  }, [profileId]);

  useEffect(() => {
    if (!createOpen) return;
    setTitle("");
    setSelectedStory(null);
  }, [createOpen]);

  async function createHighlight() {
    const cleanTitle = title.trim().slice(0, 32);
    if (!cleanTitle || !selectedStory) return;
    setSaving(true);
    try {
      const { data: created, error: highlightError } = await (supabase.from("story_highlights") as any)
        .insert({
          owner_id: profileId,
          title: cleanTitle,
          cover_url: selectedStory.media_type === "video" ? null : selectedStory.media_url,
          position: highlights.length,
        })
        .select("id")
        .single();
      if (highlightError) throw highlightError;
      const { error: itemError } = await (supabase.from("story_highlight_items") as any).insert({
        highlight_id: created.id,
        media_url: selectedStory.media_url,
        media_type: selectedStory.media_type,
        caption: selectedStory.caption,
        position: 0,
      });
      if (itemError) throw itemError;
      await qc.invalidateQueries({ queryKey: ["profile-highlights", profileId] });
      toast.success("Highlight saved");
      setCreateOpen(false);
    } catch (error) {
      // TODO: replace this fallback with the moderation/highlight RPC once the
      // backend exposes one. The table insert is the current contract.
      toast.error(error instanceof Error ? error.message : "Couldn't save that highlight.");
    } finally {
      setSaving(false);
    }
  }

  if (highlightsQ.isLoading && !isMe) {
    return (
      <div className="profile-highlights px-4 py-3" aria-label="Highlights loading">
        <div className="profile-highlights__scroller">
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex w-[76px] flex-col items-center gap-2">
              <div className="profile-highlights__skeleton" />
              <div className="h-2.5 w-11 animate-pulse rounded-full bg-foreground/10" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!highlights.length && !isMe) return null;

  return (
    <section className="profile-highlights mt-4" aria-label="Saved highlights">
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          Highlights
        </h2>
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/60">
          Saved stories
        </span>
      </div>

      <div className="profile-highlights__scroller">
        {isMe && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="profile-highlight profile-highlight--new"
            aria-label="Create a new highlight"
          >
            <span className="profile-highlight__ring">
              <span className="profile-highlight__cover">
                <Plus className="h-7 w-7" strokeWidth={2.4} />
              </span>
            </span>
            <span className="profile-highlight__title">New</span>
          </button>
        )}

        {highlights.map((highlight, index) => (
          <HighlightCircle
            key={highlight.id}
            highlight={highlight}
            broken={brokenCovers.has(highlight.id)}
            onBreak={() =>
              setBrokenCovers((current) => {
                const next = new Set(current);
                next.add(highlight.id);
                return next;
              })
            }
            onOpen={() => setViewing(index)}
          />
        ))}

        {highlightsQ.isLoading &&
          isMe &&
          [0, 1, 2].map((index) => (
            <div key={`skeleton-${index}`} className="flex w-[76px] flex-col items-center gap-2">
              <div className="profile-highlights__skeleton" />
              <div className="h-2.5 w-11 animate-pulse rounded-full bg-foreground/10" />
            </div>
          ))}

        <span aria-hidden className="profile-highlights__end" />
      </div>

      {activeHighlight && (
        <HighlightViewer
          highlight={activeHighlight}
          username={username}
          displayName={displayName}
          avatarUrl={avatarUrl}
          onClose={() => setViewing(null)}
          onPrev={() => setViewing((current) => (current === null ? null : Math.max(0, current - 1)))}
          onNext={() =>
            setViewing((current) => {
              if (current === null) return null;
              return current + 1 < highlights.length ? current + 1 : null;
            })
          }
        />
      )}

      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[88dvh] overflow-y-auto rounded-t-3xl border-divider pb-[max(env(safe-area-inset-bottom),1rem)]"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="font-display text-xl">New highlight</SheetTitle>
          </SheetHeader>

          <div className="mt-4 space-y-4">
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Title
              </span>
              <Input
                value={title}
                onChange={(event) => setTitle(event.target.value.slice(0, 32))}
                placeholder="e.g. Summer"
                className="mt-1.5 h-12 rounded-2xl border-divider bg-surface-2"
              />
            </label>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  From your story
                </span>
                <span className="text-[10px] text-muted-foreground/70">Last 24 hours</span>
              </div>

              {storyOptionsQ.isLoading ? (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {[0, 1, 2].map((index) => (
                    <div
                      key={index}
                      className="aspect-square animate-pulse rounded-2xl bg-foreground/10"
                    />
                  ))}
                </div>
              ) : storyOptionsQ.data?.length ? (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {storyOptionsQ.data.map((story) => {
                    const selected = selectedStory?.id === story.id;
                    return (
                      <button
                        key={story.id}
                        type="button"
                        onClick={() => setSelectedStory(story)}
                        aria-pressed={selected}
                        className={cn(
                          "relative aspect-square overflow-hidden rounded-2xl border-2 bg-surface-2 transition-colors",
                          selected ? "border-primary" : "border-divider",
                        )}
                      >
                        {story.media_type === "video" ? (
                          <video
                            src={story.media_url}
                            muted
                            playsInline
                            preload="metadata"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <img
                            src={story.media_url}
                            alt={story.caption ?? ""}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        )}
                        {selected && (
                          <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground">
                            <Check className="h-3.5 w-3.5" strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-2 rounded-2xl border border-dashed border-divider bg-foreground/[0.02] px-4 py-5 text-center">
                  <ImageIcon className="mx-auto h-5 w-5 text-muted-foreground" />
                  <p className="mt-2 text-sm font-semibold text-foreground">No live story yet</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Share a story first, then save it here before it disappears.
                  </p>
                  <Link
                    to="/feed"
                    className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-4 text-xs font-bold text-primary-foreground"
                  >
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Share a story
                  </Link>
                </div>
              )}
            </div>

            <Button
              type="button"
              onClick={() => void createHighlight()}
              disabled={saving || !title.trim() || !selectedStory}
              className="min-h-12 w-full rounded-2xl border-0 bg-primary font-bold text-primary-foreground"
            >
              {saving ? "Saving…" : "Save highlight"}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}

function HighlightCircle({
  highlight,
  broken,
  onBreak,
  onOpen,
}: {
  highlight: StoryHighlight;
  broken: boolean;
  onBreak: () => void;
  onOpen: () => void;
}) {
  const firstImage = highlight.items.find((item) => item.media_type !== "video");
  const firstVideo = highlight.items.find((item) => item.media_type === "video");
  const cover = highlight.cover_url || firstImage?.media_url || null;
  const videoCover = !cover ? firstVideo?.media_url ?? null : null;
  const initial = highlight.title.trim().charAt(0).toUpperCase() || "•";

  return (
    <button
      type="button"
      onClick={onOpen}
      className="profile-highlight"
      aria-label={`Open ${highlight.title} highlight`}
    >
      <span className="profile-highlight__ring">
        <span className="profile-highlight__cover">
          {cover && !broken ? (
            <img
              src={cover}
              alt=""
              loading="lazy"
              decoding="async"
              onError={onBreak}
            />
          ) : videoCover && !broken ? (
            <video
              src={videoCover}
              muted
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
              onError={onBreak}
            />
          ) : (
            <span className="profile-highlight__fallback" aria-hidden="true">
              {initial}
            </span>
          )}
        </span>
      </span>
      <span className="profile-highlight__title">{highlight.title}</span>
    </button>
  );
}

function HighlightViewer({
  highlight,
  username,
  displayName,
  avatarUrl,
  onClose,
  onPrev,
  onNext,
}: {
  highlight: StoryHighlight;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const [index, setIndex] = useState(0);
  const items = highlight.items;
  const item = items[index];

  useEffect(() => {
    setIndex(0);
  }, [highlight.id]);

  const advance = () => {
    if (index + 1 < items.length) setIndex(index + 1);
    else onNext();
  };

  useEffect(() => {
    if (!item || item.media_type === "video") return;
    const timer = window.setTimeout(advance, 5200);
    return () => window.clearTimeout(timer);
    // item.id is the reset signal; advance is intentionally current-index.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, index, items.length]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") advance();
      if (event.key === "ArrowLeft") {
        if (index > 0) setIndex(index - 1);
        else onPrev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, items.length]);

  const name = displayName || username || "Member";

  return (
    <FullScreenLayer open>
      <div className="profile-highlight-viewer" role="dialog" aria-modal="true" aria-label={`${highlight.title} highlight`}>
        <div className="profile-highlight-viewer__progress">
          {items.map((entry, entryIndex) => (
            <span
              key={entry.id}
              className={cn(
                "profile-highlight-viewer__bar",
                entryIndex < index && "profile-highlight-viewer__bar--done",
                entryIndex === index && item?.media_type !== "video" && "profile-highlight-viewer__bar--active",
              )}
            >
              <span />
            </span>
          ))}
        </div>

        <div className="profile-highlight-viewer__top">
          <Avatar className="h-9 w-9 ring-1 ring-white/25">
            <AvatarImage src={avatarUrl ?? undefined} />
            <AvatarFallback className="bg-surface-2 text-xs font-bold text-foreground">
              {name.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold leading-tight">{name}</p>
            <p className="truncate text-[11px] text-white/65">
              {highlight.title}
              {username ? ` · @${username}` : ""}
            </p>
          </div>
          <CloseButton
            onClick={onClose}
            aria-label="Close highlights"
            className="shrink-0 bg-white/10 text-white hover:bg-white/20"
          />
        </div>

        <div className="profile-highlight-viewer__stage">
          {!item ? (
            <p className="text-sm text-white/70">This highlight is empty.</p>
          ) : item.media_type === "video" ? (
            <video
              key={item.id}
              src={item.media_url}
              autoPlay
              playsInline
              muted
              onEnded={advance}
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <img
              key={item.id}
              src={item.media_url}
              alt={item.caption ?? highlight.title}
              className="max-h-full max-w-full object-contain"
            />
          )}

          <button
            type="button"
            aria-label="Previous"
            className="profile-highlight-viewer__tap profile-highlight-viewer__tap--prev"
            onClick={() => (index > 0 ? setIndex(index - 1) : onPrev())}
          />
          <button
            type="button"
            aria-label="Next"
            className="profile-highlight-viewer__tap profile-highlight-viewer__tap--next"
            onClick={advance}
          />

          {(item?.caption || items.length > 1) && (
            <div className="profile-highlight-viewer__insight">
              {item?.caption && <p className="profile-highlight-viewer__caption">{item.caption}</p>}
              {items.length > 1 && (
                <p className="mt-1 text-[11px] font-semibold tabular-nums text-white/55">
                  {index + 1} / {items.length}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </FullScreenLayer>
  );
}
