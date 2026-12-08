import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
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
  SquarePen,
  ArrowUpRight,
  Folder,
  Image as ImageIcon,
  Mic,
  Link as LinkIcon,
  MessageSquare,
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
import { statusColor, statusShortLabel, usePresenceMap } from "@/lib/presence";
import { useDmFolders } from "@/lib/dm-inbox";
import { useDoorbell } from "@/lib/knock";
import { useUserStatus, useUserStatuses } from "@/lib/user-status";
import { openStatusComposer } from "@/lib/status-composer";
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

function DMsPage() {
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [newMessageOpen, setNewMessageOpen] = useState(false);
  const [newMessageQuery, setNewMessageQuery] = useState("");
  const [showFolders, setShowFolders] = useState(false);
  const [tab, setTab] = useState<"all" | "unread" | "groups" | "requests">("all");
  /** A folder chip narrows the list; null is the whole inbox. */
  const [folderFilter, setFolderFilter] = useState<string | null>(null);
  const [folderSheetOpen, setFolderSheetOpen] = useState(false);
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
  const doorbell = useDoorbell();
  const folders = useDmFolders(user?.id);

  // Realtime replaces the old 15s poll: the thread list now refreshes when a
  // message actually lands. Two channels because each only filters one column.
  useEffect(() => {
    if (!user) return;
    const refresh = () => qc.invalidateQueries({ queryKey: ["dm-threads", user.id] });
    const asSender = supabase
      .channel(`dm-threads-sent-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "direct_messages",
          filter: `sender_id=eq.${user.id}`,
        },
        refresh,
      )
      .subscribe();
    const asRecipient = supabase
      .channel(`dm-threads-received-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "direct_messages",
          filter: `recipient_id=eq.${user.id}`,
        },
        refresh,
      )
      .subscribe();
    return () => {
      supabase.removeChannel(asSender);
      supabase.removeChannel(asRecipient);
    };
  }, [user, qc]);

  // Members see a new group in their DMs list the moment they're added.
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`dms-groups-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "group_members", filter: `user_id=eq.${user.id}` },
        () => qc.invalidateQueries({ queryKey: ["my-groups", user.id] }),
      )
      .subscribe();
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
  const visibleThreads = useMemo(
    () =>
      selectedFolder
        ? activeThreads.filter(({ other }) => selectedFolder.chatIds.includes(other.id))
        : activeThreads,
    [activeThreads, selectedFolder],
  );

  const unreadTotal = useMemo(
    () => activeThreads.reduce((total, thread) => total + thread.unread, 0),
    [activeThreads],
  );
  const onlineCount = useMemo(
    () => activeThreads.filter((thread) => presence.statusOf(thread.other.id) !== "offline").length,
    [activeThreads, presence],
  );
  const unreadThreads = useMemo(
    () => activeThreads.filter((thread) => thread.unread > 0),
    [activeThreads],
  );

  // Status lines for the rows and the "you" row. One query for the whole list;
  // the database has already filtered what this viewer may see.
  const myStatus = useUserStatus(user?.id);
  const peerStatuses = useUserStatuses(visibleThreads.map(({ other }) => other.id));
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
    <div className="dms-page mx-auto -mx-3 -mt-3 w-auto max-w-3xl pb-6 sm:-mx-4 lg:-mx-6">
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
            <h1 className="font-display text-[32px] font-extrabold leading-none tracking-[-0.045em]">
              Messages
            </h1>
            <p className="mt-2 text-[10.5px] font-semibold uppercase leading-4 tracking-[0.16em] text-muted-foreground">
              {unreadTotal > 0 ? `${unreadTotal} unread · ` : ""}
              {activeThreads.length + (groups.data ?? []).length} chats
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {unreadTotal > 0 ? (
                <button
                  type="button"
                  onClick={() => setTab("unread")}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-[11px] font-bold text-primary-foreground transition-transform active:scale-95"
                >
                  {unreadTotal} unread
                </button>
              ) : null}
              <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-divider bg-surface-1/70 px-3 text-[11px] font-semibold text-muted-foreground">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${onlineCount > 0 ? "bg-primary" : "bg-muted-foreground/50"}`}
                  aria-hidden="true"
                />
                {onlineCount} online now
              </span>
              {(groups.data ?? []).length > 0 ? (
                <button
                  type="button"
                  onClick={() => setTab("groups")}
                  className="inline-flex min-h-8 items-center rounded-full border border-divider bg-surface-1/70 px-3 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground active:scale-95"
                >
                  {(groups.data ?? []).length} group{(groups.data ?? []).length === 1 ? "" : "s"}
                </button>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
            <button
              type="button"
              title="Chat folders"
              aria-label="Chat folders"
              aria-expanded={showFolders}
              onClick={() => setShowFolders((value) => !value)}
              className="grid h-11 w-11 place-items-center rounded-full text-foreground transition-colors active:bg-surface-3"
            >
              <Folder className="h-5 w-5" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              title="New group"
              aria-label="New group"
              onClick={() => setGroupSheetOpen(true)}
              className="grid h-11 w-11 place-items-center rounded-full text-foreground transition-colors hover:bg-surface-2 active:bg-surface-3"
            >
              <UsersRound className="h-5 w-5" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              title="New message"
              aria-label="New message"
              onClick={() => setNewMessageOpen(true)}
              className="grid h-11 w-11 place-items-center rounded-full text-foreground transition-colors hover:bg-surface-2 active:bg-surface-3"
            >
              <SquarePen className="h-5 w-5" strokeWidth={1.8} />
            </button>
          </div>
        </header>
      )}

      {/* One quiet pill, pinned while the list moves under it. */}
      <div className="sticky top-0 z-30 bg-background px-4 pb-3 pt-1">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              tab === "groups"
                ? "Search groups"
                : tab === "unread"
                  ? "Search unread"
                  : "Search messages"
            }
            aria-label="Search conversations"
            className="h-11 rounded-full border-divider bg-surface-1 pl-10 pr-10 text-[14px] shadow-none transition-shadow focus-visible:ring-2 focus-visible:ring-primary/50"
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
          className="flex items-stretch gap-6 border-b border-divider px-4"
        >
          {(
            [
              { id: "all", label: "All" },
              { id: "unread", label: "Unread" },
              { id: "groups", label: "Groups" },
              { id: "requests", label: "Requests" },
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
                className={`relative min-h-11 pb-2.5 pt-1 text-[15px] transition-colors ${
                  active
                    ? "font-bold text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-primary"
                    : "font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
                {item.id === "unread" && unreadTotal > 0 ? (
                  <span
                    aria-label={`${unreadTotal} unread`}
                    className="ml-1.5 inline-grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-extrabold leading-none text-primary-foreground"
                  >
                    {unreadTotal}
                  </span>
                ) : item.id === "groups" && (groups.data ?? []).length > 0 ? (
                  <span className="ml-1.5 text-[11px] font-bold text-muted-foreground">
                    {(groups.data ?? []).length}
                  </span>
                ) : item.id === "requests" && doorbell.knock ? (
                  <span
                    aria-hidden="true"
                    className="ml-1.5 inline-block h-[6px] w-[6px] rounded-full bg-primary align-[2px]"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      )}

      {/* Your status: one compact row, opening the same composer the profile
          and account menu use. It shows nothing else when there is no status. */}
      {!selecting && (
        <button
          type="button"
          onClick={openStatusComposer}
          className="mx-3 mt-2 flex w-[calc(100%-24px)] items-center gap-3 rounded-[20px] border border-divider/80 bg-surface-1/70 px-3.5 py-2.5 text-left shadow-sm transition-all hover:bg-surface-2 active:scale-[0.99] active:bg-surface-3"
          aria-label="Set your status"
        >
          <span className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-2 text-[13px] font-bold text-foreground">
            {myAvatar ? (
              <img src={myAvatar} alt="" className="h-full w-full object-cover" />
            ) : (
              myName.charAt(0).toUpperCase()
            )}
            <span
              className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-background bg-primary"
              aria-hidden="true"
            />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-baseline gap-1.5">
              <span className="text-[13px] font-semibold text-foreground">Your status</span>
              {myStatus ? (
                <span className="min-w-0 truncate text-[12px] text-muted-foreground">
                  {myStatus.body || myStatus.location || myStatus.track?.title}
                </span>
              ) : null}
            </span>
            <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground">
              {myStatus
                ? [myStatus.location, myStatus.track?.title].filter(Boolean).join(" · ") ||
                  "Tap to edit"
                : "Set a status for the next 24 hours"}
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      )}

      {/* Folders: still named, collapsible and drag-reorderable — just words now. */}
      {!selecting && tab !== "requests" && (showFolders || folders.folders.length > 0) && (
        <>
          <div className="flex items-center gap-2 overflow-x-auto border-b border-divider px-4 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={() => setFolderFilter(null)}
              aria-pressed={!folderFilter}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                !folderFilter
                  ? "border-foreground text-foreground"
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
                  className={`flex shrink-0 items-center rounded-full border transition-colors ${
                    active ? "border-foreground text-foreground" : "border-divider"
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
                        className="h-[5px] w-[5px] shrink-0 rounded-full bg-primary"
                      />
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

      {/* Requests: one calm shelf, no chat opens by itself. */}
      {tab === "requests" && !selecting && (
        <section aria-label="Requests">
          {doorbell.knock ? (
            <div className="mx-3 mt-3 flex items-center gap-3 rounded-[20px] border border-primary/30 bg-primary/[0.06] px-3.5 py-3 shadow-sm">
              <div className="relative shrink-0">
                <Avatar
                  className={`h-[52px] w-[52px] ${status !== "offline" ? "ring-2 ring-primary/60" : ""}`}
                >
                  <AvatarImage src={doorbell.knock.from?.avatar_url ?? undefined} />
                  <AvatarFallback className="bg-surface-2 text-[17px] font-semibold text-foreground">
                    {(doorbell.knock.from?.username ?? "?").charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px] font-semibold leading-5 text-foreground">
                  {doorbell.knock.from?.display_name || doorbell.knock.from?.username || "Someone"}
                </p>
                <p className="mt-1 truncate text-[14px] leading-5 text-muted-foreground">
                  Sent a request — no chat has opened.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  nav({
                    to: "/dm/$userId",
                    params: { userId: doorbell.knock!.from_user },
                  })
                }
                className="min-h-9 shrink-0 rounded-full border border-divider px-4 text-[12px] font-semibold text-foreground transition-colors hover:bg-surface-2"
              >
                Open chat
              </button>
              <CloseButton
                onClick={() => doorbell.dismiss(doorbell.knock!.id)}
                aria-label="Dismiss request"
              />
            </div>
          ) : (
            <p className="px-4 py-12 text-[14px] text-muted-foreground">No requests right now.</p>
          )}
          <p className="px-4 pt-3 text-[12px] leading-relaxed text-muted-foreground">
            A request is not a message. Answering it is your choice, and the consent flow stays in
            the chat.
          </p>
        </section>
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
                className="mx-3 mb-2 mt-2 flex min-h-[68px] w-[calc(100%-24px)] items-center gap-3 rounded-[20px] border border-divider/80 bg-surface-1/70 px-3.5 py-3 text-left shadow-sm transition-all hover:bg-surface-2 active:scale-[0.99] active:bg-surface-3"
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
                <Skeleton key={i} className="mx-3 mt-2 h-[72px] rounded-[20px]" />
              ))}
            </div>
          )}
          <div>
            {(tab === "unread" ? unreadThreads : visibleThreads).map(({ other, last, unread }) => {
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
                    className={`mx-3 mb-2 mt-2 flex h-auto min-h-[72px] w-[calc(100%-24px)] cursor-pointer items-center justify-start gap-3 rounded-[20px] border px-3.5 py-3 text-left shadow-sm transition-all active:scale-[0.99] ${
                      unread > 0
                        ? "border-primary/35 bg-primary/[0.07]"
                        : "border-divider/80 bg-surface-1/70"
                    } ${isSelected ? "ring-2 ring-primary/60" : "hover:bg-surface-2 active:bg-surface-3"}`}
                  >
                    <div className="relative shrink-0">
                      <Avatar className="h-[52px] w-[52px]">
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
                            unread > 0 ? "font-bold" : "font-normal"
                          }`}
                        >
                          <span className="truncate">
                            {other.id === RIZZ_OFFICIAL_ID
                              ? OFFICIAL_HQ.name
                              : other.display_name || other.username}
                          </span>
                          {peerStatuses.data?.[other.id]?.body ? (
                            <span className="max-w-[42%] shrink-0 truncate rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {peerStatuses.data[other.id]!.body}
                            </span>
                          ) : null}
                          {other.id === RIZZ_OFFICIAL_ID && <OfficialRizzBadge />}
                        </p>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span
                            className={`text-[11px] uppercase leading-4 tracking-[0.06em] ${unread > 0 ? "font-bold text-primary" : "font-medium text-muted-foreground"}`}
                          >
                            {fmtTime(last.created_at)}
                          </span>
                          {unread > 0 ? (
                            <span
                              aria-label={`${unread} unread`}
                              className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[10px] font-extrabold leading-none text-primary-foreground"
                            >
                              {unread}
                            </span>
                          ) : null}
                        </span>
                      </div>
                      <p
                        className={`mt-1 flex min-w-0 items-center gap-1.5 text-[14px] leading-5 ${unread > 0 ? "font-medium text-foreground" : "text-muted-foreground"}`}
                      >
                        {PreviewIcon && (
                          <PreviewIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">{preview || "Message"}</span>
                        {status !== "offline" && (
                          <span
                            className="ml-auto shrink-0 text-[10px] font-semibold uppercase leading-4 tracking-[0.08em]"
                            style={{ color: statusColor(status) }}
                          >
                            {statusShortLabel(status)}
                          </span>
                        )}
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
                className="mx-3 mb-2 mt-2 flex min-h-[68px] w-[calc(100%-24px)] items-center gap-3 rounded-[20px] border border-divider/80 bg-surface-1/70 px-3.5 py-3 text-left shadow-sm transition-all hover:bg-surface-2 active:scale-[0.99] active:bg-surface-3"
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
          <div className="mx-4 mt-6 rounded-[24px] border border-dashed border-divider bg-surface-1/60 px-5 py-10 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary/15 text-primary">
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
          if (!open) setFolderChatTarget(null);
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
      ? "h-[52px] w-[52px] text-[17px] rounded-full"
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
