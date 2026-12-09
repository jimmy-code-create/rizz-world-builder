import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Eye, Heart, Music2, Plus, X } from "lucide-react";
import { CloseButton } from "@/components/ui/close-button";
import { AnimatePresence, motion, MotionConfig, useAnimationControls } from "framer-motion";
import { StoryComposer } from "@/components/StoryComposer";
import { FullScreenLayer } from "@/components/FullScreenLayer";
import { toast } from "@/lib/toast";
import { StoryFooter } from "@/components/story/StoryReactions";
import { useStoryReactors } from "@/lib/story-reactions";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { renderCaptionWithTags } from "@/lib/hashtags";
import { EmojiText } from "@/components/emoji/EmojiText";
import { useMentionLabels } from "@/lib/mention-tokens";
import { useStoriesStore } from "@/lib/stories-store";
import { useI18n } from "@/lib/i18n";
import { hapticButton, hapticStoryTransition } from "@/lib/haptics";
import { parsePostMusic } from "@/lib/post-music";

/**
 * The stories row at the top of the feed, and the full-screen viewer.
 *
 * Stories are 24-hour posts, NOT chat messages: they live in `public.stories`
 * (author, media, caption, expires_at, like_count, audience) and never touch
 * `messages` or `direct_messages` — a reply goes to the author's DM inbox as a
 * normal DM, and the story itself is never rendered in a chat.
 *
 * What was broken before this:
 *  - the like button only flipped a local flag: there was no `story_likes` table
 *    and no `like_count`, so nothing was saved and no count was ever shown;
 *  - tapping the heart again re-inserted the same row and silently failed;
 *  - a failed like left the UI lying about the state (no rollback);
 *  - the ring was always a gradient, so an unseen story looked the same as one
 *    you had already watched.
 *
 * All four are fixed here: the toggle is optimistic with a real rollback, the
 * count round-trips through Postgres, and seen state is remembered per device.
 */
type Story = {
  id: string;
  author_id: string;
  media_url: string;
  media_type: string;
  caption: string | null;
  created_at: string;
  expires_at: string;
  like_count: number;
  music?: unknown;
  view_count: number;
  visibility: "public" | "close_friends" | "followers" | "following";
  author: {
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    accent_color: string | null;
  } | null;
};

const SEEN_KEY = "rizz:story-seen";

/** author id -> the newest story timestamp that author has already shown me. */
type SeenMap = Record<string, string>;

