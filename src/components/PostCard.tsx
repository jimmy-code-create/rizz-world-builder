import { Fragment, memo, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Heart,
  MessageCircle,
  Smile,
  Share2,
  Bookmark,
  MoreHorizontal,
  Trash2,
  Flag,
  Link as LinkIcon,
  Link2,
  ExternalLink,
  Pencil,
  Copy,
  EyeOff,
  VolumeX,
  Download,
  Languages,
  Pin,
  PinOff,
  Quote,
  Ban,
  Lock,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { SwipeSheet } from "@/components/ui/swipe-sheet";
import { BadgeRow } from "@/components/BadgeChip";
import { ReactionPills, groupReactions } from "@/components/reactions/ReactionPills";
import { AnimatedCount } from "@/components/ui/animated-count";
import { SuperReactionBurst, type SuperBurst } from "@/components/reactions/SuperReactionBurst";
import { EmojiPicker, type EmojiPick } from "@/components/emoji/EmojiPicker";
import { EmojiText } from "@/components/emoji/EmojiText";
import { emojiReactionKey } from "@/lib/emoji-shared";
import { cn, formatCount } from "@/lib/utils";
import { getActiveLanguage, useI18n, tf, formatRelativeTime } from "@/lib/i18n";
import { emojiTextClass } from "@/lib/text-size";
import { normalizeAvatarUrl } from "@/lib/default-avatars";
import { Avatar, AvatarFallback, AvatarImage, InteractiveAvatar } from "@/components/ui/avatar";
import { Nameplate } from "@/components/profile/Nameplate";
import { ProfilePreviewTrigger } from "@/components/ProfilePreview";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import {
  toggleLike,
  addReaction,
  removeReaction,
  fetchReactions,
  toggleSuperReaction,
  useSuperReactionsSupport,
  deletePost,
  reportPost,
  updatePostCaption,
  togglePinPost,
  type FeedPost,
  type PostReactionRow,
} from "@/lib/posts";
import { usePurify } from "@/lib/purify";
import { openPurifyPaywall } from "@/lib/purify-paywall";
import { MAX_REACTIONS_PER_MESSAGE, MAX_SUPER_REACTIONS } from "@/lib/reactions";
import { hapticReaction } from "@/lib/haptics";
import { toggleBookmark } from "@/lib/bookmarks";
import { PollBlock } from "@/components/post/PollBlock";
import { QuoteEmbed } from "@/components/post/QuoteEmbed";
import { PostMusicPill } from "@/components/post/PostMusicPill";
import { CommentSection } from "@/components/comments/CommentSection";
import { GifContent } from "@/components/GifContent";
import { renderGifSegments } from "@/lib/gif-content";
import { ShareToChatSheet } from "@/components/share/ShareToChatSheet";
import { shareDraftForPost } from "@/lib/share-to-chat";
import { MarkdownText } from "@/components/MarkdownText";
import { ExternalVideoEmbed } from "@/components/ExternalVideoEmbed";
import { RizzVideoPlayer } from "@/components/RizzVideoPlayer";
import { parseExternalReelLink } from "@/lib/external-reels";
import { blockUser, muteUser } from "@/lib/social";
import { renderCaptionWithTags } from "@/lib/hashtags";
import { toast } from "@/lib/toast";
import { useMediaViewer } from "@/components/media/useMediaViewer";
import { translateText, detectSourceLang, LANGUAGE_NAMES } from "@/lib/translate";
import { loadPrefs } from "@/lib/prefs";
import { PostGallery } from "@/components/post/PostGallery";
import { postImages } from "@/lib/post-quality";
import { PostReactionsSheet } from "@/components/reactions/PostReactionsSheet";
import { parsePostMusic } from "@/lib/post-music";

const REPORT_REASONS = ["Spam", "Harassment", "Nudity", "Hate speech", "Violence", "Other"];

const HIDDEN_KEY = "rizz:hidden-posts";
const MUTED_KEY = "rizz:muted-authors";
const readSet = (k: string): Set<string> => {
  if (typeof window === "undefined") return new Set();
  try {
    return new Set(JSON.parse(localStorage.getItem(k) || "[]"));
  } catch {
    return new Set();
  }
};
const writeSet = (k: string, s: Set<string>) => {
  if (typeof window === "undefined") return;
  localStorage.setItem(k, JSON.stringify([...s]));
};

function timeAgo(iso: string) {
  return formatRelativeTime(iso);
}

function PostCardImpl({
  post,
  liked: initialLiked,
  saved: initialSaved,
  thread,
}: {
  post: FeedPost;
  liked?: boolean;
  saved?: boolean;
  /** Position inside a thread, when this card is part of one. */
  thread?: { index: number; total: number };
}) {
  const isPinned = (post as any).is_pinned === true;
  const externalVideo =
    post.media_type === "video" && post.media_url ? parseExternalReelLink(post.media_url) : null;
  const { user } = useAuth();
  const purify = usePurify();
  const superSupport = useSuperReactionsSupport();
  const { t } = useI18n();
  const qc = useQueryClient();
  const nav = useNavigate();

  /**
   * Tapping a card opens the full post page (`/p/:postId`).
   *
   * The guard list matters: every control in the footer is a button, and
   * opening the post when somebody meant to like it or play a video would be
   * a bug, not a shortcut. Text selection is left alone too, so copying a
   * caption does not navigate away mid-drag. The feed's scroll position is
   * saved here so the back button can put the reader where they were.
   */
  const goToPost = (event?: { target?: EventTarget | null }) => {
    const target = event?.target as HTMLElement | null | undefined;
    if (
      target?.closest?.(
        "a,button,input,textarea,select,video,audio,label,[role='button'],[role='menu'],[data-no-post-open]",
      )
    ) {
      return;
    }
    if (typeof window !== "undefined" && window.getSelection()?.toString()) return;
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/p/")) return;
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/feed")) {
      try {
        sessionStorage.setItem("rizz:feed-scroll", String(window.scrollY));
      } catch {
        // Private mode: the post still opens, it just will not restore scroll.
      }
    }
    void nav({ to: "/p/$postId", params: { postId: post.id } });
  };
  const [liked, setLiked] = useState(!!initialLiked);
  const [likeCount, setLikeCount] = useState(post.like_count);
  const localLikeChange = useRef(false);
  const [showComments, setShowComments] = useState(false);
  const [saved, setSaved] = useState(!!initialSaved);
  const [hidden, setHidden] = useState(false);
  const [burst, setBurst] = useState(0);
  const lastTap = useRef(0);
  const burstTimer = useRef<number | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const [reactionsNearViewport, setReactionsNearViewport] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(
    () => () => {
      if (burstTimer.current !== null) window.clearTimeout(burstTimer.current);
    },
    [],
  );

  useEffect(() => {
    const hp = readSet(HIDDEN_KEY);
    const ma = readSet(MUTED_KEY);
    if (hp.has(post.id) || (post.author_id && ma.has(post.author_id))) setHidden(true);
  }, [post.id, post.author_id]);

  useEffect(() => {
    if (hidden || post.reaction_count < 1 || !cardRef.current) return;
    if (typeof IntersectionObserver === "undefined") {
      setReactionsNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setReactionsNearViewport(true);
        observer.disconnect();
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(cardRef.current);
    return () => observer.disconnect();
  }, [hidden, post.reaction_count]);

  const reactions = useQuery({
    queryKey: ["reactions", post.id],
    queryFn: () => fetchReactions(post.id),
    enabled: post.reaction_count > 0 && reactionsNearViewport,
    staleTime: 30_000,
  });

  // Grouped once, in the shape the shared pill row wants: unicode and custom
  // (`ce:<id>`) keys sort by count and highlight the ones you left.
  const reactionGroups = useMemo(
    () => groupReactions(reactions.data ?? [], user?.id),
    [reactions.data, user?.id],
  );

  const likeMut = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to like");
      const wasLiked = liked;
      localLikeChange.current = true;
      setLiked(!wasLiked);
      setLikeCount((c) => c + (wasLiked ? -1 : 1));
      try {
        const result = await toggleLike(post.id, user.id, wasLiked);
        setLiked(result.liked);
        setLikeCount(result.like_count);
        return result;
      } catch (e) {
        localLikeChange.current = false;
        setLiked(wasLiked);
        setLikeCount((c) => c + (wasLiked ? 1 : -1));
        throw e;
      }
    },
    onSuccess: (result) => {
      if (!user) return;
      qc.setQueriesData<Set<string>>({ queryKey: ["my-likes", user.id] }, (previous) => {
        if (!previous) return previous;
        const next = new Set(previous);
        if (result.liked) next.add(post.id);
        else next.delete(post.id);
        return next;
      });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  useEffect(() => {
    if (initialLiked === undefined) return;
    if (!localLikeChange.current) {
      setLiked(initialLiked);
    } else if (initialLiked === liked) {
      localLikeChange.current = false;
    }
  }, [initialLiked, liked]);

  const reactMut = useMutation({
    mutationFn: async ({ emoji, mine }: { emoji: string; mine: boolean }) => {
      if (!user) throw new Error("Sign in to react");
      if (mine) await removeReaction(post.id, user.id, emoji);
      else await addReaction(post.id, user.id, emoji);
    },
    onMutate: async ({ emoji, mine }) => {
      const queryKey = ["reactions", post.id] as const;
      await qc.cancelQueries({ queryKey });
      const previous = qc.getQueryData<Awaited<ReturnType<typeof fetchReactions>>>(queryKey) ?? [];
      const next = mine
        ? previous.filter((reaction) => reaction.emoji !== emoji || reaction.user_id !== user?.id)
        : [...previous, { emoji, user_id: user?.id ?? "" }];
      qc.setQueryData(queryKey, next);
      return { queryKey, previous };
    },
    onSuccess: (_data, variables) => {
      // SINGLE SOURCE OF TRUTH: the server owns the count. Reconcile the
      // reaction list once after the toggle so a chip never lies (a remote
      // SINGLE SOURCE OF TRUTH: the server owns the count. Reconcile the
      // reaction list once after the toggle so a chip never lies (a remote
      // echo, a failed remove or a count the feed cached wrong, all self-heal
      // here). The feed's cached reaction_count is nudged in place instead of
      // invalidated — no refetch, no flicker, no stale number.
      void qc.invalidateQueries({ queryKey: ["reactions", post.id] });
      if (variables) {
        const delta = variables.mine ? -1 : 1;
        qc.setQueriesData<{ id: string; reaction_count?: number }[]>(
          { queryKey: ["feed"] },
          (posts) =>
            posts?.map((entry) =>
              entry.id === post.id
                ? { ...entry, reaction_count: Math.max(0, (entry.reaction_count ?? 0) + delta) }
                : entry,
            ),
        );
      }
    },
    onError: (e: Error, _variables, context) => {
      if (context) qc.setQueryData(context.queryKey, context.previous);
      // A failed remove also leaves the cached reaction_count off by one —
      // reconcile the post list the same way a success would.
      void qc.invalidateQueries({ queryKey: ["reactions", post.id] });
      const mine = _variables?.mine;
      qc.setQueriesData<{ id: string; reaction_count?: number }[]>(
        { queryKey: ["feed"] },
        (posts) =>
          posts?.map((entry) =>
            entry.id === post.id
              ? {
                  ...entry,
                  reaction_count: Math.max(0, (entry.reaction_count ?? 0) + (mine ? 1 : -1)),
                }
              : entry,
          ),
      );
      toast.error(e.message);
    },
  });
  const toggleReaction = (emoji: string) => {
    if (!user) {
      toast.error("Sign in to react");
      return;
    }
    hapticReaction();
    const current =
      qc.getQueryData<Awaited<ReturnType<typeof fetchReactions>>>(["reactions", post.id]) ??
      reactions.data ??
      [];
    const mine = current.some(
      (reaction) => reaction.emoji === emoji && reaction.user_id === user.id,
    );
    const mineCount = current.filter((reaction) => reaction.user_id === user.id).length;
    if (!mine && mineCount >= MAX_REACTIONS_PER_MESSAGE) {
      toast.error(`You can add up to ${MAX_REACTIONS_PER_MESSAGE} reactions to a post.`);
      return;
    }
    reactMut.mutate({ emoji, mine });
  };

  // Super reactions belong to Purify members. `allowed` is the same gate the
  // rest of the app uses (open until billing is enforced), and the toggle only
  // appears once the database has the `kind` column to store it in.
  const canSendSuper = purify.allowed && superSupport.data === true;
  const bumpFeedReactionCount = (delta: number) => {
    if (!delta) return;
    qc.setQueriesData<{ id: string; reaction_count?: number }[]>({ queryKey: ["feed"] }, (posts) =>
      posts?.map((entry) =>
        entry.id === post.id
          ? { ...entry, reaction_count: Math.max(0, (entry.reaction_count ?? 0) + delta) }
          : entry,
      ),
    );
  };

  const superMut = useMutation({
    mutationFn: async ({ emoji }: { emoji: string }) => {
      if (!user) throw new Error("Sign in to react");
      if (!canSendSuper) throw new Error("Super reactions are a Purify perk");
      return toggleSuperReaction(post.id, emoji);
    },
    onMutate: async ({ emoji }) => {
      const queryKey = ["reactions", post.id] as const;
      await qc.cancelQueries({ queryKey });
      const previous = qc.getQueryData<PostReactionRow[]>(queryKey) ?? reactions.data ?? [];
      const mineRow = previous.find(
        (reaction) => reaction.emoji === emoji && reaction.user_id === user?.id,
      );
      const wasSuper = mineRow?.kind === "super";
      // One super per post. Picking a different emoji moves the existing super
      // instead of stacking a second one; picking the same super removes it.
      const withoutMySuper = previous.filter(
        (reaction) => !(reaction.user_id === user?.id && reaction.kind === "super"),
      );
      const withoutTarget = withoutMySuper.filter(
        (reaction) => !(reaction.emoji === emoji && reaction.user_id === user?.id),
      );
      const next = wasSuper
        ? withoutMySuper
        : [...withoutTarget, { emoji, user_id: user?.id ?? "", kind: "super" as const }];
      qc.setQueryData(queryKey, next);
      return {
        queryKey,
        previous,
        delta: next.length - previous.length,
        fresh: !wasSuper,
      };
    },
    onSuccess: (_data, variables, context) => {
      void qc.invalidateQueries({ queryKey: ["reactions", post.id] });
      bumpFeedReactionCount(context?.delta ?? 0);
      // Any newly-sent super, including moving it to another emoji, gets the
      // celebration. Upgrades and removals stay quiet.
      if (context?.fresh) {
        // The burst starts at the pill row, not the middle of the card.
        const rect = pillsRef.current?.getBoundingClientRect();
        setSuperBurst({
          key: variables.emoji,
          seq: Date.now(),
          at: rect
            ? { x: rect.left + Math.min(rect.width / 2, 96), y: rect.top + rect.height / 2 }
            : null,
        });
        setSuperFlash(true);
        window.setTimeout(() => setSuperFlash(false), 720);
      }
    },
    onError: (e: Error, _variables, context) => {
      if (context) qc.setQueryData(context.queryKey, context.previous);
      void qc.invalidateQueries({ queryKey: ["reactions", post.id] });
      bumpFeedReactionCount(-(context?.delta ?? 0));
      toast.error(e.message);
    },
  });

  const accent = post.author?.accent_color || "var(--brand-signal)";
  const initial = (post.author?.display_name || post.author?.username || "?")
    .charAt(0)
    .toUpperCase();

  const bookmarkMut = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to save");
      const was = saved;
      setSaved(!was);
      try {
        await toggleBookmark(post.id, user.id, was);
      } catch (e) {
        setSaved(was);
        throw e;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bookmarks"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [editOpen, setEditOpen] = useState(false);
  const [caption, setCaption] = useState(post.caption ?? "");
  const [mediaFailed, setMediaFailed] = useState(false);
  const [reactionsSheetOpen, setReactionsSheetOpen] = useState(false);
  const [reactPickerOpen, setReactPickerOpen] = useState(false);
  const [superMode, setSuperMode] = useState(false);
  const [superBurst, setSuperBurst] = useState<SuperBurst | null>(null);
  // The card edge answers a super reaction with a 0.7s violet flash. It is the
  // reduced-motion version of the burst too, so it always runs.
  const [superFlash, setSuperFlash] = useState(false);
  const pillsRef = useRef<HTMLDivElement | null>(null);
  const [initialReactionTab, setInitialReactionTab] = useState<string | null>(null);

  const [translatedCaption, setTranslatedCaption] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [showTranslated, setShowTranslated] = useState(false);
  const [translatedLang, setTranslatedLang] = useState<string>("");

  const handleTranslate = async () => {
    if (!post.caption?.trim()) {
      toast.info(t("no_caption"));
      return;
    }
    const currentLang = getActiveLanguage();
    const langLabel = LANGUAGE_NAMES[currentLang] ?? currentLang;

    if (showTranslated) {
      setShowTranslated(false);
      return;
    }

    if (translatedCaption && translatedLang === currentLang) {
      setShowTranslated(true);
      toast.success(`${t("translated_to")} ${langLabel}`);
      return;
    }

    setIsTranslating(true);
    try {
      const translated = await translateText(post.caption, currentLang);
      setTranslatedCaption(translated);
      setTranslatedLang(currentLang);
      setShowTranslated(true);
      toast.success(`${t("translated_to")} ${langLabel}`);
    } catch {
      toast.error(tf("translate_failed", { lang: langLabel }));
    } finally {
      setIsTranslating(false);
    }
  };

  const viewerLang = getActiveLanguage();
  const detectedSource = post.caption ? detectSourceLang(post.caption) : null;
  const canTranslate = Boolean(
    post.caption?.trim() && (!detectedSource || detectedSource !== viewerLang),
  );
  const music = useMemo(() => parsePostMusic(post.music), [post.music]);

  const deleteMut = useMutation({
    mutationFn: () => deletePost(post.id),
    onSuccess: () => {
      toast.success("Post deleted");
      qc.invalidateQueries({ queryKey: ["feed"] });
      qc.invalidateQueries({ queryKey: ["user-posts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reportMut = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to report");
      await reportPost({ postId: post.id, reporterId: user.id, reason: reportReason });
    },
    onSuccess: () => {
      toast.success("Report submitted — thanks");
      setReportOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const editMut = useMutation({
    mutationFn: () => updatePostCaption(post.id, caption),
    onSuccess: () => {
      toast.success("Post updated");
      setEditOpen(false);
      qc.invalidateQueries({ queryKey: ["feed"] });
      qc.invalidateQueries({ queryKey: ["user-posts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const pinMut = useMutation({
    mutationFn: () => togglePinPost(post.id, isPinned),
    onSuccess: () => {
      toast.success(isPinned ? "Unpinned" : "Pinned to top");
      qc.invalidateQueries({ queryKey: ["user-posts"] });
      qc.invalidateQueries({ queryKey: ["feed"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const isMine = user?.id === post.author_id;
  // The permalink for a single post, so a link can point at the post itself
  // and not just the profile it happens to sit on.
  const postUrl = typeof window !== "undefined" ? `${window.location.origin}/p/${post.id}` : "";
  // Sharing happens inside Rizz first — a DM, a group or a realm — so a post
  // never dead-ends in the OS share sheet.
  const [shareOpen, setShareOpen] = useState(false);
  const shareDraft = useMemo(
    () =>
      shareDraftForPost({
        caption: post.caption,
        mediaUrl: post.media_url,
        mediaKind: post.media_type,
        permalink: postUrl,
        title: "Share post",
      }),
    [post.caption, post.media_url, post.media_type, postUrl],
  );

  // Tapping the photo (not the caption) opens the full-screen viewer.
  const media = useMediaViewer();

  const doubleTapLike = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      if (!liked) likeMut.mutate();
      setBurst((b) => b + 1);
      if (burstTimer.current !== null) window.clearTimeout(burstTimer.current);
      burstTimer.current = window.setTimeout(() => setBurst(0), 650);
    }
    lastTap.current = now;
  };
  const hideLocally = () => {
    const s = readSet(HIDDEN_KEY);
    s.add(post.id);
    writeSet(HIDDEN_KEY, s);
    setHidden(true);
    toast.success("Post hidden");
  };
  const muteAuthor = () => {
    if (!post.author_id) return;
    const s = readSet(MUTED_KEY);
    s.add(post.author_id);
    writeSet(MUTED_KEY, s);
    if (user) muteUser(user.id, post.author_id).catch(() => {});
    setHidden(true);
    toast.success(`Muted @${post.author?.username}`);
  };
  const blockAuthor = async () => {
    if (!user || !post.author_id) return;
    if (!confirm(`Block @${post.author?.username}? You won't see each other anywhere on RIZZ.`))
      return;
    try {
      await blockUser(user.id, post.author_id);
      setHidden(true);
      qc.invalidateQueries({ queryKey: ["feed"] });
      toast.success(`Blocked @${post.author?.username}`);
    } catch (e: any) {
      toast.error(e.message);
    }
  };
  const quoteThis = () => {
    window.dispatchEvent(
      new CustomEvent("rizz:new-post", { detail: { intent: null, quoteId: post.id } }),
    );
  };
  const copyText = () => {
    if (!post.caption) return toast.info("No caption to copy");
    navigator.clipboard.writeText(post.caption);
    toast.success("Caption copied");
  };
  const downloadMedia = () => {
    if (!post.media_url) return toast.info("No media to download");
    const a = document.createElement("a");
    a.href = post.media_url;
    a.target = "_blank";
    a.rel = "noopener";
    a.click();
    toast.success("Opening media");
  };
  const viewOriginal = () => {
    if (!externalVideo?.ok) return;
    const link = document.createElement("a");
    link.href = externalVideo.value.sourceUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.click();
  };

  // The post's "..." menu is one list of actions rendered two ways: Discord's
  // anchored popover for a mouse, and the same swipeable bottom sheet the chat
  // menus use on a phone. The list is built once so the two can't drift.
  const isMobile = useIsMobile();
  const [actionsOpen, setActionsOpen] = useState(false);
  type PostAction = {
    id: string;
    label: string;
    icon: LucideIcon;
    onSelect: () => void;
    destructive?: boolean;
    separator?: boolean;
  };
  const buildPostActions = (): PostAction[] => {
    const items: PostAction[] = [
      {
        id: "link",
        label: "Copy link",
        icon: LinkIcon,
        onSelect: () => {
          navigator.clipboard.writeText(postUrl);
          toast.success("Link copied");
        },
      },
      { id: "text", label: "Copy text", icon: Copy, onSelect: copyText },
      { id: "quote", label: "Quote post", icon: Quote, onSelect: quoteThis },
    ];
    if (canTranslate) {
      items.push({
        id: "translate",
        label: isTranslating
          ? "Translating…"
          : showTranslated
            ? "Show original"
            : `Translate (${LANGUAGE_NAMES[viewerLang] || "Preferred"})`,
        icon: Languages,
        onSelect: handleTranslate,
      });
    }
    if (externalVideo?.ok) {
      items.push({
        id: "original",
        label: "View original",
        icon: ExternalLink,
        onSelect: viewOriginal,
      });
    }
    if (post.media_url && !externalVideo?.ok) {
      items.push({
        id: "download",
        label: "Download media",
        icon: Download,
        onSelect: downloadMedia,
      });
    }
    if (isMine) {
      items.push({
        id: "pin",
        label: isPinned ? "Unpin from profile" : "Pin to profile",
        icon: isPinned ? PinOff : Pin,
        onSelect: () => pinMut.mutate(),
      });
      items.push({
        id: "edit",
        label: "Edit caption",
        icon: Pencil,
        onSelect: () => {
          setCaption(post.caption ?? "");
          setEditOpen(true);
        },
      });
      items.push({
        id: "delete",
        label: "Delete post",
        icon: Trash2,
        destructive: true,
        separator: true,
        onSelect: () => {
          if (confirm("Delete this post?")) deleteMut.mutate();
        },
      });
    } else {
      items.push({
        id: "hide",
        label: "Hide this post",
        icon: EyeOff,
        onSelect: hideLocally,
        separator: true,
      });
      items.push({
        id: "mute",
        label: `Mute @${post.author?.username}`,
        icon: VolumeX,
        onSelect: muteAuthor,
      });
      items.push({
        id: "block",
        label: `Block @${post.author?.username}`,
        icon: Ban,
        onSelect: blockAuthor,
      });
      items.push({
        id: "report",
        label: "Report post",
        icon: Flag,
        destructive: true,
        onSelect: () => setReportOpen(true),
      });
    }
    return items;
  };

  if (hidden) return null;
  // A removed post leaves the feed entirely — no notice card, no wrapper.
  if (post.moderation_status === "removed") return null;

  return (
    <motion.article
      ref={cardRef}
      id={`post-${post.id}`}
      data-tour="post"
      onClick={goToPost}
      className={cn(
        "feed-post-card relative isolate cursor-pointer overflow-hidden",
        superFlash && "super-card-flash",
      )}
    >
      <header className="flex items-center gap-2.5 px-3 pt-2.5 pb-1.5">
        <AuthorAvatarLink post={post} initial={initial} />
        <div className="flex-1 min-w-0">
          <AuthorNameLink post={post} />
          <p className="text-xs text-muted-foreground truncate flex items-center gap-1.5">
            <span className="truncate">
              @{post.author?.username} · {timeAgo(post.created_at)}
            </span>
            {(post as any).edited_at && <span className="text-[10px] italic">· edited</span>}
            {post.visibility === "close_friends" && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-success px-1.5 text-[9px] font-semibold text-success-contrast">
                <Lock className="h-2.5 w-2.5" /> Close friends
              </span>
            )}
            {isPinned && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary">
                <Pin className="h-2.5 w-2.5 fill-current" /> Pinned
              </span>
            )}
            {(thread && thread.total > 1) || post.thread_id ? (
              <Link
                to="/p/$postId"
                params={{ postId: post.thread_id ?? post.id }}
                onClick={(event) => event.stopPropagation()}
                className="inline-flex items-center gap-0.5 rounded-full bg-foreground/[0.06] px-1.5 py-px text-[9px] font-semibold text-muted-foreground transition-colors hover:bg-primary/15 hover:text-primary"
              >
                <Link2 className="h-2.5 w-2.5" />
                {thread && thread.total > 1 ? `Thread ${thread.index}/${thread.total}` : "Thread"}
              </Link>
            ) : null}
          </p>
        </div>
        {isMobile ? (
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground h-8 w-8"
            aria-label="More"
            aria-haspopup="dialog"
            onClick={() => setActionsOpen(true)}
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground h-8 w-8"
                aria-label="More"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass-strong border-divider">
              {buildPostActions().map((item) => (
                <Fragment key={item.id}>
                  {item.separator ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuItem
                    onClick={item.onSelect}
                    disabled={item.id === "translate" && isTranslating}
                    className={
                      item.destructive ? "text-destructive focus:text-destructive" : undefined
                    }
                  >
                    <item.icon className="mr-2 h-4 w-4" /> {item.label}
                  </DropdownMenuItem>
                </Fragment>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* The same actions as a sheet you can swipe away, so a phone never gets
            the desktop popover floating over the post. */}
        <SwipeSheet open={actionsOpen} onOpenChange={setActionsOpen} title="Post actions">
          <div className="px-1 pb-1">
            {buildPostActions().map((item) => (
              <Fragment key={item.id}>
                {item.separator ? (
                  <div aria-hidden className="my-1 h-px bg-foreground/[0.06]" />
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    item.onSelect();
                  }}
                  className={cn(
                    "flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-left text-[14px] font-medium transition-colors",
                    item.destructive
                      ? "text-danger-contrast hover:bg-danger hover:text-danger-contrast-contrast"
                      : "text-muted-foreground hover:bg-foreground/[0.08] hover:text-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-8 w-8 shrink-0 place-items-center rounded-[10px]",
                      item.destructive
                        ? "bg-danger/10 text-danger"
                        : "bg-foreground/[0.055] text-muted-foreground",
                    )}
                  >
                    <item.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              </Fragment>
            ))}
          </div>
        </SwipeSheet>
      </header>

      {post.caption && (
        <div className="px-3 pb-1.5">
          <div
            className={cn(
              "text-[15px] leading-snug",
              emojiTextClass(
                showTranslated && translatedCaption ? translatedCaption : post.caption,
              ),
            )}
          >
            {renderGifSegments(
              showTranslated && translatedCaption ? translatedCaption : post.caption,
            ).map((segment, segmentIndex) =>
              segment.isGif || segment.isSticker ? (
                <GifContent key={`media-${segmentIndex}`}>{segment.marker ?? ""}</GifContent>
              ) : (
                <MarkdownText
                  key={`text-${segmentIndex}`}
                  text={segment.value}
                  renderPlainText={(plain) =>
                    renderCaptionWithTags(plain).map((p, i) => {
                      if (p.tag) {
                        return (
                          <Link
                            key={i}
                            to="/tag/$tag"
                            params={{ tag: p.tag }}
                            className="text-primary hover:underline font-medium"
                          >
                            {p.text}
                          </Link>
                        );
                      }
                      if (p.mention) {
                        return (
                          <Link
                            key={i}
                            to="/u/$username"
                            params={{ username: p.mention }}
                            className="mention-highlight hover:underline font-medium"
                          >
                            {p.text}
                          </Link>
                        );
                      }
                      if (p.url) {
                        return (
                          <a
                            key={i}
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline break-words"
                          >
                            {p.text}
                          </a>
                        );
                      }
                      return <EmojiText key={i} text={p.text} />;
                    })
                  }
                />
              ),
            )}
          </div>
          {showTranslated && (
            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Languages className="h-3 w-3 text-primary" />
              <span>
                {t("translated_to")} {LANGUAGE_NAMES[translatedLang] ?? translatedLang}
              </span>
              <span>·</span>
              <button
                type="button"
                onClick={() => setShowTranslated(false)}
                className="font-medium text-primary hover:underline focus-visible:outline-none"
              >
                See original
              </button>
            </div>
          )}
          {!showTranslated && translatedCaption && (
            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Languages className="h-3 w-3" />
              <button
                type="button"
                onClick={() => setShowTranslated(true)}
                className="font-medium text-primary hover:underline focus-visible:outline-none"
              >
                {tf("see_translation_as", {
                  lang: LANGUAGE_NAMES[translatedLang] ?? translatedLang,
                })}
                <span className="ml-1 rounded-full border border-primary/40 px-1 py-px text-[8px] font-semibold text-primary">
                  {t("beta")}
                </span>
              </button>
            </div>
          )}
          {(() => {
            const detectedSource = detectSourceLang(post.caption);
            const userLang = getActiveLanguage();
            const isDifferentLang = detectedSource !== userLang;
            if (!isDifferentLang || translatedCaption || post.caption.trim().length <= 3)
              return null;
            return (
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Languages className="h-3 w-3" />
                <button
                  type="button"
                  onClick={handleTranslate}
                  disabled={isTranslating}
                  className="font-medium text-muted-foreground hover:text-primary hover:underline focus-visible:outline-none"
                >
                  {isTranslating
                    ? t("translating")
                    : tf("translate_post_as", { lang: LANGUAGE_NAMES[userLang] || "Preferred" })}
                  <span className="ml-1 rounded-full border border-primary/40 px-1 py-px text-[8px] font-semibold text-primary">
                    {t("beta")}
                  </span>
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {music && (
        <div className="px-3 pb-2">
          <PostMusicPill music={music} />
        </div>
      )}

      {post.quote_post_id && <QuoteEmbed postId={post.quote_post_id} />}
      <PollBlock
        postId={post.id}
        translation={
          showTranslated && translatedLang ? { active: true, targetLang: translatedLang } : null
        }
      />

      {post.media_type !== "video" && postImages(post).length > 0 && (
        <PostGallery urls={postImages(post)} />
      )}
      {post.media_type === "video" && post.media_url && !mediaFailed && (
        <div
          className="post-media-frame relative mb-2 max-h-[min(48dvh,390px)] overflow-hidden bg-surface-2"
          onClick={
            externalVideo?.ok
              ? undefined
              : (event) => {
                  // Photos and GIFs open the viewer; anything else keeps the like tap.
                  if (media.onMediaClick(event)) return;
                  doubleTapLike();
                }
          }
        >
          {media.viewer}
          {post.media_type === "video" ? (
            externalVideo?.ok ? (
              <ExternalVideoEmbed
                sourceUrl={post.media_url}
                className="aspect-video w-full rounded-xl border border-divider"
              />
            ) : (
              <RizzVideoPlayer
                src={post.media_url}
                label={`Video by @${post.author?.username ?? "creator"}`}
              />
            )
          ) : (
            <div className="relative w-full overflow-hidden flex items-center justify-center bg-foreground/[0.02]">
              {!imageLoaded && (
                <div
                  className="absolute inset-0 skeleton-shimmer animate-shimmer-sweep min-h-[180px] motion-reduce:animate-none"
                  aria-hidden="true"
                />
              )}
              <img
                src={post.media_url}
                alt=""
                loading="lazy"
                decoding="async"
                onLoad={() => setImageLoaded(true)}
                onError={() => setMediaFailed(true)}
                className={`w-full max-h-[min(48dvh,390px)] object-contain transition-opacity duration-300 ${
                  imageLoaded ? "opacity-100 blur-0" : "opacity-0 blur-sm"
                }`}
              />
            </div>
          )}
          <AnimatePresence>
            {!externalVideo?.ok && burst > 0 && (
              <motion.div
                key={burst}
                initial={{ scale: reduceMotion ? 1 : 0.88, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
                className="pointer-events-none absolute inset-0 z-10 grid place-items-center"
              >
                <span className="inline-flex items-center gap-1.5 rounded-full border border-divider bg-overlay/65 px-3 py-1.5 text-xs font-semibold text-media-text shadow-lg backdrop-blur-md">
                  <Heart className="h-3.5 w-3.5 fill-primary text-primary" />
                  Liked
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {reactionGroups.length > 0 && (
        <div ref={pillsRef} className="flex items-center px-3 pb-2">
          {/* One pill row for every surface: a unicode reaction draws its glyph,
              a custom one draws its image, and long-press opens who reacted. */}
          <ReactionPills
            groups={reactionGroups}
            onToggle={toggleReaction}
            onShowReactors={(key) => {
              setInitialReactionTab(key);
              setReactionsSheetOpen(true);
            }}
          />
        </div>
      )}

      <footer className="flex h-10 items-center gap-0.5 px-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => likeMut.mutate()}
          data-tour="post-like"
          className={`h-8 px-2 relative gap-1.5 rounded-full touch-manipulation before:absolute before:-inset-y-1.5 before:inset-x-0 ${liked ? "text-primary" : "text-muted-foreground"}`}
        >
          <motion.span animate={liked ? { scale: [1, 1.4, 1] } : {}}>
            <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} />
          </motion.span>
          <AnimatedCount value={likeCount} format={formatCount} className="text-xs font-medium" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => goToPost()}
          aria-label="Open the post and its comments"
          className="h-8 px-2 relative gap-1.5 rounded-full text-muted-foreground touch-manipulation before:absolute before:-inset-y-1.5 before:inset-x-0"
        >
          <MessageCircle className="h-4 w-4" />
          <AnimatedCount
            value={post.comment_count ?? 0}
            format={formatCount}
            className="text-xs font-medium"
          />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setReactPickerOpen(true)}
          className="h-8 w-8 p-0 relative rounded-full text-muted-foreground touch-manipulation before:absolute before:-inset-y-1.5 before:-inset-x-1"
          aria-label="React to post"
          title="React with any emoji"
        >
          <Smile className="h-4 w-4" />
        </Button>
        <div className="flex-1" />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => bookmarkMut.mutate()}
          className={`h-8 w-8 p-0 relative rounded-full touch-manipulation before:absolute before:-inset-y-1.5 before:-inset-x-1 ${saved ? "text-primary" : "text-muted-foreground"}`}
          aria-label="Save post"
        >
          <Bookmark className={`h-4 w-4 ${saved ? "fill-current" : ""}`} />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShareOpen(true)}
          className="h-8 w-8 p-0 relative rounded-full text-muted-foreground touch-manipulation before:absolute before:-inset-y-1.5 before:-inset-x-1"
          aria-label="Share post"
        >
          <Share2 className="h-4 w-4" />
        </Button>
      </footer>

      <ShareToChatSheet open={shareOpen} onOpenChange={setShareOpen} draft={shareDraft} />

      <AnimatePresence>{showComments && <CommentsThread postId={post.id} />}</AnimatePresence>

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="glass-strong border-divider">
          <DialogTitle className="font-display">Report this post</DialogTitle>
          <DialogDescription>Tell us what's wrong. Our team will review.</DialogDescription>
          <div className="grid grid-cols-2 gap-2 pt-2">
            {REPORT_REASONS.map((r) => (
              <button
                key={r}
                onClick={() => setReportReason(r)}
                className={`text-sm rounded-xl px-3 py-2 border transition-colors ${reportReason === r ? "border-primary bg-primary/15" : "border-divider hover:bg-foreground/5"}`}
              >
                {r}
              </button>
            ))}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => reportMut.mutate()}
              disabled={reportMut.isPending}
              className="bg-primary text-primary-foreground border-0"
            >
              Submit report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="glass-strong border-divider">
          <DialogTitle className="font-display">Edit caption</DialogTitle>
          <DialogDescription>
            Refine your post. The original media stays the same.
          </DialogDescription>
          <Textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value.slice(0, 2000))}
            rows={5}
            className="bg-transparent border-divider"
          />
          <p className="text-[10px] text-muted-foreground text-right">{caption.length}/2000</p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => editMut.mutate()}
              disabled={editMut.isPending}
              className="bg-primary text-primary-foreground border-0"
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* The same picker as the composer and the reels: every joined realm's
          emoji, searchable, and a custom pick becomes a `ce:<id>` reaction. */}
      <EmojiPicker
        open={reactPickerOpen}
        onOpenChange={setReactPickerOpen}
        title="React with"
        accent={superMode && canSendSuper}
        onPick={(pick: EmojiPick) => {
          const key = pick.kind === "unicode" ? pick.value : emojiReactionKey(pick.emoji.id);
          if (superMode && canSendSuper) {
            const current =
              qc.getQueryData<PostReactionRow[]>(["reactions", post.id]) ?? reactions.data ?? [];
            const myRows = current.filter((reaction) => reaction.user_id === user?.id);
            const mineSuper = myRows.find((reaction) => reaction.kind === "super");
            const mineThis = myRows.find((reaction) => reaction.emoji === key);
            // Moving an existing super or upgrading this emoji never adds a
            // row. A brand-new super at the normal cap has to wait for space.
            if (!mineSuper && !mineThis && myRows.length >= MAX_REACTIONS_PER_MESSAGE) {
              toast.error(
                `You can have up to ${MAX_REACTIONS_PER_MESSAGE} reactions on a post. Remove one first.`,
              );
              return;
            }
            hapticReaction();
            superMut.mutate({ emoji: key });
          } else {
            toggleReaction(key);
          }
        }}
        footer={
          superSupport.data ? (
            <button
              type="button"
              onClick={() => {
                if (!purify.allowed) {
                  // A sheet explains the perk; a toast only interrupted.
                  openPurifyPaywall("Super reactions");
                  return;
                }
                setSuperMode((value) => !value);
              }}
              aria-pressed={superMode && purify.allowed}
              className={cn(
                "flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                superMode && purify.allowed
                  ? // theme-allow: purchased super-reaction artwork
                    "border-[var(--super-violet-soft)] bg-[linear-gradient(120deg,rgba(180,124,255,0.3),rgba(124,77,255,0.18)_60%,rgba(236,72,153,0.2))] shadow-[0_0_18px_rgba(180,124,255,0.28)] ring-1 ring-inset ring-border"
                  : "border-divider bg-foreground/[0.04] hover:bg-foreground/[0.07]",
                !purify.allowed && "opacity-60",
              )}
            >
              <span className="flex min-w-0 items-center gap-2 text-xs font-semibold">
                <Sparkles
                  className={cn(
                    "h-4 w-4 shrink-0",
                    superMode && purify.allowed
                      ? "text-[var(--super-violet)]"
                      : "text-muted-foreground",
                  )}
                />
                <span className="truncate">Super reaction</span>
                <span className="shrink-0 rounded-full border border-[var(--super-edge)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--super-paper)]">
                  Purify
                </span>
                <span className="shrink-0 text-[9px] font-medium text-muted-foreground">
                  {MAX_SUPER_REACTIONS} per person
                </span>
              </span>
              <span
                className={cn(
                  "h-5 w-9 shrink-0 rounded-full p-0.5 transition-colors",
                  superMode && purify.allowed
                    ? "bg-[var(--super-violet-soft)]"
                    : "bg-foreground/15",
                )}
              >
                <span
                  className={cn(
                    "block h-4 w-4 rounded-full bg-surface shadow transition-transform",
                    superMode && purify.allowed && "translate-x-4",
                  )}
                />
              </span>
            </button>
          ) : null
        }
      />

      {/* The super-reaction celebration lives over the card but never blocks
          a tap (pointer-events: none) and cleans itself up. */}
      <SuperReactionBurst burst={superBurst} onDone={() => setSuperBurst(null)} />

      <PostReactionsSheet
        postId={post.id}
        open={reactionsSheetOpen}
        onOpenChange={setReactionsSheetOpen}
        initialEmoji={initialReactionTab}
      />
    </motion.article>
  );
}

/**
 * The comments that drop open under a feed post. The thread itself is the
 * shared section, so a reply here can be nested, reacted to and deleted with
 * exactly the same rules as the sheet, the side discussion and reels.
 */
function CommentsThread({ postId }: { postId: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className="overflow-hidden border-t border-divider"
    >
      <CommentSection postId={postId} compact showToolbar={false} />
    </motion.div>
  );
}

function AuthorAvatarLink({ post, initial }: { post: any; initial: string }) {
  return (
    <InteractiveAvatar
      src={post.author?.avatar_url}
      fallback={initial}
      size="md"
      userId={post.author_id}
      username={post.author?.username}
    />
  );
}

function AuthorNameLink({ post }: { post: any }) {
  const name = post.author?.display_name || post.author?.username || "";
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <ProfilePreviewTrigger
        username={post.author?.username}
        className="min-w-0 truncate text-left text-sm font-semibold hover:underline"
      >
        <Nameplate name={name} />
      </ProfilePreviewTrigger>
      {!!post.author?.badges?.length && (
        // One pill beside the name, 4px between marks — the same capsule the
        // profile uses, so a row of badges reads as one object everywhere.
        <BadgeRow badges={post.author.badges} max={4} size="sm" tray />
      )}
    </div>
  );
}

// Memoized: a PostCard owns a lot of subtree (media, polls, comment composer),
// so parent re-renders (typing, likes elsewhere) must not re-render every card.
export const PostCard = memo(PostCardImpl);
