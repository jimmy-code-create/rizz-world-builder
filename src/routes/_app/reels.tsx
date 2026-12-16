import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useEffect, useMemo, useState } from "react";
import { useReducedMotion } from "framer-motion";
import {
  Heart,
  MessageCircle,
  Share2,
  Volume2,
  VolumeX,
  Music2,
  Pause,
  Play,
  ExternalLink,
  Upload,
  Link2,
  Scissors,
  Type as TypeIcon,
  Loader2,
  Check,
  Captions,
  Gauge,
  Palette,
  Bookmark,
  MoreVertical,
  Users,
  AlignLeft,
  ArrowLeft,
  Ban,
  ChevronRight,
  Flag,
  Maximize2,
  Minimize2,
  Volume1,
  type LucideIcon,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ProfilePreviewTrigger } from "@/components/ProfilePreview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GifContent } from "@/components/GifContent";
import { renderGifSegments } from "@/lib/gif-content";
import { ShareToChatSheet } from "@/components/share/ShareToChatSheet";
import { shareDraftForPost } from "@/lib/share-to-chat";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CloseButton } from "@/components/ui/close-button";
import { SwipeSheet } from "@/components/ui/swipe-sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { fetchReels, createPost, toggleLike, fetchMyLikes, reportPost } from "@/lib/posts";
import { markReelViewed } from "@/lib/reel-view-marks";
import { supabase } from "@/integrations/supabase/client";
import { CommentSection } from "@/components/comments/CommentSection";
import { REEL_COMMENT_MAX_LENGTH } from "@/lib/comment-thread";
import { toggleBookmark, fetchMyBookmarkIds } from "@/lib/bookmarks";
import { useAuth } from "@/lib/auth";
import { toast } from "@/lib/toast";
import { hapticReaction } from "@/lib/haptics";
import { ExternalVideoEmbed } from "@/components/ExternalVideoEmbed";
import { VerifiedCreatorTag } from "@/components/VerifiedCreatorTag";
import { parseExternalReelLink } from "@/lib/external-reels";
import { renderCaptionWithTags } from "@/lib/hashtags";
import { EmojiText } from "@/components/emoji/EmojiText";
import { formatCount } from "@/lib/utils";
import { ReelPartySheet } from "@/components/reels/ReelPartySheet";
import { DateNowChip } from "@/components/date/DateNowChip";
import { BulkReelUploader } from "@/components/create/BulkReelUploader";
import {
  normalizeReelPartyCode,
  reelPartyInviteUrl,
  useReelParty,
  type ReelPartySnapshot,
  type ReelPartySync,
} from "@/lib/reel-party";

const SONG_LIBRARY = [
  { id: "neon", title: "Neon Heartbeat", artist: "RIZZ FM", bpm: 128, mood: "Hype" },
  { id: "midnight", title: "Midnight Drive", artist: "Lunar Tape", bpm: 92, mood: "Chill" },
  { id: "sakura", title: "Sakura Bloom", artist: "Yume", bpm: 105, mood: "Soft" },
  { id: "phonk", title: "Phonk Phantom", artist: "ZVRR", bpm: 140, mood: "Drift" },
  { id: "afro", title: "Lagos Sunset", artist: "Ade & Co", bpm: 115, mood: "Afro" },
  { id: "lofi", title: "Study Cat", artist: "Boku", bpm: 80, mood: "Lo-fi" },
  { id: "trap", title: "Diamond Drip", artist: "808 Saint", bpm: 145, mood: "Trap" },
  { id: "hyper", title: "Hyperpop Crush", artist: "Glitch", bpm: 160, mood: "Hyper" },
];

const REEL_LIKE_EFFECTS = [
  "2319-whitebouncingcat.gif",
  "6770-pastelpinkbouncingkitty.gif",
  "8710-bluebouncingcat.gif",
  "2322-hellokittybounce.gif",
  "2870-bear-heartbounce.gif",
  "7770-catbounce.gif",
  "4478-hellokittypogostick.gif",
  "1326-pinkbouncingcat.gif",
  "4810-bounce-heart.gif",
  "5509_ablobcongarollbounce.gif",
  "2607_kirby_bounce.gif",
  "4964-trolltv-bounce.gif",
  "7918-twitchstreaming.gif",
  "3456-yellowbouncingcat.gif",
  "1394-pichubounce.gif",
  "2720-jumping-kitty.gif",
  "5046_bounce_pink.gif",
  "3339-mymelodybounce.gif",
  "5996-pastelbluebouncybunny.gif",
  "4744-witch.gif",
  "6146-lightpinkbouncingcat.gif",
  "7494_bounce_blue.gif",
  "8368-peachandmochiok.gif",
  "6842-orangebouncingcat.gif",
  "4393-bearbounce.gif",
  "3017-nookbounce.gif",
  "6770-pinkbouncybun.gif",
  "8188-bread-bounce.gif",
  "4880-treepupbounce.gif",
  "8847-blobcat-bounce.gif",
];

const REPORT_REASONS = ["Spam", "Harassment", "Nudity", "Hate speech", "Violence", "Other"];
const REEL_VOLUME_KEY = "rizz:reels:volume:v1";
const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
const FILTER_OPTIONS = ["none", "warm", "cool", "noir", "vivid"] as const;

export const Route = createFileRoute("/_app/reels")({
  head: () => ({ meta: [{ title: "Reels · RIZZ" }] }),
  validateSearch: (
    search: Record<string, unknown>,
  ): { party?: string; compose?: "1"; bulk?: "1" } => ({
    party: typeof search.party === "string" ? search.party : undefined,
    compose: search.compose === "1" ? "1" : undefined,
    bulk: search.bulk === "1" ? "1" : undefined,
  }),
  component: ReelsPage,
});

