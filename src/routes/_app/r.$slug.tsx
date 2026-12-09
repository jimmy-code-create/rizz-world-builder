import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Shield, UserMinus, UserX, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  listRealmMembers,
  kickRealmMember,
  banRealmMember,
  setRealmMemberRole,
  type Realm,
  type RealmMember as RealmMemberRow,
  type RealmRoom,
  type RealmRoomKind,
  type RealmMessage,
} from "@/lib/realms";
import { supabase } from "@/integrations/supabase/client";
import { untypedFrom } from "@/lib/untyped-db";
import { useAuth } from "@/lib/auth";
import {
  fetchRealmBySlug,
  fetchRealmMessages,
  fetchRealmMessageById,
  sendRealmMessage,
  joinRealm,
  leaveRealm,
  isRealmMember,
  fetchRealmRooms,
  fetchRealmRoomMessages,
  sendRealmRoomMessage,
  createRealmRoom,
  createRealmInvite,
  deleteRealm,
  setRealmRoomLock,
  deleteRealmRoom,
  fetchRealmCategories,
  createRealmCategory,
  renameRealmCategory,
  deleteRealmCategory,
  updateRealmRoom,
  reorderRealmRooms,
  displayRoomName,
  type RealmCategory,
} from "@/lib/realms";
import {
  useRealmVoiceChannels,
  useVoiceCallContext,
  useVoiceSpeaking,
  type CallParticipantRow,
} from "@/components/voice/VoiceCallProvider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ArrowLeft,
  Bot as BotIcon,
  ChevronDown,
  CornerUpLeft,
  Flag,
  Hash,
  Lock,
  Maximize2,
  Megaphone,
  Coins,
  LogOut,
  MessageSquare,
  MessagesSquare,
  Mic,
  MicOff,
  Pencil,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Trophy,
  Trash2,
  UserCog,
  UserPlus,
  Copy,
  Volume2,
  Forward,
  MoreHorizontal,
  SmilePlus,
} from "lucide-react";
import { ShareToChatSheet } from "@/components/share/ShareToChatSheet";
import { shareDraftForMessage, type ShareDraft } from "@/lib/share-to-chat";
import { toast } from "@/lib/toast";
import { hapticSend } from "@/lib/haptics";
import { compressChatImage } from "@/lib/chat-media";
import { RealmComposer, type RealmComposerHandle } from "@/components/chat/RealmComposer";
import { asChatFileCard, type ChatFileDraft } from "@/lib/chat-files";
import { chatUploadLimitBytes } from "@/lib/purify";
import { MessageActionMenu } from "@/components/chat/MessageActionMenu";
import { SwipeableMessage } from "@/components/chat/SwipeToReply";
import { ReplyQuote } from "@/components/chat/ReplyQuote";
import { replyPreviewText } from "@/lib/chat-reply";
import { ReactionChips, burstOverMessage } from "@/components/chat/ReactionChips";
import { DateSeparator, dayKey } from "@/components/chat/DateSeparator";
import { reactionHaptic } from "@/components/chat/ReactionBurst";
import { MessageLinkPreviews } from "@/components/chat/LinkPreviews";
import { useHiddenLinkPreviews } from "@/lib/link-preview";
import { AvatarWithStatus, CustomStatusLine, PresenceWord } from "@/components/presence/StatusDot";
import { publicCustomStatus, statusLabel, usePresenceMap } from "@/lib/presence";
import { deniedChannelsOf, useChannelPermissions, useMyRealmRole } from "@/lib/realm-permissions";
import { canModerateRealm } from "@/lib/realm-roles";
import { Pin, PinOff } from "lucide-react";
import { PinnedBar, PinnedListSheet, PinBadge, SystemLine } from "@/components/chat/PinnedMessages";
import { togglePin, usePinnedMessages, type PinnedMessageDetails } from "@/lib/pins";
import { useChatReactions } from "@/lib/useChatReactions";
import { useMediaViewer } from "@/components/media/useMediaViewer";
import { DOUBLE_TAP_REACTION } from "@/lib/reactions";
import { GifContent } from "@/components/GifContent";
import { MarkdownText } from "@/components/MarkdownText";
import { ChatMessageMedia } from "@/components/chat/ChatMessageMedia";
import { ChatFileCardView } from "@/components/chat/ChatFileCard";
import { nameColorFor } from "@/lib/chat-appearance";
import { isMediaPlaceholderText, renderGifSegments } from "@/lib/gif-content";
import { renderTextWithCatEmoji } from "@/lib/cat-emoji-text";
import { EmbedList } from "@/components/chat/Embed";
import { SharedPostCards } from "@/components/chat/SharedPostCards";
import { withoutShareLinks } from "@/lib/share-links";
import type { EmbedData } from "@/lib/embeds";
import { renderCaptionWithTags } from "@/lib/hashtags";
import { BotBadge } from "@/components/bots/BotBadge";
import { parseSlashCommand } from "@/lib/bot-commands";
import { runBotCommand, useRealmSlashCommands } from "@/lib/bots";
import { moderateDeleteMessage, reportRealmMessage } from "@/lib/realm-settings";
import { useMentionLabels } from "@/lib/mention-tokens";
import { scrollChatToLatest } from "@/lib/chat-scroll";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PollCard } from "@/components/chat/PollCard";
import { TrackCard } from "@/components/chat/TrackCard";
import { ThreadSheet } from "@/components/chat/ThreadSheet";

import { LevelsSheet } from "@/components/chat/LevelsSheet";
import { VoiceChannelMusic } from "@/components/chat/VoiceChannelMusic";
import { ScheduleDialog } from "@/components/chat/ScheduleDialog";
import { PollDialog } from "@/components/chat/PollDialog";
import { RealmEmojiPicker } from "@/components/chat/RealmEmojiPicker";
import { ReactionRoleDialog } from "@/components/chat/ReactionRoleDialog";
import { Gamepad2, Music as MusicIcon } from "lucide-react";
import {
  RealmProfilePreviewDialog,
  type RealmProfilePreviewUser,
} from "@/components/realms/RealmProfilePreviewDialog";
import type { PollCard as PollCardPayload } from "@/lib/realm-polls";
import { threadLabel } from "@/lib/realm-threads";
import { flushDueScheduledMessages } from "@/lib/realm-schedule";
import { isMusicCommand, runMusicCommand } from "@/lib/music";
import { VOICE_BOT_COMMANDS, voiceBotCommand } from "@/lib/voice-bot-commands";
import { setGameBotHidden } from "@/lib/call-bots";
import { setMusicBotDismissed } from "@/components/voice/MusicBotInCall";
import { rolesForMessage, useReactionRoles } from "@/lib/reaction-roles";
import { fetchRealmEmoji, realmEmojiKey, splitEmojiSegments } from "@/lib/realm-emoji";
import { useJoinedEmoji } from "@/lib/emoji-shared";
import { RealmEmojiImage } from "@/components/emoji/RealmEmojiImage";
import { emojiTextClass } from "@/lib/text-size";
import { TypingIndicator } from "@/components/chat/TypingIndicator";
import { useChatTyping } from "@/lib/use-chat-typing";
import { RealmForum } from "@/components/forum/RealmForum";
import { RealmChannelHub, RealmRail } from "@/components/realms/RealmChannelHub";
import { ChatSlideScreen, useChatSlideClose } from "@/components/chat/ChatSlideScreen";
import { RealmChannelsManager } from "@/components/realms/RealmChannelsManager";
import { RealmSearchPage } from "@/components/realms/RealmSearchPage";
import { rememberChannel, rememberedChannel } from "@/lib/realm-hub-memory";
import { goRealmPage } from "@/lib/realm-page-transition";

const TYPE_ICON = {
  text: Hash,
  announcement: Megaphone,
  voice: Mic,
  drops: Coins,
  forum: MessagesSquare,
};

/** Member lists paginate instead of mounting every row of a big realm at once. */
const MEMBER_PAGE_SIZE = 25;
// Chat renders only the newest window; older messages page in on demand.
// (Unbounded AnimatePresence lists + per-row presence queries were the realm lag.)
const MESSAGE_PAGE_SIZE = 80;

type RealmChannelCall = {
  room: { id: string; realm_room_id: string | null; host_id: string; title: string };
  participants: CallParticipantRow[];
};

export const Route = createFileRoute("/_app/r/$slug")({
  // A channel, or a forum thread inside one, is addressable: the room and post
  // live in the URL so a link lands where it was meant to.
  validateSearch: (
    search: Record<string, unknown>,
  ): { room?: string; post?: string; message?: string; channels?: string; panel?: string } => ({
    room: typeof search.room === "string" && search.room ? search.room : undefined,
    // A realm opened from the rooms list always lands on its channel page,
    // even if this device still remembers a channel in it.
    channels: search.channels === "1" ? "1" : undefined,
    post: typeof search.post === "string" && search.post ? search.post : undefined,
    // A mention notification points at one message: open its channel and land on it.
    message: typeof search.message === "string" && search.message ? search.message : undefined,
    // A quick action on the server menu screen (levels, members, search,
    // channels) opens on top of the realm, then this param is cleared.
    panel: typeof search.panel === "string" && search.panel ? search.panel : undefined,
  }),
  // The slug is an address, not a name. The loaded realm names the tab below.
  head: () => ({ meta: [{ title: "Realm · RIZZ" }] }),
  component: RealmPage,
});