function loadSeen(): SeenMap {
  if (typeof localStorage === "undefined") return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(SEEN_KEY) || "{}") as SeenMap;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function StoriesStrip() {
  const { user, profile } = useAuth();
  const { t } = useI18n();
  const [stories, setStories] = useState<Story[]>([]);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [seen, setSeen] = useState<SeenMap>(() => loadSeen());

  const load = useCallback(async () => {
    setLoadError(null);
    const { data, error } = await supabase
      .from("stories")
      .select(
        "*, author:profiles!stories_author_id_fkey(username,display_name,avatar_url,accent_color)",
      )
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false });
    if (error) {
      setLoadError(error.message);
      setLoading(false);
      return;
    }
    const rawStories = (data ?? []) as unknown as Story[];
    if (user) {
      // Fetch who I am following and who follows me in parallel
      const [{ data: myFollowings }, { data: authorsFollowingMe }] = await Promise.all([
        supabase.from("follows").select("following_id").eq("follower_id", user.id),
        supabase.from("follows").select("follower_id").eq("following_id", user.id),
      ]);

      const followingIds = new Set(
        (myFollowings ?? []).map((r: { following_id: string }) => r.following_id),
      );
      const followingMeSet = new Set(
        (authorsFollowingMe ?? []).map((r: { follower_id: string }) => r.follower_id),
      );

      // Home page feed only shows stories from accounts we follow (plus our own)
      const filtered = rawStories.filter((s) => {
        if (s.author_id === user.id) return true;
        if (!followingIds.has(s.author_id)) return false;
        if (s.visibility === "following") {
          return followingMeSet.has(s.author_id);
        }
        return true;
      });
      setStories(filtered);
    } else {
      setStories([]);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  // Which of these stories I have already liked — one query for the whole strip.
  useEffect(() => {
    if (!user) {
      setLiked(new Set());
      return;
    }
    void (async () => {
      const { data, error } = await supabase
        .from("story_likes")
        .select("story_id")
        .eq("user_id", user.id);
      if (error) {
        // A read failure must not blank the strip; the button just starts unliked.
        console.debug("Could not load your story likes", error);
        return;
      }
      setLiked(new Set((data ?? []).map((row) => (row as { story_id: string }).story_id)));
    })();
  }, [user]);

  const markSeen = useCallback((authorId: string, at: string) => {
    setSeen((current) => {
      const previous = current[authorId];
      if (previous && new Date(previous) >= new Date(at)) return current;
      const next = { ...current, [authorId]: at };
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(next));
      } catch {
        // Private mode: seen state is simply forgotten on reload.
      }
      return next;
    });
  }, []);

  /**
   * Optimistic like with a real rollback.
   *
   * The count is changed locally first so the tap feels instant, then written
   * through the user's own session (the `story_likes` policies allow only your
   * own rows) and the `bump_story_likes` trigger moves `stories.like_count`.
   * Anything that goes wrong puts the count back exactly as it was.
   */
  const toggleLike = useCallback(
    async (storyId: string) => {
      if (!user) {
        toast.info("Sign in to like stories");
        return false;
      }
      const wasLiked = liked.has(storyId);
      const delta = wasLiked ? -1 : 1;
      const snapshot = stories;

      hapticButton(); // Haptic feedback on like

      setLiked((current) => {
        const next = new Set(current);
        if (wasLiked) next.delete(storyId);
        else next.add(storyId);
        return next;
      });
      setStories((current) =>
        current.map((story) =>
          story.id === storyId
            ? { ...story, like_count: Math.max(0, story.like_count + delta) }
            : story,
        ),
      );

      const query = supabase.from("story_likes");
      const { error } = wasLiked
        ? await query.delete().eq("story_id", storyId).eq("user_id", user.id)
        : await query.insert({ story_id: storyId, user_id: user.id });

      if (error) {
        // Roll back both halves so the UI never shows a like that wasn't saved.
        setLiked((current) => {
          const next = new Set(current);
          if (wasLiked) next.add(storyId);
          else next.delete(storyId);
          return next;
        });
        setStories(snapshot);
        toast.error(
          error.code === "23505"
            ? "You already liked this story."
            : "Couldn't save your like — check your connection and try again.",
        );
        return false;
      }
      return true;
    },
    [liked, stories, user],
  );

  // group by author, latest first
  const grouped = useMemo(
    () =>
      Array.from(
        stories
          .reduce((map, story) => {
            const key = story.author_id;
            if (!map.has(key)) map.set(key, [] as Story[]);
            map.get(key)!.push(story);
            return map;
          }, new Map<string, Story[]>())
          .values(),
      ),
    [stories],
  );

  const hasUnseen = (group: Story[]) => {
    const last = seen[group[0].author_id];
    if (!last) return true;
    return group.some((story) => new Date(story.created_at) > new Date(last));
  };

  useEffect(() => {
    const active = new Set(stories.map((s) => s.author_id));
    const unseen = new Set(grouped.filter((g) => hasUnseen(g)).map((g) => g[0].author_id));
    useStoriesStore.getState().setActiveAuthors(active, unseen);
  }, [stories, seen, grouped]);

  const myGroupIdx = grouped.findIndex((g) => g[0].author_id === user?.id);
  const myStories = myGroupIdx >= 0 ? grouped[myGroupIdx] : [];
  const myHasUnseen = myStories.length > 0 && hasUnseen(myStories);

  return (
    <>
      <div className="-mx-4 mb-5 overflow-x-auto px-4 scrollbar-hide md:mx-0 md:px-0">
        <div className="flex items-start gap-3.5 min-[400px]:gap-4">
          {/* "Your Story" — Instagram sizing that still fits our feed width:
              68px on small phones, 76px from 400px up, so four avatars plus a
              peek of the fifth always show. Gradient ring when unseen, gray
              when seen, plain avatar + blue + badge when there is no story. */}
          <div className="flex shrink-0 flex-col items-center gap-1.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  hapticButton();
                  if (myStories.length > 0 && myGroupIdx >= 0) {
                    setViewing(myGroupIdx);
                    markSeen(user!.id, myStories[0].created_at);
                  } else {
                    setComposerOpen(true);
                  }
                }}
                className={`relative flex h-[68px] w-[68px] items-center justify-center rounded-full transition-transform hover:scale-[1.03] active:scale-95 min-[400px]:h-[76px] min-[400px]:w-[76px] ${
                  myStories.length > 0
                    ? myHasUnseen
                      ? "story-ring-unseen p-[3px]"
                      : "story-ring-seen p-[3px]"
                    : "p-0"
                }`}
                aria-label={myStories.length > 0 ? "View your story" : "Add to your story"}
              >
                <span
                  className={`flex h-full w-full items-center justify-center rounded-full ${
                    myStories.length > 0 ? "bg-background p-[2.5px]" : ""
                  }`}
                >
                  <Avatar className="h-full w-full">
                    <AvatarImage src={profile?.avatar_url ?? undefined} />
                    <AvatarFallback className="bg-primary/20 text-sm font-bold text-primary">
                      {(profile?.display_name || profile?.username || "You")
                        .charAt(0)
                        .toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </span>
              </button>

              {myStories.length === 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setComposerOpen(true);
                  }}
                  title="Add to story"
                  aria-label="Add to story"
                  className="absolute -bottom-0.5 -right-0.5 z-10 grid h-[22px] w-[22px] place-items-center rounded-full bg-[#0095f6] text-white shadow-sm ring-[2.5px] ring-background transition-transform hover:scale-110 active:scale-90"
                >
                  <Plus className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                </button>
              )}
            </div>
            <span className="w-[68px] truncate text-center text-[11px] font-medium leading-tight text-foreground/90 min-[400px]:w-[76px]">
              {t("your_story")}
            </span>
          </div>

          {loading &&
            [0, 1, 2].map((index) => (
              <div key={index} className="flex shrink-0 flex-col items-center gap-1.5">
                <div className="h-[68px] w-[68px] animate-pulse rounded-full bg-foreground/10 min-[400px]:h-[76px] min-[400px]:w-[76px]" />
                <div className="h-2.5 w-12 animate-pulse rounded-full bg-foreground/10" />
              </div>
            ))}

          {grouped
            .filter((g) => g[0].author_id !== user?.id)
            .map((group) => {
              const story = group[0];
              const unseen = hasUnseen(group);
              const actualIdx = grouped.indexOf(group);
              return (
                <button
                  type="button"
                  key={story.author_id}
                  onClick={() => {
                    hapticButton();
                    setViewing(actualIdx);
                    markSeen(story.author_id, story.created_at);
                  }}
                  className="flex shrink-0 flex-col items-center gap-1.5 transition-transform hover:scale-[1.03] active:scale-95"
                  aria-label={`${unseen ? "Unseen story" : "Story"} from @${story.author?.username ?? "user"}`}
                >
                  <span
                    className={`relative block h-[68px] w-[68px] rounded-full min-[400px]:h-[76px] min-[400px]:w-[76px] ${
                      unseen ? "story-ring-unseen p-[3px]" : "story-ring-seen p-[3px]"
                    }`}
                  >
                    <span className="flex h-full w-full items-center justify-center rounded-full bg-background p-[2.5px]">
                      <Avatar className="h-full w-full">
                        <AvatarImage src={story.author?.avatar_url ?? undefined} />
                        <AvatarFallback className="bg-primary/20 text-sm font-bold text-primary">
                          {(story.author?.username ?? "?").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    </span>
                    {story.like_count > 0 && (
                      <span className="absolute -bottom-1 -right-1 z-10 inline-flex items-center gap-0.5 rounded-full border border-divider bg-overlay/85 px-1.5 py-0.5 text-[9px] font-bold text-media-text shadow-sm">
                        <Heart className="h-2.5 w-2.5 fill-danger text-danger" aria-hidden="true" />
                        {story.like_count}
                      </span>
                    )}
                  </span>
                  <span className="w-[68px] truncate text-center text-[11px] font-medium leading-tight text-foreground/80 min-[400px]:w-[76px]">
                    @{story.author?.username ?? "?"}
                  </span>
                </button>
              );
            })}
        </div>
      </div>

      {!loading && loadError && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-3"
        >
          <span className="text-xs">Stories couldn't be loaded.</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => void load()}
          >
            Try again
          </Button>
        </div>
      )}

      <AnimatePresence>
        {viewing !== null && grouped[viewing] && (
          <StoryViewer
            key={grouped[viewing][0].author_id}
            group={grouped[viewing]}
            likedIds={liked}
            onToggleLike={toggleLike}
            onClose={() => setViewing(null)}
            onNext={() => {
              const next = viewing + 1 < grouped.length ? viewing + 1 : null;
              setViewing(next);
              if (next !== null) markSeen(grouped[next][0].author_id, grouped[next][0].created_at);
            }}
            onPrev={() => {
              const previous = viewing - 1 >= 0 ? viewing - 1 : null;
              setViewing(previous);
              if (previous !== null)
                markSeen(grouped[previous][0].author_id, grouped[previous][0].created_at);
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {composerOpen && (
          <StoryComposer
            open={composerOpen}
            onClose={() => setComposerOpen(false)}
            onPosted={load}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function StoryViewer({
  group,
  likedIds,
  onToggleLike,
  onClose,
  onNext,
  onPrev,
}: {
  group: Story[];
  likedIds: Set<string>;
  onToggleLike: (storyId: string) => Promise<boolean>;
  onClose: () => void;
  onNext: () => void;
  onPrev: () => void;
}) {
  const [idx, setIdx] = useState(0);
  const story = group[idx];
  const storyMusic = useMemo(() => parsePostMusic(story?.music), [story?.music]);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const { user } = useAuth();
  const [viewersOpen, setViewersOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const pressStart = useRef<{ x: number; y: number } | null>(null);
  const remainingMs = useRef(5000);
  const timerStartedAt = useRef(0);
  const lastTap = useRef(0);
  const heart = useAnimationControls();
  const [heartBurst, setHeartBurst] = useState(0);

  const storyId = story?.id ?? "";
  const captionBodies = useMemo(() => [story?.caption ?? ""], [story?.caption]);
  const mentionLabel = useMentionLabels(captionBodies);
  const isMine = !!user && user.id === story?.author_id;
  const isLiked = likedIds.has(storyId);
  // Quick reactions, their counts, the optimistic toggle and the realtime
  // channel all come from the shared StoryFooter (useStoryReactions).
  const reactors = useStoryReactors(storyId, isMine && viewersOpen);

  /** emoji -> how many people used it, biggest first (author view only). */
  const reactorCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of reactors.data ?? []) counts.set(row.emoji, (counts.get(row.emoji) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [reactors.data]);

  /** viewer id -> the emoji that person left, shown next to their name. */
  const reactionsByViewer = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const row of reactors.data ?? []) {
      map.set(row.user_id, [...(map.get(row.user_id) ?? []), row.emoji]);
    }
    return map;
  }, [reactors.data]);

  const viewers = useQuery({
    queryKey: ["story-viewers", storyId],
    enabled: !!user && isMine && viewersOpen && !!story,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("story_views")
        .select("viewer_id, viewed_at")
        .eq("story_id", storyId)
        .order("viewed_at", { ascending: false });
      if (error) throw error;
      const rows = data ?? [];
      const byViewer = new Map<string, (typeof rows)[number]>();
      for (const row of rows) if (!byViewer.has(row.viewer_id)) byViewer.set(row.viewer_id, row);
      const uniqueRows = [...byViewer.values()];
      const viewerIds = uniqueRows.map((row) => row.viewer_id);
      if (!viewerIds.length) return [];
      const { data: profiles, error: profileError } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url")
        .in("id", viewerIds);
      if (profileError) throw profileError;
      const byId = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
      return uniqueRows.map((row) => ({ ...row, viewer: byId.get(row.viewer_id) ?? null }));
    },
  });

  /** True when the DM landed, so the footer can clear its pill. */
  const sendStoryReply = async (text: string): Promise<boolean> => {
    if (!user || !story) return false;
    if (isMine) {
      toast.info("You can't reply to your own story.");
      return false;
    }
    try {
      // The reply is a normal DM that carries the story id, so it lands in the
      // author's inbox as a message with the story attached — never as a story
      // rendered inside chat.
      const { error } = await supabase.from("direct_messages").insert({
        sender_id: user.id,
        recipient_id: story.author_id,
        body: text,
        story_id: story.id,
      });
      if (error) throw error;
      toast.success("Reply sent to their inbox");
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't send your story reply");
      return false;
    }
  };

  // Music follows the story: hold pauses it, release and story changes resume.
  useEffect(() => {
    const audio = musicRef.current;
    if (!audio || !storyMusic) return;
    if (paused) audio.pause();
    else void audio.play().catch(() => undefined);
  }, [paused, storyMusic]);

  useEffect(() => {
    remainingMs.current = 5000;
  }, [idx, storyId]);

  useEffect(() => {
    if (paused) return;
    if (user && story) {
      supabase
        .from("story_views")
        .insert({ story_id: story.id, viewer_id: user.id })
        .then(() => {});
    }
    const timer = setTimeout(() => {
      if (idx + 1 < group.length) setIdx(idx + 1);
      else onNext();
    }, remainingMs.current);
    timerStartedAt.current = Date.now();
    return () => {
      clearTimeout(timer);
      remainingMs.current = Math.max(
        0,
        remainingMs.current - (Date.now() - timerStartedAt.current),
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, storyId, group.length, paused, user]);

  /** A double tap likes (and never un-likes) and pops a heart. */
  const handleDoubleTap = async () => {
    setHeartBurst((value) => value + 1);
    void heart.start({ scale: [0.4, 1.15, 1], opacity: [0, 1, 1], transition: { duration: 0.32 } });
    if (!isLiked) await onToggleLike(storyId);
  };

  const registerTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      lastTap.current = 0;
      void handleDoubleTap();
      return true;
    }
    lastTap.current = now;
    return false;
  };

  if (!story) return null;

  return (
    <FullScreenLayer open>
      <MotionConfig reducedMotion="user">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          data-immersive="true"
          className="fixed inset-0 z-[120] flex items-center justify-center bg-overlay/95 text-media-text"
          onClick={onClose}
        >
          <div
            className="relative z-10 flex h-[100dvh] w-full flex-col overflow-hidden bg-surface-2"
            style={{
              paddingTop: "env(safe-area-inset-top, 0px)",
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="absolute left-4 right-4 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] z-30 flex gap-1">
              {group.map((_, index) => (
                <div
                  key={index}
                  className="h-1 flex-1 overflow-hidden rounded-full bg-foreground/20"
                >
                  <div
                    className={`h-full bg-surface transition-all ${
                      index < idx
                        ? "w-full"
                        : index === idx
                          ? "w-full animate-[progress_5s_linear]"
                          : "w-0"
                    }`}
                    style={{ animationPlayState: paused ? "paused" : "running" }}
                  />
                </div>
              ))}
            </div>

            <CloseButton
              onClick={() => {
                hapticButton();
                onClose();
              }}
              aria-label="Close story"
              className="absolute right-3 top-[calc(env(safe-area-inset-top,0px)+1.75rem)] z-30 bg-overlay/55 backdrop-blur-md"
            />

            <div className="absolute left-3 top-[calc(env(safe-area-inset-top,0px)+1.75rem)] z-30 flex items-center gap-2 rounded-full bg-overlay/45 px-2 py-1.5 backdrop-blur-md">
              <Avatar className="h-7 w-7 ring-1 ring-border">
                <AvatarImage src={story.author?.avatar_url ?? undefined} />
                <AvatarFallback>
                  {(story.author?.username ?? "?").charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <Link
                to="/u/$username"
                params={{ username: story.author?.username ?? "" }}
                className="max-w-36 truncate text-xs font-semibold hover:underline"
              >
                @{story.author?.username}
              </Link>
              {story.visibility === "close_friends" && (
                <span className="rounded-full bg-success px-2 py-0.5 text-[10px] font-bold text-success-contrast">
                  Close friends
                </span>
              )}
              {story.visibility === "followers" && (
                <span className="rounded-full bg-info px-2 py-0.5 text-[10px] font-bold text-info-contrast">
                  Followers
                </span>
              )}
              {story.visibility === "following" && (
                <span className="rounded-full bg-warning px-2 py-0.5 text-[10px] font-bold text-warning-contrast">
                  Following only
                </span>
              )}
            </div>

            {isMine && (
              <button
                type="button"
                onClick={() => {
                  hapticButton();
                  setViewersOpen(true);
                }}
                aria-label="See story viewers and likes"
                className="absolute right-16 top-[calc(env(safe-area-inset-top,0px)+1.75rem)] z-30 inline-flex h-11 items-center gap-1.5 rounded-full border border-divider bg-overlay/55 px-3 text-xs text-foreground backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Eye className="h-4 w-4" />{" "}
                {story.like_count > 0 ? `${story.like_count} ❤` : "Viewers"}
              </button>
            )}

            <div
              className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-overlay/65 pt-10"
              onPointerDown={(event) => {
                if ((event.target as HTMLElement).closest("button, a, input")) return;
                pressStart.current = { x: event.clientX, y: event.clientY };
                setPaused(true);
              }}
              onPointerUp={(event) => {
                const start = pressStart.current;
                pressStart.current = null;
                setPaused(false);
                if (!start) return;
                const dx = event.clientX - start.x;
                const dy = event.clientY - start.y;
                if (dy > 90) {
                  onClose();
                  return;
                }
                if (dx < -90) {
                  if (idx + 1 < group.length) setIdx(idx + 1);
                  else onNext();
                  return;
                }
                if (dx > 90) {
                  if (idx > 0) setIdx(idx - 1);
                  else onPrev();
                  return;
                }
                // A tap (not a drag) can be the second half of a double tap.
                if (Math.abs(dx) < 8 && Math.abs(dy) < 8) registerTap();
              }}
              onPointerCancel={() => {
                pressStart.current = null;
                setPaused(false);
              }}
            >
              {story.media_type === "video" ? (
                <video
                  src={story.media_url}
                  autoPlay
                  playsInline
                  muted={false}
                  className="h-full max-h-full max-w-full object-contain"
                />
              ) : (
                <img
                  src={story.media_url}
                  alt={story.caption ?? "Story"}
                  loading="lazy"
                  decoding="async"
                  className="h-full max-h-full w-full object-cover"
                />
              )}

              <button
                type="button"
                aria-label="Previous story"
                className="absolute left-0 top-16 z-20 h-[calc(100%-4rem)] w-[12%] cursor-w-resize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                onClick={(event) => {
                  event.stopPropagation();
                  if (idx > 0) setIdx(idx - 1);
                  else {
                    hapticStoryTransition();
                    onPrev();
                  }
                }}
              />
              <button
                type="button"
                aria-label="Next story"
                className="absolute right-0 top-16 z-20 h-[calc(100%-4rem)] w-[12%] cursor-e-resize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                onClick={(event) => {
                  event.stopPropagation();
                  if (idx + 1 < group.length) setIdx(idx + 1);
                  else {
                    hapticStoryTransition();
                    onNext();
                  }
                }}
              />

              {storyMusic && (
                <>
                  <audio
                    ref={musicRef}
                    src={storyMusic.previewUrl}
                    loop
                    playsInline
                    className="hidden"
                  />
                  <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex max-w-[75%] items-center gap-1.5 rounded-full bg-overlay/55 px-2.5 py-1.5 text-[11px] font-semibold text-media-text backdrop-blur-md">
                    <Music2 className="h-3.5 w-3.5" />
                    <span className="truncate">
                      {storyMusic.title} · {storyMusic.artist}
                    </span>
                  </div>
                </>
              )}

              {/* Double-tap heart. Re-keyed so the animation replays each time. */}
              <AnimatePresence>
                {heartBurst > 0 && (
                  <motion.span
                    key={heartBurst}
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1.1, opacity: 1 }}
                    exit={{ scale: 1.4, opacity: 0 }}
                    transition={{ duration: 0.32, ease: "easeOut" }}
                    className="pointer-events-none absolute grid place-items-center"
                    aria-hidden="true"
                  >
                    <Heart className="h-24 w-24 fill-primary text-primary" />
                  </motion.span>
                )}
              </AnimatePresence>
            </div>

            {story.caption && (
              <p className="max-h-24 overflow-y-auto border-t border-divider px-4 py-2.5 text-center text-sm leading-snug text-foreground/90">
                {renderCaptionWithTags(story.caption).map((part, index) =>
                  part.mentionToken ? (
                    <span key={index} className="mention-highlight font-medium">
                      {mentionLabel(part.mentionToken)}
                    </span>
                  ) : part.mention ? (
                    <Link
                      key={index}
                      to="/u/$username"
                      params={{ username: part.mention }}
                      className="mention-highlight font-medium hover:underline"
                    >
                      {part.text}
                    </Link>
                  ) : part.tag ? (
                    <Link
                      key={index}
                      to="/tag/$tag"
                      params={{ tag: part.tag }}
                      className="font-medium text-primary hover:underline"
                    >
                      {part.text}
                    </Link>
                  ) : (
                    <EmojiText key={index} text={part.text} />
                  ),
                )}
              </p>
            )}

            <StoryFooter
              storyId={story.id}
              storyAuthorId={story.author_id}
              isLiked={isLiked}
              likeCount={story.like_count}
              onToggleLike={() => onToggleLike(story.id)}
              onSendReply={sendStoryReply}
              onComposerFocusChange={setPaused}
            />

            <Dialog open={viewersOpen} onOpenChange={setViewersOpen}>
              <DialogContent className="glass-strong z-[140] border-divider">
                <DialogTitle>Story insights</DialogTitle>
                <div className="flex items-center gap-4 pb-1">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    <Eye className="h-4 w-4 text-primary" /> {story.view_count} views
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    <Heart className="h-4 w-4 fill-primary text-primary" /> {story.like_count} likes
                  </span>
                </div>
                {reactorCounts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-foreground/[0.06] px-2.5 py-2">
                    <span className="mr-0.5 text-xs font-semibold text-muted-foreground">
                      Reactions
                    </span>
                    {reactorCounts.map(([emoji, count]) => (
                      <span
                        key={emoji}
                        className="inline-flex items-center gap-1 rounded-full bg-foreground/10 px-2 py-0.5"
                      >
                        <span className="text-sm leading-none" aria-hidden>
                          {emoji}
                        </span>
                        <span className="text-xs font-bold tabular-nums">{count}</span>
                      </span>
                    ))}
                  </div>
                )}
                {viewers.isLoading ? (
                  <p className="text-sm text-muted-foreground">Loading viewers…</p>
                ) : viewers.isError ? (
                  <p className="text-sm text-muted-foreground">
                    Viewer details aren't available right now.
                  </p>
                ) : (viewers.data ?? []).length ? (
                  <div className="max-h-[50dvh] space-y-2 overflow-y-auto">
                    {viewers.data!.map((row: any, index: number) => (
                      <div
                        key={`${row.viewed_at}-${index}`}
                        className="flex items-center gap-3 rounded-xl p-2"
                      >
                        <Avatar className="h-9 w-9">
                          <AvatarImage src={row.viewer?.avatar_url ?? undefined} />
                          <AvatarFallback>
                            {(row.viewer?.username ?? "?").charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {row.viewer?.display_name || `@${row.viewer?.username ?? "user"}`}
                        </span>
                        {(reactionsByViewer.get(row.viewer_id) ?? []).map((emoji) => (
                          <span key={emoji} className="text-base leading-none" aria-hidden>
                            {emoji}
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No viewers yet.</p>
                )}
              </DialogContent>
            </Dialog>
          </div>
        </motion.div>
      </MotionConfig>
    </FullScreenLayer>
  );
}