function ReelsPage() {
  const reels = useQuery({ queryKey: ["reels"], queryFn: () => fetchReels(40) });
  const { user, profile } = useAuth();
  const navigate = Route.useNavigate();
  const { party: partyParam } = Route.useSearch();
  const { compose, bulk } = Route.useSearch();
  // Sound starts muted (so a reel never blasts on open) and comes back at the
  // volume the person chose last time.
  const [muted, setMuted] = useState(true);
  const [volume, setVolume] = useState(0.7);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuView, setMenuView] = useState<"main" | "description" | "speed" | "filter">("main");
  const [clearScreen, setClearScreen] = useState(false);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [partyOpen, setPartyOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(REEL_VOLUME_KEY);
      if (raw === null) return;
      const saved = Number(raw);
      if (Number.isFinite(saved)) setVolume(Math.min(1, Math.max(0, saved)));
    } catch {
      /* private mode: keep the default level */
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(REEL_VOLUME_KEY, String(volume));
    } catch {
      /* ignore storage errors */
    }
  }, [volume]);
  // The bar owns pause now, but the video is still the source of truth.
  const [reelPaused, setReelPaused] = useState(true);

  // Create > Reel lands here with ?compose=1, then the URL is cleaned so a
  // refresh does not reopen an editor the person already closed.
  useEffect(() => {
    if (compose !== "1") return;
    setEditorOpen(true);
    void navigate({ to: "/reels", search: { party: partyParam }, replace: true });
  }, [compose, partyParam, navigate]);

  // Bulk upload opens with ?bulk=1
  useEffect(() => {
    if (bulk !== "1") return;
    setBulkUploadOpen(true);
    void navigate({ to: "/reels", search: { party: partyParam }, replace: true });
  }, [bulk, partyParam, navigate]);
  const [speed, setSpeed] = useState(1);
  const [captions, setCaptions] = useState(true);
  const [filter, setFilter] = useState<string>("none");
  const [autoplay, setAutoplay] = useState(true);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const activeIndexRef = useRef(-1);
  activeIndexRef.current = activeIndex;

  /** The <video> for the reel on screen. External reels have none. */
  const activeVideo = useCallback(() => {
    const index = activeIndexRef.current;
    if (index < 0) return null;
    return (
      scrollerRef.current?.querySelector<HTMLVideoElement>(`[data-reel-index="${index}"] video`) ??
      null
    );
  }, []);

  // The top bar reads the active reel's real state instead of guessing.
  useEffect(() => {
    const video = activeVideo();
    setReelPaused(video ? video.paused : true);
  }, [activeIndex, activeVideo]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onPlayback = (event: Event) => {
      const video = event.target;
      if (!(video instanceof HTMLVideoElement)) return;
      const holder = video.closest<HTMLElement>("[data-reel-index]");
      if (!holder || Number(holder.dataset.reelIndex) !== activeIndexRef.current) return;
      setReelPaused(video.paused);
    };
    scroller.addEventListener("play", onPlayback, true);
    scroller.addEventListener("pause", onPlayback, true);
    return () => {
      scroller.removeEventListener("play", onPlayback, true);
      scroller.removeEventListener("pause", onPlayback, true);
    };
  }, [reels.data?.length]);

  // Reels the person marked "Not interested" stay hidden for this visit.
  const visibleReels = useMemo(
    () => (reels.data ?? []).filter((r) => !hiddenIds.includes(r.id)),
    [reels.data, hiddenIds],
  );
  const activePost = activeIndex >= 0 ? visibleReels[activeIndex] : undefined;

  // A reel counts as viewed after it stays on screen for a moment, so a fast
  // swipe past it never inflates the author's analytics. Marking is deduped
  // per person per day and never blocks playback.
  useEffect(() => {
    if (activeIndex < 0) return;
    const post = visibleReels[activeIndex];
    if (!post) return;
    const timer = window.setTimeout(() => markReelViewed(post.id), 800);
    return () => window.clearTimeout(timer);
  }, [activeIndex, visibleReels]);
  const activeExternalLink =
    activePost?.media_type === "video" && activePost.media_url
      ? parseExternalReelLink(activePost.media_url)
      : null;
  const isExternal = !!activeExternalLink?.ok;

  const toggleReelPlayback = useCallback(() => {
    const video = activeVideo();
    if (!video) return;
    if (video.paused) {
      void video
        .play()
        .then(() => setReelPaused(false))
        .catch(() => toast.error("Couldn't play this reel"));
    } else {
      video.pause();
      setReelPaused(true);
    }
  }, [activeVideo]);
  const partySyncTimers = useRef<number[]>([]);
  const autoJoinedParty = useRef(false);
  const invitePrompted = useRef(false);
  // The host's comments sheet is part of the room: every party sync carries it,
  // so a guest reads the same thread on the same reel instead of watching a
  // paused video with nobody to talk to.
  const hostCommentsRef = useRef(false);
  const [partyComments, setPartyComments] = useState(false);

  const likes = useQuery({
    queryKey: ["reel-likes", user?.id, reels.data?.map((r) => r.id).join(",")],
    queryFn: () =>
      fetchMyLikes(
        user!.id,
        reels.data!.map((r) => r.id),
      ),
    enabled: !!user && !!reels.data && reels.data.length > 0,
  });
  const saved = useQuery({
    queryKey: ["my-bookmarks-set", user?.id],
    queryFn: () => fetchMyBookmarkIds(user!.id),
    enabled: !!user,
  });
  const followingIds = useQuery({
    queryKey: ["reel-following", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", user!.id);
      return new Set(((data ?? []) as Array<{ following_id: string }>).map((r) => r.following_id));
    },
    enabled: !!user && !!reels.data?.length,
  });

  const readPartySnapshot = useCallback((): ReelPartySnapshot | null => {
    const scroller = scrollerRef.current;
    const index = activeIndexRef.current;
    if (!scroller || index < 0) return null;
    const video = scroller.querySelector<HTMLVideoElement>(`[data-reel-index="${index}"] video`);
    // External (YouTube) reels have no <video> to seek, but the room should
    // still follow the host to the right slide.
    return {
      index,
      position: video?.currentTime ?? 0,
      playing: video ? !video.paused : false,
      comments: hostCommentsRef.current,
    };
  }, []);

  const applyPartySync = useCallback((sync: ReelPartySync) => {
    // Comments ride along with the playhead, so opening the sheet is a room
    // action rather than a private one.
    setPartyComments(sync.comments);
    // …and nothing else rides with it. A comment-only sync stops here: running
    // the playback apply meant a smooth scroll and two delayed seek/play passes
    // every time the host opened or closed comments, which is the stutter
    // viewers felt while following the host's thread.
    if (sync.scope === "comments") return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const top = Math.max(0, sync.index) * scroller.clientHeight;
    if (Math.abs(scroller.scrollTop - top) > 4) {
      scroller.scrollTo({ top, behavior: "smooth" });
    }
    // Advance the host's playhead by the time the message spent in flight, so
    // a guest joins mid-reel instead of restarting it. Clamp the flight time:
    // a badly skewed device clock must not throw the guest decades ahead.
    const flight = sync.playing ? Math.min(5, Math.max(0, (Date.now() - sync.at) / 1000)) : 0;
    const expected = Math.max(0, sync.position) + flight;
    const apply = () => {
      const video = scroller.querySelector<HTMLVideoElement>(
        `[data-reel-index="${sync.index}"] video`,
      );
      if (!video) return;
      if (Number.isFinite(expected) && Math.abs(video.currentTime - expected) > 1.1) {
        try {
          video.currentTime = expected;
        } catch {
          /* metadata is not ready yet; the retry below covers it */
        }
      }
      if (sync.playing) void video.play().catch(() => {});
      else video.pause();
    };
    apply();
    partySyncTimers.current.forEach((timer) => window.clearTimeout(timer));
    partySyncTimers.current = [window.setTimeout(apply, 160), window.setTimeout(apply, 520)];
  }, []);

  const partyIdentity = useMemo(() => {
    if (!user) return null;
    return {
      name: profile?.display_name || profile?.username || user.email?.split("@")[0] || "Someone",
      avatar: profile?.avatar_url ?? null,
      username: profile?.username ?? null,
    };
  }, [user, profile]);

  const party = useReelParty({
    userId: user?.id,
    identity: partyIdentity,
    onSync: applyPartySync,
    readSnapshot: readPartySnapshot,
  });
  const partyControlled = !!party.code && !party.isHost && party.hostPresent;

  const publishPartySnapshot = useCallback(() => {
    if (!party.code || !party.isHost) return;
    const snapshot = readPartySnapshot();
    if (snapshot) party.publish(snapshot);
  }, [party.code, party.isHost, party.publish, readPartySnapshot]);

  /** Host-only: tell the room the comments sheet just opened or closed. */
  const reportHostComments = useCallback(
    (open: boolean) => {
      if (!party.isHost || hostCommentsRef.current === open) return;
      hostCommentsRef.current = open;
      const snapshot = readPartySnapshot();
      if (!snapshot) return;
      // Scoped, so guests mirror the sheet without touching their player.
      party.publish({ ...snapshot, scope: "comments" });
    },
    [party.isHost, party.publish, readPartySnapshot],
  );

  // Leaving the room puts the guest's own screens back in their hands.
  useEffect(() => {
    if (party.code) return;
    hostCommentsRef.current = false;
    setPartyComments(false);
  }, [party.code]);

  useEffect(
    () => () => {
      partySyncTimers.current.forEach((timer) => window.clearTimeout(timer));
    },
    [],
  );

  // A host's swipe is the room's next reel.
  useEffect(() => {
    publishPartySnapshot();
  }, [activeIndex, publishPartySnapshot]);

  // Play, pause and seek can happen without the index moving; the capture
  // listener sees them wherever they fire inside the feed.
  useEffect(() => {
    if (!party.code || !party.isHost) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onPlayback = (event: Event) => {
      const video = event.target;
      if (!(video instanceof HTMLVideoElement)) return;
      const holder = video.closest<HTMLElement>("[data-reel-index]");
      if (!holder || Number(holder.dataset.reelIndex) !== activeIndexRef.current) return;
      publishPartySnapshot();
    };
    scroller.addEventListener("play", onPlayback, true);
    scroller.addEventListener("pause", onPlayback, true);
    scroller.addEventListener("seeked", onPlayback, true);
    return () => {
      scroller.removeEventListener("play", onPlayback, true);
      scroller.removeEventListener("pause", onPlayback, true);
      scroller.removeEventListener("seeked", onPlayback, true);
    };
  }, [party.code, party.isHost, publishPartySnapshot, reels.data?.length]);

  // Losing the session mid-party would leave a guest locked to a screen they
  // can no longer control; close the room instead.
  const signedOutInParty = !user && !!party.code;
  useEffect(() => {
    if (!signedOutInParty) return;
    party.leave();
    setPartyOpen(false);
    void navigate({ to: "/reels", search: {}, replace: true });
  }, [signedOutInParty, party.leave, navigate]);

  const normalizedPartyParam = normalizeReelPartyCode(partyParam);
  useEffect(() => {
    if (!normalizedPartyParam || !user || party.code || autoJoinedParty.current) return;
    autoJoinedParty.current = true;
    if (party.join(normalizedPartyParam)) {
      toast.success(`Joined reel party ${normalizedPartyParam}`);
    }
  }, [normalizedPartyParam, user, party.code, party.join]);

  // An invite opened signed-out should ask for the one thing it needs instead
  // of silently dropping the code.
  useEffect(() => {
    if (!normalizedPartyParam || user || party.code || invitePrompted.current) return;
    invitePrompted.current = true;
    setPartyOpen(true);
    toast.info("Sign in to join the reel party");
  }, [normalizedPartyParam, user, party.code]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const visibility = new Map<Element, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          visibility.set(entry.target, entry.isIntersecting ? entry.intersectionRatio : 0);
        });
        const mostVisible = [...visibility.entries()].sort((a, b) => b[1] - a[1])[0];
        const index = mostVisible?.[1]
          ? Number((mostVisible[0] as HTMLElement).dataset.reelIndex)
          : -1;
        if (Number.isFinite(index)) setActiveIndex(index);
      },
      { root: scroller, threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] },
    );
    scroller
      .querySelectorAll<HTMLElement>("[data-reel-index]")
      .forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [visibleReels]);

  const advanceReel = (index: number) => {
    const next = scrollerRef.current?.querySelector<HTMLElement>(
      `[data-reel-index="${index + 1}"]`,
    );
    next?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  function copyPartyInvite() {
    if (!party.code) return;
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      toast.error("Copy isn't available in this browser");
      return;
    }
    void navigator.clipboard.writeText(reelPartyInviteUrl(party.code)).then(
      () => toast.success("Invite link copied"),
      () => toast.error("Couldn't copy the invite link"),
    );
  }

  function startParty() {
    if (!user) {
      toast.error("Sign in to start a reel party");
      return;
    }
    const code = party.create();
    setPartyOpen(false);
    void navigate({ to: "/reels", search: { party: code }, replace: true });
    const copied =
      typeof navigator !== "undefined"
        ? navigator.clipboard?.writeText?.(reelPartyInviteUrl(code))
        : undefined;
    if (copied) {
      void copied.then(
        () => toast.success(`Party ${code} is live — invite link copied`),
        () => toast.success(`Party ${code} is live`),
      );
    } else {
      toast.success(`Party ${code} is live`);
    }
  }

  function joinParty(raw: string) {
    if (!user) {
      toast.error("Sign in to join a reel party");
      return;
    }
    const code = party.join(raw);
    if (!code) {
      toast.error("That party code isn't valid");
      return;
    }
    setPartyOpen(false);
    void navigate({ to: "/reels", search: { party: code }, replace: true });
    toast.success(`Joined party ${code}`);
  }

  function leaveParty() {
    party.leave();
    setPartyOpen(false);
    void navigate({ to: "/reels", search: {}, replace: true });
  }

  const toggleSound = () => {
    if (muted) {
      if (volume <= 0) setVolume(0.7);
      setMuted(false);
    } else {
      setMuted(true);
    }
  };

  const hideActiveReel = () => {
    if (!activePost) return;
    setHiddenIds((ids) => (ids.includes(activePost.id) ? ids : [...ids, activePost.id]));
    setMenuOpen(false);
    toast.success("Hidden for now");
  };

  const reportMut = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to report");
      if (!activePost) throw new Error("No reel to report");
      await reportPost({ postId: activePost.id, reporterId: user.id, reason: reportReason });
    },
    onSuccess: () => {
      toast.success("Report submitted — thanks");
      setReportOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const activeAudioLabel = isExternal
    ? "Linked video"
    : `Original audio · @${activePost?.author?.username ?? "unknown"}`;

  return (
    <div data-immersive="true"
    className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-media-bg text-media-text">
      {/* Fixed px headroom (not rem): the 58px cat and its leap need 67px above
          the pill even when text density changes the root font size. */}
      {!clearScreen && (
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 pt-[max(68px,env(safe-area-inset-top))]">
        <div className="relative mx-auto flex h-10 w-full max-w-[1280px] items-center justify-between gap-2 px-2.5 sm:px-3">
          <button
            onClick={() => setPartyOpen(true)}
            className="pointer-events-auto relative grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/15 bg-black/45 text-white shadow-lg backdrop-blur-md transition-transform active:scale-95 sm:h-10 sm:w-10"
            aria-label={party.code ? "Reel party controls" : "Start a reel party"}
            title="Reel party"
          >
            <Users className="h-5 w-5" />
            {party.code && (
              <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-primary px-1 text-center text-[9px] font-black leading-4 text-primary-foreground">
                {party.watching}
              </span>
            )}
          </button>

          {/* The Date chip stays dead-center; its cat perches on top of the pill. */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
            <DateNowChip variant="video" className="pointer-events-auto" />
          </div>

          <div className="pointer-events-auto relative z-20 flex shrink-0 items-center gap-1 sm:gap-2">
            {/* A party guest never gets a pause control: the host owns playback. */}
            {!isExternal && !partyControlled && (
              <button
                type="button"
                onClick={toggleReelPlayback}
                className="grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/45 text-white shadow-lg backdrop-blur-md transition-transform active:scale-95 sm:h-10 sm:w-10"
                aria-label={reelPaused ? "Play reel" : "Pause reel"}
                aria-pressed={!reelPaused}
              >
                {reelPaused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
              </button>
            )}
            <Popover open={volumeOpen} onOpenChange={setVolumeOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  onClick={() => {
                    if (muted || volume === 0) {
                      if (volume <= 0) setVolume(0.7);
                      setMuted(false);
                    }
                  }}
                  disabled={isExternal}
                  className="grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/45 text-white shadow-lg backdrop-blur-md transition-transform active:scale-95 disabled:opacity-40 sm:h-10 sm:w-10"
                  aria-label={muted || volume === 0 ? "Turn sound on" : "Adjust volume"}
                  aria-haspopup="dialog"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-5 w-5" />
                  ) : volume < 0.5 ? (
                    <Volume1 className="h-5 w-5" />
                  ) : (
                    <Volume2 className="h-5 w-5" />
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                sideOffset={10}
                className="w-64 rounded-2xl border-white/10 bg-[#101012]/95 p-3.5 text-white shadow-2xl backdrop-blur-xl"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">
                    Volume
                  </span>
                  <button
                    type="button"
                    onClick={toggleSound}
                    aria-pressed={!muted}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 text-xs font-bold text-white transition-colors hover:bg-white/10"
                  >
                    {muted ? (
                      <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {muted ? "Muted" : "Sound on"}
                  </button>
                </div>
                <div className="mt-3 flex items-center gap-2.5">
                  <VolumeX className="h-4 w-4 shrink-0 text-white/45" aria-hidden="true" />
                  <Slider
                    value={[Math.round((muted ? 0 : volume) * 100)]}
                    min={0}
                    max={100}
                    step={1}
                    onValueChange={(values) => {
                      const next = (values[0] ?? 0) / 100;
                      setVolume(next);
                      setMuted(next <= 0);
                    }}
                    aria-label="Reel volume"
                    className="flex-1"
                  />
                  <Volume2 className="h-4 w-4 shrink-0 text-white/70" aria-hidden="true" />
                </div>
                <p
                  className="mt-2 text-right text-[11px] font-semibold tabular-nums text-white/55"
                  aria-live="polite"
                >
                  {muted || volume === 0 ? "Sound off" : `${Math.round(volume * 100)}%`}
                </p>
              </PopoverContent>
            </Popover>
            <button
              type="button"
              onClick={() => {
                setMenuView("main");
                setMenuOpen(true);
              }}
              className="grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/45 text-white shadow-lg backdrop-blur-md transition-transform active:scale-95 sm:h-10 sm:w-10"
              aria-label="Reel options"
              aria-haspopup="dialog"
            >
              <MoreVertical className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
      )}

      {clearScreen && (
        <button
          type="button"
          onClick={() => setClearScreen(false)}
          className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-40 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/15 bg-black/50 px-3.5 text-xs font-bold text-white shadow-lg backdrop-blur-md transition-transform active:scale-95"
        >
          <Minimize2 className="h-4 w-4" aria-hidden="true" />
          Show controls
        </button>
      )}

      <BulkReelUploader open={bulkUploadOpen} onOpenChange={setBulkUploadOpen} />

      <ReelEditor open={editorOpen} onClose={() => setEditorOpen(false)} />
      <ReelPartySheet
        open={partyOpen}
        onOpenChange={setPartyOpen}
        code={party.code}
        isHost={party.isHost}
        watching={party.watching}
        hostPresent={party.hostPresent}
        members={party.members}
        signedIn={!!user}
        onStart={startParty}
        onJoin={joinParty}
        onLeave={leaveParty}
        onCopyInvite={copyPartyInvite}
      />

      {reels.isLoading && (
        <div className="grid min-h-0 flex-1 place-items-center text-muted-foreground">
          Loading reels…
        </div>
      )}
      {reels.isError && (
        <div className="grid min-h-0 flex-1 place-items-center px-6 text-center">
          <div>
            <p className="mb-3 text-sm text-muted-foreground">Reels could not be loaded.</p>
            <Button variant="outline" onClick={() => void reels.refetch()}>
              Try again
            </Button>
          </div>
        </div>
      )}
      {reels.data?.length === 0 && (
        <div className="grid min-h-0 flex-1 place-items-center px-8 text-center">
          <div>
            <p className="text-muted-foreground mb-4">
              No reels yet — be the first to drop a vibe.
            </p>
            <Button
              onClick={() => setEditorOpen(true)}
              className="bg-primary text-primary-foreground border-0 shadow-md"
            >
              <Upload className="h-4 w-4 mr-2" /> Upload a reel
            </Button>
          </div>
        </div>
      )}
      {reels.data && reels.data.length > 0 && visibleReels.length === 0 && (
        <div className="grid min-h-0 flex-1 place-items-center px-8 text-center">
          <div>
            <p className="text-muted-foreground mb-4">No more reels right now.</p>
            <Button
              variant="outline"
              onClick={() => {
                setHiddenIds([]);
                void reels.refetch();
              }}
            >
              Refresh reels
            </Button>
          </div>
        </div>
      )}
      {!!visibleReels.length && (
        <div
          ref={scrollerRef}
          aria-label="Reels"
          className={`min-h-0 flex-1 overscroll-contain snap-y snap-mandatory no-scrollbar ${
            partyControlled ? "overflow-y-hidden" : "overflow-y-auto"
          }`}
        >
          {visibleReels.map((r, index) => (
            <ReelItem
              key={r.id}
              post={r}
              reelIndex={index}
              muted={muted}
              volume={volume}
              clearScreen={clearScreen}
              partyControlled={partyControlled}
              speed={speed}
              captions={captions}
              filter={filter}
              isActive={activeIndex === index}
              // Load window: the reel on screen gets the connection, its
              // neighbours get their first frame so the next swipe is instant,
              // and everything else is left on the server. Without this every
              // reel in the list mounted a <video> at the browser's default
              // preload and started downloading at once, so the reel being
              // watched fought twenty others for bandwidth on a phone.
              preload={
                index === activeIndex
                  ? dataSaverOn()
                    ? "metadata"
                    : "auto"
                  : !dataSaverOn() && Math.abs(index - (activeIndex < 0 ? 0 : activeIndex)) <= 1
                    ? "metadata"
                    : "none"
              }
              autoplay={autoplay}
              onEnded={() => advanceReel(index)}
              initialLiked={!!likes.data?.has(r.id)}
              initialSaved={!!saved.data?.has(r.id)}
              initialFollowing={followingIds.data?.has(r.author_id) ?? false}
              partyComments={partyComments}
              onCommentsOpenChange={activeIndex === index ? reportHostComments : undefined}
            />
          ))}
        </div>
      )}

      <SwipeSheet
        open={menuOpen}
        onOpenChange={(open) => {
          setMenuOpen(open);
          if (!open) setMenuView("main");
        }}
        title="Reel options"
        cardClassName="bg-[#0c0c0f] text-white"
        bodyClassName="pb-[max(env(safe-area-inset-bottom),1rem)]"
      >
        {menuView === "main" ? (
          <div className="px-1 pb-1">
            <OptionRow
              icon={AlignLeft}
              label="Description"
              onClick={() => setMenuView("description")}
            />
            <OptionRow
              icon={Maximize2}
              label="Clear screen"
              onClick={() => {
                setMenuOpen(false);
                setMenuView("main");
                setClearScreen(true);
              }}
            />
            {!isExternal && (
              <OptionRow
                icon={Captions}
                label="Captions"
                right={captions ? "On" : "Off"}
                pressed={captions}
                onClick={() => setCaptions((current) => !current)}
              />
            )}
            {!isExternal && (
              <OptionRow
                icon={Gauge}
                label="Playback speed"
                right={`${speed}x`}
                chevron
                onClick={() => setMenuView("speed")}
              />
            )}
            {!isExternal && (
              <OptionRow
                icon={Palette}
                label="Visual filter"
                right={filter === "none" ? "None" : filter[0].toUpperCase() + filter.slice(1)}
                chevron
                onClick={() => setMenuView("filter")}
              />
            )}
            <OptionRow
              icon={Play}
              label="Autoplay"
              right={autoplay ? "On" : "Off"}
              pressed={autoplay}
              onClick={() => setAutoplay((current) => !current)}
            />
            {activeExternalLink?.ok && (
              <OptionRow
                icon={ExternalLink}
                label="Open original"
                onClick={() => {
                  if (activeExternalLink.ok) {
                    window.open(activeExternalLink.value.sourceUrl, "_blank", "noopener,noreferrer");
                    setMenuOpen(false);
                  }
                }}
              />
            )}
            {activePost && !isExternal && (
              <OptionRow icon={Ban} label="Not interested" onClick={hideActiveReel} />
            )}
            {activePost && (
              <OptionRow
                icon={Flag}
                label="Report"
                destructive
                onClick={() => {
                  setMenuOpen(false);
                  setMenuView("main");
                  setReportOpen(true);
                }}
              />
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1 px-2 pb-2 pt-1">
              <button
                type="button"
                onClick={() => setMenuView("main")}
                aria-label="Back to options"
                className="grid h-10 w-10 place-items-center rounded-full text-white/80 transition-colors hover:bg-white/10 active:scale-95"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h3 className="font-display text-base font-bold">
                {menuView === "description"
                  ? "Description"
                  : menuView === "speed"
                    ? "Playback speed"
                    : "Visual filter"}
              </h3>
            </div>
            {menuView === "description" && (
              <div className="space-y-3 px-4 pb-3">
                {activePost?.author?.username && (
                  <p className="text-sm font-bold text-white">@{activePost.author.username}</p>
                )}
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-white/75">
                  {activePost?.caption?.trim() || "No description for this reel."}
                </p>
                <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-semibold text-white/70">
                  <Music2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{activeAudioLabel}</span>
                </div>
              </div>
            )}
            {menuView === "speed" && (
              <ul className="px-1 pb-2">
                {SPEED_OPTIONS.map((value) => (
                  <li key={value}>
                    <button
                      type="button"
                      onClick={() => {
                        setSpeed(value);
                        setMenuOpen(false);
                        setMenuView("main");
                      }}
                      aria-pressed={speed === value}
                      className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl px-4 text-sm font-semibold text-white/85 transition-colors hover:bg-white/[0.06]"
                    >
                      <span>
                        {value}x{value === 1 ? " · Normal" : ""}
                      </span>
                      {speed === value && <Check className="h-5 w-5 text-primary" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {menuView === "filter" && (
              <ul className="px-1 pb-2">
                {FILTER_OPTIONS.map((value) => (
                  <li key={value}>
                    <button
                      type="button"
                      onClick={() => {
                        setFilter(value);
                        setMenuOpen(false);
                        setMenuView("main");
                      }}
                      aria-pressed={filter === value}
                      className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl px-4 text-sm font-semibold capitalize text-white/85 transition-colors hover:bg-white/[0.06]"
                    >
                      <span>{value}</span>
                      {filter === value && <Check className="h-5 w-5 text-primary" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </SwipeSheet>

      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="glass-strong border-divider max-w-sm">
          <DialogTitle className="text-base font-black">Report reel</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Pick a reason. Reports are private.
          </DialogDescription>
          <div className="mt-2 flex flex-wrap gap-2">
            {REPORT_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => setReportReason(reason)}
                aria-pressed={reportReason === reason}
                className={`min-h-10 rounded-xl border px-3 text-sm transition-colors ${reportReason === reason ? "border-primary bg-primary/15" : "border-divider hover:bg-foreground/5"}`}
              >
                {reason}
              </button>
            ))}
          </div>
          <Button
            className="mt-2 w-full"
            disabled={reportMut.isPending}
            onClick={() => reportMut.mutate()}
          >
            {reportMut.isPending ? "Sending…" : "Submit report"}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function OptionRow({
  icon: Icon,
  label,
  right,
  onClick,
  chevron = false,
  pressed,
  destructive = false,
}: {
  icon: LucideIcon;
  label: string;
  right?: string;
  onClick: () => void;
  chevron?: boolean;
  pressed?: boolean;
  destructive?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={`flex min-h-[52px] w-full items-center gap-3.5 rounded-xl px-3.5 text-left text-[15px] font-semibold transition-colors hover:bg-white/[0.06] active:bg-white/[0.09] ${destructive ? "text-[#ff8f8f]" : "text-white"}`}
    >
      <Icon
        className={`h-[22px] w-[22px] shrink-0 ${destructive ? "text-[#ff8f8f]" : "text-white/85"}`}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {right !== undefined && (
        <span className="shrink-0 text-[13px] font-medium text-white/50">{right}</span>
      )}
      {chevron && (
        <ChevronRight
          className={`h-[18px] w-[18px] shrink-0 ${destructive ? "text-[#ff8f8f]/70" : "text-white/35"}`}
          aria-hidden="true"
        />
      )}
    </button>
  );
}

/** Reels honour Data saver without remounting the list. */
function dataSaverOn() {
  return (
    typeof document !== "undefined" && document.documentElement.classList.contains("data-saver")
  );
}

const FILTER_CSS: Record<string, string> = {
  none: "none",
  warm: "saturate(1.15) hue-rotate(-10deg) brightness(1.05)",
  cool: "saturate(1.05) hue-rotate(15deg) brightness(1.02) contrast(1.05)",
  noir: "grayscale(1) contrast(1.15)",
  vivid: "saturate(1.55) contrast(1.1)",
};

function CaptionText({ caption }: { caption: string }) {
  return (
    <>
      {renderGifSegments(caption).map((segment, segmentIndex) =>
        segment.isGif || segment.isSticker ? (
          <GifContent key={`media-${segmentIndex}`}>{segment.marker ?? ""}</GifContent>
        ) : (
          renderCaptionWithTags(segment.value).map((part, index) => {
            if (part.mention) {
              return (
                <ProfilePreviewTrigger
                  key={index}
                  username={part.mention}
                  className="mention-highlight font-semibold underline underline-offset-2"
                >
                  {part.text}
                </ProfilePreviewTrigger>
              );
            }
            if (part.tag) {
              return (
                <Link
                  key={index}
                  to="/tag/$tag"
                  params={{ tag: part.tag }}
                  onClick={(event) => event.stopPropagation()}
                  className="font-semibold text-foreground underline decoration-media-text/60 underline-offset-2"
                >
                  {part.text}
                </Link>
              );
            }
            if (part.url) {
              return (
                <a
                  key={index}
                  href={part.url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) => event.stopPropagation()}
                  className="underline decoration-media-text/60 underline-offset-2"
                >
                  {part.text}
                </a>
              );
            }
            return <EmojiText key={index} text={part.text} />;
          })
        ),
      )}
    </>
  );
}

function ReelItem({
  post,
  reelIndex,
  muted,
  volume,
  clearScreen,
  partyControlled,
  speed,
  captions,
  filter,
  initialLiked,
  initialSaved,
  initialFollowing,
  isActive,
  partyComments,
  onCommentsOpenChange,
  preload,
  autoplay,
  onEnded,
}: {
  post: any;
  reelIndex: number;
  muted: boolean;
  /** Shared sound level (0 to 1) for every reel. */
  volume: number;
  /** Distraction-free mode: hide every overlay on the video. */
  clearScreen: boolean;
  /** A guest in a live room: the host owns play/pause and the playhead. */
  partyControlled: boolean;
  speed: number;
  captions: boolean;
  filter: string;
  initialLiked: boolean;
  initialSaved: boolean;
  initialFollowing: boolean;
  isActive: boolean;
  partyComments: boolean;
  onCommentsOpenChange?: (open: boolean) => void;
  /** "auto" on screen, "metadata" for the neighbour slides, "none" far away. */
  preload: "auto" | "metadata" | "none";
  autoplay: boolean;
  onEnded: () => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLVideoElement>(null);
  // A backgrounded tab should not keep decoding a full-screen video.
  useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.hidden) ref.current?.pause();
    };
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => document.removeEventListener("visibilitychange", pauseWhenHidden);
  }, []);
  const externalLink =
    post.media_type === "video" && post.media_url ? parseExternalReelLink(post.media_url) : null;
  const isExternal = !!externalLink?.ok;
  const [progress, setProgress] = useState(0);
  const [liked, setLiked] = useState(initialLiked);
  const [likeCount, setLikeCount] = useState<number>(post.like_count ?? 0);
  const [saved, setSaved] = useState(initialSaved);
  const [following, setFollowing] = useState(initialFollowing);
  useEffect(() => {
    setFollowing(initialFollowing);
  }, [initialFollowing]);
  const isSelf = !!user && post.author_id === user.id;
  const renderFollowPill = (onDark: boolean) =>
    user && !isSelf ? (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void toggleFollow();
        }}
        aria-pressed={following}
        className={
          following
            ? onDark
              ? "ml-1 h-8 shrink-0 rounded-full border border-white/30 bg-white/15 px-3.5 text-[12px] font-bold text-white backdrop-blur-sm transition-all active:scale-95"
              : "ml-1 h-8 shrink-0 rounded-full border border-divider bg-foreground/[0.06] px-3.5 text-[12px] font-bold text-foreground transition-all active:scale-95"
            : "ml-1 h-8 shrink-0 rounded-full bg-primary px-3.5 text-[12px] font-extrabold text-primary-foreground shadow-lg shadow-primary/30 transition-all hover:brightness-110 active:scale-95"
        }
      >
        {following ? "Following" : "Follow"}
      </button>
    ) : null;
  const toggleFollow = async () => {
    if (!user || isSelf) return;
    const next = !following;
    setFollowing(next);
    const { error } = next
      ? await supabase.from("follows").insert({ follower_id: user.id, following_id: post.author_id })
      : await supabase
          .from("follows")
          .delete()
          .eq("follower_id", user.id)
          .eq("following_id", post.author_id);
    if (error) {
      setFollowing(!next);
      toast.error("Couldn't update follow");
      return;
    }
    void qc.invalidateQueries({ queryKey: ["reel-following", user.id] });
  };
  const musicText = isExternal
    ? "Linked video"
    : `Original audio · @${post.author?.username ?? "unknown"}`;
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [stickerBurst, setStickerBurst] = useState<{
    id: number;
    src: string;
    x: number;
    y: number;
    imageLoaded: boolean;
  } | null>(null);
  const preparedStickerRef = useRef<{ src: string; loaded: boolean } | null>(null);
  const [staticLikeFeedback, setStaticLikeFeedback] = useState(false);
  const [playCue, setPlayCue] = useState<"play" | "pause" | null>(null);
  const cueTimer = useRef<number | null>(null);
  const tapTimer = useRef<number | null>(null);
  const stickerTimer = useRef<number | null>(null);
  const stickerId = useRef(0);
  const warmStickerEffect = useCallback(() => {
    const effect = REEL_LIKE_EFFECTS[Math.floor(Math.random() * REEL_LIKE_EFFECTS.length)];
    const src = `/reel-effects/${effect}`;
    const prepared = { src, loaded: false };
    const image = new Image();
    preparedStickerRef.current = prepared;
    image.onload = () => {
      if (preparedStickerRef.current === prepared) {
        preparedStickerRef.current = { ...prepared, loaded: true };
      }
    };
    image.onerror = () => {
      if (preparedStickerRef.current === prepared) preparedStickerRef.current = null;
    };
    image.src = src;
    return () => {
      image.onload = null;
      image.onerror = null;
      if (preparedStickerRef.current === prepared) preparedStickerRef.current = null;
    };
  }, []);

  useEffect(() => setLiked(initialLiked), [initialLiked]);
  useEffect(() => setSaved(initialSaved), [initialSaved]);

  // Guests read with the host: when the host opens comments, the sheet opens on
  // the same reel; when the host closes it, it closes. A guest can still open
  // comments on their own — this only follows the host's changes.
  useEffect(() => {
    if (!partyControlled) return;
    setCommentsOpen(partyComments);
  }, [partyComments, partyControlled]);

  // The host's own sheet is what the room follows. Only the active reel can
  // report, because the callback is wired to `isActive` at the call site.
  useEffect(() => {
    onCommentsOpenChange?.(commentsOpen);
  }, [commentsOpen, onCommentsOpenChange]);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let cancelled = false;
    if (!isActive) {
      video.pause();
      return () => {
        cancelled = true;
      };
    }
    if (partyControlled) {
      // The host owns this player; autoplay here would fight its pause.
      return () => { cancelled = true; };
    }
    if (autoplay) {
      video
        .play()
        .then(() => {
          if (cancelled) {
            video.pause();
            return;
          }
        })
        .catch(() => {
          // Autoplay can be blocked; the page bar still reflects the truth
          // through the scroller's play/pause listener.
        });
    } else {
      video.pause();
    }
    return () => {
      cancelled = true;
    };
  }, [isActive, autoplay, partyControlled]);
  useEffect(() => {
    if (ref.current) ref.current.playbackRate = speed;
  }, [speed]);
  // Sound level is one shared value: every reel plays at the same chosen
  // volume, and muting never resets it.
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
  }, [muted, volume]);
  useEffect(() => {
    if (!isActive) return;
    return warmStickerEffect();
  }, [isActive, warmStickerEffect]);
  useEffect(
    () => () => {
      if (cueTimer.current !== null) window.clearTimeout(cueTimer.current);
      if (tapTimer.current !== null) window.clearTimeout(tapTimer.current);
      if (stickerTimer.current !== null) window.clearTimeout(stickerTimer.current);
    },
    [],
  );

  async function doLike(force?: boolean) {
    if (!user) {
      toast.error("Sign in to like");
      return;
    }
    const next = force ?? !liked;
    if (next === liked) return;
    setLiked(next);
    setLikeCount((c) => Math.max(0, c + (next ? 1 : -1)));
    try {
      await toggleLike(post.id, user.id, !next);
      qc.invalidateQueries({ queryKey: ["reel-likes"] });
    } catch (e: any) {
      setLiked(!next);
      setLikeCount((c) => Math.max(0, c + (next ? -1 : 1)));
      toast.error(e.message ?? "Couldn't like");
    }
  }

  async function doSave() {
    if (!user) {
      toast.error("Sign in to save");
      return;
    }
    const next = !saved;
    setSaved(next);
    try {
      await toggleBookmark(post.id, user.id, !next);
      toast.success(next ? "Saved" : "Removed from saved");
      qc.invalidateQueries({ queryKey: ["my-bookmarks-set"] });
    } catch (e: any) {
      setSaved(!next);
      toast.error(e.message ?? "Couldn't save");
    }
  }

  function showPlaybackCue(type: "play" | "pause") {
    setPlayCue(type);
    if (cueTimer.current !== null) window.clearTimeout(cueTimer.current);
    cueTimer.current = window.setTimeout(() => setPlayCue(null), 650);
  }

  async function togglePlayback() {
    const video = ref.current;
    if (!video || !isActive || partyControlled) return;
    if (video.paused) {
      try {
        await video.play();
        showPlaybackCue("play");
      } catch {
        toast.error("Couldn't play this reel");
      }
    } else {
      video.pause();
      showPlaybackCue("pause");
    }
  }

  function handleVideoTap(event: React.MouseEvent<HTMLVideoElement>) {
    event.preventDefault();
    if (tapTimer.current !== null) {
      window.clearTimeout(tapTimer.current);
      tapTimer.current = null;
      hapticReaction();
      void doLike(true);
      if (stickerTimer.current !== null) window.clearTimeout(stickerTimer.current);
      setStaticLikeFeedback(false);
      if (reduceMotion) {
        setStickerBurst(null);
        setStaticLikeFeedback(true);
        stickerTimer.current = window.setTimeout(() => setStaticLikeFeedback(false), 700);
        return;
      }
      const bounds = event.currentTarget.getBoundingClientRect();
      const insetX = Math.min(12, (42 / bounds.width) * 100);
      const insetY = Math.min(12, (42 / bounds.height) * 100);
      const x = Math.max(
        insetX,
        Math.min(100 - insetX, ((event.clientX - bounds.left) / bounds.width) * 100),
      );
      const y = Math.max(
        insetY,
        Math.min(100 - insetY, ((event.clientY - bounds.top) / bounds.height) * 100),
      );
      const id = ++stickerId.current;
      const preparedSticker = preparedStickerRef.current;
      const effect = preparedSticker ?? {
        src: `/reel-effects/${REEL_LIKE_EFFECTS[Math.floor(Math.random() * REEL_LIKE_EFFECTS.length)]}`,
        loaded: false,
      };
      setStickerBurst({ id, src: effect.src, x, y, imageLoaded: effect.loaded });
      warmStickerEffect();
      if (stickerTimer.current !== null) window.clearTimeout(stickerTimer.current);
      stickerTimer.current = window.setTimeout(() => {
        setStickerBurst((current) => (current?.id === id ? null : current));
      }, 900);
      return;
    }
    tapTimer.current = window.setTimeout(() => {
      tapTimer.current = null;
      if (!partyControlled) void togglePlayback();
    }, 260);
  }

  const remix = () => toast.success("Remix template saved to your drafts ✨");
  // A reel is shareable into any conversation; its permalink opens the reel
  // itself, not the author's profile.
  const shareDraft = shareDraftForPost({
    caption: post.caption,
    mediaUrl: post.media_url,
    mediaKind: post.media_type,
    permalink: `${window.location.origin}/p/${post.id}`,
    title: "Share reel",
  });

  return (
    <section
      data-reel-index={reelIndex}
      className={`relative h-full min-h-full w-full snap-start snap-always overflow-hidden bg-media-bg ${isExternal ? "flex flex-col" : ""}`}
    >
      {!isExternal && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-36 bg-gradient-to-b from-overlay/45 via-overlay/15 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-44 bg-gradient-to-t from-overlay/55 via-overlay/20 to-transparent"
          />
        </>
      )}
      {isExternal ? (
        <>
          <ExternalVideoEmbed
            sourceUrl={post.media_url}
            className="min-h-0 flex-1 w-full"
            caption={captions ? post.caption : undefined}
            creator={post.author?.username}
            minimalControls
          />
          <div className="shrink-0 px-4 py-3 text-foreground">
            <div className="mb-2 flex items-center gap-2">
              <ProfilePreviewTrigger
                username={post.author?.username}
                className="flex min-w-0 items-center gap-2 text-left"
              >
                <Avatar className="h-10 w-10 ring-2 ring-border">
                  <AvatarImage src={post.author?.avatar_url ?? undefined} />
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                    {(post.author?.username ?? "?").charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate text-[15px] font-bold">@{post.author?.username}</span>
                {post.author?.verified_creator && <VerifiedCreatorTag />}
              </ProfilePreviewTrigger>
              {renderFollowPill(false)}
            </div>
            <div className="flex items-center justify-around gap-1">
              <ReelAction
                icon={
                  <Heart
                    key={liked ? "liked" : "unliked"}
                    className={`h-[26px] w-[26px] ${liked ? "reel-pop fill-primary text-primary" : ""}`}
                  />
                }
                label={formatCount(likeCount)}
                onClick={() => doLike()}
                active={liked}
              />
              <ReelAction
                icon={<MessageCircle className="h-6 w-6" />}
                label={formatCount(post.comment_count)}
                onClick={() => setCommentsOpen(true)}
              />
              <ReelAction
                icon={<Bookmark className={`h-6 w-6 ${saved ? "fill-foreground" : ""}`} />}
                label={saved ? "Saved" : "Save"}
                onClick={doSave}
                active={saved}
              />
              <ReelAction
                icon={<Share2 className="h-6 w-6" />}
                label="Share"
                onClick={() => setShareOpen(true)}
              />
              <Button
                onClick={remix}
                size="sm"
                variant="outline"
                className="h-9 shrink-0 rounded-full border-white/20 bg-black/35 px-3.5 text-[11.5px] font-bold text-white shadow-lg backdrop-blur-md"
              >
                Remix
              </Button>
            </div>
          </div>
          <CommentsSheet
            open={commentsOpen}
            onOpenChange={setCommentsOpen}
            postId={post.id}
            readingWithHost={partyControlled && partyComments}
          />
          <ShareToChatSheet open={shareOpen} onOpenChange={setShareOpen} draft={shareDraft} />
        </>
      ) : (
        <>
          <video
            ref={ref}
            src={post.media_url}
            preload={preload}
            muted={muted}
            playsInline
            onClick={handleVideoTap}
            onEnded={() => {
              if (!partyControlled && autoplay && isActive) onEnded();
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration) setProgress((v.currentTime / v.duration) * 100);
            }}
            className="absolute inset-0 h-full w-full object-cover transition-[filter] duration-300 md:object-contain"
            style={{ filter: FILTER_CSS[filter] || "none" }}
          />
          {stickerBurst && (
            <span
              key={stickerBurst.id}
              className="pointer-events-none absolute z-[15] grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-divider bg-overlay/35 shadow-[var(--shadow-2)] backdrop-blur-sm"
              style={{
                left: `${stickerBurst.x}%`,
                top: `${stickerBurst.y}%`,
                animation: "reel-sticker-pop 900ms cubic-bezier(0.2,0.7,0.2,1) forwards",
              }}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 grid place-items-center text-4xl transition-opacity duration-100 ${
                  stickerBurst.imageLoaded ? "opacity-0" : "opacity-100"
                }`}
              >
                💖
              </span>
              <img
                src={stickerBurst.src}
                alt=""
                aria-hidden="true"
                draggable={false}
                onLoad={() =>
                  setStickerBurst((current) =>
                    current?.id === stickerBurst.id ? { ...current, imageLoaded: true } : current,
                  )
                }
                className={`h-11 w-11 select-none object-contain drop-shadow-[0_4px_10px_var(--shadow-soft)] transition-opacity duration-100 ${
                  stickerBurst.imageLoaded ? "opacity-100" : "opacity-0"
                }`}
              />
            </span>
          )}
          {staticLikeFeedback && (
            <span className="pointer-events-none absolute inset-0 z-[15] grid place-items-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-divider bg-overlay/65 px-3 py-1.5 text-xs font-semibold text-foreground shadow-lg backdrop-blur-md">
                <Heart className="h-3.5 w-3.5 fill-primary text-primary" />
                Liked
              </span>
            </span>
          )}
          {playCue && (
            <div
              className="pointer-events-none absolute inset-0 z-20 grid place-items-center"
              aria-live="polite"
            >
              <span className="grid h-16 w-16 place-items-center rounded-full bg-overlay/55 text-foreground backdrop-blur-sm animate-in fade-in zoom-in-95 duration-150">
                {playCue === "play" ? (
                  <Play className="h-7 w-7 fill-current" />
                ) : (
                  <Pause className="h-7 w-7 fill-current" />
                )}
                <span className="sr-only">{playCue === "play" ? "Playing" : "Paused"}</span>
              </span>
            </div>
          )}
          {!isExternal && !clearScreen && (
            <div className="absolute inset-x-0 bottom-0 z-[12] h-[3px] bg-white/15">
              <div
                className="h-full bg-primary shadow-[0_0_12px_var(--primary)] transition-[width] duration-200 ease-linear"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
          {!clearScreen && (
          <div className="absolute left-3 right-[5.5rem] bottom-3 z-10 text-foreground drop-shadow md:left-6 md:bottom-5">
            <div className="mb-2 flex items-center gap-2">
              <ProfilePreviewTrigger
                username={post.author?.username}
                className="flex min-w-0 items-center gap-2 text-left [text-shadow:0_1px_10px_rgba(0,0,0,0.6)]"
              >
                <Avatar className="h-10 w-10 ring-2 ring-white/70">
                  <AvatarImage src={post.author?.avatar_url ?? undefined} />
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                    {(post.author?.username ?? "?").charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate text-[15px] font-bold">@{post.author?.username}</span>
                {post.author?.verified_creator && <VerifiedCreatorTag />}
              </ProfilePreviewTrigger>
              {renderFollowPill(true)}
            </div>
            {captions && post.caption && (
              <p className="max-w-full text-[13.5px] font-medium leading-snug line-clamp-3 break-words [text-shadow:0_1px_10px_rgba(0,0,0,0.65)]">
                <CaptionText caption={post.caption} />
              </p>
            )}
            <div className="mt-2 flex max-w-[240px] items-center gap-1.5 text-[11.5px] font-medium [text-shadow:0_1px_8px_rgba(0,0,0,0.6)]">
              <Music2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="relative min-w-0 flex-1 overflow-hidden">
                {musicText.length > 30 ? (
                  <span className="reel-marquee inline-flex whitespace-nowrap">
                    <span>{musicText}</span>
                    <span aria-hidden="true" className="pl-10">
                      {musicText}
                    </span>
                  </span>
                ) : (
                  <span className="block truncate">{musicText}</span>
                )}
              </span>
            </div>
          </div>
          )}
          {!clearScreen && (
          <div className="absolute right-2 bottom-4 md:right-4 md:bottom-6 flex flex-col items-center gap-2.5 text-foreground z-10">
            <ReelAction
              icon={
                  <Heart
                    key={liked ? "liked" : "unliked"}
                    className={`h-[26px] w-[26px] ${liked ? "reel-pop fill-primary text-primary" : ""}`}
                  />
                }
              label={formatCount(likeCount)}
              onClick={() => doLike()}
              active={liked}
            />
            <ReelAction
              icon={<MessageCircle className="h-6 w-6" />}
              label={formatCount(post.comment_count)}
              onClick={() => setCommentsOpen(true)}
            />
            <ReelAction
              icon={<Bookmark className={`h-6 w-6 ${saved ? "fill-foreground" : ""}`} />}
              label={saved ? "Saved" : "Save"}
              onClick={doSave}
              active={saved}
            />
            <ReelAction
              icon={<Share2 className="h-6 w-6" />}
              label="Share"
              onClick={() => setShareOpen(true)}
            />
            <Button
              onClick={remix}
              size="sm"
              variant="outline"
              className="h-9 shrink-0 rounded-full border-white/20 bg-black/35 px-3.5 text-[11.5px] font-bold text-white shadow-lg backdrop-blur-md"
            >
              Remix
            </Button>
          </div>
          )}
          <CommentsSheet
            open={commentsOpen}
            onOpenChange={setCommentsOpen}
            postId={post.id}
            readingWithHost={partyControlled && partyComments}
          />
          <ShareToChatSheet open={shareOpen} onOpenChange={setShareOpen} draft={shareDraft} />
        </>
      )}

      <style>{`
        @keyframes reel-heart {
          0% { transform: scale(0.4); opacity: 0; }
          25% { transform: scale(1.2); opacity: 1; }
          70% { transform: scale(1); opacity: 1; }
          100% { transform: scale(1.4); opacity: 0; }
        }
        @keyframes reel-marquee {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        .reel-marquee {
          animation: reel-marquee 9s linear infinite;
        }
        @keyframes reel-pop {
          0% { transform: scale(0.6); }
          55% { transform: scale(1.28); }
          100% { transform: scale(1); }
        }
        .reel-pop {
          animation: reel-pop 0.35s cubic-bezier(0.2, 0.7, 0.3, 1.4);
        }
        @media (prefers-reduced-motion: reduce) {
          .reel-marquee, .reel-pop { animation: none; }
        }
        @keyframes reel-sticker-pop {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(0.2) rotate(-14deg); }
          16% { opacity: 1; transform: translate(-50%, -60%) scale(1.08) rotate(5deg); }
          55% { opacity: 1; transform: translate(-50%, -88%) scale(1) rotate(-4deg); }
          100% { opacity: 0; transform: translate(-50%, -145%) scale(0.92) rotate(7deg); }
        }
      `}</style>
    </section>
  );
}

function ReelAction({
  icon,
  label,
  onClick,
  active,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-1 active:scale-90 transition-transform"
    >
      <span
        className={`grid h-[52px] w-[52px] place-items-center rounded-full glass-strong shadow-lg transition-all ${active ? "ring-2 ring-primary/70" : ""}`}
      >
        {icon}
      </span>
      <span className="text-[11px] font-bold [text-shadow:0_1px_6px_rgba(0,0,0,0.55)]">{label}</span>
    </button>
  );
}

/**
 * Reel comments, on the shared thread.
 *
 * This used to be a flat, one-way list with no reply, vote, reaction or delete
 * — the reel had the least capable comments in the app. The thread is mounted
 * only while the sheet is open, so scrolling reels never fetches comments for
 * reel after reel in the background.
 */
function CommentsSheet({
  open,
  onOpenChange,
  postId,
  readingWithHost,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  postId: string;
  /** A guest whose sheet followed the host's: say so in the header. */
  readingWithHost?: boolean;
}) {
  return (
    <SwipeSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Comments"
      cardClassName="h-[80dvh] max-h-[85dvh]"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden p-0 pb-[max(env(safe-area-inset-bottom),0.5rem)]"
      header={
        <div className="flex shrink-0 items-center justify-between border-b border-divider px-4 py-2.5">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg">Comments</h2>
            {readingWithHost && (
              <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/12 px-2 py-0.5 text-[10px] font-bold text-primary">
                <span
                  className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary"
                  aria-hidden="true"
                />
                Host is reading
              </span>
            )}
          </div>
          <CloseButton onClick={() => onOpenChange(false)} />
        </div>
      }
    >
      {open && (
        <CommentSection
          postId={postId}
          maxLength={REEL_COMMENT_MAX_LENGTH}
          className="min-h-0 flex-1"
        />
      )}
    </SwipeSheet>
  );
}

function ReelEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sourceMode, setSourceMode] = useState<"upload" | "link">("upload");
  const [sourceLink, setSourceLink] = useState("");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [caption, setCaption] = useState("");
  const [song, setSong] = useState<string | null>(null);
  const [songQuery, setSongQuery] = useState("");
  const [trim, setTrim] = useState<[number, number]>([0, 60]);
  const [duration, setDuration] = useState(60);
  const [overlay, setOverlay] = useState("");
  const previewRef = useRef<HTMLVideoElement>(null);
  const uploadToastId = useRef<string | number | undefined>(undefined);
  const sourceLinkResult = sourceLink.trim() ? parseExternalReelLink(sourceLink) : null;
  const canPublishLink =
    sourceLinkResult?.ok === true &&
    sourceLinkResult.value.platform === "youtube" &&
    rightsConfirmed;

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const pick = (f: File | null) => {
    if (!f) return;
    if (!f.type.startsWith("video/")) {
      toast.error("Pick a video file");
      return;
    }
    if (f.size > 50 * 1024 * 1024) {
      toast.error("Max 50MB");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
  };

  const reset = () => {
    setFile(null);
    setSourceLink("");
    setRightsConfirmed(false);
    setSourceMode("upload");
    setCaption("");
    setSong(null);
    setOverlay("");
    setTrim([0, 60]);
    setDuration(60);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  };

  const mut = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in first");
      const parsedLink =
        sourceMode === "link" && sourceLinkResult?.ok ? sourceLinkResult.value : null;
      if (sourceMode === "upload" && !file) throw new Error("Pick a video to create a reel");
      if (sourceMode === "link" && !parsedLink) {
        throw new Error(
          sourceLinkResult && !sourceLinkResult.ok ? sourceLinkResult.error : "Paste a video link.",
        );
      }
      if (sourceMode === "link" && parsedLink?.platform === "rednote")
        throw new Error("RedNote links aren't supported in Reels.");
      if (sourceMode === "link" && parsedLink?.platform === "instagram")
        throw new Error("This video link isn't supported here.");
      if (sourceMode === "link" && !rightsConfirmed)
        throw new Error("Confirm that you have permission to share this video.");
      const songTag = song ? SONG_LIBRARY.find((s) => s.id === song) : null;
      const songLine =
        sourceMode === "upload" && songTag ? `\n🎵 ${songTag.title} — ${songTag.artist}` : "";
      const overlayLine = sourceMode === "upload" && overlay ? `\n${overlay}` : "";
      const fullCaption = (caption + overlayLine + songLine).trim();
      uploadToastId.current = toast.loading(
        sourceMode === "link" ? "Publishing reel link…" : "Uploading your video…",
      );
      return createPost({
        authorId: user.id,
        caption: fullCaption,
        file: sourceMode === "upload" ? file : null,
        externalSourceUrl: parsedLink?.sourceUrl,
        kind: "reel",
        onProgress: (stage) => {
          toast.loading(stage === "uploading" ? "Uploading your video…" : "Saving your reel…", {
            id: uploadToastId.current,
          });
        },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reels"] });
      qc.invalidateQueries({ queryKey: ["feed"] });
      toast.success("Reel posted 🎬", { id: uploadToastId.current });
      uploadToastId.current = undefined;
      reset();
      onClose();
    },
    onError: (e: Error) => {
      if (uploadToastId.current !== undefined) {
        toast.error(e.message, { id: uploadToastId.current });
        uploadToastId.current = undefined;
      } else {
        toast.error(e.message);
      }
    },
  });

  const filteredSongs = SONG_LIBRARY.filter(
    (s) =>
      !songQuery || (s.title + s.artist + s.mood).toLowerCase().includes(songQuery.toLowerCase()),
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent
        className="glass-strong border-divider md:max-w-3xl p-0 overflow-hidden flex flex-col
          max-md:top-0 max-md:left-0 max-md:right-0 max-md:bottom-0 max-md:translate-x-0 max-md:translate-y-0
          max-md:max-w-none max-md:w-screen max-md:h-[100dvh] max-md:rounded-none md:max-h-[90dvh]"
      >
        <div
          className="flex items-center justify-between px-5 py-3 border-b border-divider shrink-0"
          style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
        >
          <DialogTitle className="text-base font-black">Create reel</DialogTitle>
          <DialogDescription className="sr-only">
            Upload a video file or add a YouTube video link, then write a caption.
          </DialogDescription>
          <span className="h-8 w-8" aria-hidden />
        </div>

        <div className="flex gap-2 px-4 pt-3 shrink-0" role="group" aria-label="Reel source">
          <Button
            type="button"
            variant={sourceMode === "upload" ? "default" : "outline"}
            onClick={() => setSourceMode("upload")}
            aria-pressed={sourceMode === "upload"}
          >
            <Upload className="mr-2 h-4 w-4" /> Video file
          </Button>
          <Button
            type="button"
            variant={sourceMode === "link" ? "default" : "outline"}
            onClick={() => setSourceMode("link")}
            aria-pressed={sourceMode === "link"}
          >
            <Link2 className="mr-2 h-4 w-4" /> Add a link
          </Button>
        </div>

        <div className="grid md:grid-cols-2 gap-0 flex-1 min-h-0 overflow-y-auto md:overflow-hidden">
          <div className="bg-surface-2 grid place-items-center min-h-[240px] md:min-h-[440px] relative">
            {sourceMode === "link" &&
            sourceLinkResult?.ok &&
            sourceLinkResult.value.platform === "youtube" ? (
              <ExternalVideoEmbed
                sourceUrl={sourceLinkResult.value.sourceUrl}
                className="h-full w-full"
              />
            ) : sourceMode === "link" && sourceLinkResult?.ok ? (
              <div className="max-w-sm p-6 text-center text-sm text-foreground/75" role="status">
                {sourceLinkResult.value.platform === "rednote"
                  ? "RedNote links aren’t supported in Reels."
                  : "This link can’t be shown here. Try a YouTube video link."}
              </div>
            ) : sourceMode === "upload" && previewUrl ? (
              <>
                <video
                  ref={previewRef}
                  src={previewUrl}
                  className="max-h-full max-w-full object-contain"
                  controls
                  preload="metadata"
                  onLoadedMetadata={(e) => {
                    const d = Math.round(e.currentTarget.duration || 60);
                    setDuration(d);
                    setTrim([0, Math.min(d, 60)]);
                  }}
                />
                {overlay && (
                  <div className="absolute inset-x-4 top-4 text-center pointer-events-none">
                    <span className="inline-block bg-overlay/60 text-foreground px-3 py-1 rounded-lg text-sm font-bold backdrop-blur">
                      {overlay}
                    </span>
                  </div>
                )}
                {song && (
                  <div className="absolute left-3 bottom-3 flex items-center gap-1.5 bg-overlay/60 text-foreground text-xs px-2.5 py-1 rounded-full backdrop-blur">
                    <Music2 className="h-3 w-3" />
                    {SONG_LIBRARY.find((s) => s.id === song)?.title}
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 text-foreground/70 px-6 py-10 text-center">
                {sourceMode === "upload" ? (
                  <label className="cursor-pointer flex flex-col items-center gap-3">
                    <input
                      type="file"
                      accept="video/*"
                      hidden
                      onChange={(e) => pick(e.target.files?.[0] ?? null)}
                    />
                    <div className="h-16 w-16 rounded-full bg-primary text-primary-foreground grid place-items-center shadow-md">
                      <Upload className="h-7 w-7 text-foreground" />
                    </div>
                    <p className="font-bold text-foreground">Tap to upload video</p>
                    <p className="text-xs">MP4, MOV · up to 50MB</p>
                  </label>
                ) : (
                  <div>
                    <Link2 className="mx-auto h-8 w-8" />
                    <p className="mt-2 text-sm">Paste a supported video link to preview it</p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="p-4 overflow-y-auto">
            {sourceMode === "link" && (
              <div className="mb-4 space-y-2">
                <label
                  htmlFor="reel-source-link"
                  className="text-xs font-bold uppercase tracking-wider text-muted-foreground"
                >
                  Video link
                </label>
                <Input
                  id="reel-source-link"
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  value={sourceLink}
                  onChange={(e) => setSourceLink(e.target.value)}
                  placeholder="Paste a YouTube video link"
                  className="glass border-divider"
                  aria-describedby="reel-source-help reel-source-status"
                />
                <p
                  id="reel-source-status"
                  className={`text-xs ${sourceLinkResult && (!sourceLinkResult.ok || (sourceLinkResult.ok && sourceLinkResult.value.platform !== "youtube")) ? "text-destructive" : "text-muted-foreground"}`}
                  role="status"
                >
                  {!sourceLinkResult
                    ? "YouTube previews use the official player. RedNote and Instagram links aren’t supported in Reels."
                    : !sourceLinkResult.ok
                      ? sourceLinkResult.error
                      : sourceLinkResult.value.platform === "instagram"
                        ? "This link can’t be shared here. Try a YouTube video link."
                        : sourceLinkResult.value.platform === "rednote"
                          ? "RedNote links aren’t supported in Reels."
                          : "YouTube link ready to preview."}
                </p>
                <p
                  id="reel-source-help"
                  className="text-[11px] leading-relaxed text-muted-foreground"
                >
                  External videos stay on their original platform. RIZZ does not download or rehost
                  them.
                </p>
                <label className="flex items-start gap-2 text-xs leading-relaxed">
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-primary"
                    checked={rightsConfirmed}
                    onChange={(e) => setRightsConfirmed(e.target.checked)}
                  />
                  <span>I have permission to share this link on RIZZ.</span>
                </label>
              </div>
            )}
            <Tabs key={sourceMode} defaultValue="caption">
              <TabsList className="w-full glass border border-divider">
                <TabsTrigger value="caption" className="flex-1">
                  <TypeIcon className="h-3.5 w-3.5 mr-1" /> Caption
                </TabsTrigger>
                {sourceMode === "upload" && (
                  <>
                    <TabsTrigger value="song" className="flex-1">
                      <Music2 className="h-3.5 w-3.5 mr-1" /> Song
                    </TabsTrigger>
                    <TabsTrigger value="trim" className="flex-1">
                      <Scissors className="h-3.5 w-3.5 mr-1" /> Trim
                    </TabsTrigger>
                  </>
                )}
              </TabsList>

              <TabsContent value="caption" className="space-y-3 mt-4">
                <Textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value.slice(0, 500))}
                  placeholder="Describe your reel… use #hashtags and @mentions"
                  className="glass border-divider min-h-[110px] resize-none"
                />
                <p className="text-xs text-muted-foreground text-right">
                  {500 - caption.length} left
                </p>
                {sourceMode === "upload" && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                      Sticker text
                    </p>
                    <Input
                      value={overlay}
                      onChange={(e) => setOverlay(e.target.value.slice(0, 60))}
                      placeholder="POV: it's Friday"
                      className="glass border-divider"
                    />
                  </div>
                )}
              </TabsContent>

              {sourceMode === "upload" && (
                <TabsContent value="song" className="space-y-3 mt-4">
                  <Input
                    value={songQuery}
                    onChange={(e) => setSongQuery(e.target.value)}
                    placeholder="Search songs, artists, moods…"
                    className="glass border-divider"
                  />
                  <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                    <button
                      onClick={() => setSong(null)}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition ${
                        song === null
                          ? "bg-primary text-primary-foreground shadow-md"
                          : "hover:bg-foreground/5"
                      }`}
                    >
                      <div className="h-10 w-10 rounded-lg bg-foreground/10 grid place-items-center">
                        <Music2 className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold">Original audio</p>
                        <p className="text-xs opacity-70">Use the sound from your clip</p>
                      </div>
                      {song === null && <Check className="h-4 w-4" />}
                    </button>
                    {filteredSongs.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => setSong(s.id)}
                        className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition ${
                          song === s.id
                            ? "bg-primary text-primary-foreground shadow-md"
                            : "hover:bg-foreground/5"
                        }`}
                      >
                        <div className="h-10 w-10 rounded-lg bg-primary/20 grid place-items-center text-base">
                          🎵
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold truncate">{s.title}</p>
                          <p className="text-xs opacity-70 truncate">
                            {s.artist} · {s.bpm} BPM · {s.mood}
                          </p>
                        </div>
                        {song === s.id && <Check className="h-4 w-4" />}
                      </button>
                    ))}
                  </div>
                </TabsContent>
              )}

              {sourceMode === "upload" && (
                <TabsContent value="trim" className="space-y-4 mt-4">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="text-muted-foreground">Start</span>
                      <span className="font-mono">
                        {trim[0]}s → {trim[1]}s
                      </span>
                      <span className="text-muted-foreground">End</span>
                    </div>
                    <Slider
                      value={trim}
                      min={0}
                      max={duration}
                      step={1}
                      onValueChange={(v) => setTrim([v[0], v[1]] as [number, number])}
                    />
                    <p className="text-xs text-muted-foreground mt-3">
                      Selected length:{" "}
                      <span className="font-bold text-foreground">{trim[1] - trim[0]}s</span> ·
                      Source: {duration}s
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Trim is applied on playback — full clip is uploaded.
                    </p>
                  </div>
                </TabsContent>
              )}
            </Tabs>
          </div>
        </div>

        <div
          className="flex items-center justify-between gap-2 px-5 py-3 border-t border-divider shrink-0"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <Button
            variant="ghost"
            onClick={reset}
            disabled={(!file && !sourceLink) || mut.isPending}
          >
            Reset
          </Button>
          <Button
            onClick={() => mut.mutate()}
            disabled={mut.isPending || (sourceMode === "upload" ? !file : !canPublishLink)}
            className="bg-primary text-primary-foreground border-0 shadow-md px-6"
          >
            {mut.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Posting…
              </>
            ) : (
              "Post reel 🎬"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