function RealmPage() {
  const { slug } = Route.useParams();
  const search = Route.useSearch();
  const { user, profile: myProfile } = useAuth();
  const myUsername = myProfile?.username?.toLowerCase();
  const myUserId = user?.id;

  const [previewUser, setPreviewUser] = useState<RealmProfilePreviewUser | null>(null);
  const rowPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rowPressOrigin = useRef<{ x: number; y: number } | null>(null);

  const clearRowTimer = () => {
    if (rowPressTimer.current) {
      clearTimeout(rowPressTimer.current);
      rowPressTimer.current = null;
    }
    rowPressOrigin.current = null;
  };

  const qc = useQueryClient();
  const nav = useNavigate();
  // The header sits inside the shared transition, so its back arrow can play
  // the same slide-out as the swipe.
  const closeChat = useChatSlideClose();
  // Opening a realm from the rooms list already has its row in cache. Seeding
  // this query paints the header and starts the channels, members and messages
  // in the same tick instead of waiting a round trip for the realm id.
  const realm = useQuery({
    queryKey: ["realm", slug],
    queryFn: () => fetchRealmBySlug(slug),
    placeholderData: () =>
      (qc.getQueryData<Realm[]>(["realms"]) ?? []).find((row) => row.slug === slug),
    staleTime: 5 * 60_000,
  });
  const messages = useQuery({
    queryKey: ["realm-messages", realm.data?.id],
    queryFn: () => fetchRealmMessages(realm.data!.id),
    enabled: !!realm.data,
  });
  const [joined, setJoined] = useState(false);
  const [sending, setSending] = useState(false);
  // The composer owns its text. The route keeps only a handle (for the emoji
  // manager and profile mentions) and a snapshot for the schedule dialog.
  const composerRef = useRef<RealmComposerHandle | null>(null);
  const [scheduleDraft, setScheduleDraft] = useState("");
  const [openMessageId, setOpenMessageId] = useState<string | null>(null);
  // Which pane the message menu opens on: the hover smiley goes straight to
  // reactions, every other gesture starts on the actions.
  const [openMessageView, setOpenMessageView] = useState<"actions" | "reactions">("actions");
  const [membersOpen, setMembersOpen] = useState(false);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  // Which pane is on screen. The channel list is always mounted underneath;
  // `chatOpen` is whether the channel chat is pushed over it. `?channels=1`
  // (a tap in the rooms list) starts on the list, a `?room=` link on the chat.
  const [chatOpen, setChatOpen] = useState(() => search.channels !== "1" && !!search.room);
  // The Channels page: create, group, reorder, rename and delete channels.
  const [channelsManagerOpen, setChannelsManagerOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [visibleMembers, setVisibleMembers] = useState(MEMBER_PAGE_SIZE);
  const [messageLimit, setMessageLimit] = useState(MESSAGE_PAGE_SIZE);
  const [pinsOpen, setPinsOpen] = useState(false);
  const [pinIndex, setPinIndex] = useState(0);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  // The message being quoted in the composer, shared by every channel and room.
  const [replyTo, setReplyTo] = useState<{
    id: string;
    body: string;
    author: string;
    attachmentUrl: string | null;
  } | null>(null);
  const [missingReplies, setMissingReplies] = useState<Set<string>>(() => new Set());
  const [unpinningId, setUnpinningId] = useState<string | null>(null);
  // The one message opened full size from the long-press menu.
  const [viewingMessage, setViewingMessage] = useState<{
    author: string;
    avatarUrl: string | null;
    time: string;
    body: string;
    attachmentUrl: string | null;
    embeds?: EmbedData[] | null;
  } | null>(null);
  // Phase 5: search, levels, threads, scheduling, polls, emoji, reaction roles.
  const [searchOpen, setSearchOpen] = useState(false);
  const [levelsOpen, setLevelsOpen] = useState(false);
  // Forward uses the same picker posts, reels and DMs use.
  const [forwardDraft, setForwardDraft] = useState<ShareDraft | null>(null);
  const [threadRoot, setThreadRoot] = useState<{
    id: string;
    body: string;
    author: string | null;
  } | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [reactionRoleMessageId, setReactionRoleMessageId] = useState<string | null>(null);
  const [showVoiceChat, setShowVoiceChat] = useState(false);

  const members = useQuery({
    queryKey: ["realm-members", realm.data?.id],
    enabled: !!realm.data?.id,
    queryFn: () => listRealmMembers(realm.data!.id),
    staleTime: 60_000,
  });

  const rooms = useQuery({
    queryKey: ["realm-rooms", realm.data?.id],
    // Readable without joining: the channel list is how someone decides to join.
    enabled: !!realm.data,
    queryFn: () => fetchRealmRooms(realm.data!.id),
    // The rooms subscription below keeps this current.
    staleTime: 60_000,
  });

  // Owner-made channel headings. A database without the categories migration
  // answers with an empty list, so the page keeps its built-in groups.
  const categories = useQuery({
    queryKey: ["realm-categories", realm.data?.id],
    enabled: !!realm.data,
    queryFn: () => fetchRealmCategories(realm.data!.id),
    staleTime: 60_000,
  });

  const activeRoom = (rooms.data ?? []).find((r) => r.id === activeRoomId) ?? null;
  const currentRoom = activeRoom ?? (rooms.data ?? []).find((room) => room.is_default) ?? null;

  // The URL should name the channel the header shows. A realm opened from the
  // rooms list arrives as `?channels=1` (start on the channel page); once the
  // default room resolves, add it so the address and the UI agree.
  useEffect(() => {
    if (search.channels !== "1" || !currentRoom || search.room) return;
    void nav({
      to: "/r/$slug",
      params: { slug },
      search: { ...search, room: currentRoom.name },
      replace: true,
    });
  }, [search.channels, search.room, currentRoom?.name, slug]);

  // Tabs take the realm's own name, never its slug.
  useEffect(() => {
    if (typeof document === "undefined" || !realm.data?.name) return;
    const channel = currentRoom ? ` · #${displayRoomName(currentRoom.name)}` : "";
    document.title = `${displayRoomName(realm.data.name)}${channel} · RIZZ`;
  }, [realm.data?.name, currentRoom?.name]);
  const typingMembers = members.data ?? [];
  const realmTyping = useChatTyping(
    joined && realm.data && activeRoom?.kind !== "voice" && activeRoom?.kind !== "forum"
      ? `typing:realm:${realm.data.id}:${activeRoomId ?? "main"}` : null,
    user?.id ?? null,
    typingMembers.map((member) => member.user_id),
  );
  const typingNames = realmTyping.typerIds.map((id) => {
    const member = typingMembers.find((entry) => entry.user_id === id);
    return member?.profile?.display_name || member?.profile?.username || "Someone";
  });


  // A quote belongs to the conversation it was started in; switching channels
  // must never leave it dangling over a different room. This sits above the
  // loading/not-found returns so the hook order never changes.
  useEffect(() => {
    setReplyTo(null);
  }, [activeRoomId, activeRoom?.kind, realm.data?.id]);

  // Leaving the chat must also put the keyboard away. The composer unmounts
  // with the screen, but a focused field can keep the keyboard up over the
  // channel list, which then has no input to type into.
  useEffect(() => {
    if (chatOpen) return;
    const active = document.activeElement as HTMLElement | null;
    if (!active) return;
    if (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable) {
      active.blur();
    }
  }, [chatOpen]);

  // Navigating out of the realm unmounts this page while the composer may
  // still hold focus; close the keyboard with it.
  useEffect(
    () => () => {
      const active = document.activeElement as HTMLElement | null;
      if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)) {
        active.blur();
      }
    },
    [],
  );

  /**
   * The realm overlays (channel list, server menu) are one history entry.
   *
   * Opening either pushes a marker state, so Android back and browser back close
   * the sheet before the page navigates; closing from the UI clears that marker
   * in place, so the back stack never collects dead entries.
   */
  const markOverlayHistory = () => {
    if (typeof window === "undefined" || window.history.state?.realmOverlay) return;
    window.history.pushState({ ...(window.history.state ?? {}), realmOverlay: true }, "");
  };
  const clearOverlayHistory = () => {
    if (typeof window === "undefined" || !window.history.state?.realmOverlay) return;
    // Replace instead of going back: picking a channel also rewrites this
    // entry, and a `back()` here would restore the previous channel's URL
    // under the newly opened one.
    window.history.replaceState({ ...window.history.state, realmOverlay: undefined }, "");
  };
  const openChannelHub = () => {
    // The channel list is the page itself now, so showing it is not an overlay
    // entry: pushing one would make back need two taps to leave the realm.
    setChannelsManagerOpen(false);
    setSearchOpen(false);
    setChatOpen(false);
  };
  const openServerMenu = () => {
    // One full-screen surface at a time: the menu screen never opens over the
    // channel manager or the search page.
    setChannelsManagerOpen(false);
    setSearchOpen(false);
    goRealmPage(() => nav({ to: "/r/$slug/menu", params: { slug } }));
  };

  useEffect(() => {
    if (!channelsManagerOpen) return;
    setSearchOpen(false);
    // The channel list is a full page of its own; the manager replaces it.
    setChatOpen(true);
  }, [channelsManagerOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    setChannelsManagerOpen(false);
  }, [searchOpen]);
  const closeRealmOverlays = () => {
    setChannelsManagerOpen(false);
    setSearchOpen(false);
    setLevelsOpen(false);
    setMembersOpen(false);
    clearOverlayHistory();
  };
  useEffect(() => {
    // The channel list is the page, not an overlay, so browser back leaves the
    // realm instead of toggling a sheet. Only menus and panel sheets close here.
    const onPop = () => {
      setChannelsManagerOpen(false);
      setSearchOpen(false);
      setLevelsOpen(false);
      setMembersOpen(false);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // `?panel=` is how the server menu screen hands a quick action back to the
  // realm (levels, members, search, channels). Open it once, clean the URL,
  // then push the same overlay history marker the old server menu used, so
  // browser/phone back closes the sheet before it leaves the realm.
  useEffect(() => {
    const panel = search.panel;
    if (!panel) return;
    if (panel === "levels") setLevelsOpen(true);
    else if (panel === "members") setMembersOpen(true);
    else if (panel === "search") setSearchOpen(true);
    else if (panel === "channels") {
      setChatOpen(true);
      setChannelsManagerOpen(true);
    } else return;
    void nav({
      to: "/r/$slug",
      params: { slug },
      search: {
        room: search.room,
        channels: search.channels,
        post: search.post,
        message: search.message,
      },
      replace: true,
    }).then(() => markOverlayHistory());
    // Only the panel param decides this once; the rest of the search must not
    // re-run it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.panel]);

  // Channels-first entry: a member who lands in a realm with no channel chosen
  // yet gets the Discord-style hub once, so the room list is the first thing
  // they see. After they pick a channel the choice is remembered.
  const hubIntroducedFor = useRef<string | null>(null);
  useEffect(() => {
    const realmId = realm.data?.id;
    if (!joined || !realmId || !rooms.data || hubIntroducedFor.current === realmId) return;
    hubIntroducedFor.current = realmId;
    // A link that names a channel goes straight to it; tapping a realm in the
    // rooms list (`?channels=1`) always opens the channel page first, and so
    // does landing on a realm with no channel chosen yet.
    if (search.channels === "1" || (!activeRoomId && !search.room)) openChannelHub();
    // `openChannelHub` is stable enough for this one-shot guard.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined, realm.data?.id, rooms.data, activeRoomId]);
  const textRooms = (rooms.data ?? []).filter((r) => r.kind !== "voice");
  const voiceRoomsList = (rooms.data ?? []).filter((r) => r.kind === "voice");

  // Voice calls live in the root provider so they keep running across pages.
  const {
    call: activeCall,
    joinChannel,
    busy: joiningVoice,
    openView: openCallView,
  } = useVoiceCallContext();
  const speakingUserIds = useVoiceSpeaking();
  const channelCalls = useRealmVoiceChannels(realm.data?.id);
  const channelCallsByRoom = new Map<string, RealmChannelCall>(
    ((channelCalls.data ?? []) as RealmChannelCall[]).map((entry) => [
      entry.room.realm_room_id ?? "",
      entry,
    ]),
  );
  const activeChannelPeople =
    activeRoom?.kind === "voice" ? (channelCallsByRoom.get(activeRoom.id)?.participants ?? []) : [];

  const roomMessages = useQuery({
    queryKey: ["realm-room-messages", activeRoomId],
    enabled: !!activeRoomId && activeRoom?.kind !== "voice",
    queryFn: () => fetchRealmRoomMessages(activeRoomId!),
  });

  // The role comes from realm_role_of(), which answers even while the member
  // list is still loading — that list is what used to hide moderation for the
  // owner and make the permissions page look like a dead tap. Ownership is also
  // readable straight off the realm row.
  const roleQuery = useMyRealmRole(realm.data?.id);
  const myRole =
    roleQuery.role ??
    (members.data ?? []).find((m) => m.user_id === user?.id)?.role ??
    (realm.data?.owner_id && realm.data.owner_id === user?.id ? "owner" : null);
  const canModerate = canModerateRealm(myRole, realm.data?.owner_id, user?.id);
  const endRef = useRef<HTMLDivElement>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  // Whether the transcript should keep following new messages. Reset true on a
  // channel switch and whenever the reader returns to the bottom.
  const stickToBottomRef = useRef(true);

  const membershipCheckedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!realm.data || !user) return;
    // The member list already answers this for a joined realm. Asking the
    // server again would keep the composer disabled until a second round trip.
    const known = (members.data ?? []).find((member) => member.user_id === user.id);
    if (known) {
      setJoined(true);
      return;
    }
    // One lookup per realm+member, not one per member-list refresh.
    const checkKey = `${realm.data.id}:${user.id}`;
    if (membershipCheckedRef.current === checkKey) return;
    membershipCheckedRef.current = checkKey;
    void isRealmMember(realm.data.id, user.id).then((member) => {
      setJoined(member);
      // A realm opened from Discover is not joined yet: the channel page has
      // nothing to show there, so it steps aside for the join screen.
      if (!member) setChatOpen(false);
    });
  }, [realm.data?.id, user?.id, members.data]);

  // One socket per realm, not one per channel switch, and new rows are patched
  // into the open list instead of invalidating it. A single incoming message
  // used to refetch the whole 100-row window (twice, with sender and bot
  // joins) and re-render every row.
  useEffect(() => {
    const realmId = realm.data?.id;
    if (!realmId) return;
    const keyFor = (roomId?: string | null) =>
      roomId ? ["realm-room-messages", roomId] : ["realm-messages", realmId];

    const channel = supabase
      .channel(`realm-messages-${realmId}-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `realm_id=eq.${realmId}` },
        (payload) => {
          const row = (payload as unknown as { new: RealmMessage }).new;
          if (!row?.id) return;
          const key = keyFor(row.realm_room_id);
          const cached = qc.getQueryData<RealmMessage[]>(key);
          if (!cached) {
            // The first page is still in flight; it already includes this row.
            void qc.invalidateQueries({ queryKey: key });
            return;
          }
          if (cached.some((message) => message.id === row.id)) return;
          // The realtime row has no joined profile. The member list we already
          // hold does, so the message renders complete on the next frame.
          const member = row.sender_id
            ? qc
                .getQueryData<RealmMemberRow[]>(["realm-members", realmId])
                ?.find((entry) => entry.user_id === row.sender_id)
            : undefined;
          const withAuthor = member?.profile ? { ...row, sender: member.profile } : row;
          qc.setQueryData<RealmMessage[]>(key, (list = []) => {
            if (list.some((message) => message.id === row.id)) return list;
            const next = [...list, withAuthor];
            // Keep the live window bounded; older rows still page in above it.
            return next.length > MESSAGE_PAGE_SIZE * 2
              ? next.slice(next.length - MESSAGE_PAGE_SIZE * 2)
              : next;
          });
          // Bots and webhooks have no sender profile: fetch that one row once
          // so its name, avatar and embeds are the joined ones.
          if (!member?.profile) {
            void fetchRealmMessageById(row.id)
              .then((fetched) => {
                if (!fetched) return;
                qc.setQueryData<RealmMessage[]>(key, (list = []) =>
                  list.map((message) => (message.id === fetched.id ? fetched : message)),
                );
              })
              .catch(() => {
                // The row still renders from the payload.
              });
          }
        },
      )
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, (payload) => {
        const row = (payload as { old: Partial<RealmMessage> }).old;
        // Without REPLICA IDENTITY FULL a delete only carries the id, so we
        // cannot tell which list it belonged to: refetch this realm's lists.
        if (!row?.id || row.realm_room_id === undefined) {
          void qc.invalidateQueries({ queryKey: ["realm-messages", realmId] });
          void qc.invalidateQueries({ queryKey: ["realm-room-messages"] });
          return;
        }
        const key = keyFor(row.realm_room_id);
        if (!qc.getQueryData<RealmMessage[]>(key)) return;
        qc.setQueryData<RealmMessage[]>(key, (list = []) =>
          list.filter((message) => message.id !== row.id),
        );
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [realm.data?.id, qc]);

  // Socket death on mobile must not strand the room: resync on return
  // (the app disables focus-refetch globally, so stale rooms sat until a
  // manual refresh).
  useEffect(() => {
    const sync = () => {
      if (document.visibilityState !== "visible") return;
      if (activeRoomId) {
        void qc.invalidateQueries({ queryKey: ["realm-room-messages", activeRoomId] });
      } else if (realm.data?.id) {
        void qc.invalidateQueries({ queryKey: ["realm-messages", realm.data.id] });
      }
    };
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, [activeRoomId, realm.data?.id, qc]);

  // Default to the room the link named, then the channel this device last had
  // open in this realm, then the realm's default room.
  useEffect(() => {
    if (activeRoomId) return;
    const list = rooms.data ?? [];
    if (list.length === 0) return;
    // Deep links may name a room by id (`?room=<uuid>`) or by channel name,
    // which is what `/r/<realm>/<channel>` redirects to.
    const slug = (value: string) => value.trim().toLowerCase().replace(/\s+/g, "-");
    const linked = search.room
      ? (list.find((r) => r.id === search.room) ??
        list.find((r) => slug(r.name) === slug(search.room!)))
      : undefined;
    const remembered = rememberedChannel(realm.data?.id, list);
    const rememberedRoom = remembered ? list.find((r) => r.id === remembered) : undefined;
    const def = linked ?? rememberedRoom ?? list.find((r) => r.is_default) ?? list[0];
    setActiveRoomId(def.id);
  }, [rooms.data, activeRoomId, search.room, realm.data?.id]);

  /**
   * Switching channel writes the choice to the URL, so a channel — and a forum
   * thread inside it — can be shared, reloaded or opened from a notification.
   */
  const selectRoom = (roomId: string) => {
    setActiveRoomId(roomId);
    // A channel chosen from the list is a push: the list shifts back and dims
    // while the chat slides in over it.
    setChatOpen(true);
    // The hub reopens on this channel next time, on this device.
    rememberChannel(realm.data?.id, roomId);
    void nav({ to: "/r/$slug", params: { slug }, search: { room: roomId }, replace: true });
  };

  // Follow the newest message only while the reader is at the bottom. The old
  // version smooth-scrolled the list on every realtime delivery, even when the
  // reader was halfway up the history: a layout animation per message.
  useEffect(() => {
    stickToBottomRef.current = true;
  }, [activeRoomId, chatOpen]);
  useEffect(() => {
    if (!stickToBottomRef.current) return;
    const scroller = messageListRef.current;
    if (!scroller) return;
    const frame = requestAnimationFrame(() => {
      if (stickToBottomRef.current) scroller.scrollTop = scroller.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [messages.data, roomMessages.data, activeRoomId, chatOpen]);

  // Every hook must run before the guards below. Calling them after an early
  // return makes React throw "Rendered more hooks than during the previous
  // render" as soon as the realm query resolves, which blanked this page.
  const messageRows =
    activeRoomId && activeRoom?.kind !== "voice"
      ? (roomMessages.data ?? [])
      : (messages.data ?? []);
  // Newest window only; the room resets the window when switching channels.
  useEffect(() => {
    setMessageLimit(MESSAGE_PAGE_SIZE);
  }, [activeRoomId]);
  const visibleRows =
    messageRows.length > messageLimit
      ? messageRows.slice(messageRows.length - messageLimit)
      : messageRows;
  const hiddenCount = messageRows.length - visibleRows.length;

  // The pictures already in this channel, newest first. The composer's `+`
  // opens on them, so a photo everyone has already seen is one tap to send
  // again instead of a trip through the device picker.
  const recentPhotos = useMemo(() => {
    const seen = new Set<string>();
    const out: { id: string; url: string }[] = [];
    for (let i = messageRows.length - 1; i >= 0 && out.length < 12; i -= 1) {
      const message = messageRows[i] as {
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
  }, [messageRows]);
  const messageIds = useMemo(
    () => messageRows.map((message: { id: string }) => message.id),
    [messageRows],
  );
  const myMessageIds = useMemo(
    () =>
      messageRows
        .filter((message: { sender_id: string | null }) => message.sender_id === user?.id)
        .map((message: { id: string }) => message.id),
    [messageRows, user?.id],
  );
  const reactions = useChatReactions("realm", messageIds, { myMessageIds });
  // The welcome card's "Say hi" button opens the new member's profile. All we
  // get is the id, so fetch just enough for the card header; the card loads
  // the rest itself and degrades gracefully when the profile is missing.
  async function openMemberCard(userId: string) {
    let profile: {
      username?: string | null;
      display_name?: string | null;
      avatar_url?: string | null;
      accent_color?: string | null;
    } | null = null;
    try {
      const { data } = await supabase
        .from("profiles")
        .select("username, display_name, avatar_url, accent_color")
        .eq("id", userId)
        .maybeSingle();
      profile = data ?? null;
    } catch {
      // The card falls back to what it can fetch itself.
    }
    setPreviewUser({
      userId,
      username: profile?.username ?? "member",
      displayName: profile?.display_name || profile?.username || "Member",
      avatarUrl: profile?.avatar_url ?? null,
      accentColor: profile?.accent_color ?? null,
      realmId: realm.data?.id ?? null,
    });
  }
  // Members and voice participants share one presence request.
  const presence = usePresenceMap([
    ...(members.data ?? []).map((member) => member.user_id),
    ...activeChannelPeople.map((person) => person.user_id),
  ]);
  // Pins for the channel on screen, live for everyone in the realm.
  const pinned = usePinnedMessages(realm.data?.id, activeRoomId ?? null);
  const pins = pinned.pins;
  const pinnedIds = new Set(pins.map((pin) => pin.message_id));
  const removedPreviews = useHiddenLinkPreviews("realm", messageIds);
  const media = useMediaViewer();
  // Phase 5 data: reaction roles and this realm's custom emoji. Both feed the
  // message list (the reaction-role menu and `:name:` expansion).
  const reactionRoles = useReactionRoles(realm.data?.id);
  const emojiList = useQuery({
    queryKey: realmEmojiKey(realm.data?.id),
    enabled: !!realm.data,
    queryFn: () => fetchRealmEmoji(realm.data!.id),
  });
  const emojiByName = new Map((emojiList.data ?? []).map((entry) => [entry.name, entry.url]));
  const emojiNames = new Set(emojiByName.keys());
  // Tokens written by the shared picker are `<:name:id>`, so a message can use
  // an emoji from any realm the viewer belongs to — not only this channel's.
  const joinedEmoji = useJoinedEmoji();
  const joinedEmojiById = useMemo(
    () => new Map((joinedEmoji.data ?? []).map((row) => [row.id, row])),
    [joinedEmoji.data],
  );
  const [lockingRoomId, setLockingRoomId] = useState<string | null>(null);
  // Who may type where, shared by the moderation sheet and the composer.
  const channelPermissions = useChannelPermissions(realm.data?.id);
  // Slash commands offered in the channel on screen. Bots live in realms only:
  // the room id is null for the realm's own channel, and the API re-checks the
  // realm before running anything.
  const slashRoomId = activeRoomId && activeRoom?.kind !== "voice" ? activeRoomId : null;
  const realmCommands = useRealmSlashCommands(realm.data?.id, slashRoomId);
  // `<@userId>` tokens in any visible message resolve to a username once.
  const mentionLabels = useMentionLabels(
    (messageRows as { body?: string }[]).map((row) => row.body),
  );
  // Webhook-bot identity rows for messages carrying webhook_bot_id (one query
  // for the visible list; missing table before the migration => empty map).
  const webhookBotIds = useMemo(
    () =>
      [
        ...new Set(
          (messageRows as { webhook_bot_id?: string }[])
            .map((row) => row.webhook_bot_id)
            .filter(Boolean),
        ),
      ] as string[],

    [messageRows],
  );
  const webhookBots = useQuery({
    queryKey: ["webhook-bot-rows", webhookBotIds],
    enabled: webhookBotIds.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Record<string, { name: string; avatar_url: string | null }>> => {
      try {
        const { data, error } = await untypedFrom(supabase)("realm_bots")
          .select("id, name, avatar_url")
          .in("id", webhookBotIds);
        if (error) throw error;
        return Object.fromEntries(
          ((data ?? []) as Array<{ id: string; name: string; avatar_url: string | null }>).map(
            (b) => [b.id, b],
          ),
        );
      } catch {
        return {};
      }
    },
  });
  const webhookBotMap = webhookBots.data ?? {};
  // The lock reaches everybody live: realm_rooms is in the realtime publication.
  useEffect(() => {
    if (!realm.data) return;
    const realmId = realm.data.id;
    const channel = supabase
      .channel(`realm-rooms-${realmId}-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "realm_rooms", filter: `realm_id=eq.${realmId}` },
        () => {
          void qc.invalidateQueries({ queryKey: ["realm-rooms", realmId] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [realm.data, qc]);

  // Scheduled messages have no cron: flush whatever is due whenever this realm
  // is on screen, then let realtime deliver the result to everyone.
  useEffect(() => {
    const realmId = realm.data?.id;
    if (!realmId) return;
    void flushDueScheduledMessages()
      .then((sent) => {
        if (sent > 0) {
          void qc.invalidateQueries({ queryKey: ["realm-messages", realmId] });
          void qc.invalidateQueries({ queryKey: ["realm-room-messages"] });
        }
      })
      .catch(() => {
        // A failed flush only delays a scheduled message until the next visit.
      });
  }, [realm.data?.id, qc]);

  /** Jumps to a message and flashes it briefly. */
  const jumpToMessage = (messageId: string) => {
    window.setTimeout(() => {
      document
        .getElementById(`msg-${messageId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightId(messageId);
      // Long enough for the soft wash to finish its 2.2s fade before the class
      // is dropped, so the row never snaps back mid-animation.
      window.setTimeout(
        () => setHighlightId((current) => (current === messageId ? null : current)),
        2300,
      );
    }, 50);
  };

  /** A quoted message may sit outside the loaded window: load it, then jump. */
  const jumpToReply = async (messageId: string) => {
    const loaded = activeRoomId ? (roomMessages.data ?? []) : (messages.data ?? []);
    if (!loaded.some((row: { id: string }) => row.id === messageId)) {
      try {
        const fetched = await fetchRealmMessageById(messageId);
        if (!fetched) {
          setMissingReplies((current) => new Set(current).add(messageId));
          return;
        }
        const key = fetched.realm_room_id
          ? ["realm-room-messages", fetched.realm_room_id]
          : ["realm-messages", realm.data?.id];
        qc.setQueryData<RealmMessage[]>(key, (current = []) =>
          [...current, fetched].sort((a, b) =>
            String(a.created_at).localeCompare(String(b.created_at)),
          ),
        );
        // The window is capped at MESSAGE_PAGE_SIZE; reveal every row we now
        // hold so the fetched original is actually in the DOM to jump to.
        setMessageLimit((current) => Math.max(current, messageRows.length + 1));
      } catch {
        setMissingReplies((current) => new Set(current).add(messageId));
        return;
      }
    }
    const jumpWhenRendered = (attempt = 0) => {
      if (document.getElementById(`msg-${messageId}`)) {
        jumpToMessage(messageId);
        return;
      }
      if (attempt < 20) window.setTimeout(() => jumpWhenRendered(attempt + 1), 50);
    };
    jumpWhenRendered();
  };

  // Deep link from a mention: resolve the message's channel first (it may be a
  // channel you are not currently looking at), then jump once the row exists.
  //
  // This sits ABOVE the loading/not-found returns on purpose. A hook after an
  // early return is React #310 ("Rendered more hooks than during the previous
  // render"): the skeleton passage ran fewer hooks than the loaded passage and
  // the route crashed the moment the realm arrived.
  const deepLinkedRef = useRef<string | null>(null);
  useEffect(() => {
    const target = search.message;
    if (!target || deepLinkedRef.current === target || !realm.data?.id) return;
    let cancelled = false;
    void supabase
      .from("messages")
      .select("id,realm_id,realm_room_id")
      .eq("id", target)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data || data.realm_id !== realm.data?.id) return;
        if (data.realm_room_id && data.realm_room_id !== activeRoomId) {
          setActiveRoomId(data.realm_room_id);
          setChatOpen(true);
          return; // the effect runs again once that channel's rows load
        }
        const timer = window.setInterval(() => {
          if (!document.getElementById(`msg-${target}`)) return;
          window.clearInterval(timer);
          deepLinkedRef.current = target;
          jumpToMessage(target);
        }, 150);
        window.setTimeout(() => window.clearInterval(timer), 5000);
      });
    return () => {
      cancelled = true;
    };
  }, [search.message, realm.data?.id, activeRoomId, roomMessages.dataUpdatedAt]);

  if (realm.isLoading)
    return (
      <>
        <div className="h-64 animate-pulse rounded-3xl glass" />
        {/* The channel page is the first thing on screen when the realm was
            opened from the rooms list — it does not wait for the chat below it. */}
        <RealmChannelHub
          open={!chatOpen}
          onOpenChange={(next) => {
            if (next) openChannelHub();
          }}
          onBack={() => {
            closeRealmOverlays();
            void nav({ to: "/realms" });
          }}
          realmId={null}
          realmName="Realm"
          memberCount={0}
          onlineCount={0}
          rooms={[]}
          loading
          activeRoomId={null}
          voiceByRoom={new Map()}
          activeCallRoomId={null}
          speakingUserIds={[]}
          joiningVoice={false}
          canModerate={false}
          onSelectRoom={selectRoom}
          onJoinVoice={() => {
            // Channels arrive with the realm; a tap before then is a no-op.
          }}
          onSearch={() => setSearchOpen(true)}
        />
      </>
    );
  if (!realm.data)
    return (
      <div className="text-center py-20">
        <h1 className="font-display text-2xl font-bold">Realm not found</h1>
      </div>
    );

  const c: any = realm.data;
  const Icon = TYPE_ICON[c.type as keyof typeof TYPE_ICON] ?? Hash;
  // "Mods only" applies per channel: readers keep reading, non-mods can't send
  // or join. The real rule is enforced in Postgres (see the migration).
  const roomLockedForMe = !!activeRoom?.mods_only && !canModerate;
  // The channel the composer would post to: the room on screen, or the realm's
  // own channel when a realm or voice channel is open.
  const sendChannelKey = activeRoomId && activeRoom?.kind !== "voice" ? activeRoomId : c.id;
  // The channel's "who can add reactions" setting, enforced again inside
  // toggle_message_reaction so the browser can't grant itself the permission.
  const reactionsMode =
    (activeRoomId && activeRoom?.kind !== "voice"
      ? (activeRoom as { reactions_mode?: "everyone" | "mods" }).reactions_mode
      : (c.reactions_mode as "everyone" | "mods" | undefined)) ?? "everyone";
  const canAddReactions = reactionsMode !== "mods" || canModerate;
  const myWriteBlocked =
    !canModerate &&
    deniedChannelsOf(channelPermissions.permissions, c.id, user?.id).has(sendChannelKey);
  // Why the composer is closed, in the order the rules apply.
  const composerBlock = !joined
    ? "Join to chat"
    : roomLockedForMe
      ? "Only mods can send messages here"
      : myWriteBlocked
        ? "A moderator turned off writing here for you"
        : null;
  // Reply uses the same gate as the composer: no posting permission, no swipe.
  const canReply = Boolean(user && joined && !composerBlock);

  const toggleRoomLock = async (room: RealmRoom, locked: boolean) => {
    setLockingRoomId(room.id);
    try {
      await setRealmRoomLock(room.id, locked);
      await qc.invalidateQueries({ queryKey: ["realm-rooms", c.id] });
      toast.success(locked ? `${room.name} is mods only now` : `${room.name} is open to everyone`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't change that channel");
    } finally {
      setLockingRoomId(null);
    }
  };

  /**
   * Sends the composer's text and files. `true` means the composer may clear
   * itself; every refusal returns `false`, so a blocked send never eats what
   * was typed.
   */
  const handleSend = async ({
    text,
    files,
  }: {
    text: string;
    files: ChatFileDraft[];
  }): Promise<boolean> => {
    if (!user || (!text.trim() && !files.length)) return false;
    if (!joined) {
      toast.error("Join the realm to send messages");
      return false;
    }
    if (roomLockedForMe) {
      toast.error("Only mods can send messages here");
      return false;
    }
    if (myWriteBlocked) {
      toast.error("A moderator turned off writing here for you");
      return false;
    }

    hapticSend();
    // Your own message is a reason to return to the bottom, even from history.
    stickToBottomRef.current = true;

    // The quote is a real reply_to, not text pasted into the body, so it
    // survives reloads and renders the same block in every surface.
    const replyId = replyTo?.id ?? null;

    // "/name args" that matches an installed command runs the bot. Any other
    // text starting with "/" is still just a message. A caption is never a command.
    const parsed = files.length ? null : parseSlashCommand(text);
    // /music and /game are built in: they invite the voice bots into the call.
    const wantedBot = parsed ? voiceBotCommand(parsed.name) : null;
    if (parsed && wantedBot) {
      if (!activeCall && activeRoom?.kind !== "voice") {
        toast.error("Join a voice channel first", {
          description: `/${parsed.name} brings a bot into the call you are in.`,
        });
        return false;
      }
      if (wantedBot === "music") {
        setMusicBotDismissed(false);
        const query = parsed.args.trim();
        if (query && activeCall) {
          try {
            const result = await runMusicCommand("play", {
              args: query,
              realmId: c.id,
              roomId: activeCall.channelId,
            });
            if (result.ok) toast.success("MUSIC BOT is on it", { description: query });
            else toast.error(result.error ?? "MUSIC BOT couldn't play that");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "MUSIC BOT didn't answer");
          }
        } else {
          toast.success("MUSIC BOT joined the call", {
            description: "Type /play <song> or open its card in the call.",
          });
        }
      } else {
        setGameBotHidden(false);
        toast.success("GAME BOT is back in the call", {
          description: "Tap its card in the call to pick a game.",
        });
      }
      return true;
    }
    const command = parsed
      ? realmCommands.commands.find((entry) => entry.name === parsed.name)
      : undefined;
    if (parsed && command) {
      setSending(true);
      try {
        const result = await runBotCommand({
          command: parsed.name,
          args: parsed.args.trim(),
          realmId: c.id,
          roomId: slashRoomId,
        });
        if (result.ok) toast.success(`/${command.name} · ${command.bot_name}`);
        else toast.error(result.error ?? `/${command.name} didn't work`);
        // The bot's answer arrives over realtime too; this just makes it instant.
        await qc.invalidateQueries({ queryKey: ["realm-messages", c.id] });
        if (slashRoomId)
          await qc.invalidateQueries({ queryKey: ["realm-room-messages", slashRoomId] });
        return result.ok;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "That command didn't work");
        return false;
      } finally {
        setSending(false);
      }
    }

    // Music commands are a voice-channel feature, so a text channel never
    // offers them. Typing one there used to post "/play ..." as a plain message.
    if (parsed && isMusicCommand(parsed.name)) {
      toast.error("Music commands work in voice channels — open one and use its music panel.");
      return false;
    }

    const ready = files.filter((file) => file.status === "ready" && file.url);
    if (files.length && !ready.length) {
      toast.error("Those files didn't finish uploading. Try again.");
      return false;
    }

    // A message row carries one attachment, so extra files follow as their own
    // rows — a photo album, with the caption on the first one.
    const [first, ...rest] = ready;
    const trimmed = text.trim();
    if (!trimmed && !first) return false;

    // Instant send: paint the optimistic rows NOW (composer clears and the
    // transcript grows this frame), then reconcile in the background. The
    // server round-trip and the old refetch-everything are off the critical
    // path; failure removes the rows and restores the draft.
    const inRoom = Boolean(activeRoomId && activeRoom?.kind !== "voice");
    const cacheKey = inRoom
      ? (["realm-room-messages", activeRoomId] as const)
      : (["realm-messages", c.id] as const);
    const senderProfile = {
      username: profile?.username ?? "you",
      display_name: profile?.display_name ?? null,
      avatar_url: profile?.avatar_url ?? null,
      accent_color: profile?.accent_color ?? null,
    };
    const drafts = (ready.length ? ready : [undefined]).map((file, i) => file);
    const optimisticRows = drafts.map(
      (file) =>
        ({
          id: `pending-${crypto.randomUUID()}`,
          realm_id: c.id,
          realm_room_id: inRoom ? activeRoomId : null,
          sender_id: user.id,
          body: file === drafts[0] ? trimmed : "",
          attachment_url: file?.url ?? null,
          card: file?.card ?? null,
          reply_to: file === drafts[0] ? replyId : null,
          audio_url: null,
          created_at: new Date().toISOString(),
          sender: senderProfile,
        }) as RealmMessage,
    );
    const optimisticIds = new Set(optimisticRows.map((row) => row.id));
    qc.setQueryData<RealmMessage[]>(cacheKey, (current = []) => [...current, ...optimisticRows]);
    setReplyTo(null);

    void (async () => {
      try {
        const savedRows: RealmMessage[] = [];
        if (inRoom) {
          savedRows.push(
            await sendRealmRoomMessage(
              activeRoomId!,
              user.id,
              trimmed,
              first?.url ?? null,
              replyId,
              first?.card ?? null,
              c.id,
            ),
          );
          for (const file of rest) {
            savedRows.push(
              await sendRealmRoomMessage(activeRoomId!, user.id, "", file.url, null, file.card ?? null, c.id),
            );
          }
        } else {
          savedRows.push(
            await sendRealmMessage(c.id, user.id, trimmed, first?.url ?? null, replyId, first?.card ?? null),
          );
          for (const file of rest) {
            savedRows.push(await sendRealmMessage(c.id, user.id, "", file.url, null, file.card ?? null));
          }
        }
        qc.setQueryData<RealmMessage[]>(cacheKey, (current = []) => {
          // Realtime may have already inserted the saved rows; drop those
          // copies, then swap each optimistic placeholder for its saved row.
          const savedIds = new Set(savedRows.map((row) => row.id));
          const withoutSaved = current.filter((row) => !savedIds.has(row.id));
          return withoutSaved.map((row, index) => {
            const savedIndex = optimisticRows.findIndex((opt) => opt.id === row.id);
            return savedIndex >= 0 ? (savedRows[savedIndex] ?? row) : row;
          });
        });
      } catch (e: any) {
        qc.setQueryData<RealmMessage[]>(cacheKey, (current = []) =>
          current.filter((row) => !optimisticIds.has(row.id)),
        );
        toast.error(e?.message ?? "Couldn't send that message");
        if (trimmed) composerRef.current?.insert(trimmed);
      }
    })();
    return true;
  };

  /** Jumps to a pinned message and flashes it briefly. */
  const jumpToPin = (pin: PinnedMessageDetails) => {
    setPinsOpen(false);
    window.setTimeout(() => {
      document
        .getElementById(`msg-${pin.message_id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightId(pin.message_id);
      window.setTimeout(
        () => setHighlightId((current) => (current === pin.message_id ? null : current)),
        1600,
      );
    }, 0);
  };

  const handlePinToggle = async (messageId: string, isPinned: boolean) => {
    setUnpinningId(messageId);
    try {
      await togglePin(messageId, isPinned);
      toast.success(isPinned ? "Unpinned" : "Pinned for everyone in the realm");
    } catch (error) {
      // Nothing was changed locally, so the pin simply stays as it was.
      toast.error(error instanceof Error ? error.message : "Couldn't update that pin");
    } finally {
      setUnpinningId(null);
    }
  };

  /**
   * Drops a message from whichever list is on screen.
   *
   * A text channel's rows live under `realm-room-messages`, not
   * `realm-messages`. Deleting only touched the realm cache, so in a channel the
   * message stayed on screen after it had been deleted — it looked like the
   * delete never happened.
   */
  const removeMessageFromCache = (messageId: string) => {
    const drop = (rows: any[] | undefined) =>
      Array.isArray(rows) ? rows.filter((row: { id: string }) => row.id !== messageId) : rows;
    qc.setQueryData<any[]>(["realm-messages", c.id], drop);
    if (activeRoomId) qc.setQueryData<any[]>(["realm-room-messages", activeRoomId], drop);
  };

  /**
   * Deletes one message, mine or (for owners and moderators) someone else's.
   *
   * My own row goes first; if the row is not mine to delete — a bot message, or
   * a moderation-only policy — an owner or moderator falls back to the
   * moderation RPC instead of being told "you can only delete messages you
   * sent".
   */
  const handleDeleteMessage = async (messageId: string, options?: { moderate?: boolean }) => {
    if (!user) return;
    try {
      if (options?.moderate) {
        await moderateDeleteMessage(messageId, "Removed by a moderator");
      } else {
        const { data, error } = await supabase
          .from("messages")
          .delete()
          .eq("id", messageId)
          .eq("sender_id", user.id)
          .select("id")
          .maybeSingle();
        if (error) throw error;
        if (!data) {
          if (!canModerate) throw new Error("You can only delete messages you sent.");
          await moderateDeleteMessage(messageId, "Removed by the sender");
        }
      }
      removeMessageFromCache(messageId);
      // Bottom of the screen: a top-center card sat over the channel name.
      toast.success("Message deleted", { position: "bottom-center" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete that message");
    }
  };

  const handleJoin = async () => {
    if (!user) return;
    if (joined) {
      await leaveRealm(c.id, user.id);
      setJoined(false);
      toast.success("Left realm");
    } else {
      await joinRealm(c.id, user.id);
      setJoined(true);
      toast.success("Joined!");
    }
    qc.invalidateQueries({ queryKey: ["realm", slug] });
  };

  const handleCreateRoom = async (input: {
    name: string;
    kind: RealmRoomKind;
    categoryId: string | null;
  }) => {
    if (!user || !input.name.trim()) return;
    try {
      await createRealmRoom({
        realmId: c.id,
        name: input.name.trim(),
        kind: input.kind,
        categoryId: input.categoryId,
      });
      await qc.invalidateQueries({ queryKey: ["realm-rooms", c.id] });
      toast.success(
        input.kind === "voice"
          ? "Voice channel created"
          : input.kind === "forum"
            ? "Forum created"
            : input.kind === "announcement"
              ? "Announcement channel created"
              : "Text channel created",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't create the channel");
    }
  };

  const handleCreateCategory = async (name: string) => {
    try {
      await createRealmCategory({
        realmId: c.id,
        name,
        position: (categories.data ?? []).length,
      });
      await qc.invalidateQueries({ queryKey: ["realm-categories", c.id] });
      toast.success(`Category “${name}” created`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't create the category — is the migration applied?",
      );
    }
  };

  const handleRenameCategory = async (id: string, name: string) => {
    try {
      await renameRealmCategory(id, name);
      await qc.invalidateQueries({ queryKey: ["realm-categories", c.id] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't rename the category");
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await deleteRealmCategory(id);
      await qc.invalidateQueries({ queryKey: ["realm-categories", c.id] });
      await qc.invalidateQueries({ queryKey: ["realm-rooms", c.id] });
      toast.success("Category deleted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete the category");
    }
  };

  const handleUpdateRoom = async (
    id: string,
    patch: { name?: string; topic?: string | null; categoryId?: string | null },
  ) => {
    try {
      await updateRealmRoom({ roomId: id, ...patch });
      await qc.invalidateQueries({ queryKey: ["realm-rooms", c.id] });
      toast.success("Channel updated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't update that channel");
    }
  };

  const handleDeleteRoom = async (id: string) => {
    try {
      await deleteRealmRoom(id);
      if (activeRoomId === id) {
        setActiveRoomId(null);
        // The channel is gone: fall back to the list, not to another room's chat.
        setChatOpen(false);
        void nav({ to: "/r/$slug", params: { slug }, search: {}, replace: true });
      }
      await qc.invalidateQueries({ queryKey: ["realm-rooms", c.id] });
      toast.success("Channel deleted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete that channel");
    }
  };

  const handleMoveRoom = async (id: string, direction: -1 | 1) => {
    const ordered = [...(rooms.data ?? [])].sort((a, b) => a.position - b.position);
    const index = ordered.findIndex((room) => room.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ordered.length) return;
    const [moved] = ordered.splice(index, 1);
    ordered.splice(target, 0, moved);
    // Paint the new order at once, then persist it; the reply confirms it.
    const renumbered = ordered.map((room, position) => ({ ...room, position }));
    qc.setQueryData<RealmRoom[]>(["realm-rooms", c.id], renumbered);
    try {
      await reorderRealmRooms(
        c.id,
        renumbered.map((room) => room.id),
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't move that channel");
    } finally {
      await qc.invalidateQueries({ queryKey: ["realm-rooms", c.id] });
    }
  };

  const handleDeleteRealm = async () => {
    if (!c.id) return;
    setDeleting(true);
    try {
      await deleteRealm(c.id);
      toast.success("Realm deleted");
      setDeleteOpen(false);
      await qc.invalidateQueries({ queryKey: ["realms"] });
      await qc.invalidateQueries({ queryKey: ["realms-rail"] });
      nav({ to: "/realms" });
    } catch (e: any) {
      toast.error(e?.message ?? "Couldn't delete this realm");
    } finally {
      setDeleting(false);
    }
  };

  /**
   * Mints a 7-day invite and copies the whole link, not the bare code: the link
   * is what someone can actually paste into a chat, and it works for people who
   * are not signed in yet (they log in and land straight on the join page).
   */
  const copyRealmCode = async () => {
    if (!c.id) return;
    try {
      const inviteCode = await createRealmInvite({ realmId: c.id, expiresInDays: 7 });
      const link = `${window.location.origin}/join-realm/${inviteCode}`;
      try {
        await navigator.clipboard.writeText(link);
        toast.success("7-day invite link copied");
      } catch {
        toast.success(`Invite ready: ${link}`);
      }
      await qc.invalidateQueries({ queryKey: ["realm-invites", c.id] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't create the realm invite");
    }
  };

  // The channel list is the page the chat is pushed over. It keeps its own
  // scroll and state, so closing a channel never rebuilds the list.
  const channelPage = (
    <RealmChannelHub
      inline
      open
      onOpenChange={() => {}}
      onBack={() => {
        closeRealmOverlays();
        void nav({ to: "/realms" });
      }}
      realmId={c.id}
      realmName={displayRoomName(c.name)}
      realmIconUrl={c.icon_url}
      realmAccent={c.accent_color}
      memberCount={c.member_count}
      onlineCount={
        (members.data ?? []).filter((member) => presence.statusOf(member.user_id) !== "offline")
          .length
      }
      rooms={rooms.data ?? []}
      categories={categories.data ?? []}
      loading={rooms.isLoading}
      activeRoomId={activeRoomId}
      voiceByRoom={new Map(
        [...channelCallsByRoom].map(([roomId, channelCall]) => [roomId, channelCall.participants]),
      )}
      activeCallRoomId={activeCall?.channelId ?? null}
      speakingUserIds={speakingUserIds}
      joiningVoice={joiningVoice}
      canModerate={canModerate}
      onSelectRoom={selectRoom}
      onJoinVoice={(room) => {
        if (activeCall?.channelId === room.id) {
          selectRoom(room.id);
          openCallView();
        } else {
          selectRoom(room.id);
          joinChannel({ id: room.id, realmId: c.id, name: room.name });
        }
      }}
      onSearch={() => setSearchOpen(true)}
    />
  );

  return (
    <div className="flex h-full min-h-0 w-full">
      <RealmRail activeRealmId={c.id} />
      <div className="flex min-w-0 flex-1 flex-col">
    <ChatSlideScreen
      open={joined ? chatOpen : true}
      label="Realm channel"
      underlayLabel={`${c.name} channels`}
      underlay={joined ? channelPage : null}
      onExit={() => {
        // Closing the chat reveals the list again; the URL stops naming a room
        // so a reload lands on the channel page, not back in the chat.
        setChatOpen(false);
        void nav({ to: "/r/$slug", params: { slug }, search: {}, replace: true });
      }}
    >
      <header
        className="chat-header chat-header--dm relative z-20 shrink-0"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.25rem)" }}
      >
        <div className="chat-header__row">
          {/* Back goes to the channel page, not straight out of the realm: that
              is how another channel is one tap away. The channel page's own back
              arrow is what leaves for the rooms list. Same header anatomy as DM
              chat: back, identity (avatar + name + status), actions. */}
          <button
            type="button"
            onClick={() => {
              if (chatOpen) closeChat();
              else void nav({ to: "/realms" });
            }}
            aria-label={chatOpen ? "Back to channels" : "Back to realms"}
            className="chat-header__action"
          >
            <ArrowLeft aria-hidden="true" />
          </button>

          <div className="chat-header__identity">
            <span
              className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full text-[14px] font-extrabold text-foreground ring-1 ring-border"
              style={{ background: c.accent_color || "var(--accent)" }}
              aria-hidden="true"
            >
              {c.icon_url ? (
                <img src={c.icon_url} alt="" loading="lazy" className="h-full w-full object-cover" />
              ) : (
                displayRoomName(c.name).charAt(0).toUpperCase()
              )}
            </span>
            <div className="chat-header__text">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={!chatOpen}
                aria-label={`Open channels. Current channel: ${currentRoom ? displayRoomName(currentRoom.name) : displayRoomName(c.name)}`}
                onClick={() => {
                  if (chatOpen) closeChat();
                }}
                className="flex max-w-full items-center gap-1 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="truncate text-[16px] font-bold leading-tight text-foreground">
                  {currentRoom ? (currentRoom.kind === "voice" ? "" : "#") : ""}
                  {currentRoom ? displayRoomName(currentRoom.name) : displayRoomName(c.name)}
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
              <p className="chat-header__status flex min-w-0 items-center gap-1.5">
                <span className="inline-flex shrink-0 items-center gap-1.5">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-success" aria-hidden="true" />
                  <span className="tabular-nums">
                    {(members.data ?? []).filter((member) => presence.statusOf(member.user_id) !== "offline").length} Online
                  </span>
                </span>
                {currentRoom?.topic ? (
                  <>
                    <span aria-hidden="true" className="text-muted-foreground/50">
                      ·
                    </span>
                    <span className="min-w-0 truncate">{currentRoom.topic}</span>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <div className="chat-header__actions">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              className="chat-header__action"
            >
              <Search aria-hidden="true" />
            </button>
            {!joined && (
              <Button
                size="sm"
                onClick={() => void handleJoin()}
                className="h-8 shrink-0 rounded-full bg-primary px-3 text-[11px] font-bold text-primary-foreground hover:bg-primary/90"
              >
                Join
              </Button>
            )}
            <button
              type="button"
              aria-label="Realm menu"
              aria-haspopup="dialog"
              onClick={openServerMenu}
              className="chat-header__action"
            >
              <MoreHorizontal aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

        <Dialog
          open={membersOpen}
          onOpenChange={(next) => {
            setMembersOpen(next);
            if (!next) clearOverlayHistory();
          }}
        >
          <DialogContent className="glass-strong border-divider">
            <DialogHeader>
              <DialogTitle className="font-display">Realm members</DialogTitle>
            </DialogHeader>
            <div className="max-h-[60dvh] space-y-2 overflow-y-auto">
              {members.isLoading && <div className="h-24 animate-pulse rounded-2xl glass" />}
              {!members.isLoading && (members.data ?? []).length > MEMBER_PAGE_SIZE && (
                <p className="text-[11px] text-muted-foreground">
                  Showing {visibleMembers} of {(members.data ?? []).length} members
                </p>
              )}
              {(members.data ?? []).slice(0, visibleMembers).map((m: RealmMemberRow) => (
                <div
                  key={m.user_id}
                  className="flex items-center gap-3 rounded-2xl border border-divider glass p-3"
                >
                  <AvatarWithStatus status={presence.statusOf(m.user_id)} dotSize={11}>
                    <Avatar className="h-9 w-9">
                      <AvatarImage src={m.profile?.avatar_url ?? undefined} />
                      <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
                        {(m.profile?.display_name || m.profile?.username || "?")
                          .charAt(0)
                          .toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </AvatarWithStatus>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">
                      {m.profile?.display_name || m.profile?.username || "Member"}
                    </p>
                    {publicCustomStatus(presence.rows[m.user_id], false) ? (
                      <CustomStatusLine
                        status={publicCustomStatus(presence.rows[m.user_id], false)}
                        className="text-[11px] text-primary/90"
                      />
                    ) : (
                      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        {m.role}
                        <PresenceWord status={presence.statusOf(m.user_id)} size={9} />
                      </p>
                    )}
                  </div>
                  {canModerate && m.user_id !== user?.id && m.role !== "owner" && (
                    <div className="flex shrink-0 items-center gap-1">
                      {myRole === "owner" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2 text-[11px]"
                          onClick={async () => {
                            try {
                              await setRealmMemberRole(
                                c.id,
                                m.user_id,
                                m.role === "mod" ? "member" : "mod",
                              );
                              await members.refetch();
                            } catch (e: any) {
                              toast.error(e?.message ?? "Couldn't change the role");
                            }
                          }}
                        >
                          {m.role === "mod" ? "Demote" : "Promote"}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 px-2 text-[11px]"
                        onClick={async () => {
                          try {
                            await kickRealmMember(c.id, m.user_id);
                            await members.refetch();
                            await qc.invalidateQueries({ queryKey: ["realm", slug] });
                            toast.success("Member kicked");
                          } catch (e: any) {
                            toast.error(e?.message ?? "Couldn't kick this member");
                          }
                        }}
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 px-2 text-danger"
                        onClick={async () => {
                          try {
                            await banRealmMember(c.id, m.user_id);
                            await members.refetch();
                            await qc.invalidateQueries({ queryKey: ["realm", slug] });
                            toast.success("Member banned");
                          } catch (e: any) {
                            toast.error(e?.message ?? "Couldn't ban this member");
                          }
                        }}
                      >
                        <UserX className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {!members.isLoading && (members.data ?? []).length === 0 && (
                <p className="text-center text-sm text-muted-foreground">No members found.</p>
              )}
              {(members.data ?? []).length > visibleMembers && (
                <button
                  type="button"
                  onClick={() => setVisibleMembers((v) => v + MEMBER_PAGE_SIZE)}
                  className="w-full min-h-12 rounded-2xl glass border border-divider text-sm font-medium text-muted-foreground hover:text-foreground hover:border-divider transition-colors"
                >
                  Show more members
                </button>
              )}
            </div>
          </DialogContent>
        </Dialog>

      {/* One message, full size: opened from "View message" in the long-press
          menu, for text that the chat row has to wrap tightly. */}
      <Dialog
        open={!!viewingMessage}
        onOpenChange={(open) => {
          if (!open) setViewingMessage(null);
        }}
      >
        <DialogContent className="glass-strong max-h-[85dvh] overflow-y-auto border-divider">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3 text-left font-display text-base">
              <Avatar className="h-9 w-9 shrink-0">
                <AvatarImage src={viewingMessage?.avatarUrl ?? undefined} />
                <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
                  {(viewingMessage?.author ?? "?").charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{viewingMessage?.author}</span>
                <span className="text-[11px] font-normal text-muted-foreground">
                  {viewingMessage?.time}
                </span>
              </span>
            </DialogTitle>
            <DialogDescription className="sr-only">The full message</DialogDescription>
          </DialogHeader>
          {viewingMessage?.attachmentUrl && (
            <ChatMessageMedia src={viewingMessage.attachmentUrl} alt="Image shared in chat" />
          )}
          {viewingMessage?.body && (
            <MarkdownText
              text={viewingMessage.body}
              className="break-words text-[15px] leading-relaxed"
              renderPlainText={(plain) =>
                renderCaptionWithTags(plain).map((part, index) => {
                  if (part.text && /^@(everyone|here)$/i.test(part.text)) {
                    return (
                      <span key={index} className="mention-highlight">
                        {part.text}
                      </span>
                    );
                  }
                  if (part.mentionToken) {
                    return (
                      <span key={index} className="mention-highlight">
                        {mentionLabels(part.mentionToken)}
                      </span>
                    );
                  }
                  if (part.mention) {
                    return (
                      <Link
                        key={index}
                        to="/u/$username"
                        params={{ username: part.mention }}
                        className="mention-highlight"
                      >
                        {part.text}
                      </Link>
                    );
                  }
                  if (part.tag) {
                    return (
                      <Link
                        key={index}
                        to="/tag/$tag"
                        params={{ tag: part.tag }}
                        className="text-primary hover:underline font-medium"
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
                        rel="noopener noreferrer"
                        className="break-words text-primary hover:underline"
                      >
                        {part.text}
                      </a>
                    );
                  }
                  return (
                    <span key={index}>{renderTextWithCatEmoji(part.text, `modal-${index}`)}</span>
                  );
                })
              }
            />
          )}
          {!!viewingMessage?.embeds?.length && <EmbedList embeds={viewingMessage.embeds} />}
          {viewingMessage?.body && (
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full gap-2 border-divider bg-foreground/5"
              onClick={() => {
                void navigator.clipboard.writeText(viewingMessage.body).then(
                  () => toast.success("Copied"),
                  () => toast.error("Couldn't copy this message"),
                );
              }}
            >
              <Copy className="h-4 w-4" /> Copy message
            </Button>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={leaveOpen} onOpenChange={setLeaveOpen}>
        <AlertDialogContent className="glass-strong border-divider">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Leave “{c.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              You'll stop seeing this realm's rooms and messages until you join again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                setLeaveOpen(false);
                void handleJoin();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Leave realm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


      {/* The Channels page: the whole management surface, replacing the old
          "Manage channels" dialog. */}
      <RealmChannelsManager
        open={channelsManagerOpen}
        onOpenChange={(next) => {
          setChannelsManagerOpen(next);
          if (!next) clearOverlayHistory();
        }}
        realmName={displayRoomName(c.name)}
        realmIconUrl={c.icon_url}
        realmAccent={c.accent_color}
        roleLabel={canModerate ? (myRole === "owner" ? "Owner" : "Moderator") : ""}
        rooms={rooms.data ?? []}
        categories={categories.data ?? []}
        canModerate={canModerate}
        loading={rooms.isLoading}
        onCreateRoom={handleCreateRoom}
        onCreateCategory={handleCreateCategory}
        onRenameCategory={handleRenameCategory}
        onDeleteCategory={handleDeleteCategory}
        onUpdateRoom={handleUpdateRoom}
        onDeleteRoom={handleDeleteRoom}
        onMoveRoom={handleMoveRoom}
        onToggleLock={(room, locked) => toggleRoomLock(room, locked)}
      />

      {activeRoom?.kind !== "voice" && activeRoom?.kind !== "forum" && (
        <PinnedBar
          pins={pins}
          index={pinIndex}
          onJump={(pin) => {
            jumpToPin(pin);
            setPinIndex((current) => (pins.length ? (current + 1) % pins.length : 0));
          }}
          onOpenList={() => setPinsOpen(true)}
        />
      )}

      {activeRoom?.kind === "voice" && (
        <div className="realm-deck__panel chrome shrink-0 px-3 py-2.5">
          {/* ONE compact voice bar. The in-call controls (mic, leave) live in the
              single global VoiceCallBar below, so this row never repeats a
              "Return to call" button or a second call bar. */}
          <div className="flex items-center gap-3">
            <div className="relative grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Mic className="h-5 w-5" />
              {activeChannelPeople.length > 0 && (
                <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-background bg-success" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-sm font-bold">
                {activeRoom.name || "Voice channel"}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {activeChannelPeople.length > 0
                  ? `${activeChannelPeople.length} in call`
                  : "No one is here yet"}
              </p>
            </div>
            {activeChannelPeople.length > 0 && (
              <span className="flex shrink-0 -space-x-2">
                {activeChannelPeople.slice(0, 4).map((person) => (
                  <Avatar key={person.user_id} className="h-7 w-7 ring-2 ring-background">
                    <AvatarImage src={person.user?.avatar_url ?? undefined} />
                    <AvatarFallback className="bg-primary text-primary-foreground text-[10px] font-bold">
                      {(person.user?.display_name || person.user?.username || "?")
                        .charAt(0)
                        .toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                ))}
              </span>
            )}
            <Button
              type="button"
              size="icon"
              variant="outline"
              onClick={() =>
                goRealmPage(() =>
                  nav({
                    to: "/r/$slug/games",
                    params: { slug },
                    search: { room: activeRoom.id },
                  }),
                )
              }
              className="glass h-11 w-11 shrink-0 border-divider"
              title="Games"
            >
              <Gamepad2 className="h-5 w-5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              onClick={() =>
                goRealmPage(() =>
                  nav({
                    to: "/r/$slug/music",
                    params: { slug },
                    search: { room: activeRoom.id },
                  }),
                )
              }
              className="glass h-11 w-11 shrink-0 border-divider"
              title="Music"
            >
              <MusicIcon className="h-5 w-5" />
            </Button>
            {activeRoom.mods_only && !canModerate ? (
              <Button
                type="button"
                disabled
                className="min-h-11 shrink-0 gap-2 glass border-divider"
              >
                <Lock className="h-4 w-4" /> Mods only
              </Button>
            ) : activeCall?.channelId === activeRoom.id ? (
              <Button
                type="button"
                onClick={() => openCallView()}
                className="min-h-10 px-3.5 shrink-0 gap-1.5 border border-primary/50 bg-primary/20 text-primary hover:bg-primary/30 font-semibold text-xs shadow-md"
              >
                <Mic className="h-3.5 w-3.5" /> Open call
              </Button>
            ) : (
              <Button
                type="button"
                disabled={joiningVoice}
                onClick={() =>
                  joinChannel({ id: activeRoom.id, realmId: c.id, name: activeRoom.name })
                }
                className="min-h-11 shrink-0 gap-2 border-0 bg-primary text-primary-foreground shadow-md"
              >
                <Mic className="h-4 w-4" /> {joiningVoice ? "Joining…" : "Join voice"}
              </Button>
            )}
          </div>

          {/* MUSIC BOT is a voice-channel feature: its queue is keyed to this
              room, and a voice channel has no composer, so `/play` lives here. */}
          <VoiceChannelMusic realmId={c.id} roomId={activeRoom.id} />
        </div>
      )}

      {/* A forum channel swaps the message list for the forum surface: its own
          hero, sticky filters, thread cards and the thread page. */}
      {activeRoom?.kind === "forum" && (
        <RealmForum
          realmId={c.id}
          realmName={c.name}
          room={activeRoom}
          accentColor={c.accent_color ?? null}
          userId={user?.id ?? null}
          canModerate={canModerate}
          joined={joined}
          initialPostId={search.post ?? null}
          onPostChange={(postId) =>
            void nav({
              to: "/r/$slug",
              params: { slug },
              search: { room: activeRoom.id, post: postId ?? undefined },
              replace: true,
            })
          }
        />
      )}

      {/* Dedicated Voice Stage when voice room is open without text chat active */}
      {activeRoom?.kind === "voice" && !showVoiceChat && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none">
          <div className="relative mb-5">
            <div className="absolute -inset-4 rounded-full bg-primary/20 blur-xl animate-pulse" />
            <div className="relative h-20 w-20 rounded-3xl bg-primary/10 border-2 border-primary/40 grid place-items-center text-primary">
              <Mic className="h-9 w-9" />
            </div>
          </div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
            {activeRoom.name}
          </h2>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            {activeChannelPeople.length > 0
              ? `${activeChannelPeople.length} connected in voice`
              : "Voice channel is currently empty — jump in and start the vibe!"}
          </p>

          {/* The one Join voice / Open call entry lives in the glass voice bar
              above this stage; repeating it here gave the screen two identical
              lime CTAs a few pixels apart. */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button
              size="lg"
              variant="outline"
              onClick={() => setShowVoiceChat(true)}
              className="h-11 px-4 gap-2 glass border-divider hover:bg-foreground/10"
            >
              <MessageSquare className="h-4 w-4" /> Open text chat
            </Button>
          </div>
        </div>
      )}

      {joined && activeRoom?.kind !== "forum" && activeRoom?.kind !== "voice" && <TypingIndicator names={typingNames} />}

      {activeRoom?.kind !== "forum" && (activeRoom?.kind !== "voice" || showVoiceChat) && (
        <div
          ref={messageListRef}
          onClick={media.onMediaClick}
          onScroll={(event) => {
            const el = event.currentTarget;
            stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
          }}
          className="chat-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2 sm:px-4 sm:py-3"
        >
          {media.viewer}
          {activeRoom?.kind === "voice" && showVoiceChat && (
            <div className="mb-3 flex items-center justify-between rounded-2xl border border-divider bg-foreground/[0.03] p-2.5">
              <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <MessageSquare className="h-4 w-4 text-primary" /> VC Text Chat · {activeRoom.name}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowVoiceChat(false)}
                className="h-7 text-xs text-muted-foreground hover:text-foreground"
              >
                Back to Stage
              </Button>
            </div>
          )}
          {activeRoom?.kind !== "voice" && activeRoom && (
            <div className="mb-3 flex min-h-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Hash className="h-3 w-3" />
              {activeRoom.name}
            </div>
          )}
          {/* A channel that is not cached yet paints this skeleton at once,
              instead of a blank transcript while its messages load. */}
          {roomMessages.isLoading && !roomMessages.data && (
            <div className="py-1" aria-hidden="true">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="mb-4 flex gap-3">
                  <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-foreground/10" />
                  <div className="min-w-0 flex-1 space-y-2 pt-1">
                    <div className="h-2.5 w-24 animate-pulse rounded bg-foreground/10" />
                    <div className="h-2.5 w-3/4 animate-pulse rounded bg-foreground/10" />
                  </div>
                </div>
              ))}
            </div>
          )}
          <Fragment>
            {hiddenCount > 0 && (
              <div className="flex justify-center pb-2">
                <button
                  type="button"
                  onClick={() => setMessageLimit((limit) => limit + MESSAGE_PAGE_SIZE)}
                  className="min-h-[44px] rounded-full border border-divider bg-foreground/[0.04] px-4 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Show earlier messages ({hiddenCount} hidden)
                </button>
              </div>
            )}
            {visibleRows.map((m: any, index: number) => {
              const mine = m.sender_id === user?.id;
              // A bot message has no sender at all: it carries bot_id and the joined
              // bot row instead. Human authors may arrive as `author` or `sender`
              // depending on which query loaded them, so both are accepted.
              const botRow = (m.bot ?? null) as { name: string; avatar_url: string | null } | null;
              // Webhook bots: identity from the per-message override, else the bot row.
              const webhookMeta = (m.webhook_meta ?? null) as {
                name?: string;
                avatar_url?: string;
              } | null;
              const webhookRow = (m.webhook_bot_id ? webhookBotMap[m.webhook_bot_id] : null) as {
                name: string;
                avatar_url: string | null;
              } | null;
              const isBot = !!m.bot_id || !!m.webhook_bot_id;
              const authorProfile = (m.author ?? m.sender ?? null) as {
                username: string | null;
                display_name: string | null;
                avatar_url: string | null;
                accent_color?: string | null;
              } | null;
              const authorName = isBot
                ? webhookMeta?.name || webhookRow?.name || botRow?.name || "Bot"
                : authorProfile?.display_name || authorProfile?.username || "Member";
              const authorAvatar = isBot
                ? webhookMeta?.avatar_url || webhookRow?.avatar_url || botRow?.avatar_url || null
                : (authorProfile?.avatar_url ?? null);
              const authorAccent = isBot ? null : (authorProfile?.accent_color ?? null);
              const authorInitial = (isBot ? authorName : (authorProfile?.username ?? "?"))
                .charAt(0)
                .toUpperCase();
              // Realm names use the shared palette (or the author's own accent),
              // never the default link-blue on the dark surface.
              const authorColor = nameColorFor(isBot ? m.bot_id : m.sender_id, authorAccent);
              // "View message": the long-press menu shows what was pressed, and this
              // opens it full size when the text is longer than the row.
              const messageTime = new Date(m.created_at).toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              });
              const openFullMessage = () =>
                setViewingMessage({
                  author: authorName,
                  avatarUrl: authorAvatar,
                  time: new Date(m.created_at).toLocaleString([], {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }),
                  body: m.body ?? "",
                  attachmentUrl: m.attachment_url ?? null,
                  embeds: (m.embeds ?? null) as EmbedData[] | null,
                });
              const previous = visibleRows[index - 1];
              const startsGroup =
                !previous ||
                previous.sender_id !== m.sender_id ||
                new Date(m.created_at).getTime() - new Date(previous.created_at).getTime() >
                  5 * 60 * 1000;
              // A new calendar day always starts a new group and gets its divider,
              // however recently the previous message was sent.
              const newDay = !previous || dayKey(previous.created_at) !== dayKey(m.created_at);
              const messageClock = new Date(m.created_at).toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              });
              // "@user pinned a message" reads as a system line, not a bubble.
              if ((m as { system?: boolean }).system) {
                return <SystemLine key={m.id} text={m.body} />;
              }

              // Check if this message mentions the current user (Discord-style mention highlight)
              // A shared post/reel travels as its permalink: the raw URL is
              // swapped for a real card right under the message, the same card
              // DMs and groups render.
              const rawBodyText = withoutShareLinks(m.body);
              // The old image-only placeholder is not a caption — hide it so a
              // photo does not come with the words “📷 Image” underneath.
              const bodyText = isMediaPlaceholderText(rawBodyText) ? "" : rawBodyText;
              // Bot help lists arrive as one command per line. Backtick each
              // command line so the shared markdown renderer draws code, not raw
              // "/compliment". Plain prose lines are untouched.
              const renderedBody = isBot
                ? bodyText.replace(/^(\s*)(\/[^\n]*)$/gm, "$1`$2`")
                : bodyText;
              const mentionsMe = Boolean(
                user &&
                m.sender_id !== user.id &&
                ((myUsername &&
                  (new RegExp(`@${myUsername}\\b`, "i").test(m.body) ||
                    m.body.toLowerCase().includes(`@${myUsername}`))) ||
                  (myUserId && m.body.includes(`<@${myUserId}>`)) ||
                  /@(everyone|here)\b/i.test(m.body)),
              );
              const mentionClasses = mentionsMe ? "realm-message--mentions-me" : "";
              const replySource = m.reply_to
                ? messageRows.find((row) => row.id === m.reply_to)
                : null;
              const replyAuthorName = replySource
                ? (replySource.bot?.name ??
                  replySource.sender?.display_name ??
                  replySource.sender?.username ??
                  "Member")
                : null;
              const replyDeleted = m.reply_to ? missingReplies.has(m.reply_to) : false;

              // Profile preview handler on avatar or name tap
              const handleAuthorClick = (e: React.MouseEvent) => {
                e.stopPropagation();
                // Bots have no user profile to open; without this the card was
                // handed a null user id and crashed.
                if (isBot || !m.sender_id) return;
                setPreviewUser({
                  userId: m.sender_id,
                  username: authorProfile?.username ?? authorName,
                  displayName: authorName,
                  avatarUrl: authorAvatar,
                  accentColor: authorAccent,
                  realmId: realm.data?.id ?? null,
                  isBot,
                  botName: botRow?.name ?? null,
                  realmRole:
                    (members.data as RealmMemberRow[] | undefined)?.find(
                      (mem) => mem.user_id === m.sender_id,
                    )?.role ?? null,
                });
              };

              // Long press handler for the entire message row (touch / mouse)
              const handleRowPointerDown = (e: React.PointerEvent) => {
                if (e.pointerType === "mouse" && e.button !== 0) return;
                if (
                  (e.target as HTMLElement).closest(
                    "button, a, input, textarea, [data-interactive]",
                  )
                )
                  return;
                clearRowTimer();
                const pressTarget = e.target as HTMLElement;
                rowPressOrigin.current = { x: e.clientX, y: e.clientY };
                rowPressTimer.current = setTimeout(() => {
                  rowPressTimer.current = null;
                  // A horizontal swipe owns the gesture, even a slow one.
                  if (pressTarget.closest('[data-swipe-active="true"]')) return;
                  if (typeof navigator !== "undefined" && navigator.vibrate) {
                    try {
                      navigator.vibrate(35);
                    } catch {}
                  }
                  setOpenMessageView("actions");
                  setOpenMessageId(m.id);
                }, 320);
              };

              const handleRowPointerMove = (e: React.PointerEvent) => {
                if (!rowPressOrigin.current) return;
                const dx = e.clientX - rowPressOrigin.current.x;
                const dy = e.clientY - rowPressOrigin.current.y;
                if (dx * dx + dy * dy > 20 * 20) {
                  clearRowTimer();
                }
              };

              return (
                <Fragment key={m.id}>
                  {newDay && (
                    <DateSeparator
                      date={m.created_at}
                      time={new Date(m.created_at).toLocaleTimeString([], {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    />
                  )}
                  {/* Realm chat is Discord-style flat rows, with full-row long-press and mention highlight */}
                  {/* One swipe gesture shared with DMs and groups. */}
                  <SwipeableMessage
                    onReply={() => {
                      if (!canReply) return;
                      setReplyTo({
                        id: m.id,
                        body: m.body ?? "",
                        author: authorName,
                        attachmentUrl: m.attachment_url ?? null,
                      });
                      composerRef.current?.focus();
                    }}
                    disabled={!canReply}
                  >
                  <div
                    id={`msg-${m.id}`}
                    onPointerDown={handleRowPointerDown}
                    onPointerMove={handleRowPointerMove}
                    onPointerUp={clearRowTimer}
                    onPointerCancel={clearRowTimer}
                    onContextMenu={(e) => {
                      if ((e.target as HTMLElement).closest("a, input, textarea, button")) return;
                      e.preventDefault();
                      setOpenMessageView("actions");
                      setOpenMessageId(m.id);
                    }}
                    className={`realm-message relative select-none ${startsGroup || newDay ? "realm-message--group-start" : ""} ${highlightId === m.id ? "chat-jump-highlight" : ""} ${mentionClasses} ${index === visibleRows.length - 1 ? "realm-message--enter" : ""}`}
                  >
                    {/* Discord's mouse affordance: hover the row, get quick
                        react + more. Touch keeps the long-press sheet. */}
                    <div className="chat-hover-actions">
                        {canReply && (
                          <button
                            type="button"
                            data-interactive="true"
                            aria-label="Reply"
                            title="Reply"
                            onClick={(event) => {
                              event.stopPropagation();
                              setReplyTo({
                                id: m.id,
                                body: m.body ?? "",
                                author: authorName,
                                attachmentUrl: m.attachment_url ?? null,
                              });
                              composerRef.current?.focus();
                            }}
                          >
                            <CornerUpLeft className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      <button
                        type="button"
                        data-interactive="true"
                        aria-label="Add reaction"
                        title="Add reaction"
                        onClick={(event) => {
                          event.stopPropagation();
                          setOpenMessageView("reactions");
                          setOpenMessageId(m.id);
                        }}
                      >
                        <SmilePlus className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-interactive="true"
                        aria-label="More message actions"
                        title="More"
                        onClick={(event) => {
                          event.stopPropagation();
                          setOpenMessageView("actions");
                          setOpenMessageId(m.id);
                        }}
                      >
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    {startsGroup ? (
                      <button
                        type="button"
                        data-interactive="true"
                        onClick={handleAuthorClick}
                        className="rounded-full shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-transform active:scale-95"
                        aria-label={`View ${authorName}'s profile`}
                      >
                        <Avatar className="h-9 w-9 shrink-0 cursor-pointer hover:opacity-90">
                          <AvatarImage src={authorAvatar ?? undefined} />
                          <AvatarFallback
                            className={`text-xs font-bold ${isBot ? "bg-muted-foreground text-primary-foreground" : "bg-primary text-primary-foreground"}`}
                          >
                            {authorInitial}
                          </AvatarFallback>
                        </Avatar>
                      </button>
                    ) : (
                      // Same author, same day: the avatar gutter carries the time
                      // instead, revealed on hover (and never shown on touch, where
                      // the long-press preview has it).
                      <span aria-hidden="true" className="realm-message__time">
                        {messageClock}
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      {startsGroup && (
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <button
                            type="button"
                            data-interactive="true"
                            onClick={handleAuthorClick}
                            className="font-bold text-sm cursor-pointer hover:underline text-left"
                            style={{ color: authorColor }}
                          >
                            {authorName}
                          </button>
                          {isBot && <BotBadge />}
                          {pinnedIds.has(m.id) && <PinBadge />}
                          <span className="text-[10px] text-muted-foreground">
                            {new Date(m.created_at).toLocaleTimeString([], {
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      )}
                      {/* Media renders as its own block — never inside a bubble. */}
                      {(() => {
                        const fileCard = asChatFileCard((m as { card?: unknown }).card);
                        if (fileCard) {
                          return <ChatFileCardView file={fileCard} className="my-1" />;
                        }
                        if (m.attachment_url && !String(m.id).startsWith("pending-")) {
                          return (
                            <ChatMessageMedia
                              src={m.attachment_url}
                              alt="Image shared in chat"
                              className="my-1"
                            />
                          );
                        }
                        return null;
                      })()}
                      <MessageActionMenu
                        open={openMessageId === m.id}
                        onOpenChange={(open) => {
                          if (open) setOpenMessageView("actions");
                          setOpenMessageId(open ? m.id : null);
                        }}
                        initialView={openMessageView}
                        align={mine ? "right" : "left"}
                        // The row already detects long-press (it covers media and
                        // avatar areas the trigger doesn't wrap); the menu keeps
                        // double-tap, context menu and keyboard.
                        detectPress={false}
                        // One focusable "actions" target per author group, not one
                        // per bubble; later rows still answer hover and long-press.
                        accessibleTrigger={startsGroup || newDay}
                        // The quick bar mirrors the channel's reaction policy; the RPC
                        // and its trigger enforce it again server-side.
                        // A message that has not been saved yet has no id to react to.
                        reactionBar={
                          canAddReactions && !String(m.id).startsWith("pending-")
                            ? {
                                onPick: (emoji) => {
                                  void reactions.toggle(m.id, emoji);
                                },
                              }
                            : undefined
                        }
                        onDoubleTap={() => {
                          if (String(m.id).startsWith("pending-")) return;
                          burstOverMessage(m.id, DOUBLE_TAP_REACTION);
                          reactionHaptic();
                          void reactions.toggle(m.id, DOUBLE_TAP_REACTION);
                        }}
                        preview={{
                          author: authorName,
                          time: messageTime,
                          body: m.body,
                          avatarUrl: authorAvatar,
                        }}
                        actions={[
                            ...(canReply
                              ? [
                                  {
                                    label: "Reply",
                                    icon: CornerUpLeft,
                                    onSelect: () => {
                                      setReplyTo({
                                        id: m.id,
                                        body: m.body ?? "",
                                        author: authorName,
                                        attachmentUrl: m.attachment_url ?? null,
                                      });
                                      composerRef.current?.focus();
                                    },
                                  },
                                ]
                              : []),
                          {
                            label: "View message",
                            icon: Maximize2,
                            onSelect: openFullMessage,
                          },
                          {
                            label: "Copy message",
                            icon: Copy,
                            onSelect: () => {
                              void navigator.clipboard.writeText(m.body).then(
                                () => toast.success("Copied"),
                                () => toast.error("Couldn't copy this message"),
                              );
                            },
                          },
                          {
                            label: "Forward",
                            icon: Forward,
                            onSelect: () => {
                              setForwardDraft(
                                shareDraftForMessage({
                                  body: m.body,
                                  attachmentUrl: m.attachment_url,
                                  author:
                                    m.sender?.username ??
                                    m.bot?.name ??
                                    m.webhook_meta?.name ??
                                    null,
                                }),
                              );
                            },
                          },
                          {
                            label: "Reply in thread",
                            icon: MessagesSquare,
                            onSelect: () =>
                              setThreadRoot({
                                id: m.id,
                                body: m.body ?? "",
                                author: isBot ? (botRow?.name ?? "Bot") : authorName,
                              }),
                          },
                          ...(canModerate
                            ? [
                                {
                                  label: "Reaction roles",
                                  icon: UserCog,
                                  onSelect: () => setReactionRoleMessageId(m.id),
                                },
                              ]
                            : []),
                          ...(canModerate
                            ? [
                                {
                                  label: pinnedIds.has(m.id) ? "Unpin message" : "Pin message",
                                  icon: pinnedIds.has(m.id) ? PinOff : Pin,
                                  onSelect: () => {
                                    void handlePinToggle(m.id, pinnedIds.has(m.id));
                                  },
                                },
                              ]
                            : []),
                          ...(mine
                            ? [
                                {
                                  label: "Delete message",
                                  icon: Trash2,
                                  destructive: true,
                                  onSelect: () => {
                                    void handleDeleteMessage(m.id);
                                  },
                                },
                              ]
                            : [
                                ...(canModerate
                                  ? [
                                      {
                                        label: "Delete for everyone",
                                        icon: Trash2,
                                        destructive: true,
                                        onSelect: () => {
                                          void handleDeleteMessage(m.id, { moderate: true });
                                        },
                                      },
                                    ]
                                  : []),
                                {
                                  label: "Report message",
                                  icon: Flag,
                                  onSelect: () => {
                                    void reportRealmMessage(m.id, "Reported from chat").then(
                                      () => toast.success("Thanks — a moderator will take a look"),
                                      (error: unknown) => {
                                        const message = error instanceof Error ? error.message : "";
                                        // A second report is a "nothing to do" state, not a failure:
                                        // say it plainly instead of flashing a red alarm.
                                        if (/already|duplicate|unique/i.test(message)) {
                                          toast.info("You already reported this message", {
                                            description:
                                              "A moderator can still see your first report.",
                                          });
                                          return;
                                        }
                                        toast.error(message || "Couldn't send that report");
                                      },
                                    );
                                  },
                                },
                              ]),
                        ]}
                      >
                        <div
                          className={`realm-message__body select-none touch-manipulation ${emojiTextClass(bodyText, "chat") ?? ""} ${String(m.id).startsWith("pending-") ? "opacity-55" : ""}`}
                        >
                            {m.reply_to ? (
                              <ReplyQuote
                                className="realm-reply-quote"
                                author={replyAuthorName}
                                body={replySource?.body ?? null}
                                attachmentUrl={replySource?.attachment_url ?? null}
                                audioUrl={replySource?.audio_url ?? null}
                                deleted={
                                  replyDeleted ||
                                  Boolean(
                                    (replySource as { deleted_at?: string | null } | null)
                                      ?.deleted_at,
                                  )
                                }
                                onJump={
                                  replyDeleted
                                    ? undefined
                                    : () => void jumpToReply(m.reply_to as string)
                                }
                              />
                            ) : null}
                          {renderGifSegments(renderedBody).map((seg, si) => {
                            if (seg.isGif || seg.isSticker) {
                              return <GifContent key={si}>{seg.marker ?? ""}</GifContent>;
                            }
                            const parts = splitEmojiSegments(seg.value, emojiNames);
                            const hasText = parts.some(
                              (p) => !p.name && !p.id && p.text && p.text.trim().length > 0,
                            );
                            const emojiCount = parts.filter((p) => p.name || p.id).length;
                            const isJumboji = !hasText && emojiCount > 0;
                            const emojiClass = isJumboji
                              ? emojiCount <= 3
                                ? "inline-block h-12 w-12 align-middle mx-1 my-0.5 object-contain"
                                : "inline-block h-8 w-8 align-middle mx-0.5 my-0.5 object-contain"
                              : "inline-block align-[-0.2em] mx-0.5 object-contain chat-inline-emoji";

                            return parts.map((part, xi) => {
                              const emojiUrl = part.id
                                ? joinedEmojiById.get(part.id)?.url
                                : part.name
                                  ? emojiByName.get(part.name)
                                  : undefined;

                              if (part.name || part.id) {
                                if (!emojiUrl) {
                                  // Unknown, removed, or blocked image: a muted
                                  // chip with the shortcode. Never the uuid.
                                  return (
                                    <span
                                      key={`${si}-${xi}`}
                                      className="inline-flex max-w-[9em] items-center truncate rounded bg-foreground/[0.06] px-1 font-mono text-[0.85em] leading-tight text-muted-foreground"
                                      title={part.name ? `:${part.name}:` : undefined}
                                    >
                                      {part.name ? `:${part.name}:` : ":emoji:"}
                                    </span>
                                  );
                                }
                                return (
                                  <RealmEmojiImage
                                    key={`${si}-${xi}`}
                                    url={emojiUrl}
                                    shortcode={part.name}
                                    animated={Boolean(joinedEmojiById.get(part.id ?? "")?.animated)}
                                    className={emojiClass}
                                    imageClassName="h-full w-full object-contain"
                                  />
                                );
                              }

                              return (
                                <MarkdownText
                                  key={`${si}-${xi}`}
                                  text={part.text}
                                  renderPlainText={(plain) =>
                                    renderCaptionWithTags(plain).map((p, pi) => {
                                      // @everyone / @here use the same pill.
                                      if (p.text && /^@(everyone|here)$/i.test(p.text)) {
                                        return (
                                          <span
                                            key={`${si}-${xi}-${pi}`}
                                            className="mention-highlight"
                                          >
                                            {p.text}
                                          </span>
                                        );
                                      }
                                      if (p.mentionToken) {
                                        return (
                                          <button
                                            key={`${si}-${xi}-${pi}`}
                                            type="button"
                                            data-interactive="true"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setPreviewUser({
                                                userId: p.mentionToken!,
                                                username: mentionLabels(p.mentionToken!).replace(
                                                  /^@/,
                                                  "",
                                                ),
                                                displayName: mentionLabels(p.mentionToken!),
                                                realmId: realm.data?.id ?? null,
                                              });
                                            }}
                                            className="mention-highlight cursor-pointer"
                                          >
                                            {mentionLabels(p.mentionToken!)}
                                          </button>
                                        );
                                      }
                                      if (p.mention) {
                                        // Unknown @names stay plain text.
                                        const hit = (members.data ?? []).find(
                                          (mm) =>
                                            (
                                              mm.profile as { username?: string } | null
                                            )?.username?.toLowerCase() === p.mention!.toLowerCase(),
                                        );
                                        if (!hit)
                                          return <span key={`${si}-${xi}-${pi}`}>{p.text}</span>;
                                        return (
                                          <button
                                            key={`${si}-${xi}-${pi}`}
                                            type="button"
                                            data-interactive="true"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              const prof = hit.profile as {
                                                username?: string;
                                                display_name?: string | null;
                                                avatar_url?: string | null;
                                              } | null;
                                              setPreviewUser({
                                                userId: hit.user_id,
                                                username: prof?.username ?? p.mention!,
                                                displayName: prof?.display_name ?? p.mention!,
                                                avatarUrl: prof?.avatar_url ?? null,
                                                realmRole: hit.role ?? null,
                                                realmId: realm.data?.id ?? null,
                                              });
                                            }}
                                            className="mention-highlight cursor-pointer"
                                          >
                                            {p.text}
                                          </button>
                                        );
                                      }
                                      if (p.tag) {
                                        return (
                                          <Link
                                            key={`${si}-${xi}-${pi}`}
                                            to="/tag/$tag"
                                            params={{ tag: p.tag }}
                                            className="text-primary hover:underline font-medium"
                                          >
                                            {p.text}
                                          </Link>
                                        );
                                      }
                                      if (p.url) {
                                        return (
                                          <a
                                            key={`${si}-${xi}-${pi}`}
                                            href={p.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-primary hover:underline break-words"
                                          >
                                            {p.text}
                                          </a>
                                        );
                                      }
                                      // Inline cat shortcodes (:cat_love: -> 22px, only-emoji -> 40px).
                                      return (
                                        <span key={`${si}-${xi}-${pi}`}>
                                          {renderTextWithCatEmoji(p.text, `${si}-${xi}-${pi}`)}
                                        </span>
                                      );
                                    })
                                  }
                                />
                              );
                            });
                          })}
                          {/* Bot embed cards sit under any text content. A card
                        button ("👋 Say hi") waves at the message and opens
                        the member's profile card. */}
                          <EmbedList
                            embeds={(m.embeds ?? null) as EmbedData[] | null}
                            onAction={(button) => {
                              if (button.action !== "wave" || !m.id) return;
                              void reactions.toggle(m.id, "👋");
                              if (button.user_id) void openMemberCard(button.user_id);
                            }}
                          />
                        </div>
                      </MessageActionMenu>
                      {/* Rich payloads: polls and queued tracks carry their own card. */}
                      {m.card?.type === "poll" && (
                        <PollCard card={m.card as PollCardPayload} canVote={joined} />
                      )}
                      {m.card?.type === "track" && <TrackCard card={m.card} />}
                      {!!m.reply_count && (
                        <button
                          type="button"
                          onClick={() =>
                            setThreadRoot({
                              id: m.id,
                              body: m.body ?? "",
                              author: isBot ? (botRow?.name ?? "Bot") : authorName,
                            })
                          }
                          className="mt-1 flex w-fit items-center gap-1.5 rounded-full border border-divider bg-foreground/[0.04] px-2.5 py-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
                        >
                          <MessagesSquare className="h-3 w-3" /> {threadLabel(m.reply_count)}
                        </button>
                      )}
                      <ReactionChips
                        scope="realm"
                        messageId={m.id}
                        groups={reactions.groupsFor(m.id)}
                        reactorsFor={reactions.reactorsFor}
                        // Realm messages all sit on the left of an avatar-padded column,
                        // so the chips follow the bubble's own left edge.
                        align="left"
                        canReact={canAddReactions}
                        hidden={String(m.id).startsWith("pending-")}
                        pulse={reactions.lastPulse}
                        onToggle={(emoji) => reactions.toggle(m.id, emoji)}
                      />
                      <SharedPostCards text={m.body} />
                      <MessageLinkPreviews
                        // Internal permalinks are cards now; previews stay for the
                        // outside web, so the same URL never renders twice.
                        text={bodyText}
                        messageId={m.id}
                        scope="realm"
                        canHide={mine || canModerate}
                        removed={removedPreviews.hidden.has(m.id)}
                      />
                    </div>
                  </div>
                  </SwipeableMessage>
                </Fragment>
              );
            })}
          </Fragment>
          {!roomMessages.isLoading && messages.data?.length === 0 && (
            <div className="text-center text-muted-foreground text-sm py-20">
              No messages yet. Start the convo 🔥
            </div>
          )}
          <div ref={endRef} />
        </div>
      )}

      <PinnedListSheet
        open={pinsOpen}
        onOpenChange={setPinsOpen}
        pins={pins}
        canModerate={canModerate}
        unpinningId={unpinningId}
        onJump={jumpToPin}
        onUnpin={(pin) => void handlePinToggle(pin.message_id, true)}
      />

      <ShareToChatSheet
        open={!!forwardDraft}
        onOpenChange={(next) => {
          if (!next) setForwardDraft(null);
        }}
        draft={forwardDraft}
      />
      <RealmSearchPage
        open={searchOpen}
        onOpenChange={(next) => {
          setSearchOpen(next);
          if (!next) clearOverlayHistory();
        }}
        realmName={c.name}
        channelName={currentRoom?.name ?? "general"}
        realmId={c.id}
        roomId={slashRoomId}
        members={(members.data ?? []).map((member) => ({
          userId: member.user_id,
          name: member.profile?.display_name || member.profile?.username || "Member",
          username: member.profile?.username ?? null,
          avatarUrl: member.profile?.avatar_url ?? null,
          role: member.role,
          status: presence.statusOf(member.user_id),
        }))}
        messages={messageRows.map((message) => ({
          id: message.id,
          body: message.body ?? "",
          author:
            message.bot?.name ||
            message.sender?.display_name ||
            message.sender?.username ||
            message.webhook_meta?.name ||
            "Member",
          createdAt: message.created_at,
          attachmentUrl: message.attachment_url ?? null,
        }))}
        pins={pins.map((pin) => ({
          id: pin.message_id,
          body: pin.message?.body ?? "Pinned message",
          author:
            pin.message?.sender?.display_name || pin.message?.sender?.username || null,
        }))}
        onJumpMessage={jumpToMessage}
        onOpenMember={(userId) => void openMemberCard(userId)}
      />
      <LevelsSheet
        open={levelsOpen}
        onOpenChange={(next) => {
          setLevelsOpen(next);
          if (!next) clearOverlayHistory();
        }}
        realmId={c.id}
      />
      <ThreadSheet
        open={!!threadRoot}
        onOpenChange={(open) => {
          if (!open) setThreadRoot(null);
        }}
        root={threadRoot}
        realmId={c.id}
        roomId={slashRoomId}
      />
      <ScheduleDialog
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
        realmId={c.id}
        roomId={slashRoomId}
        body={scheduleDraft}
        onScheduled={() => {
          setScheduleDraft("");
          composerRef.current?.clear();
        }}
      />
      <PollDialog open={pollOpen} onOpenChange={setPollOpen} realmId={c.id} roomId={slashRoomId} />
      <RealmEmojiPicker
        open={emojiOpen}
        onOpenChange={setEmojiOpen}
        realmId={c.id}
        canManage={canModerate}
        onPick={(token) => {
          // A custom emoji draws inline at the caret; a unicode glyph is text.
          if (token.startsWith("<")) composerRef.current?.insertEmoji?.(token);
          else composerRef.current?.insert(token, { space: true });
          composerRef.current?.focus();
        }}
      />
      <ReactionRoleDialog
        open={!!reactionRoleMessageId}
        onOpenChange={(open) => {
          if (!open) setReactionRoleMessageId(null);
        }}
        messageId={reactionRoleMessageId ?? ""}
        roles={rolesForMessage(reactionRoles.data ?? [], reactionRoleMessageId ?? "")}
        onChanged={() => void reactionRoles.refetch()}
      />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="glass-strong border-divider">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-destructive" /> Delete “{c.name}”?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the realm for everyone — including all rooms, messages,
              invites and voice rooms. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void handleDeleteRealm();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {deleting ? "Deleting…" : "Delete permanently"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <RealmProfilePreviewDialog
        user={previewUser}
        open={!!previewUser}
        onOpenChange={(open) => {
          if (!open) setPreviewUser(null);
        }}
        onMention={(uname) => {
          composerRef.current?.insert(`@${uname}`, { space: true });
          composerRef.current?.focus();
        }}
      />

      {!joined && (
        <div className="realm-deck__panel chrome flex shrink-0 items-center gap-3 px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold">
              Join {displayRoomName(c.name)}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              Read the rooms and start chatting.
            </p>
          </div>
          <Button
            onClick={() => void handleJoin()}
            className="min-h-10 shrink-0 gap-1.5 border-0 bg-primary px-4 text-[12px] font-bold text-primary-foreground shadow-md"
          >
            <UserPlus className="h-4 w-4" /> Join realm
          </Button>
        </div>
      )}

      {activeRoom?.kind !== "forum" && (activeRoom?.kind !== "voice" || showVoiceChat) && (
        <RealmComposer
          ref={composerRef}
          realmId={c.id}
          realmName={c.name}
          photos={recentPhotos}
          avatarUrl={myProfile?.avatar_url ?? null}
          scrollRef={messageListRef}
          uploadLimit={chatUploadLimitBytes(myProfile)}
          channelKey={sendChannelKey}
          userId={user?.id ?? null}
          joined={joined}
          sending={sending}
          composerBlock={Boolean(composerBlock)}
          writeBlockedNote={
            myWriteBlocked
              ? `Writing is off in ${activeRoom ? `#${activeRoom.name}` : `#${c.name}`} for you. A moderator can switch it back on.`
              : null
          }
          memberIds={(members.data ?? []).map((member) => member.user_id)}
          commands={[...realmCommands.commands, ...VOICE_BOT_COMMANDS]}
          commandsLoading={realmCommands.isLoading}
          onTypingChange={realmTyping.updateTyping}
          onSend={handleSend}
          reply={
            replyTo
              ? {
                  label: `Replying to ${replyTo.author}`,
                  preview: replyPreviewText({
                    body: replyTo.body,
                    attachmentUrl: replyTo.attachmentUrl,
                  }),
                  onCancel: () => setReplyTo(null),
                  onJump: () => void jumpToReply(replyTo.id),
                }
              : null
          }
          onManageEmoji={() => setEmojiOpen(true)}
          onPoll={() => setPollOpen(true)}
          onSchedule={(draft) => {
            setScheduleDraft(draft);
            setScheduleOpen(true);
          }}
          onInputFocus={() => scrollChatToLatest(messageListRef.current)}
        />
      )}
    </ChatSlideScreen>
      </div>
    </div>
  );
}

function SheetRowButton({
  children,
  onClick,
  destructive = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  destructive?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-medium transition-colors ${
        destructive
          ? "border-destructive/30 text-destructive hover:bg-destructive/10"
          : "glass border-divider hover:bg-foreground/5"
      }`}
    >
      {children}
    </button>
  );
}

