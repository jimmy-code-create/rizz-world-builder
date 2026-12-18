import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Fragment,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useAuth } from "@/lib/auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CloseButton } from "@/components/ui/close-button";
import { Input } from "@/components/ui/input";
import {
  ArrowLeft,
  Phone,
  Video,
  MoreVertical,
  ArrowDown,
  Search,
  X,
  Trash2,
  ImagePlus,
  Users,
  Copy,
  Flag,
  Forward,
  Pencil,
  Check,
  Bell,
  BellOff,
  Download,
  ChevronUp,
  ChevronDown,
  AtSign,
  Ban,
  Bookmark,
  Images,
  ShieldAlert,
  UserRound,
  Palette,
  Pin,
  PinOff,
  Timer,
  Sparkles,
} from "lucide-react";
import { ChatSlideBackButton, ChatSlideScreen, useChatSlideClose } from "@/components/chat/ChatSlideScreen";
import { ChatComposer, type PendingComposerFile } from "@/components/chat/MessageComposer";
import { TypingMascot } from "@/components/chat/TypingMascot";
import type { ComposerInputHandle } from "@/components/chat/ComposerInput";
import { useAvailableEmojis } from "@/lib/emoji-available";
import { ChatPollCard } from "@/components/chat/PollCard";
import { asChatPollCard } from "@/lib/chat-polls";
import { CornerUpLeft } from "lucide-react";
import { ShareToChatSheet } from "@/components/share/ShareToChatSheet";
import { shareDraftForMessage, type ShareDraft } from "@/lib/share-to-chat";
import { hasMediaMarker, isMediaPlaceholderText, isOnlyMediaMarker } from "@/lib/gif-content";
import { prepareChatVideoPoster } from "@/lib/chat-media";
import { useUserStatus } from "@/lib/user-status";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { toast } from "@/lib/toast";
import { hapticSend } from "@/lib/haptics";
import { chatUploadLimitBytes, formatUploadLimit } from "@/lib/purify";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { MessageActionMenu } from "@/components/chat/MessageActionMenu";
import { DateSeparator, dayKey } from "@/components/chat/DateSeparator";
import { ReactionChips, burstOverMessage } from "@/components/chat/ReactionChips";
import { reactionHaptic } from "@/components/chat/ReactionBurst";
import { MessageLinkPreviews } from "@/components/chat/LinkPreviews";
import { useHiddenLinkPreviews } from "@/lib/link-preview";
import { CustomStatusLine, PresenceWord } from "@/components/presence/StatusDot";
import {
  livePresenceOf,
  publicCustomStatus,
  usePresence,
  usePresenceClock,
} from "@/lib/presence";
import { relativeLastSeen } from "@/lib/knock";
import { emojiOnlyCount as emojiOnlyCountOf } from "@/lib/unicode-emoji";
import { ResponsiveOverlay } from "@/components/ui/responsive-overlay";
import { useChatReactions } from "@/lib/useChatReactions";
import { useMediaViewer } from "@/components/media/useMediaViewer";
import { DOUBLE_TAP_REACTION } from "@/lib/reactions";
import { VoiceNoteBubble } from "@/components/chat/VoiceNoteBubble";
import { startRecording, uploadVoiceNote } from "@/lib/voice-notes";
import { blockUser, isBlocked, muteUser, unblockUser, unmuteUser } from "@/lib/social";
import { ChatFileCardView } from "@/components/chat/ChatFileCard";
import {
  asChatFileCard,
  makeChatFileDraft,
  releaseChatFileDraft,
  uploadChatFileDraft,
  type ChatFileDraft,
} from "@/lib/chat-files";
import { ChatMessageMedia } from "@/components/chat/ChatMessageMedia";
import { MessageRow, type MessageRowProps } from "@/components/chat/MessageRow";
import { DmTypingBubble } from "@/components/chat/DmTypingBubble";
import { ReplyQuote } from "@/components/chat/ReplyQuote";
import { replyPreviewText } from "@/lib/chat-reply";
import { SharedPostCards } from "@/components/chat/SharedPostCards";
import { sharedPostIds, withoutShareLinks } from "@/lib/share-links";
import { extractInviteCode } from "@/lib/groups";
import { GroupInviteMessageCard } from "@/components/chat/GroupInviteMessageCard";
import { GifContent } from "@/components/GifContent";
import { WallpaperSheet } from "@/components/chat/WallpaperSheet";
import { loadWallpaper, wallpaperStyle, type ChatWallpaper } from "@/lib/chat-wallpaper";
import { DmThreadRail } from "@/components/chat/DmThreadRail";
import { callTopic, findJoinedChannel, subscribeSafely } from "@/lib/realtime";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { MentionAutocomplete, replaceMention } from "@/components/MentionAutocomplete";
import { renderCaptionWithTags } from "@/lib/hashtags";
import { renderGifSegments } from "@/lib/gif-content";
import { MarkdownText } from "@/components/MarkdownText";
import { EmojiText } from "@/components/emoji/EmojiText";
import { useMentionLabels } from "@/lib/mention-tokens";
import { scrollChatToLatest } from "@/lib/chat-scroll";
import { DMsPage } from "./dms";
import { RIZZ_OFFICIAL_ID } from "@/lib/post-quality";
import { OfficialRizzBadge } from "@/components/OfficialRizzBadge";
import { BadgeCheck } from "lucide-react";
import { OFFICIAL_HQ, asOfficialUpdateCard } from "@/lib/official";
import { OfficialUpdateCard } from "@/components/official/OfficialUpdateCard";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SharedMediaSheet } from "@/components/dm/SharedMediaSheet";
import {
  DM_BUBBLE_STYLES,
  DM_THEMES,
  DM_VANISH_PRESETS,
  playMentionPing,
  useDmChatPrefs,
  useDmInboxPrefs,
  vanishLabel,
} from "@/lib/dm-inbox";

// Quick and extended reaction sets live in @/lib/reactions so DMs, realm chat
// and group chat stay in sync.
const MESSAGE_PAGE_SIZE = 30;
const MAX_MESSAGE_LENGTH = 10_000;

/** Mute lengths offered in the DM menu; `null` means until it is turned off. */
const MUTE_PRESETS: Array<{ label: string; minutes: number }> = [
  { label: "1 hour", minutes: 60 },
  { label: "8 hours", minutes: 480 },
  { label: "24 hours", minutes: 1_440 },
  { label: "1 week", minutes: 10_080 },
];
type CachedDirectMessage = Database["public"]["Tables"]["direct_messages"]["Row"] & {
  delivery_status?: "sending" | "failed";
  deleted_at?: string | null;
};

function ownChatImagePath(url: string | null, userId: string) {
  const marker = "/storage/v1/object/public/chat-media/";
  const markerIndex = url?.indexOf(marker) ?? -1;
  if (!url || markerIndex < 0) return null;
  try {
    const path = decodeURIComponent(url.slice(markerIndex + marker.length));
    return path.startsWith(`${userId}/`) ? path : null;
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/_app/dm/$userId")({
  // `?message=` deep-links a notification to one message in the thread.
  validateSearch: (search: Record<string, unknown>): { message?: string } => ({
    message: typeof search.message === "string" && search.message ? search.message : undefined,
  }),
  head: () => ({ meta: [{ title: "Direct messages · RIZZ" }, { name: "description", content: "Your RIZZ conversations and official alerts." }, { property: "og:title", content: "Direct messages · RIZZ" }, { property: "og:description", content: "Your RIZZ conversations and official alerts." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: DMPage,
});

/**
 * Escape closes search first, closes the conversation second — through the
 * same slide-out as the back arrow and the swipe. It must live inside
 * ChatSlideScreen: the close it plays comes from that provider's context.
 */
function DmEscapeClose({
  searchOpen,
  blocked,
  onCloseSearch,
}: {
  searchOpen: boolean;
  blocked: boolean;
  onCloseSearch: () => void;
}) {
  const close = useChatSlideClose();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (searchOpen) {
        onCloseSearch();
        return;
      }
      if (blocked) return;
      // A swipe-to-reply drag in flight owns the key: Escape cancels the
      // drag (SwipeableMessage aborts itself), it must not also exit.
      if (document.querySelector('[data-swipe-active="true"]')) return;
      // Never steal the key from a field the user is typing in.
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(input|textarea|select)$/i.test(target.tagName)))
        return;
      close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close, searchOpen, blocked, onCloseSearch]);
  return null;
}

