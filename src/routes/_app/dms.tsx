import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useVirtualWindow } from "@/hooks/use-virtual-window";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { UserAvatar, Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { previewText } from "@/lib/formatters";
import {
  Search,
  X,
  Check,
  Users,
  UsersRound,
  Camera,
  Loader2,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Trash2,
  SquarePen,
  ArrowUpRight,
  Folder,
  Image as ImageIcon,
  Mic,
  Link as LinkIcon,
  MessageSquare,
  Pin,
  PinOff,
  Plus,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CloseButton } from "@/components/ui/close-button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/lib/toast";
import { listMyGroups, type Group } from "@/lib/groups";
import { MAX_GROUP_PICKS, createGroupChat } from "@/lib/groups.functions";
import { squareImageFile } from "@/lib/image-square";
import { StatusIcon } from "@/components/presence/StatusDot";
import { usePresenceMap } from "@/lib/presence";
import { useDmFolders, useDmInboxPrefs } from "@/lib/dm-inbox";
import {
  loadMyBubbleColor,
  noteBubbleForeground,
  useUserStatus,
  useUserStatuses,
  type UserStatus,
} from "@/lib/user-status";
import { resolveAppleSearch } from "@/lib/music-resolve";
import { Music, Pause, Play } from "lucide-react";
import { openStatusComposer } from "@/lib/status-composer";
import { subscribeSafely } from "@/lib/realtime";
import { OfficialRizzBadge } from "@/components/OfficialRizzBadge";
import { RIZZ_OFFICIAL_ID } from "@/lib/post-quality";
import { OFFICIAL_HQ, officialPreviewText } from "@/lib/official";

export const Route = createFileRoute("/_app/dms")({
  head: () => ({
    meta: [
      { title: "Messages · RIZZ" },
      {
        name: "description",
        content:
          "Your RIZZ inbox: direct messages, group chats, live friends, and knocks in one place.",
      },
      { property: "og:title", content: "Messages · RIZZ" },
      {
        property: "og:description",
        content: "Keep up with your people through RIZZ chats, groups, and knocks.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DMsPage,
});

const DOUBLE_TAP_MS = 280;

type Thread = {
  other: {
    id: string;
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
  };
  last: { body: string | null; created_at: string };
  unread: number;
};

/** Chats deleted on this device are remembered here. */
const HIDDEN_DMS_KEY = "rizz:hidden-dms";

function fmtTime(iso: string) {
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d`;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function DMsPage() {
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [newMessageOpen, setNewMessageOpen] = useState(false);
  const [newMessageQuery, setNewMessageQuery] = useState("");
  const [showFolders, setShowFolders] = useState(false);
  const [tab, setTab] = useState<"all" | "unread" | "groups">("all");
  /** A folder chip narrows the list; null is the whole inbox. */
  const [folderFilter, setFolderFilter] = useState<string | null>(null);
  const [folderSheetOpen, setFolderSheetOpen] = useState(false);
  /** Folder queued for deletion: first tap arms it, second tap deletes. */
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);
  const [folderName, setFolderName] = useState("");
  const [dragFolder, setDragFolder] = useState<number | null>(null);
  /** When set, the new folder is created with this chat already inside. */
  const [folderChatTarget, setFolderChatTarget] = useState<string | null>(null);
  /** Long-pressed inbox row — opens the profile/delete sheet for that person. */
  const [rowMenu, setRowMenu] = useState<{
    id: string;
    username: string | null;
    display_name: string | null;
  } | null>(null);
  /** Chats deleted on this device: hidden here, and the messages you sent are removed. */
  const [hiddenDms, setHiddenDms] = useState<string[]>(() => {
    if (typeof localStorage === "undefined") return [];
    try {
      const raw = localStorage.getItem(HIDDEN_DMS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  });
  const longPressTimer = useRef<number | null>(null);
  const longPressFired = useRef(false);
  const pressStart = useRef<{ x: number; y: number } | null>(null);

  const startLongPress = (
    other: { id: string; username: string | null; display_name: string | null },
    point: { x: number; y: number },
  ) => {
    if (selecting) return;
    if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
    longPressFired.current = false;
    pressStart.current = point;
    longPressTimer.current = window.setTimeout(() => {
      longPressFired.current = true;
      setRowMenu(other);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(15);
    }, 500);
  };

  const cancelLongPress = (point?: { x: number; y: number }) => {
    if (longPressTimer.current) {
      // Cancel on movement (scrolling)
      if (point && pressStart.current) {
        const dist = Math.hypot(point.x - pressStart.current.x, point.y - pressStart.current.y);
        if (dist > 15) {
          window.clearTimeout(longPressTimer.current);
          longPressTimer.current = null;
          longPressFired.current = false;
          pressStart.current = null;
        }
      } else {
        window.clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
      }
    }
  };

  const endLongPress = () => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    pressStart.current = null;
    return longPressFired.current;
  };

  const deleteThread = async (other: { id: string; username: string | null }) => {
    if (!user) return;
    // Remove the half of the conversation that is yours…
    const { error } = await (supabase.from("direct_messages") as any)
      .update({ deleted_at: new Date().toISOString() })
      .eq("sender_id", user.id)
      .eq("recipient_id", other.id);
    if (error && !/deleted_at|schema cache/i.test(error.message ?? "")) {
      toast.error(error.message);
      return;
    }
    // …then keep the thread out of your inbox on this device.
    const next = [...new Set([...hiddenDms, other.id])];
    setHiddenDms(next);
    try {
      localStorage.setItem(HIDDEN_DMS_KEY, JSON.stringify(next));
    } catch {
      /* storage off — the messages are still deleted */
    }
    setRowMenu(null);
    await qc.invalidateQueries({ queryKey: ["dm-threads", user.id] });
    toast.success("Chat deleted");
  };
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [groupSheetOpen, setGroupSheetOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  /** Filters the member picker inside the "New group" sheet. */
  const [memberQuery, setMemberQuery] = useState("");
  const [groupPhoto, setGroupPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [creating, setCreating] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const navTimer = useRef<number | null>(null);
  const lastTap = useRef<{ id: string; at: number } | null>(null);

  const threads = useQuery({
    queryKey: ["dm-threads", user?.id],
    queryFn: async (): Promise<Thread[]> => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("direct_messages")
        .select(
          "*, sender:profiles!direct_messages_sender_id_fkey(id,username,display_name,avatar_url), recipient:profiles!direct_messages_recipient_id_fkey(id,username,display_name,avatar_url)",
        )
        .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      // group by other party
      const map = new Map<string, Thread>();
      for (const m of data ?? []) {
        const other = m.sender_id === user.id ? m.recipient : m.sender;
        if (!other) continue;
        const e = map.get(other.id);
        const isUnread = m.recipient_id === user.id && !m.read;
        if (!e) map.set(other.id, { other, last: m, unread: isUnread ? 1 : 0 });
        else if (isUnread) e.unread += 1;
      }
      return Array.from(map.values());
    },
    enabled: !!user,
    retry: false,
  });

  const groups = useQuery({
    queryKey: ["my-groups", user?.id],
    queryFn: () => (user ? listMyGroups(user.id) : Promise.resolve([])),
    enabled: !!user,
    retry: false,
  });

  // One presence request for every conversation, kept fresh by realtime.
  const presence = usePresenceMap((threads.data ?? []).map((thread) => thread.other.id));
  // Discord's request folder, RIZZ-labelled: a request waits in its own shelf
  // and never opens a chat on its own.
  const folders = useDmFolders(user?.id);
  const inboxPrefs = useDmInboxPrefs(user?.id);

  // Realtime replaces the old 15s poll: the thread list now refreshes when a
  // message actually lands. Two channels because each only filters one column.
  useEffect(() => {
    if (!user) return;
    const refresh = () => qc.invalidateQueries({ queryKey: ["dm-threads", user.id] });
    const asSender = supabase
      .channel(`dm-threads-sent-${user.id}-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "direct_messages",
          filter: `sender_id=eq.${user.id}`,
        },
        refresh,
      );
    subscribeSafely(asSender);
    const asRecipient = supabase
      .channel(`dm-threads-received-${user.id}-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "direct_messages",
          filter: `recipient_id=eq.${user.id}`,
        },
        refresh,
      );
    subscribeSafely(asRecipient);
    return () => {
      supabase.removeChannel(asSender);
      supabase.removeChannel(asRecipient);
    };
  }, [user, qc]);

  // Socket death on mobile must not strand the inbox: resync on return.
  useEffect(() => {
    if (!user) return;
    let lastSync = 0;
    const sync = () => {
      const now = Date.now();
      if (now - lastSync < 2000) return;
      lastSync = now;
      void qc.invalidateQueries({ queryKey: ["dm-threads", user.id] });
      void qc.invalidateQueries({ queryKey: ["my-groups", user.id] });
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", sync);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", sync);
    };
  }, [user, qc]);

  // Members see a new group in their DMs list the moment they're added.
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`dms-groups-${user.id}-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "group_members", filter: `user_id=eq.${user.id}` },
        () => qc.invalidateQueries({ queryKey: ["my-groups", user.id] }),
      );
    subscribeSafely(channel);
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, qc]);

  // Leaving the page (or pressing back) cancels selection mode.
  useEffect(() => {
    if (!selecting) return;
    const cancel = () => {
      setSelecting(false);
      setSelected([]);
    };
    window.addEventListener("popstate", cancel);
    return () => window.removeEventListener("popstate", cancel);
  }, [selecting]);

  useEffect(
    () => () => {
      if (navTimer.current) window.clearTimeout(navTimer.current);
    },
    [],
  );

  useEffect(
    () => () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    },
    [photoPreview],
  );

  const filtered = useMemo(() => {
    const list = threads.data ?? [];
    if (!q.trim()) return list;
    const t = q.toLowerCase();
    return list.filter(
      ({ other }) =>
        other.username?.toLowerCase().includes(t) || other.display_name?.toLowerCase().includes(t),
    );
  }, [threads.data, q]);

  const filteredGroups = useMemo(() => {
    // One row per group, even if the membership join ever returns it twice.
    const seen = new Set<string>();
    const list = (groups.data ?? []).filter((g) => {
      if (seen.has(g.id)) return false;
      seen.add(g.id);
      return true;
    });
    if (!q.trim()) return list;
    const t = q.toLowerCase();
    return list.filter((g) => g.name.toLowerCase().includes(t));
  }, [groups.data, q]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  /**
   * People who can be pulled into a new group: the creator's DM partners.
   * createGroupChat rejects anyone outside this set, so the picker offers
   * exactly what the server will accept.
   */
  const memberCandidates = useMemo(() => {
    const list = (threads.data ?? [])
      .map((thread) => thread.other)
      .filter((other) => other.id !== user?.id && !hiddenDms.includes(other.id));
    const seen = new Set<string>();
    const unique = list.filter((other) => {
      if (seen.has(other.id)) return false;
      seen.add(other.id);
      return true;
    });
    const term = memberQuery.trim().toLowerCase();
    if (!term) return unique;
    return unique.filter(
      (other) =>
        (other.display_name ?? "").toLowerCase().includes(term) ||
        (other.username ?? "").toLowerCase().includes(term),
    );
  }, [threads.data, user?.id, hiddenDms, memberQuery]);

  const activeThreads = useMemo(
    () => filtered.filter(({ other }) => !hiddenDms.includes(other.id)),
    [filtered, hiddenDms],
  );

  const selectedFolder = folders.folders.find((folder) => folder.id === folderFilter) ?? null;
  const visibleThreads = useMemo(() => {
    const list = selectedFolder
      ? activeThreads.filter(({ other }) => selectedFolder.chatIds.includes(other.id))
      : activeThreads;
    if (!inboxPrefs.pinned.length) return list;
    const rank = new Map(inboxPrefs.pinned.map((id, index) => [id, index]));
    return [...list].sort((a, b) => {
      const ra = rank.get(a.other.id);
      const rb = rank.get(b.other.id);
      if (ra === undefined && rb === undefined) return 0;
      if (ra === undefined) return 1;
      if (rb === undefined) return -1;
      return ra - rb;
    });
  }, [activeThreads, selectedFolder, inboxPrefs.pinned]);

  const unreadTotal = useMemo(
    () => activeThreads.reduce((total, thread) => total + thread.unread, 0),
    [activeThreads],
  );
  const onlineThreads = useMemo(
    () => activeThreads.filter((thread) => presence.statusOf(thread.other.id) !== "offline"),
    [activeThreads, presence],
  );
  const peerStatuses = useUserStatuses(visibleThreads.map(({ other }) => other.id));
  // Note previews: one shared <audio>, resolved lazily per track and cached.
  const [playingNoteId, setPlayingNoteId] = useState<string | null>(null);
  const noteAudioRef = useRef<HTMLAudioElement | null>(null);
  const notePreviewCacheRef = useRef(new Map<string, string | null>());
  const stopNoteAudio = useCallback(() => {
    noteAudioRef.current?.pause();
    noteAudioRef.current = null;
    setPlayingNoteId(null);
  }, []);
  useEffect(() => stopNoteAudio, [stopNoteAudio]);
  const toggleNotePreview = useCallback(
    async (
      userId: string,
      track: { title: string; artist: string | null; previewUrl?: string | null },
    ) => {
      if (playingNoteId === userId) {
        stopNoteAudio();
        return;
      }
      stopNoteAudio();
      // A stored real preview plays instantly; older notes resolve live once.
      let url: string | null | undefined = track.previewUrl || undefined;
      if (!url) {
        url = notePreviewCacheRef.current.get(userId);
        if (url === undefined) {
          const result = await resolveAppleSearch(`${track.title} ${track.artist ?? ""}`.trim());
          url = result.ok ? result.track.preview : null;
          notePreviewCacheRef.current.set(userId, url);
        }
      } else {
        notePreviewCacheRef.current.set(userId, url);
      }
      if (!url) {
        toast.info("No preview available for this track");
        return;
      }
      const audio = new Audio(url);
      audio.volume = 0.7;
      audio.onended = () => setPlayingNoteId(null);
      noteAudioRef.current = audio;
      try {
        await audio.play();
        setPlayingNoteId(userId);
      } catch {
        toast.error("Couldn't play that preview");
        noteAudioRef.current = null;
      }
    },
    [playingNoteId, stopNoteAudio],
  );
  // IG-style note reactions: tap a note bubble (long-press a music note) and
  // send an emoji straight into that chat — it lands as an emoji-only message.
  const [noteReactionTarget, setNoteReactionTarget] = useState<{
    id: string;
    name: string;
    username: string;
    title: string;
    color: string;
  } | null>(null);
  const [sendingNoteReaction, setSendingNoteReaction] = useState(false);
  const noteLongPressTimer = useRef<number | null>(null);
  const noteLongPressFired = useRef(false);
  useEffect(
    () => () => {
      if (noteLongPressTimer.current) window.clearTimeout(noteLongPressTimer.current);
    },
    [],
  );
  const openNoteReactions = useCallback(
    (target: { id: string; name: string; username: string; title: string; color: string }) => {
      stopNoteAudio();
      setNoteReactionTarget(target);
    },
    [stopNoteAudio],
  );
  const notePressHandlers = (target: {
    id: string;
    name: string;
    username: string;
    title: string;
    color: string;
  }) => ({
    onPointerDown: () => {
      noteLongPressFired.current = false;
      noteLongPressTimer.current = window.setTimeout(() => {
        noteLongPressFired.current = true;
        openNoteReactions(target);
      }, 450);
    },
    onPointerUp: () => {
      if (noteLongPressTimer.current) window.clearTimeout(noteLongPressTimer.current);
    },
    onPointerLeave: () => {
      if (noteLongPressTimer.current) window.clearTimeout(noteLongPressTimer.current);
    },
    onPointerCancel: () => {
      if (noteLongPressTimer.current) window.clearTimeout(noteLongPressTimer.current);
    },
    onContextMenu: (event: { preventDefault: () => void }) => {
      event.preventDefault();
      openNoteReactions(target);
    },
    onDoubleClick: () => openNoteReactions(target),
  });
  const sendNoteReaction = async (emoji: string) => {
    const target = noteReactionTarget;
    if (!user || !target || sendingNoteReaction) return;
    setSendingNoteReaction(true);
    const { error } = await supabase.from("direct_messages").insert({
      sender_id: user.id,
      recipient_id: target.id,
      body: emoji,
    });
    setSendingNoteReaction(false);
    if (error) {
      toast.error("Couldn't send that reaction");
      return;
    }
    toast.success(`Reacted to ${target.name}'s note`);
    setNoteReactionTarget(null);
    void qc.invalidateQueries({ queryKey: ["dm-threads", user.id] });
    void qc.invalidateQueries({ queryKey: ["dm", user.id, target.id] });
  };
  /** Solid, saturated bubble colour per person (hash of the user id). */
  const noteColorFor = (seed: string) => {
    const palette = [
      "#ff8a00",
      "#ff2e7e",
      "#7c5cff",
      "#0bb8a6",
      "#3d8bff",
      "#ff4655",
      "#d946ef",
      "#f5b301",
    ];
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    return palette[hash % palette.length]!;
  };
  /** IG note lines: a bold title over a muted subline (track/artist, second
   *  line of the status text, or where they are shrug-free). */
  const noteLines = (status: UserStatus | null | undefined) => {
    if (status?.track?.title) {
      return {
        title: status.track.title,
        sub: status.track.artist || status.body?.split("\n")[0]?.trim() || undefined,
        music: true,
      };
    }
    const lines = (status?.body ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    return {
      title: lines[0] || status?.location || "Active now",
      sub: lines[1] || (lines[0] ? status?.location || undefined : undefined),
      music: false,
    };
  };
  const unreadThreads = useMemo(
    () => activeThreads.filter((thread) => thread.unread > 0),
    [activeThreads],
  );
  // The visible thread list, rendered through a window so a long inbox only
  // mounts the rows near the viewport. Rows are a fixed 80px tall.
  const listedThreads = tab === "unread" ? unreadThreads : visibleThreads;
  const threadWindow = useVirtualWindow<HTMLDivElement>({
    count: listedThreads.length,
    rowHeight: 80,
  });

  // Status lines for the rows and the "you" row. One query for the whole list;
  // the database has already filtered what this viewer may see.
  const myStatus = useUserStatus(user?.id);
  const myBubbleColor = myStatus?.bubbleColor ?? loadMyBubbleColor(user?.id);
  const myAvatar = (user?.user_metadata?.avatar_url as string | undefined) ?? null;
  const myName =
    (typeof user?.user_metadata?.username === "string" && user.user_metadata.username) ||
    "Your status";

  const unreadForFolder = (chatIds: string[]) =>
    activeThreads.reduce(
      (total, thread) => total + (chatIds.includes(thread.other.id) ? thread.unread : 0),
      0,
    );

  const createFolder = () => {
    const id = folders.create(folderName, folderChatTarget);
    setFolderName("");
    setFolderChatTarget(null);
    setFolderSheetOpen(false);
    if (id) setFolderFilter(id);
  };

  const exitSelection = () => {
    setSelecting(false);
    setSelected([]);
  };

  const toggleSelected = (userId: string) => {
    if (selected.includes(userId)) {
      const next = selected.filter((id) => id !== userId);
      setSelected(next);
      // Unselecting everyone leaves selection mode.
      if (!next.length) setSelecting(false);
      return;
    }
    if (selected.length >= MAX_GROUP_PICKS) {
      toast.error(`You can add up to ${MAX_GROUP_PICKS} members`);
      return;
    }
    setSelected([...selected, userId]);
  };

  const startSelecting = (userId: string) => {
    setSelecting(true);
    setSelected([userId]);
  };

  /** Double tap toggles selection mode; single tap still opens the conversation. */
  const handleRowTap = (other: Thread["other"]) => {
    if (selecting) {
      toggleSelected(other.id);
      return;
    }
    const now = Date.now();
    const isDoubleTap =
      lastTap.current?.id === other.id && now - lastTap.current.at < DOUBLE_TAP_MS;
    lastTap.current = { id: other.id, at: now };
    if (isDoubleTap) {
      if (navTimer.current) {
        window.clearTimeout(navTimer.current);
        navTimer.current = null;
      }
      lastTap.current = null;
      startSelecting(other.id);
      return;
    }
    if (navTimer.current) window.clearTimeout(navTimer.current);
    navTimer.current = window.setTimeout(() => {
      navTimer.current = null;
      nav({ to: "/dm/$userId", params: { userId: other.id } });
    }, DOUBLE_TAP_MS);
  };

  const pickGroupPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPreparingPhoto(true);
    try {
      const squared = await squareImageFile(file, { label: "photo" });
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setGroupPhoto(squared);
      setPhotoPreview(URL.createObjectURL(squared));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't use that photo.");
    } finally {
      setPreparingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  const createTheGroup = async () => {
    if (!user) return;
    const name = groupName.trim();
    if (!name) {
      toast.error("Give the group a name.");
      return;
    }
    if (selected.length < 1) {
      toast.error("Pick at least one person to start a group.");
      return;
    }
    setCreating(true);
    try {
      let iconUrl: string | null = null;
      if (groupPhoto) {
        const path = `${user.id}/group-icons/${crypto.randomUUID()}.jpg`;
        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(path, groupPhoto, {
            contentType: groupPhoto.type || "image/jpeg",
            upsert: true,
            cacheControl: "31536000",
          });
        if (uploadError) throw uploadError;
        iconUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      }
      const group = await createGroupChat({ name, iconUrl, memberIds: selected });
      toast.success(`${group.name} is ready ✨`);
      qc.invalidateQueries({ queryKey: ["my-groups"] });
      setGroupSheetOpen(false);
      setGroupName("");
      setMemberQuery("");
      setGroupPhoto(null);
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setPhotoPreview(null);
      exitSelection();
      nav({ to: "/g/$id", params: { id: group.id } });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't create that group.");
    } finally {
      setCreating(false);
    }
  };

  return (
    // Full-bleed inside the padded shell: rows own their 16px gutters and the
    // hairlines run edge to edge, the way a message list should.
    <div className="dms-page -mt-3 w-auto pb-6 md:mx-auto md:-mx-4 md:max-w-2xl lg:-mx-6">
      {selecting ? (
        <div className="flex items-center gap-2 border-b border-divider px-4 py-2">
          <CloseButton
            onClick={exitSelection}
            aria-label="Cancel selection"
            className="rounded-full"
          />
          <span className="min-w-0 flex-1 text-[13px] font-semibold">
            {selected.length} selected{" "}
            <span className="font-normal text-muted-foreground">(max {MAX_GROUP_PICKS})</span>
          </span>
          <button
            type="button"
            onClick={() => setGroupSheetOpen(true)}
            disabled={selected.length < 1}
            className="min-h-10 shrink-0 rounded-full bg-foreground px-4 text-[12px] font-semibold text-background disabled:opacity-40"
          >
            Create group
          </button>
        </div>
      ) : (
        <header className="flex items-start justify-between gap-3 px-4 pb-4 pt-5">
          <div className="min-w-0">
            <h1 className="text-[22px] font-bold leading-tight tracking-tight text-foreground">
              Messages
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
            <button
              type="button"
              title="Chat folders"
              aria-label="Chat folders"
              aria-expanded={showFolders}
              onClick={() => setShowFolders((value) => !value)}
              className="grid h-11 w-11 place-items-center rounded-full bg-foreground/[0.06] text-foreground transition-all hover:bg-foreground/[0.1] active:scale-95"
            >
              <Folder className="h-5 w-5" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              title="New group"
              aria-label="New group"
              onClick={() => setGroupSheetOpen(true)}
              className="grid h-11 w-11 place-items-center rounded-full bg-foreground/[0.06] text-foreground transition-all hover:bg-foreground/[0.1] active:scale-95"
            >
              <UsersRound className="h-5 w-5" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              title="New message"
              aria-label="New message"
              onClick={() => setNewMessageOpen(true)}
              className="grid h-11 w-11 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm transition-all hover:bg-primary/90 active:scale-95"
            >
              <SquarePen className="h-5 w-5" strokeWidth={2.2} />
            </button>
          </div>
        </header>
      )}

      {/* One quiet pill, pinned while the list moves under it. */}
      <div className="sticky-page-bar px-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            aria-label="Search conversations"
            className="h-10 rounded-full border-transparent bg-surface-2 pl-10 pr-10 text-[14px] shadow-none transition-shadow focus-visible:ring-2 focus-visible:ring-primary/50"
          />
          {q && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQ("")}
              className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Discord's tab clarity, Instagram's restraint: words, one underline. */}
      {!selecting && (
        <div
          role="tablist"
          aria-label="Conversation filters"
          className="mx-4 mb-1 mt-2 flex rounded-full bg-foreground/[0.05] p-1"
        >
          {(
            [
              { id: "all", label: "All" },
              { id: "unread", label: "Unread" },
              { id: "groups", label: "Groups" },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`flex min-h-9 flex-1 items-center justify-center rounded-full px-3 text-[13.5px] transition-all active:scale-[0.98] ${
                  active
                    ? "bg-foreground font-bold text-background shadow-sm"
                    : "font-semibold text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
                {item.id === "unread" && unreadTotal > 0 ? (
                  <span
                    aria-label={`${unreadTotal} unread`}
                    className={`ml-1.5 inline-grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-extrabold leading-none ${
                      active
                        ? "bg-background/25 text-background"
                        : "bg-primary text-primary-foreground"
                    }`}
                  >
                    {unreadTotal}
                  </span>
                ) : item.id === "groups" && (groups.data ?? []).length > 0 ? (
                  <span
                    className={`ml-1.5 text-[11px] font-bold tabular-nums ${active ? "opacity-70" : "text-muted-foreground"}`}
                  >
                    {(groups.data ?? []).length}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}

      {/* Notes (Instagram-style): solid tailed bubbles that hug their text
          over big avatars — your note first (opens the status composer), then
          active friends. Tap a bubble to react (long-press a music note to
          react instead of playing); tap the avatar to open the chat. */}
      {!selecting && tab !== "groups" && (
        <div
          aria-label="Active now"
          className="flex items-end gap-5 overflow-x-auto px-4 pb-2 pt-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            onClick={openStatusComposer}
            aria-label="Set your status"
            className="flex shrink-0 flex-col items-center transition-transform active:scale-95"
          >
            <span
              className={`relative z-10 -mb-1.5 flex max-w-[144px] flex-col items-center rounded-[20px] px-3 py-[7px] text-center shadow-sm ${
                myBubbleColor ? "" : "bg-primary text-primary-foreground"
              }`}
              style={
                myBubbleColor
                  ? { backgroundColor: myBubbleColor, color: noteBubbleForeground(myBubbleColor) }
                  : undefined
              }
            >
              <span className="flex max-w-full items-center justify-center gap-1 text-[12px] font-extrabold leading-tight">
                {myStatus?.track?.title && (
                  <Music className="h-3 w-3 shrink-0 opacity-80" aria-hidden="true" />
                )}
                <span className="truncate">
                  {myStatus ? noteLines(myStatus).title : "Share a status"}
                </span>
              </span>
              {myStatus && noteLines(myStatus).sub && (
                <span className="w-full truncate text-[10.5px] font-medium leading-tight opacity-70">
                  {noteLines(myStatus).sub}
                </span>
              )}
              <span
                aria-hidden="true"
                className="absolute -bottom-[3px] left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-inherit"
              />
            </span>
            <span className="relative block h-[60px] w-[60px] shrink-0">
              <span className="grid h-full w-full place-items-center overflow-hidden rounded-full bg-surface-2 text-[19px] font-bold text-foreground">
                {myAvatar ? (
                  <img src={myAvatar} alt="" className="h-full w-full object-cover" />
                ) : (
                  myName.charAt(0).toUpperCase()
                )}
              </span>
              {!myStatus && (
                <span className="absolute -bottom-0.5 -right-0.5 z-10 grid h-5 w-5 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm ring-2 ring-background">
                  <Plus className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                </span>
              )}
            </span>
            <span className="mt-1.5 w-[84px] truncate text-center text-[12px] font-medium text-foreground/80">
              Your note
            </span>
          </button>

          {onlineThreads.map(({ other, unread }) => {
            const note = peerStatuses.data?.[other.id];
            const lines = noteLines(note);
            const color = note?.bubbleColor || noteColorFor(other.id);
            const fg = noteBubbleForeground(color);
            const isPlaying = playingNoteId === other.id;
            const displayName = other.display_name || other.username || "Friend";
            const reactionTarget = {
              id: other.id,
              name: displayName,
              username: other.username ?? "",
              title: lines.title,
              color,
            };
            const bubble = (
              <>
                <span className="flex max-w-full items-center justify-center gap-1 text-[12px] font-extrabold leading-tight">
                  {lines.music ? (
                    isPlaying ? (
                      <span className="flex h-3 shrink-0 items-end gap-[2px]" aria-hidden="true">
                        {[0, 1, 2].map((bar) => (
                          <span
                            key={bar}
                            className="note-eq-bar block h-3 w-[3px] rounded-full bg-current"
                            style={{ animationDelay: `${bar * 0.18}s` }}
                          />
                        ))}
                      </span>
                    ) : (
                      <Music className="h-3 w-3 shrink-0 opacity-85" aria-hidden="true" />
                    )
                  ) : null}
                  <span className="max-w-[118px] truncate">{lines.title}</span>
                </span>
                {lines.sub && (
                  <span className="w-full truncate text-[10.5px] font-medium leading-tight opacity-70">
                    {lines.sub}
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className="absolute -bottom-[3px] left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-inherit"
                />
              </>
            );
            const bubbleClass =
              "relative z-10 -mb-1.5 flex max-w-[144px] flex-col items-center rounded-[20px] px-3 py-[7px] text-center shadow-sm transition-transform active:scale-95";
            return (
              <div key={other.id} className="flex shrink-0 flex-col items-center">
                {note?.track ? (
                  <button
                    type="button"
                    {...notePressHandlers(reactionTarget)}
                    onClick={() => {
                      if (noteLongPressFired.current) {
                        noteLongPressFired.current = false;
                        return;
                      }
                      void toggleNotePreview(other.id, note.track!);
                    }}
                    aria-label={
                      isPlaying
                        ? `Pause preview of ${lines.title}. Long-press to react.`
                        : `Play preview of ${lines.title}. Long-press to react.`
                    }
                    aria-pressed={isPlaying}
                    className={bubbleClass}
                    style={{ backgroundColor: color, color: fg }}
                  >
                    {bubble}
                    <span className="sr-only">{isPlaying ? "Pause" : "Play"} preview</span>
                    {isPlaying ? <Pause className="sr-only" aria-hidden="true" /> : null}
                  </button>
                ) : (
                  <button
                    type="button"
                    {...notePressHandlers(reactionTarget)}
                    onClick={() => openNoteReactions(reactionTarget)}
                    aria-label={`React to ${displayName}'s note: ${lines.title}`}
                    className={bubbleClass}
                    style={{ backgroundColor: color, color: fg }}
                  >
                    {bubble}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleRowTap(other)}
                  aria-label={`Message ${displayName}`}
                  className="flex flex-col items-center transition-transform active:scale-95"
                >
                  <span className="relative block">
                    <Avatar className="h-[60px] w-[60px]">
                      <AvatarImage src={other.avatar_url ?? undefined} />
                      <AvatarFallback className="bg-surface-2 text-[19px] font-semibold text-foreground">
                        {(other.username ?? "?").charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="absolute -bottom-0.5 -right-0.5 grid h-[18px] w-[18px] place-items-center rounded-full bg-background">
                      <StatusIcon status={presence.statusOf(other.id)} size={12} />
                    </span>
                  </span>
                  <span className="mt-1.5 w-[84px] truncate text-center text-[12px] font-medium text-foreground/80">
                    {displayName}
                  </span>
                  {unread > 0 && <span className="sr-only">{unread} unread</span>}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <Sheet
        open={noteReactionTarget !== null}
        onOpenChange={(open) => {
          if (!open) setNoteReactionTarget(null);
        }}
      >
        <SheetContent
          side="bottom"
          className="rounded-t-3xl border-divider bg-card pb-[max(env(safe-area-inset-bottom),1rem)]"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="font-display text-lg">
              {noteReactionTarget ? `React to ${noteReactionTarget.name}'s note` : "React to note"}
            </SheetTitle>
          </SheetHeader>
          {noteReactionTarget ? (
            <div className="pt-4">
              <div className="flex justify-center">
                <span
                  className="relative flex max-w-[220px] flex-col items-center rounded-[20px] px-4 py-2.5 text-center shadow-sm"
                  style={{
                    backgroundColor: noteReactionTarget.color,
                    color: noteBubbleForeground(noteReactionTarget.color),
                  }}
                >
                  <span className="max-w-[190px] truncate text-[14px] font-extrabold leading-tight">
                    {noteReactionTarget.title}
                  </span>
                  {noteReactionTarget.username ? (
                    <span className="mt-0.5 text-[11px] font-medium opacity-70">
                      @{noteReactionTarget.username}
                    </span>
                  ) : null}
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-[3px] left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-inherit"
                  />
                </span>
              </div>
              <div className="mt-6 grid grid-cols-4 gap-2" role="group" aria-label="Reactions">
                {(
                  [
                    ["❤️", "heart"],
                    ["😂", "joy"],
                    ["😮", "wow"],
                    ["😢", "sad"],
                    ["👏", "clap"],
                    ["🔥", "fire"],
                    ["👍", "thumbs up"],
                    ["🎉", "party"],
                  ] as const
                ).map(([emoji, label]) => (
                  <button
                    key={emoji}
                    type="button"
                    disabled={sendingNoteReaction}
                    onClick={() => void sendNoteReaction(emoji)}
                    aria-label={`Send ${label} reaction`}
                    className="grid h-14 place-items-center rounded-2xl bg-foreground/[0.04] text-[26px] leading-none transition-all hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-90 disabled:opacity-50"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const targetId = noteReactionTarget.id;
                  setNoteReactionTarget(null);
                  if (navTimer.current) window.clearTimeout(navTimer.current);
                  navTimer.current = null;
                  nav({ to: "/dm/$userId", params: { userId: targetId } });
                }}
                className="mt-4 h-11 w-full rounded-full border border-divider text-[13.5px] font-bold text-foreground transition-colors hover:bg-foreground/[0.04] active:scale-[0.99]"
              >
                Open chat instead
              </button>
              {sendingNoteReaction ? (
                <p className="mt-2 text-center text-[11.5px] text-muted-foreground">
                  Sending reaction…
                </p>
              ) : null}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Folders: still named, collapsible and drag-reorderable — just words now. */}
      {!selecting && (showFolders || folders.folders.length > 0) && (
        <>
          <div className="flex items-center gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={() => setFolderFilter(null)}
              aria-pressed={!folderFilter}
              className={`shrink-0 rounded-full border px-3.5 py-2 text-[12.5px] font-bold transition-all active:scale-95 ${
                !folderFilter
                  ? "border-transparent bg-primary text-primary-foreground shadow-sm"
                  : "border-divider text-muted-foreground hover:text-foreground"
              }`}
            >
              Everything
            </button>
            {folders.folders.map((folder, index) => {
              const unread = unreadForFolder(folder.chatIds);
              const active = folderFilter === folder.id;
              return (
                <div
                  key={folder.id}
                  draggable
                  onDragStart={() => setDragFolder(index)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => {
                    if (dragFolder !== null) folders.reorder(dragFolder, index);
                    setDragFolder(null);
                  }}
                  className={`flex shrink-0 items-center rounded-full border transition-all active:scale-95 ${
                    active
                      ? "border-transparent bg-primary text-primary-foreground shadow-sm"
                      : "border-divider text-muted-foreground"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFolderFilter(folder.id);
                      if (folder.collapsed) folders.toggle(folder.id);
                    }}
                    aria-pressed={active}
                    className="flex min-h-8 items-center gap-1.5 pl-2.5 pr-1 text-[12px] font-semibold"
                  >
                    <span className="max-w-28 truncate">{folder.name}</span>
                    {unread > 0 && (
                      <span
                        aria-label={`${unread} unread`}
                        className={`grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-extrabold leading-none ${
                          active
                            ? "bg-primary-foreground/25 text-primary-foreground"
                            : "bg-primary text-primary-foreground"
                        }`}
                      >
                        {unread}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      folders.toggle(folder.id);
                      // A collapsed group has no list to show; leave its filter so
                      // the inbox never looks empty for no reason.
                      if (folderFilter === folder.id) setFolderFilter(null);
                    }}
                    aria-label={
                      folder.collapsed ? `Expand ${folder.name}` : `Collapse ${folder.name}`
                    }
                    aria-expanded={!folder.collapsed}
                    className="grid h-8 w-7 place-items-center rounded-r-full opacity-60"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${folder.collapsed ? "-rotate-90" : ""}`}
                    />
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setFolderSheetOpen(true)}
              className="flex shrink-0 items-center gap-1 px-2 text-[12px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              <FolderPlus className="h-3.5 w-3.5" /> New
            </button>
          </div>
          {folderFilter && selectedFolder?.collapsed && (
            <p className="px-4 pt-2 text-[12px] text-muted-foreground">
              {selectedFolder.name} is collapsed — its {selectedFolder.chatIds.length} chat
              {selectedFolder.chatIds.length === 1 ? "" : "s"} are tucked away.
            </p>
          )}
        </>
      )}

      {/* Groups: the same row as a chat, not a rail of cards. */}
      {tab === "groups" && !selecting && (
        <section aria-label="Groups">
          <div className="flex items-center justify-between px-4 pb-1 pt-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Groups
            </h2>
            <button
              type="button"
              onClick={() => setGroupSheetOpen(true)}
              className="text-[12px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              New
            </button>
          </div>
          {filteredGroups.length === 0 ? (
            <p className="px-4 py-10 text-[14px] text-muted-foreground">No groups yet.</p>
          ) : (
            filteredGroups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => nav({ to: "/g/$id", params: { id: g.id } })}
                className="flex min-h-[76px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2 active:bg-surface-3"
              >
                <GroupAvatar group={g} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-normal leading-5 text-foreground">
                    {g.name}
                  </p>
                  <p className="mt-1 truncate text-[14px] leading-5 text-muted-foreground">
                    {g.member_count} member{g.member_count === 1 ? "" : "s"}
                  </p>
                </div>
              </button>
            ))
          )}
        </section>
      )}

      {/* Chats: full-bleed rows, 72px tall, one hairline between them. */}
      {(tab === "all" || tab === "unread") && (
        <div>
          {threads.isError && (
            <p className="px-4 py-6 text-[14px] text-muted-foreground">
              Messages couldn’t load. Check your connection and try again.
            </p>
          )}
          {threads.isPending && !threads.isError && (
            <div className="space-y-1 px-4 py-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[76px] rounded-none" />
              ))}
            </div>
          )}
          <div>
            <div ref={threadWindow.ref}>
            {threadWindow.topPad > 0 && (
              <div aria-hidden="true" style={{ height: threadWindow.topPad }} />
            )}
            {listedThreads.slice(threadWindow.start, threadWindow.end).map(({ other, last, unread }) => {
              const isSelected = selectedSet.has(other.id);
              const status = presence.statusOf(other.id);
              const preview = previewText(
                officialPreviewText((last as { card?: unknown }).card) ?? last.body,
              );
              const PreviewIcon =
                preview === "Photo" || preview === "GIF"
                  ? ImageIcon
                  : preview.startsWith("Voice note")
                    ? Mic
                    : preview.startsWith("Link:")
                      ? LinkIcon
                      : null;
              return (
                <Fragment key={other.id}>
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => {
                      const wasLongPress = endLongPress();
                      if (wasLongPress) {
                        longPressFired.current = false;
                        return;
                      }
                      handleRowTap(other);
                    }}
                    onPointerDown={(e) => startLongPress(other, { x: e.clientX, y: e.clientY })}
                    onPointerUp={() => {
                      endLongPress();
                    }}
                    onPointerCancel={() => {
                      cancelLongPress();
                      longPressFired.current = false;
                    }}
                    onPointerMove={(e) => cancelLongPress({ x: e.clientX, y: e.clientY })}
                    onPointerLeave={() => {
                      endLongPress();
                      longPressFired.current = false;
                    }}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setRowMenu(other);
                    }}
                    aria-pressed={selecting ? isSelected : undefined}
                    className={`flex h-auto min-h-[76px] w-full cursor-pointer items-center justify-start gap-3 px-4 py-2.5 text-left transition-colors ${
                      isSelected ? "bg-surface-2" : "hover:bg-surface-2 active:bg-surface-3"
                    }`}
                  >
                    <div className="relative shrink-0">
                      <Avatar className="h-[60px] w-[60px]">
                        <AvatarImage
                          src={other.avatar_url ?? undefined}
                          className="h-full w-full object-cover"
                        />
                        <AvatarFallback className="bg-surface-2 text-[17px] font-semibold text-foreground">
                          {(other.username ?? "?").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      {/* Presence only earns a mark when it is present. An offline
                          contact is the default state, and stamping a hollow ring
                          on every avatar turned the list into noise. */}
                      {status !== "offline" && (
                        <span
                          className="absolute -bottom-px -right-px grid h-[17px] w-[17px] place-items-center rounded-full bg-background"
                          aria-hidden="true"
                        >
                          <StatusIcon status={status} size={12} />
                        </span>
                      )}
                      {isSelected && (
                        <span className="absolute -right-1 -top-1 z-[2] grid h-5 w-5 place-items-center rounded-full bg-primary text-primary-foreground ring-2 ring-background">
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <p
                          className={`flex min-w-0 flex-1 items-center gap-1.5 text-[16px] leading-5 text-foreground ${
                            unread > 0 ? "font-semibold" : "font-normal"
                          }`}
                        >
                          <span className="truncate">
                            {other.id === RIZZ_OFFICIAL_ID
                              ? OFFICIAL_HQ.name
                              : other.display_name || other.username}
                          </span>
                          {other.id === RIZZ_OFFICIAL_ID && <OfficialRizzBadge />}
                          {inboxPrefs.isPinned(other.id) && (
                            <Pin
                              className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                          )}
                        </p>
                        <span className="flex shrink-0 flex-col items-end gap-1.5">
                          <span
                            className={`text-[12px] leading-4 ${unread > 0 ? "font-semibold text-foreground" : "text-muted-foreground"}`}
                          >
                            {fmtTime(last.created_at)}
                          </span>
                          {unread > 0 ? (
                            <span
                              aria-label={`${unread} unread`}
                              className="h-2 w-2 shrink-0 rounded-full bg-primary"
                            />
                          ) : null}
                        </span>
                      </div>
                      <p
                        className={`mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] leading-5 ${unread > 0 ? "font-semibold text-foreground" : "text-muted-foreground"}`}
                      >
                        {PreviewIcon && (
                          <PreviewIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">{preview || "Message"}</span>
                      </p>
                    </div>
                  </Button>
                  <Sheet
                    open={rowMenu?.id === other.id}
                    onOpenChange={(nextOpen) => {
                      if (!nextOpen) setRowMenu(null);
                    }}
                  >
                    <SheetContent
                      side="bottom"
                      className="bg-card border-divider rounded-t-3xl pb-[max(env(safe-area-inset-bottom),1rem)]"
                    >
                      <SheetHeader className="text-left">
                        <SheetTitle className="font-display text-lg">
                          {other.display_name || other.username}
                        </SheetTitle>
                      </SheetHeader>
                      <div className="mt-4 space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            const wasPinned = inboxPrefs.isPinned(other.id);
                            const name = other.display_name || other.username || "Chat";
                            inboxPrefs.togglePinned(other.id);
                            setRowMenu(null);
                            toast.success(wasPinned ? `Unpinned ${name}` : `${name} pinned to top`);
                          }}
                          aria-pressed={inboxPrefs.isPinned(other.id)}
                          className="flex w-full items-center gap-2.5 rounded-xl border border-divider bg-surface-2 px-4 py-3 text-left text-sm font-semibold text-foreground transition hover:bg-surface-3"
                        >
                          {inboxPrefs.isPinned(other.id) ? (
                            <PinOff
                              className="h-4 w-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                          ) : (
                            <Pin className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                          )}
                          {inboxPrefs.isPinned(other.id) ? "Unpin chat" : "Pin chat"}
                          <span className="ml-auto text-[11px] font-medium text-muted-foreground">
                            {inboxPrefs.isPinned(other.id) ? "Pinned at top" : "Stay on top"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const target = other.username;
                            setRowMenu(null);
                            if (target) nav({ to: "/u/$username", params: { username: target } });
                          }}
                          className="w-full rounded-xl border border-divider bg-surface-2 px-4 py-3 text-left text-sm font-semibold transition hover:bg-surface-3"
                        >
                          View profile
                        </button>
                        <div className="rounded-xl border border-divider bg-surface-2 p-3">
                          <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                            Folder
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {folders.folders.map((folder) => {
                              const inside = folder.chatIds.includes(other.id);
                              return (
                                <button
                                  key={folder.id}
                                  type="button"
                                  onClick={() =>
                                    folders.assign(other.id, inside ? null : folder.id)
                                  }
                                  aria-pressed={inside}
                                  className={`rounded-full border px-2.5 py-1.5 text-[11px] font-semibold ${
                                    inside
                                      ? "border-primary/40 bg-primary/15 text-foreground"
                                      : "border-divider bg-card text-muted-foreground"
                                  }`}
                                >
                                  {folder.name}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => {
                                setRowMenu(null);
                                setFolderChatTarget(other.id);
                                setFolderName("");
                                setFolderSheetOpen(true);
                              }}
                              className="flex items-center gap-1 rounded-full border border-dashed border-divider px-2.5 py-1.5 text-[11px] font-semibold text-primary"
                            >
                              <FolderPlus className="h-3 w-3" /> New folder
                            </button>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void deleteThread(other)}
                          className="w-full rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-left text-sm font-semibold text-destructive transition hover:bg-destructive/20"
                        >
                          Delete chat
                        </button>
                        <p className="px-1 pt-1 text-[11px] text-muted-foreground">
                          Deleting removes the messages you sent and hides this chat from your
                          inbox.
                        </p>
                      </div>
                    </SheetContent>
                  </Sheet>
                </Fragment>
              );
            })}
            {threadWindow.bottomPad > 0 && (
              <div aria-hidden="true" style={{ height: threadWindow.bottomPad }} />
            )}
            </div>
          </div>
        </div>
      )}

      {/* Groups sit under the chats on All, as rows — no separate rail. */}
      {tab === "all" &&
        !selecting &&
        !folderFilter &&
        !threads.isPending &&
        filteredGroups.length > 0 && (
          <section aria-label="Groups">
            <h2 className="px-4 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Groups
            </h2>
            {filteredGroups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => nav({ to: "/g/$id", params: { id: g.id } })}
                className="flex min-h-[76px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2 active:bg-surface-3"
              >
                <GroupAvatar group={g} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-normal leading-5 text-foreground">
                    {g.name}
                  </p>
                  <p className="mt-1 truncate text-[14px] leading-5 text-muted-foreground">
                    {g.member_count} member{g.member_count === 1 ? "" : "s"}
                  </p>
                </div>
              </button>
            ))}
          </section>
        )}

      {!threads.isError &&
        !threads.isPending &&
        (tab === "all" || tab === "unread") &&
        (tab === "unread" ? unreadThreads : visibleThreads).length === 0 &&
        (tab === "unread" || filteredGroups.length === 0 || !!q || !!folderFilter) && (
          <div className="px-6 py-16 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted-foreground">
              <MessageSquare className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-[15px] font-bold text-foreground">
              {q
                ? "No matches."
                : selectedFolder
                  ? `Nothing in ${selectedFolder.name} yet.`
                  : tab === "unread"
                    ? "You're all caught up."
                    : "No conversations yet."}
            </p>
            <p className="mx-auto mt-1 max-w-[32ch] text-[13px] leading-relaxed text-muted-foreground">
              {q
                ? "Try a different name."
                : tab === "unread"
                  ? "New messages will land here the moment they arrive."
                  : "Your people are one tap away. Say hi and start something."}
            </p>
            {!q && tab === "all" ? (
              <button
                type="button"
                onClick={() => setNewMessageOpen(true)}
                className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-5 text-[13px] font-bold text-primary-foreground transition-transform active:scale-95"
              >
                <SquarePen className="h-4 w-4" aria-hidden="true" /> New message
              </button>
            ) : null}
          </div>
        )}

      <Sheet open={newMessageOpen} onOpenChange={setNewMessageOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-2xl border-divider bg-card pb-[max(env(safe-area-inset-bottom),1rem)]"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="font-display text-xl">New message</SheetTitle>
          </SheetHeader>
          <Input
            autoFocus
            value={newMessageQuery}
            onChange={(event) => setNewMessageQuery(event.target.value)}
            aria-label="Find a person"
            placeholder="Find your people…"
            className="my-4 h-12 rounded-lg bg-surface-2"
          />
          <div className="max-h-[50dvh] overflow-y-auto">
            {(threads.data ?? [])
              .filter(
                ({ other }) =>
                  !hiddenDms.includes(other.id) &&
                  `${other.display_name ?? ""} ${other.username ?? ""}`
                    .toLowerCase()
                    .includes(newMessageQuery.trim().toLowerCase()),
              )
              .map(({ other }) => (
                <Button
                  key={other.id}
                  variant="ghost"
                  onClick={() => {
                    setNewMessageOpen(false);
                    nav({ to: "/dm/$userId", params: { userId: other.id } });
                  }}
                  className="h-auto min-h-16 w-full justify-start gap-3 rounded-lg px-2 py-3 text-left"
                >
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={other.avatar_url ?? undefined} />
                    <AvatarFallback>
                      {(other.username ?? "?").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {other.display_name || other.username}
                    </span>
                    <span className="block truncate text-xs font-normal text-muted-foreground">
                      @{other.username}
                    </span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
                </Button>
              ))}
          </div>
          <Button
            variant="outline"
            className="mt-4 h-11 w-full gap-2 rounded-lg"
            onClick={() => {
              setNewMessageOpen(false);
              nav({ to: "/explore" });
            }}
          >
            <Search className="h-4 w-4" /> Find more people <ArrowUpRight className="h-4 w-4" />
          </Button>
        </SheetContent>
      </Sheet>

      <Sheet
        open={folderSheetOpen}
        onOpenChange={(open) => {
          setFolderSheetOpen(open);
          if (!open) {
            setFolderChatTarget(null);
            setConfirmDeleteFolderId(null);
          }
        }}
      >
        <SheetContent
          side="bottom"
          className="glass-strong border-divider rounded-t-3xl pb-[max(env(safe-area-inset-bottom),1rem)]"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="font-display text-xl">New folder</SheetTitle>
          </SheetHeader>
          <div className="mt-4 space-y-3">
            <p className="text-xs text-muted-foreground">
              Group chats the way you actually think of them — besties, school, the group chat.
              Folders stay on this account and this device.
            </p>
            <Input
              autoFocus
              value={folderName}
              onChange={(event) => setFolderName(event.target.value.slice(0, 32))}
              placeholder="e.g. Besties"
              className="glass border-divider"
            />
            {folderChatTarget && (
              <p className="rounded-xl border border-divider bg-foreground/[0.03] px-3 py-2 text-[11px] text-muted-foreground">
                This chat will be filed in the new folder.
              </p>
            )}
            <Button
              onClick={createFolder}
              disabled={!folderName.trim()}
              className="w-full min-h-12 rounded-xl border-0 bg-primary text-primary-foreground"
            >
              Create folder
            </Button>

            {folders.folders.length > 0 && (
              <div className="pt-1">
                <p className="px-1 pb-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  Your folders
                </p>
                <div className="overflow-hidden rounded-2xl border border-divider">
                  {folders.folders.map((folder, index) => (
                    <div
                      key={folder.id}
                      className={`flex min-h-[52px] items-center gap-3 px-3.5 py-2 ${
                        index > 0 ? "border-t border-divider" : ""
                      }`}
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-foreground/[0.06] text-muted-foreground">
                        <Folder className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold text-foreground">
                          {folder.name}
                        </span>
                        <span className="block text-[12px] text-muted-foreground">
                          {folder.chatIds.length} chat{folder.chatIds.length === 1 ? "" : "s"} —
                          deleting keeps the chats
                        </span>
                      </span>
                      {confirmDeleteFolderId === folder.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            folders.remove(folder.id);
                            if (folderFilter === folder.id) setFolderFilter(null);
                            setConfirmDeleteFolderId(null);
                            toast.success("Folder deleted — chats stay in Everything");
                          }}
                          className="h-10 shrink-0 rounded-full bg-destructive px-3.5 text-[12px] font-bold text-white transition-transform active:scale-95"
                        >
                          Tap again to delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete folder ${folder.name}`}
                          onClick={() => setConfirmDeleteFolderId(folder.id)}
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-destructive transition-colors hover:bg-destructive/10 active:scale-95"
                        >
                          <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={groupSheetOpen} onOpenChange={setGroupSheetOpen}>
        <SheetContent
          side="bottom"
          className="glass-strong border-divider rounded-t-3xl pb-[max(env(safe-area-inset-bottom),1rem)]"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="font-display text-xl">New group</SheetTitle>
          </SheetHeader>

          <div className="mt-4 max-h-[70dvh] space-y-5 overflow-y-auto overscroll-contain pr-1">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="relative h-16 w-16 shrink-0 rounded-2xl overflow-hidden glass border border-divider grid place-items-center"
                aria-label="Add a group photo"
              >
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Group photo preview"
                    className="h-full w-full object-cover"
                  />
                ) : preparingPhoto ? (
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                ) : (
                  <Camera className="h-5 w-5 text-muted-foreground" />
                )}
              </button>
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  Group photo <span className="text-muted-foreground">(optional)</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Square crop, compressed before upload.
                </p>
                {photoPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      if (photoPreview) URL.revokeObjectURL(photoPreview);
                      setPhotoPreview(null);
                      setGroupPhoto(null);
                    }}
                    className="mt-1 text-xs font-medium text-primary"
                  >
                    Remove photo
                  </button>
                )}
              </div>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void pickGroupPhoto(e.target.files?.[0])}
              />
            </div>

            <div>
              <label className="text-xs text-muted-foreground" htmlFor="group-name">
                Group name
              </label>
              <Input
                id="group-name"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value.slice(0, 40))}
                placeholder="e.g. The Group Chat"
                className="mt-1 glass border-divider"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                {groupName.trim() ? `${groupName.trim().length}/40` : "Required"}
              </p>
            </div>

            {/* Members. createGroupChat only accepts people you already have a
                DM thread with, so the inbox threads are the candidate list —
                the same set the server checks. */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs text-muted-foreground" htmlFor="group-members">
                  Members
                </label>
                <span className="text-[11px] text-muted-foreground">
                  {selected.length} of {MAX_GROUP_PICKS}
                </span>
              </div>
              <div className="relative mt-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="group-members"
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="Search people you have DMs with…"
                  className="pl-9 h-10 glass border-divider"
                />
              </div>

              {memberCandidates.length === 0 ? (
                <p className="mt-2 rounded-xl border border-divider px-3 py-4 text-center text-[11px] text-muted-foreground">
                  {memberQuery
                    ? "Nobody here matches that name."
                    : "People you have a DM with show up here. Start a conversation first."}
                </p>
              ) : (
                <div className="mt-2 max-h-56 overflow-y-auto overscroll-contain rounded-xl border border-divider p-1">
                  {memberCandidates.map((person) => {
                    const isSelected = selectedSet.has(person.id);
                    const full = selected.length >= MAX_GROUP_PICKS && !isSelected;
                    return (
                      <button
                        key={person.id}
                        type="button"
                        disabled={full}
                        onClick={() => toggleSelected(person.id)}
                        aria-pressed={isSelected}
                        className={`flex w-full min-h-12 items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors disabled:opacity-40 ${
                          isSelected ? "bg-primary/10" : "hover:bg-foreground/5"
                        }`}
                      >
                        <Avatar className="h-9 w-9 shrink-0">
                          <AvatarImage src={person.avatar_url ?? undefined} />
                          <AvatarFallback className="bg-primary text-primary-foreground text-[10px] font-bold">
                            {(person.username ?? "?").charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-foreground">
                            {person.display_name || person.username}
                          </span>
                          {person.display_name && person.username && (
                            <span className="block truncate text-[11px] text-muted-foreground">
                              @{person.username}
                            </span>
                          )}
                        </span>
                        {isSelected && (
                          <Check className="h-5 w-5 shrink-0 text-primary" strokeWidth={3} />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="mt-1 text-[11px] text-muted-foreground">
                You are added as the owner. Pick at least one person.
              </p>
            </div>

            <div className="rounded-2xl glass border border-divider p-3">
              <p className="text-xs text-muted-foreground">
                {selected.length
                  ? `${selected.length} selected · ${MAX_GROUP_PICKS - selected.length} spot${MAX_GROUP_PICKS - selected.length === 1 ? "" : "s"} left`
                  : "Nobody picked yet"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selected.map((id) => {
                  const person = (threads.data ?? []).find((t) => t.other.id === id)?.other;
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-foreground/5 border border-divider pl-1 pr-2 py-1 text-xs"
                    >
                      <Avatar className="h-5 w-5">
                        <AvatarImage src={person?.avatar_url ?? undefined} />
                        <AvatarFallback className="bg-primary text-primary-foreground text-[9px] font-bold">
                          {(person?.username ?? "?").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="max-w-24 truncate">
                        {person?.display_name || person?.username || "Member"}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>

            <Button
              onClick={() => void createTheGroup()}
              disabled={creating || preparingPhoto || !groupName.trim() || selected.length < 1}
              className="w-full min-h-12 rounded-xl border-0 bg-primary text-primary-foreground shadow-md"
            >
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Creating…
                </>
              ) : (
                "Create group"
              )}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function GroupAvatar({ group, size = "md" }: { group: Group; size?: "sm" | "md" | "lg" }) {
  const dim =
    size === "lg"
      ? "h-14 w-14 text-[17px] rounded-full"
      : size === "sm"
        ? "h-11 w-11 text-sm rounded-full"
        : "h-12 w-12 text-base rounded-full";
  return (
    <div
      className={`${dim} shrink-0 overflow-hidden bg-surface-2 border border-divider grid place-items-center font-display font-bold text-foreground`}
    >
      {group.icon_url ? (
        <img
          src={group.icon_url}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="flex items-center gap-0.5">
          <Users className="h-3.5 w-3.5 text-muted-foreground mr-0.5" />
          {group.name.charAt(0).toUpperCase()}
        </span>
      )}
    </div>
  );
}