function DMPage() {
  const { userId } = Route.useParams();
  const isOfficial = userId === RIZZ_OFFICIAL_ID;
  const search = Route.useSearch();
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [body, setBody] = useState("");
  // Where the caret sits in the composer, so the `@` mention popup knows which
  // username is being typed.
  const [caret, setCaret] = useState(0);
  const [draftReady, setDraftReady] = useState(false);
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [sendingCount, setSendingCount] = useState(0);
  const sendingMessage = sendingCount > 0;
  // The field is a contenteditable div (ComposerInput), so a custom emoji draws
  // as a picture inline instead of pasting its `<:name:id>` token as text.
  const composerRef = useRef<ComposerInputHandle>(null);
  // Inline emoji images: the same cached list the picker reads.
  const availableEmoji = useAvailableEmojis();
  const emojiUrlById = useMemo(() => {
    const map = new Map<string, string>();
    for (const emoji of availableEmoji.data?.private ?? []) map.set(emoji.id, emoji.url);
    for (const realm of availableEmoji.data?.realms ?? []) {
      for (const emoji of realm.emojis ?? []) map.set(emoji.id, emoji.url);
    }
    return map;
  }, [availableEmoji.data]);
  const endRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const wasNearBottomRef = useRef(true);
  const previousMessageIdsRef = useRef<string[]>([]);
  const isMobile = useIsMobile();
  const reduceMotion = useReducedMotion();
  const [openMsg, setOpenMsg] = useState<string | null>(null);
  // The desktop hover toolbar's smiley opens the menu straight into reactions;
  // every other entry point (long press, right click, keyboard) opens actions.
  const [openMsgView, setOpenMsgView] = useState<"actions" | "reactions">("actions");
  const [replyTo, setReplyTo] = useState<{
    id: string;
    body: string;
    mine: boolean;
    attachmentUrl?: string | null;
  } | null>(null);
  const [missingReplies, setMissingReplies] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<{
    id: string;
    previousBody: string;
    prefix: string;
    text: string;
    mine: boolean;
  } | null>(null);
  const preEditDraftRef = useRef("");

  // Replying opens the keyboard and keeps the composer above it: the list is
  // re-pinned to the newest message while the viewport settles, so the reply
  // bar never ends up behind the keyboard on a phone.
  useEffect(() => {
    if (!replyTo) return;
    composerRef.current?.focus();
    scrollChatToLatest(scrollRef.current);
  }, [replyTo]);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [online, setOnline] = useState(false);
  const [peerVisible, setPeerVisible] = useState(true);
  const [peerTyping, setPeerTyping] = useState(false);
  const [showJump, setShowJump] = useState(false);
  const presenceCh = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingTimer = useRef<number | null>(null);
  const lastTypingBroadcastAtRef = useRef(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [searchIndex, setSearchIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [callPrompt, setCallPrompt] = useState<null | "offline" | "choose">(null);
  const [pendingCallVideo, setPendingCallVideo] = useState(false);
  const [narrowHeader, setNarrowHeader] = useState(false);
  const avatarPressTimer = useRef<number | null>(null);
  const avatarPressStart = useRef<{ x: number; y: number } | null>(null);
  const avatarLongPressed = useRef(false);
  const [recording, setRecording] = useState(false);
  const recStart = useRef(0);
  const stopRec = useRef<null | (() => Promise<{ blob: Blob; durationMs: number }>)>(null);
  const [recMs, setRecMs] = useState(0);
  const [sendingVoice, setSendingVoice] = useState(false);
  // The chat's own wallpaper: a preset or an uploaded background URL.
  const [wallpaper, setWallpaper] = useState<ChatWallpaper>(null);
  const [wallpaperOpen, setWallpaperOpen] = useState(false);
  const [muteOpen, setMuteOpen] = useState(false);
  const [muteBusy, setMuteBusy] = useState(false);
  const [muteError, setMuteError] = useState<string | null>(null);
  const [mutedUntil, setMutedUntil] = useState<number | null>(null);
  const lastMuteMinutesRef = useRef<number | null>(null);
  const [confirmBlockOpen, setConfirmBlockOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{
    id: string;
    kind: "unsend" | "for-me";
  } | null>(null);
  const [safetyOpen, setSafetyOpen] = useState(false);
  // Per-chat identity and organisation. Local to this account and this chat so
  // no other surface can inherit a DM nickname or header colour.
  const { prefs, update: updatePrefs } = useDmChatPrefs(user?.id, userId);
  const inboxPrefs = useDmInboxPrefs(user?.id);
  const [chatLookOpen, setChatLookOpen] = useState(false);
  const [sharedMediaOpen, setSharedMediaOpen] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState("");
  const [searchMentionsOnly, setSearchMentionsOnly] = useState(false);
  const [unreadAnchor, setUnreadAnchor] = useState<{ id: string; count: number } | null>(null);
  // Forward opens the same "send to" picker posts, reels and realms use.
  const [forwardDraft, setForwardDraft] = useState<ShareDraft | null>(null);
  const [pendingFiles, setPendingFiles] = useState<ChatFileDraft[]>([]);
  const pendingMediaRef = useRef(new Map<string, ChatFileDraft>());
  const pendingReplyRef = useRef(new Map<string, string>());
  const imageObjectUrlsRef = useRef(new Set<string>());
  const draftKey = user?.id ? `rizz:dm-draft:${user.id}:${userId}` : null;
  const muteUntilKey = user?.id ? `rizz:dm-mute-until:${user.id}:${userId}` : null;

  useEffect(
    () => () => {
      imageObjectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );

  useEffect(() => {
    setDraftReady(false);
    let saved = "";
    try {
      saved = draftKey ? (window.localStorage.getItem(draftKey) ?? "") : "";
    } catch {
      // Keep the composer usable when browser storage is disabled.
    }
    // A draft of nothing but whitespace is what a stray newline leaves behind;
    // restoring it hid the placeholder without putting any text in the field.
    setBody(saved.trim() ? saved : "");
    setDraftReady(true);
  }, [draftKey]);

  useEffect(() => {
    setWallpaper(loadWallpaper("dm", userId));
  }, [userId]);

  // A timed mute survives a reload: the expiry lives beside the draft, and a
  // lapsed one removes the server row as soon as the chat opens.
  useEffect(() => {
    if (!muteUntilKey) {
      setMutedUntil(null);
      return;
    }
    try {
      const raw = window.localStorage.getItem(muteUntilKey);
      setMutedUntil(raw ? Number(raw) || null : null);
    } catch {
      setMutedUntil(null);
    }
  }, [muteUntilKey]);

  useEffect(() => {
    if (!mutedUntil) return;
    const remaining = mutedUntil - Date.now();
    if (remaining > 0) {
      const timer = window.setTimeout(() => setMutedUntil(Date.now()), remaining);
      return () => window.clearTimeout(timer);
    }
    setMutedUntil(null);
    try {
      if (muteUntilKey) window.localStorage.removeItem(muteUntilKey);
    } catch {
      // Storage may be disabled; the mute still ends for this tab.
    }
    if (!user?.id) return;
    void unmuteUser(user.id, userId)
      .then(() => qc.setQueryData(["mute-status", user.id, userId], false))
      .catch(() => undefined);
  }, [mutedUntil, muteUntilKey, qc, user?.id, userId]);

  // The single Call button is only for genuinely narrow phones; 340px is the
  // last width where Voice and Video can stay separate without squeezing the
  // name to a couple of characters.
  useEffect(() => {
    const query = window.matchMedia("(max-width: 339px)");
    const update = () => setNarrowHeader(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(
    () => () => {
      if (avatarPressTimer.current !== null) window.clearTimeout(avatarPressTimer.current);
    },
    [],
  );

  // Escape is handled by <DmEscapeClose> inside the slide screen below:
  // only a component under the provider can play the shared slide-out.

  useEffect(() => {
    if (!searchOpen) return;
    const frame = window.requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [searchOpen]);

  useEffect(() => {
    if (!draftReady || !draftKey) return;
    const timer = window.setTimeout(() => {
      try {
        if (body.trim()) window.localStorage.setItem(draftKey, body);
        else window.localStorage.removeItem(draftKey);
      } catch {
        // Draft storage is best-effort; typing and sending do not depend on it.
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [body, draftKey, draftReady]);

  // Live elapsed timer while recording
  useEffect(() => {
    if (!recording) return;
    const t = window.setInterval(() => setRecMs(Date.now() - recStart.current), 200);
    return () => window.clearInterval(t);
  }, [recording]);

  const openMessageMenu = (id: string, view: "actions" | "reactions" = "actions") => {
    setOpenMsgView(view);
    setOpenMsg(id);
  };

  const cancelEdit = () => {
    if (!editing) return;
    setEditing(null);
    setBody(preEditDraftRef.current);
    setCaret(preEditDraftRef.current.length);
    requestAnimationFrame(() => {
      const el = composerRef.current;
      el?.focus();
      el?.setSelection(preEditDraftRef.current.length);
    });
  };

  const beginEdit = (message: { id: string; body: string; prefix: string; text: string }) => {
    if (!user || !message.text.trim()) {
      toast.info("Only text messages can be edited");
      return;
    }
    preEditDraftRef.current = body;
    setReplyTo(null);
    setEditing({
      id: message.id,
      previousBody: message.body,
      prefix: message.prefix,
      text: message.text,
      mine: true,
    });
    setBody(message.text);
    setCaret(message.text.length);
    setOpenMsg(null);
    requestAnimationFrame(() => {
      const el = composerRef.current;
      el?.focus();
      el?.setSelection(message.text.length);
    });
  };

  // Reply is the other composer mode: they cannot both own the strip.
  useEffect(() => {
    if (!replyTo || !editing) return;
    setEditing(null);
    setBody(preEditDraftRef.current);
    setCaret(preEditDraftRef.current.length);
  }, [replyTo, editing]);

  // Starting a reply opens the keyboard, like every other chat surface.
  useEffect(() => {
    if (!replyTo) return;
    composerRef.current?.focus();
  }, [replyTo]);

  // A DM is its own conversation: switching peers must drop a pending quote,
  // an open search, and any request/call sheet left over from the last one.
  useEffect(() => {
    setReplyTo(null);
    setSearchOpen(false);
    setSearchQ("");
    setCallPrompt(null);
    setPendingCallVideo(false);
  }, [userId]);

  const jumpToMessage = (id: string) => {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlighted(id);
    window.setTimeout(() => setHighlighted((h) => (h === id ? null : h)), 2400);
  };

  // Deep link from the inbox: wait for the row to render, then jump to it and
  // keep the lime ring for long enough to find it mid-conversation.
  const deepLinkRef = useRef<string | null>(null);
  useEffect(() => {
    const target = search.message;
    if (!target || deepLinkRef.current === target) return;
    const timer = window.setInterval(() => {
      if (!document.getElementById(`msg-${target}`)) return;
      window.clearInterval(timer);
      deepLinkRef.current = target;
      jumpToMessage(target);
    }, 150);
    const stop = window.setTimeout(() => window.clearInterval(timer), 5000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(stop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.message]);

  const other = useQuery({
    queryKey: ["profile-id", userId],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
      return data;
    },
  });
  const blockStatus = useQuery({
    queryKey: ["block-status", user?.id, userId],
    queryFn: () => isBlocked(user!.id, userId),
    enabled: !!user,
  });

  const muteStatus = useQuery({
    queryKey: ["mute-status", user?.id, userId],
    enabled: !!user && user.id !== userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("mutes")
        .select("muted_id")
        .eq("muter_id", user!.id)
        .eq("muted_id", userId)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });

  const msgs = useQuery({
    queryKey: ["dm", user?.id, userId],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("direct_messages")
        .select("*")
        .or(
          `and(sender_id.eq.${user.id},recipient_id.eq.${userId}),and(sender_id.eq.${userId},recipient_id.eq.${user.id})`,
        )
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(0, MESSAGE_PAGE_SIZE);
      if (error) throw error;
      const rows = data ?? [];
      setHasOlderMessages(rows.length > MESSAGE_PAGE_SIZE);
      const visibleRows = rows.slice(0, MESSAGE_PAGE_SIZE);
      const { data: hiddenRows, error: hiddenError } = await (supabase.from as any)(
        "direct_message_hides",
      )
        .select("message_id")
        .eq("user_id", user.id)
        .in(
          "message_id",
          visibleRows.map((row) => row.id),
        );
      if (hiddenError) {
        const message = String(hiddenError.message ?? "").toLowerCase();
        if (!message.includes("does not exist") && !message.includes("schema cache"))
          throw hiddenError;
        return visibleRows.reverse();
      }
      const hidden = new Set(
        (hiddenRows ?? []).map((row: { message_id: string }) => row.message_id),
      );
      return visibleRows.filter((row) => !hidden.has(row.id)).reverse();
    },
    enabled: !!user,
  });

  // `<@userId>` tokens in any visible message resolve to a username once, so a
  // body written by a bot or another client reads as a mention instead of raw
  // angle brackets.
  const mentionLabels = useMentionLabels((msgs.data ?? []).map((row) => row.body));

  // Latest ping settings for the realtime handler, kept in a ref so a
  // profile or mute change never tears down and recreates the channel
  // (reusing a live topic throws inside the effect and freezes the chat).
  const livePingRef = useRef<{ mutedUntil: number | null; username: string | undefined }>({
    mutedUntil,
    username: profile?.username,
  });
  livePingRef.current = { mutedUntil, username: profile?.username };

  const syncingMissedRef = useRef(false);
  /** Continuity net: pull anything newer than the cache (socket death on
   *  mobile, a missed broadcast) and merge it in order. Runs on reconnect,
   *  on focus/visible, and every 20s while the chat is open, so new
   *  messages appear without anyone refreshing the page. */
  const syncMissedMessages = useCallback(async () => {
    if (!user || syncingMissedRef.current) return;
    const current = qc.getQueryData<CachedDirectMessage[]>(["dm", user.id, userId]) ?? [];
    const anchored = current.filter((m) => !m.id.startsWith("pending-"));
    if (!anchored.length) return; // the main fetch is still the source of truth
    syncingMissedRef.current = true;
    try {
      const lastTs = anchored.reduce(
        (max, m) => (m.created_at > max ? m.created_at : max),
        anchored[0].created_at,
      );
      const { data, error } = await supabase
        .from("direct_messages")
        .select("*")
        .or(
          `and(sender_id.eq.${user.id},recipient_id.eq.${userId}),and(sender_id.eq.${userId},recipient_id.eq.${user.id})`,
        )
        .gt("created_at", lastTs)
        .order("created_at", { ascending: true })
        .limit(100);
      if (error || !data?.length) return;
      const { data: hiddenRows } = await (supabase.from as any)("direct_message_hides")
        .select("message_id")
        .eq("user_id", user.id)
        .in(
          "message_id",
          data.map((row: { id: string }) => row.id),
        );
      const hidden = new Set(
        ((hiddenRows ?? []) as Array<{ message_id: string }>).map((row) => row.message_id),
      );
      const fresh = (data as CachedDirectMessage[]).filter((row) => !hidden.has(row.id));
      if (!fresh.length) return;
      qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (cache = []) => {
        const ids = new Set(cache.map((m) => m.id));
        return [...cache, ...fresh.filter((row) => !ids.has(row.id))].sort(
          (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
        );
      });
    } catch {
      /* the next sync (focus, reconnect, interval) retries */
    } finally {
      syncingMissedRef.current = false;
    }
  }, [user, userId, qc]);

  useEffect(() => {
    if (!user) return;
    const onInsert = ({ new: message }: { new: unknown }) => {
      const row = message as any;
      const participants = new Set([user.id, userId]);
      if (
        !participants.has(row.sender_id) ||
        !participants.has(row.recipient_id) ||
        row.sender_id === row.recipient_id
      )
        return;
      qc.setQueryData<any[]>(["dm", user.id, userId], (current) => {
        if (!current || current.some((item) => item.id === row.id)) return current;
        return [...current, row].sort((a, b) => a.created_at.localeCompare(b.created_at));
      });
      const { mutedUntil: liveMutedUntil, username } = livePingRef.current;
      if (row.sender_id !== user.id && row.recipient_id === user.id && !liveMutedUntil && username) {
        const body = String(row.body ?? "").toLowerCase();
        if (body.includes(`@${username.toLowerCase()}`)) playMentionPing();
      }
    };
    const onUpdate = ({ new: message }: { new: unknown }) => {
      const row = message as CachedDirectMessage;
      qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current) =>
        current?.map((item) => (item.id === row.id ? { ...item, ...row } : item)),
      );
    };
    const onDelete = ({ old: message }: { old: unknown }) => {
      const row = message as any;
      qc.setQueryData<any[]>(["dm", user.id, userId], (current) =>
        current?.filter((item) => item.id !== row.id),
      );
    };
    // Filtered bindings (one direction each) and a unique topic per mount:
    // reusing a joined topic makes `.on()` throw, which used to freeze the
    // chat until a hard refresh.
    const ch = supabase
      .channel(`dm-${user.id}-${userId}-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
          filter: `sender_id=eq.${userId}`,
        },
        onInsert,
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
          filter: `sender_id=eq.${user.id}`,
        },
        onInsert,
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "direct_messages",
          filter: `sender_id=eq.${user.id}`,
        },
        onUpdate,
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "direct_messages",
          filter: `recipient_id=eq.${user.id}`,
        },
        onUpdate,
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "direct_messages" },
        onDelete,
      );
    subscribeSafely(ch, (status) => {
      if (status === "SUBSCRIBED") void syncMissedMessages();
    });
    const onVisible = () => {
      if (document.visibilityState === "visible") void syncMissedMessages();
    };
    const onFocus = () => void syncMissedMessages();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void syncMissedMessages();
    }, 20_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
      void supabase.removeChannel(ch);
    };
  }, [user, userId, qc, syncMissedMessages]);

  const loadOlderMessages = async () => {
    if (!user || loadingOlderMessages || !hasOlderMessages) return;
    const oldest = msgs.data?.[0] as any;
    if (!oldest) return;
    setLoadingOlderMessages(true);
    try {
      const { data, error } = await supabase
        .from("direct_messages")
        .select("*")
        .or(
          `and(sender_id.eq.${user.id},recipient_id.eq.${userId},or(created_at.lt.${oldest.created_at},and(created_at.eq.${oldest.created_at},id.lt.${oldest.id}))),and(sender_id.eq.${userId},recipient_id.eq.${user.id},or(created_at.lt.${oldest.created_at},and(created_at.eq.${oldest.created_at},id.lt.${oldest.id})))`,
        )
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(MESSAGE_PAGE_SIZE + 1);
      if (error) throw error;
      const rows = data ?? [];
      setHasOlderMessages(rows.length > MESSAGE_PAGE_SIZE);
      const olderRows = rows.slice(0, MESSAGE_PAGE_SIZE);
      const { data: hiddenRows, error: hiddenError } = await (supabase.from as any)(
        "direct_message_hides",
      )
        .select("message_id")
        .eq("user_id", user.id)
        .in(
          "message_id",
          olderRows.map((row) => row.id),
        );
      if (hiddenError) {
        const message = String(hiddenError.message ?? "").toLowerCase();
        if (!message.includes("does not exist") && !message.includes("schema cache"))
          throw hiddenError;
      }
      const hiddenIds = new Set(
        (hiddenRows ?? []).map((row: { message_id: string }) => row.message_id),
      );
      const older = olderRows.filter((row) => !hiddenIds.has(row.id)).reverse();
      if (older.length) {
        const previousHeight = scrollRef.current?.scrollHeight ?? 0;
        qc.setQueryData<any[]>(["dm", user.id, userId], (current = []) => {
          const knownIds = new Set(current.map((item) => item.id));
          return [...older.filter((item) => !knownIds.has(item.id)), ...current];
        });
        requestAnimationFrame(() => {
          const list = scrollRef.current;
          if (list) list.scrollTop += list.scrollHeight - previousHeight;
        });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't load earlier messages");
    } finally {
      setLoadingOlderMessages(false);
    }
  };

  // Presence + typing channel (deterministic key: sorted pair)
  useEffect(() => {
    if (!user) return;
    const key = [user.id, userId].sort().join(":");
    const ch = supabase.channel(`dm-presence-${key}`, { config: { presence: { key: user.id } } });
    presenceCh.current = ch;
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState() as Record<string, Array<{ visible?: boolean }>>;
      const peer = state[userId] ?? [];
      setOnline(peer.length > 0);
      // A tab that is open but in the background is "around", not "online".
      setPeerVisible(peer.length === 0 || peer.some((meta) => meta.visible !== false));
    });
    ch.on("broadcast", { event: "typing" }, ({ payload }: any) => {
      if (payload?.user_id !== userId) return;
      setPeerTyping(true);
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      typingTimer.current = window.setTimeout(() => setPeerTyping(false), 2500);
    });
    const track = () => {
      void ch.track({ at: Date.now(), visible: document.visibilityState === "visible" });
    };
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") track();
    });
    document.addEventListener("visibilitychange", track);
    return () => {
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
      document.removeEventListener("visibilitychange", track);
      supabase.removeChannel(ch);
      presenceCh.current = null;
    };
  }, [user, userId]);

  // One typing broadcast every three seconds, not one per keystroke: the peer's
  // indicator only needs a keep-alive, and each send is a websocket frame.
  const broadcastTyping = () => {
    const now = Date.now();
    if (now - lastTypingBroadcastAtRef.current < 3000) return;
    lastTypingBroadcastAtRef.current = now;
    presenceCh.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { user_id: user?.id },
    });
  };

  useEffect(() => {
    const currentIds = (msgs.data ?? []).map((message: any) => message.id);
    const previousIds = previousMessageIdsRef.current;
    const initialLoad = previousIds.length === 0 && currentIds.length > 0;
    const appended =
      previousIds.length > 0 && previousIds.every((id, index) => currentIds[index] === id);
    if (initialLoad || (appended && wasNearBottomRef.current)) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    previousMessageIdsRef.current = currentIds;
  }, [msgs.data]);

  // Keyboard resize: if the reader was at the newest message, keep it there
  // while the viewport settles. If they scrolled up to read history, leave
  // their place alone — the list must not jump under their thumb.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const onResize = () => {
      if (wasNearBottomRef.current) scrollChatToLatest(scrollRef.current);
    };
    viewport.addEventListener("resize", onResize);
    return () => viewport.removeEventListener("resize", onResize);
  }, []);

  // Show jump button when not at the bottom
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const near = el.scrollTop + el.clientHeight >= el.scrollHeight - 200;
      wasNearBottomRef.current = near;
      setShowJump(!near);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // Freeze the first unread before the read receipt clears the flags. The
  // divider then stays put while you read, and the chip can jump back to it.
  useEffect(() => {
    if (unreadAnchor || !user || !msgs.data || userId === user.id) return;
    let count = 0;
    let first: string | null = null;
    for (const message of msgs.data as any[]) {
      if (message.recipient_id !== user.id || message.read) continue;
      count += 1;
      first ??= String(message.id);
    }
    if (first) setUnreadAnchor({ id: first, count });
  }, [msgs.data, user?.id, userId, unreadAnchor]);

  // Mark incoming messages as read when viewed
  useEffect(() => {
    if (!user || !msgs.data) return;
    const unread = msgs.data
      .filter((m: any) => m.recipient_id === user.id && !m.read)
      .map((m: any) => m.id);
    if (unread.length === 0) return;
    // Clear the unread state locally right away; the UPDATE broadcast and
    // the sender's read ticks follow from the write itself.
    qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current) =>
      current?.map((m) => ((unread as string[]).includes(m.id) ? { ...m, read: true } : m)),
    );
    supabase
      .from("direct_messages")
      .update({ read: true })
      .in("id", unread)
      .then(() => {});
  }, [user, msgs.data]);

  const deliverPendingMessage = async (
    pendingId: string,
    text: string,
    clearComposerText?: string,
    fallback?: { url: string | null; card: unknown },
  ) => {
    if (!user) return;
    setSendingCount((count) => count + 1);
    qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current = []) =>
      current.map((message) =>
        message.id === pendingId ? { ...message, delivery_status: "sending" } : message,
      ),
    );
    try {
      const draft = pendingMediaRef.current.get(pendingId);
      const { data, error } = await supabase
        .from("direct_messages")
        .insert({
          sender_id: user.id,
          recipient_id: userId,
          body: text,
          attachment_url: draft?.url ?? fallback?.url ?? null,
          card: (draft?.card ?? fallback?.card ?? null) as unknown as CachedDirectMessage["card"],
          reply_to: pendingReplyRef.current.get(pendingId) ?? null,
        })
        .select("*")
        .single();
      if (error) throw error;
      qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current = []) => {
        const withoutPending = current.filter((message) => message.id !== pendingId);
        if (withoutPending.some((message) => message.id === data.id)) return withoutPending;
        return [...withoutPending, data].sort((a, b) => a.created_at.localeCompare(b.created_at));
      });
      setReplyTo(null);
      pendingMediaRef.current.delete(pendingId);
      pendingReplyRef.current.delete(pendingId);
      if (draft) releaseChatFileDraft(draft);
      if (clearComposerText !== undefined) {
        setBody((current) => (current === clearComposerText ? "" : current));
      }
    } catch (error) {
      // The optimistic row stays and can be retried; its uploaded file is
      // already referenced by that row, so there is nothing to clean up.
      if (clearComposerText) {
        setBody((current) => (current ? current : clearComposerText));
      }
      qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current = []) =>
        current.map((message) =>
          message.id === pendingId ? { ...message, delivery_status: "failed" } : message,
        ),
      );
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn't send your message. Check your connection and try again.",
      );
    } finally {
      setSendingCount((count) => Math.max(0, count - 1));
    }
  };

  const send = () => {
    if (!user || isOfficial) return;

    if (editing) {
      const nextText = body.trim();
      if (!nextText) {
        toast.error("Message can't be empty");
        return;
      }
      const nextBody = editing.prefix ? `${editing.prefix}${nextText}` : nextText;
      if (nextBody.length > MAX_MESSAGE_LENGTH) {
        toast.error(`Messages can be up to ${MAX_MESSAGE_LENGTH.toLocaleString()} characters`);
        return;
      }
      const editingNow = editing;
      qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current = []) =>
        current.map((message) =>
          message.id === editingNow.id ? { ...message, body: nextBody } : message,
        ),
      );
      setEditing(null);
      setBody("");
      setCaret(0);
      requestAnimationFrame(() => composerRef.current?.focus());
      void supabase
        .from("direct_messages")
        .update({ body: nextBody })
        .eq("id", editingNow.id)
        .eq("sender_id", user.id)
        .then(({ error }) => {
          if (!error) return;
          qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current = []) =>
            current.map((message) =>
              message.id === editingNow.id
                ? { ...message, body: editingNow.previousBody }
                : message,
            ),
          );
          setEditing(editingNow);
          setBody(nextText);
          setCaret(nextText.length);
          toast.error(error.message || "Couldn't update that message");
        });
      return;
    }

    if (!body.trim() && !pendingFiles.length) return;
    if (pendingFiles.some((file) => file.status === "uploading")) {
      toast.info("One moment — the upload is still finishing");
      return;
    }
    const attachments = pendingFiles.filter((file) => file.status === "ready" && file.url);
    if (pendingFiles.length && !attachments.length) {
      toast.error("Remove the failed file and try again.");
      return;
    }
    const composerText = body;
    const reply = replyTo;
    // The quote is a reply_to pointer, not text pasted into the body.
    const text = body.trim();
    if (text.length > MAX_MESSAGE_LENGTH) {
      toast.error(`Messages can be up to ${MAX_MESSAGE_LENGTH.toLocaleString()} characters`);
      return;
    }
    hapticSend();
    const groups: Array<{ draft: ChatFileDraft | null; body: string; replyId: string | null }> =
      attachments.length
        ? attachments.map((draft, index) => ({
            draft,
            body: index === 0 ? text : "",
            replyId: index === 0 ? (reply?.id ?? null) : null,
          }))
        : [{ draft: null, body: text, replyId: reply?.id ?? null }];
    // Empty the field on this frame, not after the rows and the cache write are
    // built: the tap has to feel like it landed. Every local above is already
    // captured, and files were uploaded when they were picked.
    setBody("");
    setCaret(0);
    setReplyTo(null);
    setPendingFiles([]);
    const optimistic: CachedDirectMessage[] = groups.map(({ draft, body: rowBody, replyId }) => {
      const pendingId = `pending-${crypto.randomUUID()}`;
      if (replyId) pendingReplyRef.current.set(pendingId, replyId);
      if (draft) pendingMediaRef.current.set(pendingId, draft);
      return {
        id: pendingId,
        sender_id: user.id,
        recipient_id: userId,
        body: rowBody,
        created_at: new Date().toISOString(),
        read: false,
        audio_url: null,
        duration_ms: null,
        reply_to: replyId,
        story_id: null,
        deleted_at: null,
        delivery_status: "sending",
        attachment_url: draft?.url ?? null,
        card: (draft?.card ?? null) as CachedDirectMessage["card"],
      };
    });
    qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current = []) => [
      ...current,
      ...optimistic,
    ]);

    optimistic.forEach((row, index) => {
      void deliverPendingMessage(
        row.id,
        row.body,
        index === 0 ? composerText : undefined,
      );
    });
  };

  const beginVoiceNote = async () => {
    if (!user || recording) return;
    try {
      stopRec.current = await startRecording();
      recStart.current = Date.now();
      setRecMs(0);
      setRecording(true);
      if (navigator.vibrate) navigator.vibrate(10);
    } catch {
      toast.error("Microphone access denied");
    }
  };

  const finishVoiceNote = async (cancel: boolean) => {
    const stop = stopRec.current;
    stopRec.current = null;
    setRecording(false);
    if (!stop || cancel) {
      setRecMs(0);
      return;
    }
    setSendingVoice(true);
    try {
      const clip = await stop();
      if (clip.durationMs < 600) {
        toast.info("Too short — hold a bit longer");
        return;
      }
      const path = await uploadVoiceNote(user!.id, clip);
      const { error } = await supabase.from("direct_messages").insert({
        sender_id: user!.id,
        recipient_id: userId,
        body: "🎤 Voice note",
        audio_url: path,
        duration_ms: clip.durationMs,
      });
      if (error) throw new Error(error.message);
      qc.invalidateQueries({ queryKey: ["dm", user!.id, userId] });
    } catch (e: any) {
      toast.error(e?.message ?? "Couldn't send that voice note");
    } finally {
      setSendingVoice(false);
      setRecMs(0);
    }
  };

  const uploadDraft = async (draft: ChatFileDraft) => {
    if (!user) return;
    try {
      const result = await uploadChatFileDraft(draft, user.id, (progress) =>
        setPendingFiles((current) =>
          current.map((file) => (file.id === draft.id ? { ...file, progress } : file)),
        ),
      );
      setPendingFiles((current) =>
        current.map((file) =>
          file.id === draft.id ? { ...file, ...result, progress: 100, status: "ready" } : file,
        ),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Couldn't upload that file.";
      setPendingFiles((current) =>
        current.map((file) =>
          file.id === draft.id ? { ...file, status: "error", error: message } : file,
        ),
      );
      toast.error(message);
    }
  };

  const addFiles = (files: File[]) => {
    if (!files.length) return;
    const uploadLimit = chatUploadLimitBytes(profile);
    const accepted: ChatFileDraft[] = [];
    for (const file of files) {
      if (file.size > uploadLimit) {
        toast.error(
          file.type.startsWith("video/")
            ? `Video ${file.name || "that clip"} is larger than ${formatUploadLimit(uploadLimit)}. Try a shorter clip.`
            : `${file.name || "That file"} is larger than ${formatUploadLimit(uploadLimit)}.`,
        );
        continue;
      }
      const draft = makeChatFileDraft(file);
      if (draft.preview) imageObjectUrlsRef.current.add(draft.preview);
      if (draft.kind === "video") {
        // A frame of the local clip stands in as the chip's poster while the
        // bytes upload; it never leaves the device.
        void prepareChatVideoPoster(file).then((poster) => {
          if (!poster) return;
          imageObjectUrlsRef.current.add(poster);
          setPendingFiles((current) =>
            current.map((item) => (item.id === draft.id ? { ...item, preview: poster } : item)),
          );
        });
      }
      accepted.push(draft);
    }
    if (!accepted.length) return;
    const room = Math.max(0, 10 - pendingFiles.length);
    if (!room) {
      toast.error("You can attach up to 10 files at once.");
      accepted.forEach(releaseChatFileDraft);
      return;
    }
    const batch = accepted.slice(0, room);
    if (batch.length < accepted.length) {
      toast.error("You can attach up to 10 files at once.");
      accepted.slice(room).forEach(releaseChatFileDraft);
    }
    setPendingFiles((current) => [...current, ...batch].slice(0, 10));
    batch.forEach((draft) => void uploadDraft(draft));
  };

  const removePendingFile = (index: number) => {
    setPendingFiles((current) => {
      const target = current[index];
      if (target) {
        releaseChatFileDraft(target);
        imageObjectUrlsRef.current.delete(target.preview ?? "");
        if (target.path) {
          void supabase.storage.from("chat-media").remove([target.path]).catch(() => {});
        }
      }
      return current.filter((_, i) => i !== index);
    });
  };

  const scheduleSend = () => {
    if (!body.trim()) return toast.info("Type a message first");
    const text = body;
    setBody("");
    toast.success("Scheduled in 10s");
    setTimeout(() => {
      if (!user) return;
      supabase
        .from("direct_messages")
        .insert({ sender_id: user.id, recipient_id: userId, body: text })
        .then(({ error }) => {
          if (error) toast.error(`Scheduled message failed: ${error.message}`);
        });
    }, 10000);
  };

  const markUnread = async () => {
    if (!user || !msgs.data) return;
    try {
      const latest = [...msgs.data].reverse().find((m: any) => m.recipient_id === user.id);
      if (!latest) return toast.info("Nothing to mark");
      await supabase
        .from("direct_messages")
        .update({ read: false })
        .eq("id", (latest as any).id);
      qc.invalidateQueries({ queryKey: ["unread-notifs"] });
      toast.success("Marked unread");
    } catch (e: any) {
      toast.error(e.message || "Couldn't mark unread");
    }
  };

  const exportMessages = async () => {
    if (!msgs.data || !msgs.data.length) {
      toast.info("No messages to export");
      return;
    }
    try {
      const lines = (msgs.data as any[]).map((m) => {
        const time = new Date(m.created_at).toLocaleString();
        const sender = m.sender_id === user?.id ? "You" : other.data?.username || "Them";
        return `[${time}] ${sender}: ${m.body || "(media)"}`;
      });
      const text = lines.join("\n");
      const blob = new Blob([text], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dm-${other.data?.username || userId}-${Date.now()}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${msgs.data.length} messages`);
    } catch (e: any) {
      toast.error(e.message || "Export failed");
    }
  };

  const handleBlock = async () => {
    if (!user) return;
    const currentlyBlocked = !!blockStatus.data;
    try {
      if (currentlyBlocked) {
        await unblockUser(user.id, userId);
        toast.success("User unblocked");
      } else {
        await blockUser(user.id, userId);
        toast.success("User blocked");
      }
      qc.setQueryData(["block-status", user.id, userId], !currentlyBlocked);
      void qc.invalidateQueries({ queryKey: ["blocked-users", user.id] });
    } catch (e: any) {
      toast.error(e.message || "Action failed");
      // Keep the dialog open so the same button is an honest retry.
      throw e;
    }
  };

  const handleMute = async (minutes: number | null) => {
    if (!user || muteBusy) return;
    lastMuteMinutesRef.current = minutes;
    setMuteBusy(true);
    setMuteError(null);
    try {
      await muteUser(user.id, userId);
      const until = minutes ? Date.now() + minutes * 60_000 : null;
      setMutedUntil(until);
      try {
        if (muteUntilKey) {
          if (until) window.localStorage.setItem(muteUntilKey, String(until));
          else window.localStorage.removeItem(muteUntilKey);
        }
      } catch {
        // Storage is best-effort; the mute row still exists.
      }
      qc.setQueryData(["mute-status", user.id, userId], true);
      toast.success(
        minutes
          ? `Muted for ${MUTE_PRESETS.find((m) => m.minutes === minutes)?.label ?? "a while"}`
          : "Conversation muted",
      );
      setMuteOpen(false);
    } catch (e: any) {
      const message = e?.message || "Couldn't mute this conversation";
      setMuteError(message);
      toast.error(message);
    } finally {
      setMuteBusy(false);
    }
  };

  const handleUnmute = async () => {
    if (!user || muteBusy) return;
    setMuteBusy(true);
    setMuteError(null);
    try {
      await unmuteUser(user.id, userId);
      setMutedUntil(null);
      try {
        if (muteUntilKey) window.localStorage.removeItem(muteUntilKey);
      } catch {
        // Ignore storage failures; the server row is gone.
      }
      qc.setQueryData(["mute-status", user.id, userId], false);
      toast.success("Conversation unmuted");
      setMuteOpen(false);
    } catch (e: any) {
      const message = e?.message || "Couldn't unmute this conversation";
      setMuteError(message);
      toast.error(message);
    } finally {
      setMuteBusy(false);
    }
  };

  const shareProfile = async () => {
    const url = `${location.origin}/u/${other.data?.username || userId}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${other.data?.display_name || other.data?.username}'s profile`,
          url,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Profile link copied");
    } catch {
      toast.error("Couldn't copy link");
    }
  };

  // Reactions for every loaded message: one request, one realtime channel.
  const reactions = useChatReactions(
    "dm",
    (msgs.data ?? []).map((message: { id: string }) => message.id),
    {
      // Reactions someone else adds to my messages get a small pop, not a burst.
      myMessageIds: (msgs.data ?? [])
        .filter((message: { sender_id: string }) => message.sender_id === user?.id)
        .map((message: { id: string }) => message.id),
    },
  );
  const removedPreviews = useHiddenLinkPreviews(
    "dm",
    (msgs.data ?? []).map((message: { id: string }) => message.id),
  );
  const peerPresence = usePresence(other.data?.id);
  const presenceNow = usePresenceClock();
  const peerCustom = publicCustomStatus(peerPresence, false);
  const media = useMediaViewer();

  const peerName = other.data?.display_name || other.data?.username || "They";

  const isSelfChat = userId === user?.id;
  const isDeleted = other.isFetched && !other.data;
  const peerBlocked = !!blockStatus.data;
  const peerUserStatus = useUserStatus(userId);
  const headerName = isSelfChat ? "Notes to self (You)" : isDeleted ? "Deleted user" : peerName;
  // "joined Mar 2025" under the handle, like the profile it links to.
  const joinedLabel = useMemo(() => {
    const created = (other.data as { created_at?: string | null } | null)?.created_at;
    if (!created) return null;
    const date = new Date(created);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleDateString([], { month: "short", year: "numeric" });
  }, [other.data]);
  const chatTitle = prefs.nickname.trim() || headerName;
  const vanishText = vanishLabel(prefs.vanishSeconds);

  // One state for the dot AND the subline. The DM presence channel and the
  // heartbeat are both live-presence signals; the saved status only decides
  // which live state it is. No live signal means offline, whatever the saved
  // status says, and invisibility always reads as offline.
  const invisible = peerPresence?.status === "invisible";
  // The heartbeat (last_seen_at) decides whether the saved label is true yet.
  const peerStatus = livePresenceOf(peerPresence, false, presenceNow);
  const livePresence = !invisible && (peerStatus !== "offline" || online);
  const doorState: "online" | "around" | "dnd" | "offline" =
    isSelfChat || isDeleted || peerBlocked || !livePresence
      ? "offline"
      : peerStatus === "dnd"
        ? "dnd"
        : peerStatus === "idle" || (online && !peerVisible)
          ? "around"
          : "online";
  const canShowLastSeen =
    !isSelfChat && !isDeleted && !peerBlocked && !invisible && !!peerPresence?.last_seen_at;
  const lastSeenLabel = canShowLastSeen
    ? `Last seen ${relativeLastSeen(peerPresence!.last_seen_at)}`
    : null;
  const lastSeenFull = canShowLastSeen
    ? new Date(peerPresence!.last_seen_at!).toLocaleString()
    : null;
  // Search keeps the whole thread on screen and marks the matches: filtering
  // to only hits loses the context that makes a search useful, and left the
  // bar with no count or way to step through what it found. "Mentions" narrows
  // the same matches to lines that ping you.
  const mentionToken = profile?.username ? `@${profile.username.toLowerCase()}` : "";
  const searchMatches = useMemo(() => {
    const term = searchQ.trim().toLowerCase();
    if (!term && !searchMentionsOnly) return [] as string[];
    return (msgs.data ?? [])
      .filter((m: any) => {
        const body = String(m.body ?? "").toLowerCase();
        if (term && !body.includes(term)) return false;
        if (searchMentionsOnly && (!mentionToken || !body.includes(mentionToken))) return false;
        return true;
      })
      .map((m: any) => String(m.id));
  }, [msgs.data, searchQ, searchMentionsOnly, mentionToken]);
  const activeSearchIndex = searchMatches.length
    ? Math.min(searchIndex, searchMatches.length - 1)
    : 0;

  useEffect(() => {
    setSearchIndex(0);
  }, [searchQ, searchMentionsOnly]);

  const jumpToMatch = (direction: 1 | -1) => {
    if (!searchMatches.length) return;
    const next = (activeSearchIndex + direction + searchMatches.length) % searchMatches.length;
    setSearchIndex(next);
    jumpToMessage(searchMatches[next]);
  };

  const filteredMsgs = msgs.data ?? [];

  // Only the newest outgoing message wears a receipt, so it has to be found
  // before the transcript maps. Deleted and unsent rows never count.
  const newestMineId = useMemo(() => {
    for (let i = filteredMsgs.length - 1; i >= 0; i -= 1) {
      const row = filteredMsgs[i] as CachedDirectMessage;
      if (row.sender_id === user?.id && !row.deleted_at) return String(row.id);
    }
    return null;
  }, [filteredMsgs, user?.id]);

  // The pictures already in this conversation, newest first. The attach sheet
  // opens on them, so sending a photo you have both already seen is one tap.
  const recentPhotos = useMemo(() => {
    const seen = new Set<string>();
    const out: { id: string; url: string }[] = [];
    for (let i = filteredMsgs.length - 1; i >= 0 && out.length < 12; i -= 1) {
      const message = filteredMsgs[i] as {
        id?: string;
        attachment_url?: string | null;
        card?: unknown;
      };
      const url = message.attachment_url;
      if (!url || seen.has(url) || String(message.id ?? "").startsWith("pending-")) continue;
      if (asChatFileCard(message.card)) continue;
      seen.add(url);
      out.push({ id: String(message.id ?? url), url });
    }
    return out;
  }, [filteredMsgs]);

  /** Re-attach a photo from the library: it becomes the same pending image the
   *  picker would have handed to the composer. */
  const pickRecentPhoto = async (url: string) => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("missing");
      const blob = await response.blob();
      if (!blob.type.startsWith("image/")) throw new Error("not an image");
      const extension = (blob.type.split("/")[1] ?? "jpg").split("+")[0];
      addFiles([new File([blob], `photo.${extension}`, { type: blob.type })]);
    } catch {
      toast.error("Couldn't open that photo.");
    }
  };

  /** A quoted original may be outside the loaded window; load it, then jump. */
  const jumpToReply = async (messageId: string) => {
    if (!(msgs.data ?? []).some((m: any) => m.id === messageId)) {
      try {
        const { data, error } = await supabase
          .from("direct_messages")
          .select("*")
          .eq("id", messageId)
          .maybeSingle();
        if (error) throw error;
        if (!data) {
          setMissingReplies((current) => new Set(current).add(messageId));
          return;
        }
        if (!user) return;
        qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current = []) =>
          [...current, data as CachedDirectMessage].sort((a, b) =>
            String(a.created_at).localeCompare(String(b.created_at)),
          ),
        );
      } catch {
        setMissingReplies((current) => new Set(current).add(messageId));
        return;
      }
    }
    window.setTimeout(() => jumpToMessage(messageId), 60);
  };

  const startCall = (video: boolean) => {
    if (!user) return;
    // Ring the callee via their personal broadcast channel so they get a
    // system-style incoming-call sheet even if they're not viewing the DM.
    try {
      const ring = supabase.channel(`call:incoming:${userId}`, {
        config: { broadcast: { self: false, ack: false } },
      });
      ring.subscribe((st) => {
        if (st !== "SUBSCRIBED") return;
        ring
          .send({
            type: "broadcast",
            event: "ring",
            payload: {
              fromId: user.id,
              fromUsername: (user as any)?.user_metadata?.username,
              fromDisplayName: (user as any)?.user_metadata?.display_name,
              fromAvatar: (user as any)?.user_metadata?.avatar_url,
              video,
            },
          })
          .finally(() => {
            // let the message flush before closing
            setTimeout(() => supabase.removeChannel(ring), 800);
          });
      });
    } catch {
      /* non-fatal */
    }
    nav({ to: "/call/$userId", params: { userId }, search: { video } });
  };

  const placeCall = (video: boolean) => {
    if (peerBlocked) return;
    if (doorState === "offline") {
      setPendingCallVideo(video);
      setCallPrompt("offline");
      return;
    }
    startCall(video);
  };

  const requestCall = (video: boolean) => {
    if (peerBlocked) return;
    if (narrowHeader) {
      setCallPrompt("choose");
      return;
    }
    placeCall(video);
  };

  const beginAvatarPress = (event: ReactPointerEvent<HTMLAnchorElement>) => {
    const photo = other.data?.avatar_url;
    if (!photo) return;
    avatarLongPressed.current = false;
    avatarPressStart.current = { x: event.clientX, y: event.clientY };
    avatarPressTimer.current = window.setTimeout(() => {
      avatarLongPressed.current = true;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(20);
        } catch {
          /* vibration is a nicety, not a requirement */
        }
      }
      media.openMedia(photo);
    }, 450);
  };

  const moveAvatarPress = (event: ReactPointerEvent<HTMLAnchorElement>) => {
    if (!avatarPressStart.current || avatarPressTimer.current === null) return;
    const moved = Math.hypot(
      event.clientX - avatarPressStart.current.x,
      event.clientY - avatarPressStart.current.y,
    );
    if (moved <= 10) return;
    window.clearTimeout(avatarPressTimer.current);
    avatarPressTimer.current = null;
  };

  const endAvatarPress = () => {
    if (avatarPressTimer.current !== null) window.clearTimeout(avatarPressTimer.current);
    avatarPressTimer.current = null;
    avatarPressStart.current = null;
  };

  const deleteMsg = async (id: string) => {
    if (!user) return;
    try {
      const message = msgs.data?.find((row: any) => row.id === id);
      const imagePath = ownChatImagePath(message?.attachment_url ?? null, user.id);
      const { error } = await (supabase.rpc as any)("unsend_direct_message", { _message_id: id });
      if (error) {
        const message = String(error.message ?? "").toLowerCase();
        if (
          message.includes("does not exist") ||
          message.includes("schema cache") ||
          message.includes("function")
        ) {
          throw new Error("Unsend needs the Lovable backend setup in BACKEND_REQUIREMENTS.md.");
        }
        throw error;
      }
      qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current = []) =>
        current.map((message) =>
          message.id === id
            ? {
                ...message,
                body: "This message was unsent",
                attachment_url: null,
                audio_url: null,
                deleted_at: new Date().toISOString(),
              }
            : message,
        ),
      );
      if (imagePath) {
        try {
          const { error: cleanupError } = await supabase.storage
            .from("chat-media")
            .remove([imagePath]);
          if (cleanupError) console.warn("Unsent image cleanup failed", cleanupError.message);
        } catch {
          console.warn("Unsent image cleanup failed");
        }
      }
      toast.success("Message unsent for everyone");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete that message");
    }
  };

  const deleteMsgForMe = async (id: string) => {
    if (!user) return;
    try {
      const { error } = await (supabase.rpc as any)("hide_direct_message_for_me", {
        _message_id: id,
      });
      if (error) {
        const message = String(error.message ?? "").toLowerCase();
        if (
          message.includes("does not exist") ||
          message.includes("schema cache") ||
          message.includes("function")
        ) {
          throw new Error(
            "Delete for me needs the Lovable backend setup in BACKEND_REQUIREMENTS.md.",
          );
        }
        throw error;
      }
      qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current = []) =>
        current.filter((message) => message.id !== id),
      );
      toast.success("Message deleted for you");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete that message");
    }
  };

  // Every reaction write goes through toggle_dm_reaction (see the reactions
  // migration) with an optimistic chip and a friendly failure toast.
  const react = async (messageId: string, emoji: string) => {
    await reactions.toggle(messageId, emoji);
  };

  const doubleTapHeart = async (messageId: string, at?: { x: number; y: number }) => {
    // A big heart pops at the tap position.
    burstOverMessage(messageId, DOUBLE_TAP_REACTION, at);
    reactionHaptic();
    await reactions.toggle(messageId, DOUBLE_TAP_REACTION);
  };

  /**
   * The empty-state icebreakers send on one tap. They go through the same
   * optimistic row and delivery path as the composer, so a failed send shows
   * Retry exactly like a typed message.
   */
  const sendIcebreaker = (text: string) => {
    if (!user || isOfficial || !text.trim()) return;
    hapticSend();
    const pendingId = `pending-${crypto.randomUUID()}`;
    const optimistic: CachedDirectMessage = {
      id: pendingId,
      sender_id: user.id,
      recipient_id: userId,
      body: text.trim(),
      created_at: new Date().toISOString(),
      read: false,
      audio_url: null,
      duration_ms: null,
      reply_to: null,
      story_id: null,
      deleted_at: null,
      delivery_status: "sending",
      attachment_url: null,
      card: null,
    };
    qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current = []) => [
      ...current,
      optimistic,
    ]);
    void deliverPendingMessage(pendingId, text.trim());
  };

  const icebreakers = (() => {
    const name = (other.data?.display_name || other.data?.username || "you").split(" ")[0];
    const interest = other.data?.interests?.[0];
    return [
      `Hey ${name} — what are you into lately?`,
      interest ? `Okay, ${interest}. Tell me your best take.` : "What's your current obsession?",
      "What's the vibe today?",
    ];
  })();
  const firstLine = other.data?.bio?.split("\n")[0]?.trim() || other.data?.status_text?.trim() || null;
  const vibe = (other.data?.interests ?? []).slice(0, 3);

  // Live "Call in progress · Join" state for this conversation.
  const peerInCall = usePeerInCall(userId);

  return (
    // Two-pane on desktop: the conversation list sits beside the open chat, the
    // phone layout keeps the single column and uses /dms for the list.
    <ChatSlideScreen
      onExit={() => nav({ to: "/dms" })}
      label="Direct message"
      underlayLabel="Messages"
      underlay={
        // The real Messages list stays mounted under the chat, so a back-swipe
        // pulls the chat away to show the inbox itself — never a black void.
        // Desktop keeps its two-pane rail instead.
        isMobile ? (
          <div className="h-full overflow-y-auto overscroll-contain">
            <div className="shell-main--header mx-auto w-full max-w-7xl px-3 py-3">
              <DMsPage />
            </div>
          </div>
        ) : undefined
      }
    >
      <DmEscapeClose
        searchOpen={searchOpen}
        blocked={Boolean(openMsg || replyTo || wallpaperOpen)}
        onCloseSearch={() => {
          setSearchOpen(false);
          setSearchQ("");
        }}
      />
    <div className="flex h-full min-h-0 w-full overflow-hidden">
      <DmThreadRail activeId={userId} />
      {/* The column is exactly as tall as the app shell's space above the
          keyboard. Pinning it to a JS-measured visualViewport height (the
          earlier workaround) fought Android's own scroll-into-view and left a
          black void under the composer, so the shell's `h-dvh` plus the
          `interactive-widget=resizes-content` viewport do the job instead. */}
      <div
        className={`dm-chat dm-bubbles--${prefs.bubbleStyle} relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden`}
        style={wallpaperStyle(wallpaper)}
      >
        {/* The dimmer exists for the phone's bottom sheet. On a desktop the menu
          is a popover beside the message, exactly like Discord's — dimming the
          whole conversation for it made the hover toolbar feel like a modal. */}
        {openMsg && isMobile && (
          <div
            aria-hidden="true"
            onClick={() => setOpenMsg(null)}
            className="fixed inset-0 z-40 bg-overlay/60"
          />
        )}
        <header className="chat-header chat-header--dm">
          <div className="chat-header__row">
            <ChatSlideBackButton label="Back to messages" className="chat-header__action">
              <ArrowLeft aria-hidden="true" />
            </ChatSlideBackButton>

            <div className="chat-header__identity">
              <Link
                to="/u/$username"
                params={{ username: other.data?.username ?? "" }}
                aria-label={`View ${headerName}'s profile`}
                title={other.data?.avatar_url ? "Hold to view photo" : undefined}
                onPointerDown={beginAvatarPress}
                onPointerMove={moveAvatarPress}
                onPointerUp={endAvatarPress}
                onPointerCancel={endAvatarPress}
                onPointerLeave={endAvatarPress}
                onClick={(event) => {
                  if (!avatarLongPressed.current) return;
                  event.preventDefault();
                  event.stopPropagation();
                  avatarLongPressed.current = false;
                }}
                onContextMenu={(event) => event.preventDefault()}
                className="dm-header__avatar shrink-0 touch-manipulation rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="relative inline-flex h-9 w-9 shrink-0">
                  <Avatar
                    className={`h-9 w-9 border-0 shadow-none ${doorState !== "offline" && !isOfficial ? "ring-2 ring-primary/70" : "ring-0"}`}
                  >
                    <AvatarImage src={other.data?.avatar_url ?? undefined} />
                    <AvatarFallback className="bg-surface-2 text-foreground font-semibold text-xs">
                      {(other.data?.username ?? "?").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  {isOfficial ? (
                    <span className="official-avatar-check" aria-hidden="true">
                      <BadgeCheck />
                    </span>
                  ) : doorState !== "offline" ? (
                    <span
                      aria-hidden="true"
                      className={`dm-presence-dot dm-presence-dot--${doorState}`}
                    />
                  ) : null}
                </span>
              </Link>

              <div className="chat-header__text min-w-0 flex-1">
                <Link
                  to="/u/$username"
                  params={{ username: other.data?.username ?? "" }}
                  className="block min-w-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <p className="dm-header__name flex min-w-0 items-center gap-2 font-semibold">
                    <span className="truncate" title={chatTitle}>
                      {isOfficial ? OFFICIAL_HQ.name : chatTitle}
                    </span>
                    {isOfficial && <OfficialRizzBadge />}
                    {vanishText && !isOfficial ? (
                      <span
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-foreground/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-muted-foreground"
                        title={`Vanishing messages · ${vanishText}`}
                        aria-label={`Vanishing messages, ${vanishText}`}
                      >
                        <Timer className="h-3 w-3" aria-hidden="true" />
                        {vanishText}
                      </span>
                    ) : null}
                  </p>
                </Link>
                {!peerBlocked && !isDeleted && (
                  <div
                    className="dm-header__status chat-header__status"
                    aria-live={peerTyping ? "polite" : undefined}
                  >
                    {isOfficial ? (
                      <span className="truncate text-muted-foreground">{OFFICIAL_HQ.blurb}</span>
                    ) : peerTyping ? (
                      <span className="chat-header__typing">
                        <TypingMascot size={12} className="typing-mascot--header" />
                        typing
                      </span>
                    ) : peerUserStatus ? (
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                          aria-hidden="true"
                        />
                        <span className="truncate text-foreground">
                          {peerUserStatus.body || peerUserStatus.location || peerUserStatus.track?.title}
                        </span>
                        {peerUserStatus.body && peerUserStatus.location ? (
                          <span className="truncate text-muted-foreground">
                            · {peerUserStatus.location}
                          </span>
                        ) : peerUserStatus.body && peerUserStatus.track ? (
                          <span className="truncate text-muted-foreground">
                            · {peerUserStatus.track.title}
                          </span>
                        ) : null}
                      </span>
                    ) : peerCustom ? (
                      <CustomStatusLine
                        status={peerCustom}
                        className="chat-header__custom min-w-0"
                      />
                    ) : isSelfChat ? (
                      <span className="truncate text-muted-foreground">Only you can see this</span>
                    ) : doorState !== "offline" ? (
                      <PresenceWord
                        status={doorState === "around" ? "idle" : doorState}
                        size={10}
                      />
                    ) : lastSeenLabel ? (
                      <span
                        className="truncate text-muted-foreground"
                        title={lastSeenFull ?? undefined}
                        aria-label={
                          lastSeenFull ? `${lastSeenLabel}. ${lastSeenFull}` : lastSeenLabel
                        }
                      >
                        {lastSeenLabel}
                      </span>
                    ) : null}
                  </div>
                )}
              </div>
            </div>

            <div className="chat-header__actions" role="group" aria-label="Conversation actions">
              {!isDeleted && !isSelfChat && !isOfficial && (
                <>
                  <button
                    type="button"
                    onClick={() => requestCall(false)}
                    aria-label="Voice call"
                    title={
                      peerBlocked
                        ? "Calls are unavailable while this person is blocked"
                        : "Voice call"
                    }
                    disabled={peerBlocked}
                    className="chat-header__action"
                  >
                    <Phone aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => requestCall(true)}
                    aria-label="Video call"
                    title={
                      peerBlocked
                        ? "Calls are unavailable while this person is blocked"
                        : "Video call"
                    }
                    disabled={peerBlocked}
                    className="chat-header__action"
                  >
                    <Video aria-hidden="true" />
                  </button>
                </>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="More options"
                    title="More"
                    className="chat-header__action"
                  >
                    <MoreVertical aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={8}
                  className="glass-strong min-w-[14rem] rounded-2xl border-divider p-2"
                >
                  <DropdownMenuItem
                    onSelect={() => setSearchOpen(true)}
                    className="gap-3 rounded-xl px-4 py-3"
                  >
                    <Search className="h-5 w-5" aria-hidden="true" />
                    <span>Search in chat</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => setSharedMediaOpen(true)}
                    className="gap-3 rounded-xl px-4 py-3"
                  >
                    <Images className="h-5 w-5" aria-hidden="true" />
                    <span>Shared media</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => setPinnedOpen(true)}
                    className="gap-3 rounded-xl px-4 py-3"
                  >
                    <Pin className="h-5 w-5" aria-hidden="true" />
                    <span>Pinned &amp; saved</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1" />
                  <DropdownMenuItem
                    onSelect={() => {
                      setNicknameDraft(prefs.nickname);
                      setChatLookOpen(true);
                    }}
                    className="gap-3 rounded-xl px-4 py-3"
                  >
                    <Palette className="h-5 w-5" aria-hidden="true" />
                    <span>Chat look &amp; nickname</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      setNicknameDraft(prefs.nickname);
                      setChatLookOpen(true);
                    }}
                    className="gap-3 rounded-xl px-4 py-3"
                  >
                    <Timer className="h-5 w-5" aria-hidden="true" />
                    <span>
                      Vanishing mode{vanishText ? ` · ${vanishText}` : ""}
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1" />
                  {peerInCall && (
                    <>
                      <DropdownMenuItem
                        onSelect={() =>
                          nav({ to: "/call/$userId", params: { userId }, search: { video: false } })
                        }
                        className="gap-3 rounded-xl px-4 py-3"
                      >
                        <Phone className="h-5 w-5 text-success" aria-hidden="true" />
                        <span>Join call in progress</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator className="my-1" />
                    </>
                  )}
                  <DropdownMenuItem asChild>
                    <Link
                      to="/u/$username"
                      params={{ username: other.data?.username ?? "" }}
                      className="gap-3 rounded-xl px-4 py-3"
                    >
                      <Users className="h-5 w-5" aria-hidden="true" />
                      <span>View profile</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={shareProfile} className="gap-3 rounded-xl px-4 py-3">
                    <Copy className="h-5 w-5" aria-hidden="true" />
                    <span>Share profile</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1" />
                  <DropdownMenuItem onSelect={markUnread} className="gap-3 rounded-xl px-4 py-3">
                    <Bell className="h-5 w-5" aria-hidden="true" />
                    <span>Mark as unread</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={exportMessages}
                    className="gap-3 rounded-xl px-4 py-3"
                  >
                    <Download className="h-5 w-5" aria-hidden="true" />
                    <span>Export loaded messages</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => setWallpaperOpen(true)}
                    className="gap-3 rounded-xl px-4 py-3"
                  >
                    <ImagePlus className="h-5 w-5" aria-hidden="true" />
                    <span>Chat wallpaper</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => setMuteOpen(true)}
                    className="gap-3 rounded-xl px-4 py-3"
                  >
                    <BellOff className="h-5 w-5" aria-hidden="true" />
                    <span>Mute conversation</span>
                  </DropdownMenuItem>
                  {/* Blocking the house account would silence the only channel
                      that carries removals and safety notices, so it is not offered. */}
                  {!isOfficial && (
                    <>
                      <DropdownMenuSeparator className="my-1" />
                      <DropdownMenuItem
                        onSelect={() => setConfirmBlockOpen(true)}
                        className="gap-3 rounded-xl px-4 py-3 text-destructive focus:text-destructive"
                      >
                        <X className="h-5 w-5" aria-hidden="true" />
                        <span>{blockStatus.data ? "Unblock user" : "Block user"}</span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>


          <AnimatePresence initial={false}>
            {searchOpen && (
              <motion.div
                key="dm-search"
                initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{
                  duration: reduceMotion ? 0 : 0.18,
                  ease: [0.22, 1, 0.36, 1],
                }}
                role="search"
                aria-label="Search this conversation"
                className="chat-header__search absolute inset-x-0 top-full z-30"
              >
                <div className="flex items-center gap-2 px-3 py-2">
                  <Search
                    className="h-[18px] w-[18px] shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    ref={searchInputRef}
                    autoFocus
                    value={searchQ}
                    onChange={(event) => setSearchQ(event.target.value)}
                    placeholder="Search loaded messages…"
                    aria-label="Search messages"
                    autoComplete="off"
                    className="glass h-10 border-divider"
                  />
                  <CloseButton
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQ("");
                      setSearchMentionsOnly(false);
                    }}
                    aria-label="Close search and clear"
                    className="shrink-0"
                  />
                </div>
                <div className="flex items-center gap-2 px-3 pb-2">
                  <button
                    type="button"
                    onClick={() => setSearchMentionsOnly((on) => !on)}
                    aria-pressed={searchMentionsOnly}
                    className={`flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition-colors ${
                      searchMentionsOnly
                        ? "border-primary/40 bg-primary/15 text-foreground"
                        : "border-divider bg-card text-muted-foreground"
                    }`}
                  >
                    <AtSign className="h-3.5 w-3.5" aria-hidden="true" />
                    Mentions
                  </button>
                  <span className="text-[10.5px] text-muted-foreground">
                    {searchMatches.length
                      ? `${searchMatches.length} match${searchMatches.length === 1 ? "" : "es"}`
                      : searchQ || searchMentionsOnly
                        ? "No matches"
                        : "Type to search"}
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <ResponsiveOverlay
          open={callPrompt === "offline"}
          onOpenChange={(open) => {
            if (!open) setCallPrompt(null);
          }}
          title={`${headerName} is offline.`}
        >
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {headerName} isn't here right now, so the call may go unanswered.
            </p>
            <div className="grid gap-2">
              <Button
                type="button"
                onClick={() => {
                  setCallPrompt(null);
                  startCall(pendingCallVideo);
                }}
                className="h-11 rounded-xl font-semibold"
              >
                Call anyway
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCallPrompt(null)}
                className="h-11 rounded-xl"
              >
                Not now
              </Button>
            </div>
          </div>
        </ResponsiveOverlay>

        <ResponsiveOverlay
          open={callPrompt === "choose"}
          onOpenChange={(open) => {
            if (!open) setCallPrompt(null);
          }}
          title="Call"
        >
          <div className="grid gap-2">
            <button
              type="button"
              onClick={() => {
                setCallPrompt(null);
                placeCall(false);
              }}
              className="flex h-14 items-center gap-3 rounded-xl border border-divider/70 px-4 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Phone className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              <span className="text-sm font-semibold">Voice call</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCallPrompt(null);
                placeCall(true);
              }}
              className="flex h-14 items-center gap-3 rounded-xl border border-divider/70 px-4 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Video className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              <span className="text-sm font-semibold">Video call</span>
            </button>
          </div>
        </ResponsiveOverlay>

        <div
          ref={scrollRef}
          onClick={media.onMediaClick}
          className="chat-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain py-4 pb-3"
        >
          {media.viewer}
          {unreadAnchor && (
            <div className="sticky top-0 z-20 flex justify-center px-4 pb-2">
              <button
                type="button"
                onClick={() => jumpToMessage(unreadAnchor.id)}
                className="flex min-h-8 items-center gap-1.5 rounded-full border border-primary/40 bg-primary px-3 text-[11px] font-bold text-primary-foreground shadow-sm active:scale-95"
              >
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                Jump to first unread
                <span className="rounded-full bg-primary-foreground/20 px-1.5 text-[10px] tabular-nums">
                  {unreadAnchor.count}
                </span>
              </button>
            </div>
          )}
          {/* The conversation column is capped and centred so the messages line
            up with the composer. Rows carry their own side padding (the same
            variable realm chat uses) so all three surfaces align identically. */}
          <div className="mx-auto w-full max-w-3xl">
            {/* The thread opens on the person, not on a bubble: this block
                scrolls away while the compact header above stays pinned. */}
            <div className="relative flex flex-col items-center px-6 pb-2 pt-8 text-center">

              <Link
                to="/u/$username"
                params={{ username: other.data?.username ?? "" }}
                aria-label={`View ${headerName}'s profile`}
                className="relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full ring-2 ring-foreground/15"
                />
                <Avatar className="relative z-[1] h-[84px] w-[84px]">
                  <AvatarImage
                    src={other.data?.avatar_url ?? undefined}
                    className="h-full w-full object-cover"
                  />
                  <AvatarFallback className="bg-surface-2 text-[28px] font-semibold text-foreground">
                    {headerName.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                {doorState !== "offline" && (
                  <span className="absolute -bottom-0.5 -right-0.5 z-[2] grid h-6 w-6 place-items-center rounded-full bg-background">
                    <span aria-hidden="true" className={`dm-presence-dot dm-presence-dot--${doorState}`} />
                  </span>
                )}
              </Link>

              <h2 className="relative mt-3.5 max-w-full break-words font-display text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-foreground">
                {headerName}
              </h2>
              {(other.data?.username || joinedLabel) && (
                <p className="relative mt-1 max-w-full truncate text-[13px] leading-5 text-muted-foreground">
                  {other.data?.username ? `@${other.data.username}` : null}
                  {other.data?.username && joinedLabel ? " · " : null}
                  {joinedLabel ? `joined ${joinedLabel}` : null}
                </p>
              )}

              <div className="relative mt-5 flex items-start justify-center gap-6">
                <Link
                  to="/u/$username"
                  params={{ username: other.data?.username ?? "" }}
                  className="group flex w-16 flex-col items-center gap-1.5 focus-visible:outline-none"
                >
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-foreground/[0.07] text-foreground transition-all group-hover:bg-foreground/[0.12] group-active:scale-95">
                    <UserRound className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                    Profile
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setSafetyOpen(true)}
                  className="group flex w-16 flex-col items-center gap-1.5 focus-visible:outline-none"
                >
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-foreground/[0.07] text-foreground transition-all group-hover:bg-foreground/[0.12] group-active:scale-95">
                    <ShieldAlert className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                    Safety tips
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBlockOpen(true)}
                  disabled={isSelfChat || isOfficial}
                  className="group flex w-16 flex-col items-center gap-1.5 focus-visible:outline-none disabled:opacity-40"
                >
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-foreground/[0.07] text-foreground transition-all group-hover:bg-destructive/15 group-hover:text-destructive group-active:scale-95">
                    <Ban className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                    {blockStatus.data ? "Unblock" : "Block"}
                  </span>
                </button>
              </div>
            </div>


            {hasOlderMessages && (
              <div className="flex justify-center px-4 pb-2">
                <Button
                  onClick={loadOlderMessages}
                  disabled={loadingOlderMessages}
                  variant="ghost"
                  size="sm"
                  className="text-xs text-muted-foreground"
                >
                  {loadingOlderMessages ? "Loading earlier messages…" : "Load earlier messages"}
                </Button>
              </div>
            )}
            <Fragment>
              {filteredMsgs.map((m, index) => {
                const mine = m.sender_id === user?.id;
                const deliveryStatus = (m as CachedDirectMessage).delivery_status;
                const audioPath = (m as any).audio_url as string | null;
                const replyId = (m as any).reply_to as string | null;
                const replySource = replyId
                  ? (msgs.data ?? []).find((row: any) => row.id === replyId)
                  : null;
                const replyDeleted = Boolean(
                  replyId &&
                  (missingReplies.has(replyId) ||
                    (replySource as { deleted_at?: string | null } | null)?.deleted_at),
                );
                const quote = (m.body || "").startsWith("↪ ")
                  ? (m.body as string).split("\n")[0].slice(2)
                  : null;
                const rest = quote ? (m.body as string).split("\n").slice(1).join("\n") : m.body;
                // Prefer the authoritative column. The old fallback searched the
                // whole body with `includes`, so a common phrase could jump to the
                // wrong message; matching the quoted prefix is at least directional.
                const quotedMessageId = quote
                  ? ((m as CachedDirectMessage).reply_to ??
                    (msgs.data ?? []).find(
                      (candidate) =>
                        String(candidate.id) !== String(m.id) &&
                        (candidate.body || "").startsWith(quote),
                    )?.id ??
                    null)
                  : null;
                // A shared post/reel travels as its permalink: the raw URL is swapped
                // for a real card (SharedPostCards) right under the message.
                const restText = withoutShareLinks(rest);
                // A poll message carries its question in the body as a fallback for
                // older clients; the card is the real message, so the text is not
                // repeated above it.
                const pollCard = asChatPollCard((m as { card?: unknown }).card);
                // A house broadcast draws as a notice, not as chat text.
                const updateCard = asOfficialUpdateCard((m as { card?: unknown }).card);
                // Old image-only messages stored the literal words “📷 Image” as
                // their body. A photo should stand on its own, not repeat itself in
                // a caption, so that placeholder is not text.
                const messageText = pollCard || isMediaPlaceholderText(restText) ? "" : restText;
                const hasText = !!messageText.trim();
                const mediaOnly = isOnlyMediaMarker(messageText);
                const previous = filteredMsgs[index - 1];
                // A new calendar day always opens a group (and a divider) — the
                // five-minute burst rule must not swallow midnight.
                const newDay = !previous || dayKey(previous.created_at) !== dayKey(m.created_at);
                const startsGroup =
                  newDay ||
                  previous.sender_id !== m.sender_id ||
                  new Date(m.created_at).getTime() - new Date(previous.created_at).getTime() >
                    5 * 60 * 1000;
                const next = filteredMsgs[index + 1];
                // The avatar belongs to the bottom of an author burst, so the
                // row needs to know whether the next message continues it.
                const endsGroup =
                  !next ||
                  next.sender_id !== m.sender_id ||
                  dayKey(next.created_at) !== dayKey(m.created_at) ||
                  new Date(next.created_at).getTime() - new Date(m.created_at).getTime() >
                    5 * 60 * 1000;
                const deletedAt = (m as CachedDirectMessage).deleted_at;
                // Consecutive unsent rows collapse into one dashed line. Only
                // the same sender and the same day are folded together, so a
                // midnight divider is never swallowed.
                const previousUnsent =
                  Boolean(deletedAt) &&
                  index > 0 &&
                  Boolean((filteredMsgs[index - 1] as CachedDirectMessage).deleted_at) &&
                  filteredMsgs[index - 1].sender_id === m.sender_id &&
                  dayKey(filteredMsgs[index - 1].created_at) === dayKey(m.created_at);
                let unsentCount = 1;
                let unsentEndIndex = index;
                if (deletedAt) {
                  for (let j = index + 1; j < filteredMsgs.length; j += 1) {
                    const row = filteredMsgs[j] as CachedDirectMessage;
                    if (
                      !row.deleted_at ||
                      row.sender_id !== m.sender_id ||
                      dayKey(row.created_at) !== dayKey(m.created_at)
                    )
                      break;
                    unsentCount += 1;
                    unsentEndIndex = j;
                  }
                }
                const lastUnsent = filteredMsgs[unsentEndIndex];
                const afterUnsent = filteredMsgs[unsentEndIndex + 1];
                const unsentEndsGroup =
                  !afterUnsent ||
                  afterUnsent.sender_id !== m.sender_id ||
                  dayKey(afterUnsent.created_at) !== dayKey(m.created_at) ||
                  new Date(afterUnsent.created_at).getTime() -
                    new Date(lastUnsent.created_at).getTime() >
                    5 * 60 * 1000;
                if (previousUnsent) return null;
                const inviteUrl = rest?.match(/(?:https?:\/\/[^\s]+)?\/join\/[a-z0-9_-]+/i)?.[0];
                const inviteCode = inviteUrl ? extractInviteCode(inviteUrl) : "";
                const inviteText = inviteUrl ? rest?.replace(inviteUrl, "").trim() : "";
                const rowAuthor = {
                  id: m.sender_id,
                  name: mine
                    ? profile?.display_name || profile?.username || "You"
                    : other.data?.display_name || other.data?.username || "User",
                  username: mine ? profile?.username : other.data?.username,
                  avatarUrl: mine ? profile?.avatar_url : other.data?.avatar_url,
                };
                const rowTime = new Date(m.created_at).toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                });
                const rowReceipt =
                  mine && newestMineId === String(m.id)
                    ? deliveryStatus === "sending"
                      ? ("Sending" as const)
                      : deliveryStatus === "failed"
                        ? null
                        : m.read
                          ? ("Seen" as const)
                          : ("Sent" as const)
                    : null;
                const rowFailed = mine && deliveryStatus === "failed";
                // A quote is context for the bubble, not text inside it: it sits
                // above the lime or charcoal edge, Instagram-style, and either
                // the new reply_to pointer or a legacy `↪` prefix can draw it.
                const quoteNode = replyId ? (
                  <ReplyQuote
                    heading={mine ? "You replied" : `${peerName} replied`}
                    author={
                      replySource
                        ? replySource.sender_id === user?.id
                          ? "You"
                          : peerName
                        : null
                    }
                    body={replySource?.body ?? null}
                    attachmentUrl={replySource?.attachment_url ?? null}
                    audioUrl={(replySource as any)?.audio_url ?? null}
                    deleted={replyDeleted}
                    className="dm-reply-quote"
                    onJump={
                      missingReplies.has(replyId) ? undefined : () => void jumpToReply(replyId)
                    }
                  />
                ) : quote ? (
                  <span
                    role="button"
                    tabIndex={quotedMessageId ? 0 : -1}
                    data-swipe-ignore="true"
                    aria-label={quotedMessageId ? "Jump to the replied message" : undefined}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (quotedMessageId) jumpToMessage(String(quotedMessageId));
                    }}
                    onKeyDown={(event) => {
                      if (!quotedMessageId || (event.key !== "Enter" && event.key !== " "))
                        return;
                      event.preventDefault();
                      event.stopPropagation();
                      jumpToMessage(String(quotedMessageId));
                    }}
                    className="dm-reply-quote"
                  >
                    <CornerUpLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="dm-reply-quote__heading">
                        {mine ? "You replied" : `${peerName} replied`}
                      </span>
                      <span className="dm-reply-quote__text">{quote}</span>
                    </span>
                  </span>
                ) : null;
                // Everything except the body/card and the swipe callback is the
                // same for text, cards and voice notes, so the three branches
                // cannot drift apart.
                const rowProps: Omit<
                  MessageRowProps,
                  "children" | "card" | "onSwipeReply"
                > = {
                  id: String(m.id),
                  author: rowAuthor,
                  time: rowTime,
                  startsGroup,
                  endsGroup,
                  variant: "dm",
                  mine,
                  receipt: rowReceipt,
                  failed: rowFailed,
                  onRetry: () =>
                    void deliverPendingMessage(m.id, m.body, undefined, {
                      url: m.attachment_url,
                      card: (m as { card?: unknown }).card ?? null,
                    }),
                  quote: quoteNode,
                  animateIn: index === filteredMsgs.length - 1,
                  lifted: openMsg === m.id,
                  highlighted: highlighted === m.id,
                  onLongPress: () => openMessageMenu(m.id),
                  onQuickReact: () => openMessageMenu(m.id, "reactions"),
                  onMoreActions: () => openMessageMenu(m.id),
                  onAuthorClick: (mine ? profile?.username : other.data?.username)
                    ? () =>
                        void nav({
                          to: "/u/$username",
                          params: {
                            username: (mine
                              ? profile?.username
                              : other.data?.username) as string,
                          },
                        })
                    : undefined,
                  below: (
                    <ReactionChips
                      scope="dm"
                      messageId={m.id}
                      groups={reactions.groupsFor(m.id)}
                      reactorsFor={reactions.reactorsFor}
                      align={mine ? "right" : "left"}
                      hidden={!!deletedAt || String(m.id).startsWith("pending-")}
                      pulse={reactions.lastPulse}
                      onToggle={(emoji) => reactions.toggle(m.id, emoji)}
                    />
                  ),
                };
                if (deletedAt) {
                  return (
                    <div key={m.id} className="chat-message-slot">
                      {newDay && <DateSeparator date={m.created_at} time={rowTime} />}
                      {unreadAnchor?.id === String(m.id) && (
                        <div
                          role="separator"
                          aria-label={`${unreadAnchor.count} unread messages`}
                          className="flex items-center gap-2 px-4 py-2"
                        >
                          <span className="h-px flex-1 bg-primary/40" />
                          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-primary">
                            New · {unreadAnchor.count}
                          </span>
                          <span className="h-px flex-1 bg-primary/40" />
                        </div>
                      )}
                      <MessageRow
                        id={String(m.id)}
                        author={rowAuthor}
                        time={rowTime}
                        startsGroup={startsGroup}
                        endsGroup={unsentEndsGroup}
                        variant="dm"
                        mine={mine}
                        unsent
                        unsentCount={unsentCount}
                        animateIn={index === filteredMsgs.length - 1}
                        highlighted={highlighted === m.id}
                      >
                        {null}
                      </MessageRow>
                    </div>
                  );
                }
                if (audioPath) {
                  const audioActions = [
                    {
                      label: "Reply",
                      icon: CornerUpLeft,
                      group: 1,
                      onSelect: () => setReplyTo({ id: m.id, body: "Voice note", mine }),
                    },
                    ...(mine
                      ? [
                          {
                            label: "Unsend",
                            icon: Trash2,
                            group: 3,
                            destructive: true,
                            onSelect: () => {
                              setConfirmDelete({ id: m.id, kind: "unsend" });
                            },
                          },
                        ]
                      : []),
                  ];
                  return (
                    <div key={m.id} className="chat-message-slot">
                      {newDay && <DateSeparator date={m.created_at} time={rowTime} />}
                      {unreadAnchor?.id === String(m.id) && (
                        <div
                          role="separator"
                          aria-label={`${unreadAnchor.count} unread messages`}
                          className="flex items-center gap-2 px-4 py-2"
                        >
                          <span className="h-px flex-1 bg-primary/40" />
                          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-primary">
                            New · {unreadAnchor.count}
                          </span>
                          <span className="h-px flex-1 bg-primary/40" />
                        </div>
                      )}
                      <MessageRow
                        {...rowProps}
                        card={false}
                        onSwipeReply={
                          deliveryStatus
                            ? undefined
                            : () => {
                                setReplyTo({ id: m.id, body: "Voice note", mine });
                                composerRef.current?.focus();
                              }
                        }
                      >
                        <MessageActionMenu
                          open={openMsg === m.id}
                          onOpenChange={(open) =>
                            open ? openMessageMenu(m.id) : setOpenMsg(null)
                          }
                          initialView={openMsgView}
                          align={mine ? "right" : "left"}
                          triggerRole="group"
                          actions={audioActions}
                          layout="dm"
                          detectPress={false}
                          reactionBar={{
                            onPick: (emoji) => {
                              void react(m.id, emoji);
                              setOpenMsg(null);
                            },
                          }}
                          onDoubleTap={() => void doubleTapHeart(m.id)}
                          preview={{
                            author: mine
                              ? "You"
                              : other.data?.display_name || other.data?.username || "User",
                            time: rowTime,
                            body: "🎤 Voice note",
                            avatarUrl: mine ? profile?.avatar_url : other.data?.avatar_url,
                          }}
                        >
                          <VoiceNoteBubble
                            path={audioPath}
                            durationMs={(m as any).duration_ms ?? null}
                            mine={mine}
                            bare
                          />
                        </MessageActionMenu>
                      </MessageRow>
                    </div>
                  );
                }
                const fileCard = asChatFileCard((m as { card?: unknown }).card);
                const sharedCard = sharedPostIds(m.body).length > 0;
                // A picture, GIF, video or reel is the message: it draws on the
                // plain background instead of inside a bubble. Files, polls,
                // invites and notices are still cards with their own frame.
                const hasMedia = Boolean(
                  m.attachment_url || sharedCard || hasMediaMarker(messageText),
                );
                const card = Boolean(fileCard || pollCard || updateCard || inviteCode);
                return (
                  <div key={m.id} className="chat-message-slot">
                    {newDay && <DateSeparator date={m.created_at} time={rowTime} />}
                    <MessageRow
                      {...rowProps}
                      card={card}
                      media={hasMedia}
                      emojiOnlyCount={
                        card || hasMedia ? null : emojiOnlyCountOf(rest ?? m.body ?? "")
                      }
                      onSwipeReply={
                        deletedAt || deliveryStatus
                          ? undefined
                          : () => {
                              setReplyTo({
                                id: m.id,
                                body: rest || m.body,
                                mine,
                                attachmentUrl: m.attachment_url ?? null,
                              });
                              // Stay inside the pointer-up gesture so iOS raises the
                              // keyboard; the composer's effect is only a fallback.
                              composerRef.current?.focus();
                            }
                      }
                    >
                      {inviteCode ? (
                        <GroupInviteMessageCard code={inviteCode} message={inviteText ?? ""} />
                      ) : (
                        <MessageActionMenu
                          open={openMsg === m.id}
                          onOpenChange={(o) => (o ? openMessageMenu(m.id) : setOpenMsg(null))}
                          initialView={openMsgView}
                          align={mine ? "right" : "left"}
                          layout="dm"
                          // The row owns long-press; the menu keeps double-tap, keyboard
                          // and right-click. Two racing timers double-vibrated.
                          detectPress={false}
                          reactionBar={{
                            onPick: (emoji) => {
                              void react(m.id, emoji);
                              setOpenMsg(null);
                            },
                          }}
                          onDoubleTap={() => void doubleTapHeart(m.id)}
                          preview={{
                            author: mine
                              ? "You"
                              : other.data?.display_name || other.data?.username || "User",
                            time: new Date(m.created_at).toLocaleTimeString([], {
                              hour: "numeric",
                              minute: "2-digit",
                            }),
                            body: m.body,
                            avatarUrl: mine ? profile?.avatar_url : other.data?.avatar_url,
                          }}
                          actions={[
                            {
                              label: "Reply",
                              icon: CornerUpLeft,
                              group: 1,
                              onSelect: () => {
                                setReplyTo({ id: m.id, body: rest || m.body, mine });
                              },
                            },
                            {
                              label: "Forward",
                              icon: Forward,
                              group: 1,
                              onSelect: () => {
                                setForwardDraft(
                                  shareDraftForMessage({
                                    body: rest || m.body,
                                    attachmentUrl: m.attachment_url,
                                    author: mine ? profile?.username : other.data?.username,
                                  }),
                                );
                              },
                            },
                            ...(mine && !deletedAt && !deliveryStatus && (rest ?? "").trim()
                              ? [
                                  {
                                    label: "Edit message",
                                    icon: Pencil,
                                    group: 1,
                                    onSelect: () => {
                                      beginEdit({
                                        id: m.id,
                                        body: m.body,
                                        prefix: quote ? `↪ ${quote}\n` : "",
                                        text: rest ?? "",
                                      });
                                    },
                                  },
                                ]
                              : []),
                            {
                              label: "Copy text",
                              icon: Copy,
                              group: 2,
                              onSelect: () => {
                                navigator.clipboard.writeText(m.body);
                                toast.success("Copied");
                              },
                            },
                            {
                              label: prefs.pinned.includes(String(m.id)) ? "Unpin" : "Pin",
                              icon: Pin,
                              group: 2,
                              onSelect: () => {
                                const id = String(m.id);
                                const next = prefs.pinned.includes(id)
                                  ? prefs.pinned.filter((item) => item !== id)
                                  : [...prefs.pinned, id];
                                updatePrefs({ pinned: next });
                                toast.success(
                                  next.includes(id) ? "Pinned in this chat" : "Unpinned",
                                );
                              },
                            },
                            {
                              label: prefs.saved.includes(String(m.id)) ? "Unsave" : "Save",
                              icon: Bookmark,
                              group: 2,
                              onSelect: () => {
                                const id = String(m.id);
                                const next = prefs.saved.includes(id)
                                  ? prefs.saved.filter((item) => item !== id)
                                  : [...prefs.saved, id];
                                updatePrefs({ saved: next });
                                toast.success(
                                  next.includes(id) ? "Saved for later" : "Removed from saved",
                                );
                              },
                            },
                            ...(!deletedAt
                              ? [
                                  {
                                    label: "Delete for me",
                                    icon: Trash2,
                                    group: 3,
                                    destructive: true,
                                    onSelect: () => {
                                      setConfirmDelete({ id: m.id, kind: "for-me" });
                                    },
                                  },
                                ]
                              : []),
                            ...(mine && !deletedAt
                              ? [
                                  {
                                    label: "Unsend",
                                    icon: Trash2,
                                    group: 3,
                                    destructive: true,
                                    onSelect: () => {
                                      setConfirmDelete({ id: m.id, kind: "unsend" });
                                    },
                                  },
                                ]
                              : []),
                            ...(!mine
                              ? [
                                  {
                                    label: "Report",
                                    icon: Flag,
                                    group: 3,
                                    destructive: true,
                                    onSelect: () => {
                                      toast("Reported");
                                    },
                                  },
                                ]
                              : []),
                          ]}
                        >
                          <div
                            className={`realm-message__body select-none touch-manipulation ${
                              deliveryStatus ? "opacity-60" : ""
                            }`}
                            style={{ WebkitTouchCallout: "none", touchAction: "pan-y" }}
                          >
                            {fileCard ? (
                              <ChatFileCardView
                                file={fileCard}
                                className={hasText ? "mb-1" : ""}
                              />
                            ) : m.attachment_url ? (
                              <ChatMessageMedia
                                src={m.attachment_url}
                                alt="Image shared in chat"
                                className={hasText ? "mb-1" : ""}
                              />
                            ) : null}
                            {updateCard ? <OfficialUpdateCard card={updateCard} /> : null}
                            {!hasText || updateCard ? null : (
                              <div
                                className={
                                  m.attachment_url || fileCard || mediaOnly
                                    ? "chat-media-caption"
                                    : ""
                                }
                              >
                                {renderGifSegments(messageText).map((seg, si) =>
                                  seg.isGif || seg.isSticker ? (
                                    <GifContent key={si}>{seg.marker ?? ""}</GifContent>
                                  ) : (
                                    <MarkdownText
                                      key={si}
                                      text={seg.value}
                                      renderPlainText={(plain) =>
                                        renderCaptionWithTags(plain).map((p, pi) =>
                                          p.mentionToken ? (
                                            <span
                                              key={`${si}-${pi}`}
                                              className="mention-highlight font-medium"
                                            >
                                              {mentionLabels(p.mentionToken)}
                                            </span>
                                          ) : p.mention ? (
                                            <Link
                                              key={`${si}-${pi}`}
                                              to="/u/$username"
                                              params={{ username: p.mention }}
                                              onClick={(e) => e.stopPropagation()}
                                              className={`mention-highlight font-medium ${mine ? "underline decoration-media-text/60" : "hover:underline"}`}
                                            >
                                              {p.text}
                                            </Link>
                                          ) : p.tag ? (
                                            <Link
                                              key={`${si}-${pi}`}
                                              to="/tag/$tag"
                                              params={{ tag: p.tag }}
                                              onClick={(e) => e.stopPropagation()}
                                              className="font-medium text-primary hover:underline"
                                            >
                                              {p.text}
                                            </Link>
                                          ) : p.url ? (
                                            <a
                                              key={`${si}-${pi}`}
                                              href={p.url}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              onClick={(e) => e.stopPropagation()}
                                              className="break-words text-primary hover:underline"
                                            >
                                              {p.text}
                                            </a>
                                          ) : (
                                            <EmojiText key={`${si}-${pi}`} text={p.text} />
                                          ),
                                        )
                                      }
                                    />
                                  ),
                                )}
                              </div>
                            )}
                            {pollCard && !deletedAt && (
                              <ChatPollCard card={pollCard} canVote={!blockStatus.data} />
                            )}
                          </div>
                        </MessageActionMenu>
                      )}
                      <SharedPostCards
                        text={m.body}
                        receipt={
                          deletedAt || String(m.id).startsWith("pending-")
                            ? null
                            : { messageId: String(m.id), scope: "dm", mine: Boolean(mine) }
                        }
                      />
                      <MessageLinkPreviews
                        // Internal permalinks are cards now; previews stay for the
                        // outside web, so the same URL never renders twice.
                        text={messageText}
                        messageId={m.id}
                        scope="dm"
                        canHide={mine}
                        removed={removedPreviews.hidden.has(m.id)}
                      />
                    </MessageRow>
                  </div>
                );
              })}
            </Fragment>
            {filteredMsgs.length === 0 && !msgs.isLoading && !searchQ && !isOfficial && (
              <div className="mx-auto w-full max-w-[480px] px-4 pb-10 pt-3">
                <div className="text-center">
                  <p className="text-[16px] font-semibold leading-6 text-foreground">
                    {firstLine ?? "This is the very first line. Make it a good one."}
                  </p>
                  {vibe.length > 0 && (
                    <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                      {vibe.map((item) => (
                        <span
                          key={item}
                          className="rounded-full border border-primary/25 bg-primary/[0.08] px-2.5 py-1 text-[11px] font-bold text-primary"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="mt-7 border-t border-divider pt-5 text-left">
                    <p className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">
                      <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Break the ice
                    </p>
                    <div className="mt-3 grid gap-2">
                      {icebreakers.map((line) => (
                        <button
                          key={line}
                          type="button"
                          onClick={() => sendIcebreaker(line)}
                          className="group flex min-h-[52px] items-center justify-between gap-3 rounded-[18px] border border-divider bg-foreground/[0.03] px-4 py-3 text-left transition-all hover:border-primary/40 hover:bg-primary/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.99]"
                        >
                          <span className="min-w-0 text-[14px] font-medium text-foreground">{line}</span>
                          <span className="shrink-0 rounded-full bg-primary/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.08em] text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                            Send
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
            {peerTyping && <DmTypingBubble />}
            <div ref={endRef} />
          </div>
        </div>

        {showJump && (
          <button
            onClick={() => endRef.current?.scrollIntoView({ behavior: "smooth" })}
            className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] left-1/2 z-30 grid h-11 w-11 -translate-x-1/2 place-items-center rounded-full chat-bar border border-divider shadow-sm active:scale-95"
            aria-label="Scroll to latest"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
        )}

        {isOfficial ? (
          <div className="official-hq-footer">
            <div className="official-hq-footer__head">
              <span className="official-hq-footer__mark">RIZZ HQ</span>
              <span className="official-hq-footer__tag">{OFFICIAL_HQ.tagline}</span>
            </div>
            <p className="official-hq-footer__blurb">{OFFICIAL_HQ.blurb}</p>
            <ul className="official-hq-footer__channels" aria-label="What arrives here">
              {OFFICIAL_HQ.channels.map((channel) => (
                <li key={channel}>{channel}</li>
              ))}
            </ul>
            <p className="official-hq-footer__lock">Replies · calls — off</p>
          </div>
        ) : <ChatComposer
          variant="dm"
          value={body}
          onChange={(next, nextCaret) => {
            // The contenteditable paints the character itself, so the field is
            // already correct before React runs. Marking the page update
            // non-urgent stops a re-render of this whole route from sitting
            // between two keystrokes: the next key interrupts it instead of
            // queueing behind it. That is the difference between typing in a
            // short thread and typing in a long one.
            startTransition(() => {
              setBody(next);
              setCaret(nextCaret);
            });
            broadcastTyping();
          }}
          onSend={send}
          onPickEmoji={(token) => {
            const el = composerRef.current;
            if (!el) return;
            el.insertEmoji(token);
            const next = el.getValue();
            setBody(next);
            setCaret(el.getCaret());
          }}
          onSendMarker={(marker) => {
            if (!user) return;
            hapticSend();
            const pendingId = `pending-${crypto.randomUUID()}`;
            if (replyTo) pendingReplyRef.current.set(pendingId, replyTo.id);
            const optimistic: CachedDirectMessage = {
              id: pendingId,
              sender_id: user.id,
              recipient_id: userId,
              body: marker,
              created_at: new Date().toISOString(),
              read: false,
              audio_url: null,
              duration_ms: null,
              reply_to: replyTo?.id ?? null,
              story_id: null,
              deleted_at: null,
              delivery_status: "sending",
              attachment_url: null,
              card: null,
            };
            qc.setQueryData<CachedDirectMessage[]>(["dm", user.id, userId], (current = []) => [
              ...current,
              optimistic,
            ]);
            void deliverPendingMessage(pendingId, marker);
          }}
          onFilesSelected={addFiles}
          pendingFiles={pendingFiles as PendingComposerFile[]}
          onRemovePendingFile={removePendingFile}
          avatarUrl={profile?.avatar_url ?? null}
          scrollRef={scrollRef}
          recentPhotos={recentPhotos}
          onPickRecentPhoto={(url) => void pickRecentPhoto(url)}
          onSchedule={scheduleSend}
          scheduleDisabled={!body.trim()}
          placeholder={other.data?.username ? `Message ${other.data.username}` : "Message"}
          maxLength={MAX_MESSAGE_LENGTH}
          inputRef={composerRef}
          resolveEmoji={(parts) => emojiUrlById.get(parts.id) ?? null}
          disabled={Boolean(blockStatus.data)}
          disabledHint="You can't message this person"
          sending={sendingVoice}
          canSend={Boolean(body.trim() || pendingFiles.length)}
          recording={recording}
          recordMs={recMs}
          onRecordStart={() => void beginVoiceNote()}
          onRecordEnd={() => void finishVoiceNote(false)}
          onRecordCancel={() => void finishVoiceNote(true)}
          onKeyUp={() => setCaret(composerRef.current?.getCaret() ?? 0)}
          onTextareaClick={() => {
            setCaret(composerRef.current?.getCaret() ?? 0);
            scrollChatToLatest(scrollRef.current);
          }}
          onFocus={() => scrollChatToLatest(scrollRef.current)}
          onPasteFiles={addFiles}
          reply={
            editing
              ? {
                  mode: "edit",
                  label: "Editing message",
                  preview: editing.text || "Message",
                  onCancel: cancelEdit,
                  onJump: () => jumpToMessage(editing.id),
                }
              : replyTo
                ? {
                    label: `Replying to ${replyTo.mine ? "yourself" : `@${other.data?.username ?? "them"}`}`,
                    preview: replyPreviewText({
                      body: replyTo.body,
                      attachmentUrl: replyTo.attachmentUrl,
                    }),
                    onCancel: () => setReplyTo(null),
                    onJump: () => void jumpToReply(replyTo.id),
                  }
                : null
          }
          mentions={
            <MentionAutocomplete
              value={body}
              caret={caret}
              memberIds={userId ? ([user?.id, userId].filter(Boolean) as string[]) : undefined}
              emptyHint="Only the two of you are in this chat."
              onPick={(username) => {
                const next = replaceMention(body, caret, username);
                setBody(next.value);
                setCaret(next.caret);
                const el = composerRef.current;
                if (el)
                  requestAnimationFrame(() => {
                    el.focus();
                    el.setSelection(next.caret);
                  });
              }}
            />
          }
        />}

        <ShareToChatSheet
          open={!!forwardDraft}
          onOpenChange={(next) => {
            if (!next) setForwardDraft(null);
          }}
          draft={forwardDraft}
        />

        <SharedMediaSheet
          open={sharedMediaOpen}
          onOpenChange={setSharedMediaOpen}
          messages={filteredMsgs as any}
          onJump={(id) => {
            setSharedMediaOpen(false);
            jumpToMessage(id);
          }}
          onForward={({ body, attachmentUrl }) => {
            setForwardDraft(
              shareDraftForMessage({
                body,
                attachmentUrl,
                author: profile?.username ?? null,
              }),
            );
          }}
        />

        <ResponsiveOverlay
          open={chatLookOpen}
          onOpenChange={setChatLookOpen}
          title="Chat look"
        >
          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">Inbox</p>
              <button
                type="button"
                role="switch"
                aria-checked={inboxPrefs.isPinned(userId)}
                onClick={() => {
                  const wasPinned = inboxPrefs.isPinned(userId);
                  inboxPrefs.togglePinned(userId);
                  toast.success(wasPinned ? "Chat unpinned" : "Chat pinned to top of Messages");
                }}
                className="mt-2 flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-divider px-3 text-left"
              >
                {inboxPrefs.isPinned(userId) ? (
                  <PinOff className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                ) : (
                  <Pin className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1 text-[13px] font-semibold text-foreground">
                  Pin chat to top
                </span>
                <span
                  className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${
                    inboxPrefs.isPinned(userId) ? "bg-primary" : "bg-foreground/15"
                  }`}
                  aria-hidden="true"
                >
                  <span
                    className={`absolute top-1 h-4 w-4 rounded-full bg-background transition-transform ${
                      inboxPrefs.isPinned(userId) ? "translate-x-5" : "translate-x-1"
                    }`}
                  />
                </span>
              </button>
              <p className="mt-1 text-[10.5px] text-muted-foreground">
                Pinned chats stay at the top of Messages. Only you see this.
              </p>
            </div>

            <div>
              <label htmlFor="dm-nickname" className="text-xs font-semibold text-muted-foreground">
                Nickname
              </label>
              <div className="mt-1 flex gap-2">
                <Input
                  id="dm-nickname"
                  value={nicknameDraft}
                  onChange={(event) => setNicknameDraft(event.target.value.slice(0, 32))}
                  placeholder={peerName}
                  className="glass border-divider"
                />
                <Button
                  onClick={() => {
                    updatePrefs({ nickname: nicknameDraft.trim() });
                    toast.success("Nickname saved");
                  }}
                  className="shrink-0 rounded-xl bg-primary px-4 text-primary-foreground"
                >
                  Save
                </Button>
              </div>
              <p className="mt-1 text-[10.5px] text-muted-foreground">
                Only you see this name, only in this chat.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-muted-foreground">Header colour</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => updatePrefs({ themeId: null })}
                  aria-pressed={!prefs.themeId}
                  className={`min-h-9 rounded-full border px-3 text-[11px] font-semibold ${
                    !prefs.themeId
                      ? "border-primary/50 bg-primary/10"
                      : "border-divider bg-card text-muted-foreground"
                  }`}
                >
                  Plain
                </button>
                {DM_THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => updatePrefs({ themeId: theme.id })}
                    aria-label={theme.label}
                    aria-pressed={prefs.themeId === theme.id}
                    className={`grid h-9 w-9 place-items-center rounded-full border-2 transition-transform ${
                      prefs.themeId === theme.id
                        ? "scale-110 border-foreground"
                        : "border-transparent"
                    }`}
                    style={{ background: theme.color }}
                  >
                    {prefs.themeId === theme.id && <Check className="h-4 w-4 text-black/70" />}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-muted-foreground">Message bubbles</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {DM_BUBBLE_STYLES.map((style) => (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => updatePrefs({ bubbleStyle: style.id })}
                    aria-pressed={prefs.bubbleStyle === style.id}
                    className={`min-h-10 rounded-xl border px-2 text-[11.5px] font-semibold ${
                      prefs.bubbleStyle === style.id
                        ? "border-primary/50 bg-primary/10"
                        : "border-divider bg-card text-muted-foreground"
                    }`}
                  >
                    {style.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
                Rounded is the chat bubble look. Square keeps bubbles with
                sharp corners. TikTok adds the tailed corner. Discord drops
                bubbles entirely — plain text rows. Emoji-only messages
                never wear a bubble in any style.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-muted-foreground">Vanishing mode</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {DM_VANISH_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => updatePrefs({ vanishSeconds: preset.seconds })}
                    aria-pressed={prefs.vanishSeconds === preset.seconds}
                    className={`min-h-10 rounded-xl border text-[11.5px] font-semibold ${
                      prefs.vanishSeconds === preset.seconds
                        ? "border-primary/50 bg-primary/10"
                        : "border-divider bg-card text-muted-foreground"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted-foreground">
                <Timer className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                The timer shows as a small icon in the header. Turning it on does not delete
                existing messages.
              </p>
            </div>
          </div>
        </ResponsiveOverlay>

        <ResponsiveOverlay
          open={pinnedOpen}
          onOpenChange={setPinnedOpen}
          title="Pinned & saved"
        >
          <div className="space-y-4">
            {[
              { label: "Pinned", ids: prefs.pinned },
              { label: "Saved", ids: prefs.saved },
            ].map((group) => (
              <div key={group.label}>
                <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  {group.label}
                </p>
                {group.ids.length === 0 ? (
                  <p className="mt-1 text-[12px] text-muted-foreground">
                    Nothing {group.label.toLowerCase()} yet.
                  </p>
                ) : (
                  <div className="mt-1.5 space-y-1.5">
                    {group.ids.map((id) => {
                      const message = (msgs.data ?? []).find(
                        (row: any) => String(row.id) === id,
                      );
                      return (
                        <div
                          key={id}
                          className="flex items-center gap-2 rounded-xl border border-divider px-3 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setPinnedOpen(false);
                              jumpToMessage(id);
                            }}
                            className="min-w-0 flex-1 truncate text-left text-[12.5px] text-foreground"
                          >
                            {message?.body?.trim() || "Media message"}
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove from ${group.label}`}
                            onClick={() =>
                              updatePrefs(
                                group.label === "Pinned"
                                  ? { pinned: prefs.pinned.filter((item) => item !== id) }
                                  : { saved: prefs.saved.filter((item) => item !== id) },
                              )
                            }
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/5"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            <p className="text-[10px] text-muted-foreground">
              Pins and saves live in this chat on this device.
            </p>
          </div>
        </ResponsiveOverlay>

        <WallpaperSheet
          open={wallpaperOpen}
          onOpenChange={setWallpaperOpen}
          kind="dm"
          chatId={userId}
          userId={user?.id}
          value={wallpaper}
          onChange={setWallpaper}
        />

        <ResponsiveOverlay
          open={muteOpen}
          onOpenChange={(next) => {
            if (!muteBusy) setMuteOpen(next);
          }}
          title="Mute conversation"
        >
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              You won&apos;t receive notifications from this conversation.
            </p>
            {muteError && (
              <p role="alert" className="text-sm text-destructive">
                {muteError}
              </p>
            )}
            {muteStatus.data || mutedUntil ? (
              <Button onClick={handleUnmute} disabled={muteBusy} className="h-11 w-full rounded-xl">
                {muteBusy ? "Unmuting…" : "Unmute"}
              </Button>
            ) : (
              <div className="grid gap-2">
                {MUTE_PRESETS.map((preset) => (
                  <Button
                    key={preset.minutes}
                    onClick={() => void handleMute(preset.minutes)}
                    disabled={muteBusy}
                    className="h-11 rounded-xl"
                  >
                    {muteBusy && lastMuteMinutesRef.current === preset.minutes
                      ? "Muting…"
                      : `Mute for ${preset.label}`}
                  </Button>
                ))}
                <Button
                  onClick={() => void handleMute(null)}
                  disabled={muteBusy}
                  variant="outline"
                  className="h-11 rounded-xl"
                >
                  {muteBusy && lastMuteMinutesRef.current === null
                    ? "Muting…"
                    : "Mute until I turn it back on"}
                </Button>
              </div>
            )}
          </div>
        </ResponsiveOverlay>

        <ResponsiveOverlay
          open={safetyOpen}
          onOpenChange={setSafetyOpen}
          title="Safety tips"
        >
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              A few habits keep a direct message safe.
            </p>
            <ul className="space-y-2 text-[13px] leading-relaxed text-foreground">
              <li>Keep money, codes and links inside the app.</li>
              <li>Meet first in public, and tell someone where you'll be.</li>
              <li>Block or report from this thread — they are never told.</li>
            </ul>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSafetyOpen(false)}
              className="h-11 w-full rounded-xl"
            >
              Got it
            </Button>
          </div>
        </ResponsiveOverlay>

        <ConfirmDialog
          open={confirmBlockOpen}
          onOpenChange={setConfirmBlockOpen}
          title={blockStatus.data ? "Unblock user?" : `Block ${headerName}?`}
          description={
            blockStatus.data
              ? "They'll be able to message and call you again."
              : "They won't be able to message or call you. You can unblock anytime in Settings."
          }
          confirmLabel={blockStatus.data ? "Unblock" : "Block"}
          tone={blockStatus.data ? "default" : "danger"}
          onConfirm={async () => {
            await handleBlock();
            setConfirmBlockOpen(false);
          }}
        />

        <ConfirmDialog
          open={!!confirmDelete}
          onOpenChange={(open) => {
            if (!open) setConfirmDelete(null);
          }}
          title={confirmDelete?.kind === "unsend" ? "Unsend message?" : "Delete message?"}
          description={
            confirmDelete?.kind === "unsend"
              ? "This message will be removed for everyone in this chat."
              : "This message will be removed for you only. The other person keeps their copy."
          }
          confirmLabel={confirmDelete?.kind === "unsend" ? "Unsend" : "Delete"}
          tone="danger"
          onConfirm={async () => {
            const target = confirmDelete;
            setConfirmDelete(null);
            if (!target) return;
            if (target.kind === "unsend") await deleteMsg(target.id);
            else await deleteMsgForMe(target.id);
          }}
        />
      </div>
    </div>
    </ChatSlideScreen>
  );
}

/**
 * Watches this conversation's call channel for the other participant, so the
 * header can offer "Call in progress · Join".
 *
 * The call screen keeps presence on `call:<sortedUserIds>`, so this needs no new
 * database state. The watcher joins with its own presence key and never calls
 * track(), so it can never be mistaken for a participant in the call.
 */
function usePeerInCall(peerId: string | undefined) {
  const { user } = useAuth();
  const selfId = user?.id;
  const [peerInCall, setPeerInCall] = useState(false);

  useEffect(() => {
    if (!selfId || !peerId || selfId === peerId) {
      setPeerInCall(false);
      return;
    }
    const roomId = [selfId, peerId].sort().join("_");
    const topic = callTopic(roomId);
    // The other participant's presence key is their user id; our own key is
    // suffixed so it never counts as a peer.
    const readPresence = (channel: RealtimeChannel) => {
      const state = channel.presenceState() as Record<string, unknown>;
      return Object.keys(state).some((key) => key !== selfId && !key.startsWith(selfId));
    };

    // The call screen and the incoming-call ringer use this same topic. Reading
    // the live channel beats subscribing again: supabase-js would hand back that
    // instance and throw on a second subscribe(), which used to take the whole
    // page down. Presence handlers can be added to a joined channel, so this
    // still works — and cleanup must NOT remove a channel we do not own.
    const existing = findJoinedChannel(supabase, topic);
    if (existing) {
      const sync = () => setPeerInCall(readPresence(existing));
      sync();
      existing.on("presence", { event: "sync" }, sync);
      existing.on("presence", { event: "join" }, sync);
      existing.on("presence", { event: "leave" }, sync);
      return;
    }

    const channel = supabase.channel(topic, {
      config: { broadcast: { self: false, ack: false }, presence: { key: `${selfId}:watcher` } },
    });

    channel
      .on("presence", { event: "sync" }, () => setPeerInCall(readPresence(channel)))
      .on("presence", { event: "join" }, () => setPeerInCall(readPresence(channel)))
      .on("presence", { event: "leave" }, () => setPeerInCall(readPresence(channel)));
    subscribeSafely(channel, (status) => {
      if (status === "SUBSCRIBED") setPeerInCall(readPresence(channel));
    });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [selfId, peerId]);

  return peerInCall;
}
