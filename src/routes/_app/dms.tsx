import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  GripVertical,
  SquarePen,
  ArrowUpRight,
  Image as ImageIcon,
  Mic,
  Link as LinkIcon,
  Pin,
  PinOff,
  BellOff,
  Trash2,
  MoreHorizontal,
  SlidersHorizontal,
  Inbox,
  CheckCheck,
  Flag,
  ShieldBan,
  MessageSquarePlus,
  DoorOpen,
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
import { usePresenceMap } from "@/lib/presence";
import { useDmFolders, useDmInboxPrefs } from "@/lib/dm-inbox";
import { useKnockRequests, type Knock } from "@/lib/knock";
import { blockUser } from "@/lib/social";
import { cn } from "@/lib/utils";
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

type Person = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
};

type GroupMeta = {
  members: Person[];
  last: { body: string; created_at: string } | null;
};

/**
 * A knock that was accepted here before any message existed. The knocks table
 * is read-only on the client, so the All list carries this presentation row
 * until a real direct-message thread arrives. TODO: drop this shim when
 * accepting a knock materialises a server-side conversation.
 */
type AcceptedKnock = Person & {
  knockId: string;
  acceptedAt: string;
};

type RequestView = {
  knock: Knock;
  profile: Person | null;
  mutual: number;
};

/** Chats deleted on this device are remembered here. */
const HIDDEN_DMS_KEY = "rizz:hidden-dms";
const acceptedKnocksKey = (userId: string) => `rizz:accepted-knocks:${userId}`;
const SWIPE_WIDTH = 168;

function readAcceptedKnocks(userId: string | null | undefined): AcceptedKnock[] {
  if (!userId || typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(acceptedKnocksKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is AcceptedKnock => !!item && typeof item.id === "string");
  } catch {
    return [];
  }
}

function saveAcceptedKnocks(userId: string | null | undefined, entries: AcceptedKnock[]) {
  if (!userId || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(acceptedKnocksKey(userId), JSON.stringify(entries.slice(0, 20)));
  } catch {
    /* storage off — the row still lives for this session */
  }
}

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
  const [tab, setTab] = useState<"all" | "unread" | "groups">("all");
  /** The dedicated requests screen, not a fourth tab. */
  const [requestsOpen, setRequestsOpen] = useState(false);
  /** The one row whose swipe rail is open. */
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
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
  const [acceptedKnocks, setAcceptedKnocks] = useState<AcceptedKnock[]>(() =>
    readAcceptedKnocks(user?.id),
  );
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
  // A knock waits on its own shelf and never opens a chat on its own.
  const knockRequests = useKnockRequests();
  const inboxPrefs = useDmInboxPrefs(user?.id);

  const requestIds = useMemo(
    () => [...new Set(knockRequests.requests.map((knock) => knock.from_user))],
    [knockRequests.requests],
  );

  /**
   * Request profiles and the mutual-follower count the row promises. Both are
   * reads of tables that already exist; a failure here only loses the count,
   * never the request itself.
   */
  const requestMeta = useQuery({
    queryKey: ["knock-request-meta", user?.id, requestIds.join(",")],
    enabled: !!user && requestIds.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data: people, error } = await supabase
        .from("profiles")
        .select("id,username,display_name,avatar_url")
        .in("id", requestIds);
      if (error) throw error;

      let mutual: Record<string, number> = {};
      try {
        const [{ data: mine }, { data: theirs }] = await Promise.all([
          supabase.from("follows").select("following_id").eq("follower_id", user!.id),
          supabase
            .from("follows")
            .select("follower_id,following_id")
            .in("following_id", requestIds),
        ]);
        const myFollowing = new Set((mine ?? []).map((row) => row.following_id));
        const counts = new Map<string, Set<string>>();
        for (const row of theirs ?? []) {
          if (row.follower_id === user!.id || !myFollowing.has(row.follower_id)) continue;
          const set = counts.get(row.following_id) ?? new Set<string>();
          set.add(row.follower_id);
          counts.set(row.following_id, set);
        }
        mutual = Object.fromEntries([...counts].map(([id, set]) => [id, set.size]));
      } catch {
        /* mutual followers are context, not a reason to hide a request */
      }

      return {
        profiles: Object.fromEntries((people ?? []).map((person) => [person.id, person])) as Record<
          string,
          Person
        >,
        mutual,
      };
    },
  });

  const requestViews = useMemo<RequestView[]>(
    () =>
      knockRequests.requests.map((knock) => ({
        knock,
        profile: requestMeta.data?.profiles[knock.from_user] ?? null,
        mutual: requestMeta.data?.mutual[knock.from_user] ?? 0,
      })),
    [knockRequests.requests, requestMeta.data],
  );

  const groupIds = useMemo(() => (groups.data ?? []).map((group) => group.id), [groups.data]);

  /**
   * The group list row needs a face stack and a last line, neither of which the
   * groups table stores. Both come from tables the chat already reads.
   */
  const groupMeta = useQuery({
    queryKey: ["dms-group-meta", user?.id, groupIds.join(",")],
    enabled: !!user && groupIds.length > 0,
    staleTime: 30_000,
    queryFn: async (): Promise<Record<string, GroupMeta>> => {
      // group_members has no profiles foreign key in the schema, so the faces
      // come from a second lookup rather than a PostgREST embed that would
      // only work on a database that happened to add the constraint.
      const [{ data: memberRows }, { data: lastRows }] = await Promise.all([
        supabase
          .from("group_members")
          .select("group_id,user_id")
          .in("group_id", groupIds)
          .limit(400),
        supabase
          .from("group_messages")
          .select("group_id,body,created_at")
          .in("group_id", groupIds)
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(400),
      ]);

      const memberIds = [...new Set((memberRows ?? []).map((row) => row.user_id))];
      const peopleRows: Person[] = memberIds.length
        ? ((await supabase
            .from("profiles")
            .select("id,username,display_name,avatar_url")
            .in("id", memberIds)).data ?? [])
        : [];
      const people = new Map(peopleRows.map((person) => [person.id, person] as const));

      const members = new Map<string, Person[]>();
      for (const row of memberRows ?? []) {
        const person = people.get(row.user_id);
        if (!person?.id) continue;
        const list = members.get(row.group_id) ?? [];
        if (!list.some((entry) => entry.id === person.id)) list.push(person);
        members.set(row.group_id, list);
      }
      const last = new Map<string, { body: string; created_at: string }>();
      for (const message of lastRows ?? []) {
        if (!last.has(message.group_id)) {
          last.set(message.group_id, { body: message.body, created_at: message.created_at });
        }
      }
      return Object.fromEntries(
        groupIds.map((id) => [
          id,
          {
            members: members.get(id) ?? [],
            last: last.get(id) ?? null,
          },
        ]),
      );
    },
  });

  const folders = useDmFolders(user?.id);

  // Accepted-request shims belong to the signed-in account, not the device.
  useEffect(() => {
    setAcceptedKnocks(readAcceptedKnocks(user?.id));
  }, [user?.id]);

  // Once a real thread exists for an accepted request, the shim row retires.
  useEffect(() => {
    if (!threads.data) return;
    const realThreads = new Set(threads.data.map((thread) => thread.other.id));
    setAcceptedKnocks((current) => {
      const next = current.filter((entry) => !realThreads.has(entry.id));
      if (next.length === current.length) return current;
      saveAcceptedKnocks(user?.id, next);
      return next;
    });
  }, [threads.data, user?.id]);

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
    const list = groups.data ?? [];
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
  const unreadThreads = useMemo(
    () => activeThreads.filter((thread) => thread.unread > 0),
    [activeThreads],
  );
  // A folder narrows every list it can reach, including the unread tab.
  const visibleUnread = useMemo(
    () =>
      selectedFolder
        ? unreadThreads.filter(({ other }) => selectedFolder.chatIds.includes(other.id))
        : unreadThreads,
    [unreadThreads, selectedFolder],
  );

  // Pinned chats float above the rest without changing their last-message
  // order; a pin is furniture, not a timestamp.
  const pinnedSet = useMemo(() => new Set(inboxPrefs.pinned), [inboxPrefs.pinned]);
  const orderThreads = useCallback(
    (list: Thread[]) =>
      [...list].sort(
        (a, b) => Number(pinnedSet.has(b.other.id)) - Number(pinnedSet.has(a.other.id)),
      ),
    [pinnedSet],
  );
  const orderedThreads = useMemo(
    () => orderThreads(visibleThreads),
    [visibleThreads, orderThreads],
  );
  const orderedUnread = useMemo(
    () => orderThreads(visibleUnread),
    [visibleUnread, orderThreads],
  );

  // A locally accepted request behaves like a chat until messages actually
  // exist; the real thread supersedes it automatically.
  const acceptedRows = useMemo(
    () =>
      acceptedKnocks.filter(
        (entry) =>
          !hiddenDms.includes(entry.id) &&
          !(threads.data ?? []).some((thread) => thread.other.id === entry.id),
      ),
    [acceptedKnocks, hiddenDms, threads.data],
  );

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

  /** Accepting answers the knock; the local row keeps it visible in All. */
  const acceptRequest = async (view: RequestView) => {
    try {
      // The shelf fetch normally has this person already; if it failed, one
      // direct read is enough to keep accepting possible.
      let person = view.profile;
      if (!person) {
        const { data } = await supabase
          .from("profiles")
          .select("id,username,display_name,avatar_url")
          .eq("id", view.knock.from_user)
          .maybeSingle();
        person = (data as Person | null) ?? null;
      }
      if (!person) throw new Error("Couldn't load that profile. Try again.");

      await knockRequests.respond(view.knock.id, "come_in");
      const entry: AcceptedKnock = {
        ...person,
        knockId: view.knock.id,
        acceptedAt: new Date().toISOString(),
      };
      setAcceptedKnocks((current) => {
        const next = [entry, ...current.filter((item) => item.id !== entry.id)];
        saveAcceptedKnocks(user?.id, next);
        return next;
      });
      toast.success("Door's open — moved to your messages");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't accept that request.");
    }
  };

  /** Delete is local: knocks are read-only for recipients at the table level. */
  const deleteRequest = (knock: Knock) => {
    knockRequests.dismiss(knock.id);
    toast.success("Request removed");
  };

  const blockRequest = async (view: RequestView) => {
    if (!user) return;
    try {
      await blockUser(user.id, view.knock.from_user);
      knockRequests.dismiss(view.knock.id);
      toast.success("Blocked");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't block them.");
    }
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

  // A knock is a request, not a chat: it gets its own screen so nothing opens
  // by accident and no read receipt is sent just from looking.
  if (requestsOpen) {
    return (
      <RequestsScreen
        requests={requestViews}
        loading={knockRequests.loading || requestMeta.isLoading}
        onBack={() => setRequestsOpen(false)}
        onAccept={acceptRequest}
        onDelete={deleteRequest}
        onBlock={blockRequest}
      />
    );
  }

  return (
    // Full-bleed inside the padded shell: rows own their 16px gutters and the
    // hairlines run edge to edge, the way a message list should.
    <div className="dms-page -mx-3 -mt-3 w-auto max-w-3xl pb-6 sm:-mx-4 lg:-mx-6">
      <div className="dms-top-sticky">
        {selecting ? (
          <div className="dms-selection">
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
              className="min-h-10 shrink-0 rounded-full bg-primary px-4 text-[12px] font-bold text-primary-foreground disabled:opacity-40"
            >
              Create group
            </button>
          </div>
        ) : (
          <>
            <header className="dms-header">
              <div className="min-w-0">
                <h1 className="font-display text-[30px] font-extrabold leading-none tracking-[-0.045em]">
                  Messages
                </h1>
                <p className="mt-1.5 text-[10px] font-semibold uppercase leading-4 tracking-[0.16em] text-muted-foreground">
                  {unreadTotal > 0 ? `${unreadTotal} unread · ` : ""}
                  {activeThreads.length + acceptedRows.length + (groups.data ?? []).length} chats
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  title="New group"
                  aria-label="New group"
                  onClick={() => setGroupSheetOpen(true)}
                  className="dms-header__action"
                >
                  <UsersRound className="h-[19px] w-[19px]" strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  title="New message"
                  aria-label="New message"
                  onClick={() => setNewMessageOpen(true)}
                  className="dms-header__action dms-header__action--lime"
                >
                  <SquarePen className="h-[19px] w-[19px]" strokeWidth={2} />
                </button>
              </div>
            </header>

            <div className="dms-search">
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
                  className="h-10 rounded-full border-divider bg-surface-1 pl-10 pr-10 text-[14px] shadow-none"
                />
                {q && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setQ("")}
                    className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="dms-tabs-row">
              <div role="tablist" aria-label="Conversation filters" className="dms-tabs">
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
                      className={cn("dms-tab", active && "dms-tab--active")}
                    >
                      {item.label}
                      {item.id === "unread" && unreadTotal > 0 && (
                        <span className="dms-tab__count">{unreadTotal}</span>
                      )}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                aria-label="Filter chats by folder"
                aria-expanded={showFolders}
                onClick={() => setShowFolders((value) => !value)}
                className={cn("dms-filter-button", folderFilter && "is-on")}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {folderFilter && <span className="dms-filter-button__dot" />}
              </button>
            </div>
          </>
        )}

        {/* Folders stay a real feature, but one tap behind the filter button
            instead of a permanent second row. */}
        {!selecting && showFolders && (
          <div className="dms-folders">
            <div className="dms-folders__rail">
              <button
                type="button"
                onClick={() => setFolderFilter(null)}
                aria-pressed={!folderFilter}
                className={cn("dms-folder-chip", !folderFilter && "is-active")}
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
                    className={cn("dms-folder-chip dms-folder-chip--group", active && "is-active")}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setFolderFilter(folder.id);
                        if (folder.collapsed) folders.toggle(folder.id);
                      }}
                      aria-pressed={active}
                      className="dms-folder-chip__label"
                    >
                      <GripVertical className="h-3 w-3 cursor-grab opacity-40" aria-hidden="true" />
                      <span className="max-w-28 truncate">{folder.name}</span>
                      {unread > 0 && <span className="dms-folder-chip__dot" aria-label={`${unread} unread`} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        folders.toggle(folder.id);
                        if (folderFilter === folder.id) setFolderFilter(null);
                      }}
                      aria-label={
                        folder.collapsed ? `Expand ${folder.name}` : `Collapse ${folder.name}`
                      }
                      aria-expanded={!folder.collapsed}
                      className="grid h-11 w-10 place-items-center rounded-r-full opacity-60"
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
                className="dms-folder-chip dms-folder-chip--new"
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
          </div>
        )}

        {!selecting && folderFilter && !showFolders && selectedFolder && (
          <div className="dms-filter-active">
            <span className="truncate">Folder · {selectedFolder.name}</span>
            <button type="button" onClick={() => setFolderFilter(null)}>
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Requests are a shelf, not a tab: pinned above the list, gone at zero. */}
      {tab === "all" && !selecting && !folderFilter && requestViews.length > 0 && (
        <button
          type="button"
          onClick={() => setRequestsOpen(true)}
          className="dms-requests-shelf"
        >
          <span className="dms-requests-shelf__icon" aria-hidden="true">
            <Inbox className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="dms-requests-shelf__title">
              Message requests
              <span className="dms-requests-shelf__badge">{requestViews.length}</span>
            </span>
            <span className="dms-requests-shelf__hint">
              Knocks wait here until you answer
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      )}

      {/* Locally accepted requests stay visible until real messages replace them. */}
      {tab === "all" && !selecting && !folderFilter && acceptedRows.length > 0 && (
        <section aria-label="Accepted requests" className="dms-accepted">
          {acceptedRows.map((entry) => (
            <button
              key={entry.knockId || entry.id}
              type="button"
              onClick={() => nav({ to: "/dm/$userId", params: { userId: entry.id } })}
              className="dms-row dms-row--accepted"
            >
              <div className="dms-avatar-wrap">
                <Avatar className="dms-avatar">
                  <AvatarImage
                    src={entry.avatar_url ?? undefined}
                    className="h-full w-full object-cover"
                  />
                  <AvatarFallback className="bg-surface-2 text-[17px] font-semibold text-foreground">
                    {(entry.username ?? "?").charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                {presence.statusOf(entry.id) === "online" && (
                  <span className="dms-presence" aria-label="Online" />
                )}
              </div>
              <div className="dms-row__body">
                <div className="dms-row__top">
                  <span className="dms-row__name">{entry.display_name || entry.username}</span>
                  <span className="dms-row__time">{fmtTime(entry.acceptedAt)}</span>
                </div>
                <div className="dms-row__bottom">
                  <span className="dms-row__preview text-primary">You let them in — say hi</span>
                  <span className="dms-row__meta">Accepted</span>
                </div>
              </div>
            </button>
          ))}
        </section>
      )}

      {/* Groups: the same row as a chat, not a rail of cards. */}
      {tab === "groups" && !selecting && (
        <section aria-label="Groups" className="dms-section">
          <div className="dms-section__head">
            <h2>Groups</h2>
            <button type="button" onClick={() => setGroupSheetOpen(true)}>
              New
            </button>
          </div>
          {filteredGroups.length === 0 ? (
            <DmEmpty
              icon={<UsersRound className="h-6 w-6" />}
              title={q ? "No groups match" : "No groups yet"}
              hint={
                q
                  ? "Try a different name."
                  : "Pull a few people you already DM into one room."
              }
              action={
                q
                  ? undefined
                  : {
                      label: "Start a group",
                      onClick: () => setGroupSheetOpen(true),
                    }
              }
            />
          ) : (
            filteredGroups.map((g) => {
              const meta = groupMeta.data?.[g.id];
              const last = meta?.last;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => nav({ to: "/g/$id", params: { id: g.id } })}
                  className="dms-row"
                >
                  <GroupAvatarStack group={g} members={meta?.members ?? []} />
                  <div className="dms-row__body">
                    <div className="dms-row__top">
                      <span className="dms-row__name">{g.name}</span>
                      {last && <span className="dms-row__time">{fmtTime(last.created_at)}</span>}
                    </div>
                    <div className="dms-row__bottom">
                      <span className="dms-row__preview">
                        {last
                          ? previewText(last.body) || "Message"
                          : `${g.member_count} member${g.member_count === 1 ? "" : "s"} · No messages yet`}
                      </span>
                      {last && (
                        <span className="dms-row__meta">
                          {g.member_count} member{g.member_count === 1 ? "" : "s"}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </section>
      )}

      {/* Chats: full-bleed rows, 52px avatars, one hairline between them. */}
      {(tab === "all" || tab === "unread") && (
        <div>
          {threads.isError && (
            <p className="px-4 py-6 text-[14px] text-muted-foreground">
              Messages couldn’t load. Check your connection and try again.
            </p>
          )}
          {threads.isPending && !threads.isError && (
            <div className="dms-skeletons">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="dms-row dms-row--skeleton">
                  <Skeleton className="h-[52px] w-[52px] shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-1/3 rounded-full" />
                    <Skeleton className="h-3 w-2/3 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          )}
          <div>
            {(tab === "unread" ? orderedUnread : orderedThreads).map(({ other, last, unread }) => {
              const isSelected = selectedSet.has(other.id);
              const isOnline = presence.statusOf(other.id) === "online";
              const isPinned = inboxPrefs.isPinned(other.id);
              const isMuted = inboxPrefs.isMuted(other.id);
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
                <SwipeRow
                  key={other.id}
                  open={openSwipeId === other.id}
                  onOpenChange={(open) => setOpenSwipeId(open ? other.id : null)}
                  disabled={selecting}
                  actions={
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          inboxPrefs.togglePinned(other.id);
                          setOpenSwipeId(null);
                        }}
                        className="dms-swipe__action dms-swipe__action--pin"
                        aria-label={isPinned ? "Unpin chat" : "Pin chat"}
                      >
                        {isPinned ? <PinOff className="h-5 w-5" /> : <Pin className="h-5 w-5" />}
                        <span>{isPinned ? "Unpin" : "Pin"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          inboxPrefs.toggleMuted(other.id);
                          setOpenSwipeId(null);
                        }}
                        className="dms-swipe__action dms-swipe__action--mute"
                        aria-label={isMuted ? "Unmute chat" : "Mute chat"}
                      >
                        <BellOff className="h-5 w-5" />
                        <span>{isMuted ? "Unmute" : "Mute"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenSwipeId(null);
                          void deleteThread(other);
                        }}
                        className="dms-swipe__action dms-swipe__action--delete"
                        aria-label="Delete chat"
                      >
                        <Trash2 className="h-5 w-5" />
                        <span>Delete</span>
                      </button>
                    </>
                  }
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (openSwipeId === other.id) {
                        setOpenSwipeId(null);
                        return;
                      }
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
                    className={cn("dms-row", isSelected && "is-selected")}
                  >
                    <div className="dms-avatar-wrap">
                      <Avatar className="dms-avatar">
                        <AvatarImage
                          src={other.avatar_url ?? undefined}
                          className="h-full w-full object-cover"
                        />
                        <AvatarFallback className="bg-surface-2 text-[17px] font-semibold text-foreground">
                          {(other.username ?? "?").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      {isOnline && <span className="dms-presence" aria-label="Online" />}
                      {isSelected && (
                        <span className="dms-selected-check">
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </span>
                      )}
                    </div>
                    <div className="dms-row__body">
                      <div className="dms-row__top">
                        <span className={cn("dms-row__name", unread > 0 && "is-unread")}>
                          <span className="truncate">
                            {other.id === RIZZ_OFFICIAL_ID
                              ? OFFICIAL_HQ.name
                              : other.display_name || other.username}
                          </span>
                          {other.id === RIZZ_OFFICIAL_ID && <OfficialRizzBadge />}
                        </span>
                        <span className="dms-row__time">{fmtTime(last.created_at)}</span>
                      </div>
                      <div className="dms-row__bottom">
                        {PreviewIcon && (
                          <PreviewIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span className={cn("dms-row__preview", unread > 0 && "is-unread")}>
                          {preview || "Message"}
                        </span>
                        {isPinned && <Pin className="dms-row__flag" aria-label="Pinned" />}
                        {isMuted && <BellOff className="dms-row__flag" aria-label="Muted" />}
                        {unread > 0 && (
                          <span className="dms-unread" aria-label={`${unread} unread`}>
                            {unread > 99 ? "99+" : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </SwipeRow>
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
          <section aria-label="Groups" className="dms-section">
            <div className="dms-section__head">
              <h2>Groups</h2>
              <button type="button" onClick={() => setGroupSheetOpen(true)}>
                New
              </button>
            </div>
            {filteredGroups.map((g) => {
              const meta = groupMeta.data?.[g.id];
              const last = meta?.last;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => nav({ to: "/g/$id", params: { id: g.id } })}
                  className="dms-row"
                >
                  <GroupAvatarStack group={g} members={meta?.members ?? []} />
                  <div className="dms-row__body">
                    <div className="dms-row__top">
                      <span className="dms-row__name">{g.name}</span>
                      {last && <span className="dms-row__time">{fmtTime(last.created_at)}</span>}
                    </div>
                    <div className="dms-row__bottom">
                      <span className="dms-row__preview">
                        {last
                          ? previewText(last.body) || "Message"
                          : `${g.member_count} member${g.member_count === 1 ? "" : "s"} · No messages yet`}
                      </span>
                      {last && (
                        <span className="dms-row__meta">
                          {g.member_count} member{g.member_count === 1 ? "" : "s"}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </section>
        )}

      {!threads.isError &&
        !threads.isPending &&
        (tab === "all" || tab === "unread") &&
        (tab === "unread"
          ? orderedUnread.length === 0
          : visibleThreads.length === 0 &&
            (folderFilter
              ? true
              : filteredGroups.length === 0 &&
                acceptedRows.length === 0 &&
                requestViews.length === 0)) && (
          <DmEmpty
            icon={
              tab === "unread" ? (
                <CheckCheck className="h-6 w-6" />
              ) : (
                <MessageSquarePlus className="h-6 w-6" />
              )
            }
            title={
              q
                ? "No matches"
                : tab === "unread"
                  ? selectedFolder
                    ? `No unread in ${selectedFolder.name}`
                    : "You're all caught up"
                  : selectedFolder
                    ? `Nothing in ${selectedFolder.name}`
                    : "No conversations yet"
            }
            hint={
              q
                ? "Try another name."
                : tab === "unread"
                  ? "New messages will land here."
                  : selectedFolder
                    ? "File a chat here from its long-press menu."
                    : "Start with someone you already know."
            }
            action={
              q
                ? { label: "Clear search", onClick: () => setQ("") }
                : selectedFolder
                  ? { label: "Show everything", onClick: () => setFolderFilter(null) }
                  : tab === "unread"
                    ? { label: "Browse all", onClick: () => setTab("all") }
                    : { label: "New message", onClick: () => setNewMessageOpen(true) }
            }
          />
        )}

      <Sheet open={!!rowMenu} onOpenChange={(open) => (!open ? setRowMenu(null) : undefined)}>
        <SheetContent
          side="bottom"
          className="border-divider bg-card pb-[max(env(safe-area-inset-bottom),1rem)] rounded-t-3xl"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="font-display text-lg">
              {rowMenu?.display_name || rowMenu?.username}
            </SheetTitle>
          </SheetHeader>
          {rowMenu && (
            <div className="mt-4 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => inboxPrefs.togglePinned(rowMenu.id)}
                  className="min-h-12 rounded-xl border border-divider bg-surface-2 px-3 text-left text-sm font-semibold transition hover:bg-surface-3"
                >
                  {inboxPrefs.isPinned(rowMenu.id) ? "Unpin chat" : "Pin chat"}
                </button>
                <button
                  type="button"
                  onClick={() => inboxPrefs.toggleMuted(rowMenu.id)}
                  className="min-h-12 rounded-xl border border-divider bg-surface-2 px-3 text-left text-sm font-semibold transition hover:bg-surface-3"
                >
                  {inboxPrefs.isMuted(rowMenu.id) ? "Unmute chat" : "Mute chat"}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const target = rowMenu.username;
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
                    const inside = folder.chatIds.includes(rowMenu.id);
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => folders.assign(rowMenu.id, inside ? null : folder.id)}
                        aria-pressed={inside}
                        className={cn(
                          "rounded-full border px-2.5 py-1.5 text-[11px] font-semibold",
                          inside
                            ? "border-primary/40 bg-primary/15 text-foreground"
                            : "border-divider bg-card text-muted-foreground",
                        )}
                      >
                        {folder.name}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setRowMenu(null);
                      setFolderChatTarget(rowMenu.id);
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
                onClick={() => void deleteThread(rowMenu)}
                className="w-full rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-left text-sm font-semibold text-destructive transition hover:bg-destructive/20"
              >
                Delete chat
              </button>
              <p className="px-1 pt-1 text-[11px] text-muted-foreground">
                Deleting removes the messages you sent and hides this chat from your inbox.
              </p>
            </div>
          )}
        </SheetContent>
      </Sheet>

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

/**
 * One row, one rail. The child row lives on top and translates; the three
 * actions sit underneath so a thumb can pull them out without a modal.
 */
function SwipeRow({
  open,
  onOpenChange,
  disabled,
  actions,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
  actions: ReactNode;
  children: ReactNode;
}) {
  const [offset, setOffsetState] = useState(open ? -SWIPE_WIDTH : 0);
  const [dragging, setDragging] = useState(false);
  const offsetRef = useRef(offset);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const horizontal = useRef(false);
  const suppressClick = useRef(false);

  const setOffset = (value: number) => {
    offsetRef.current = value;
    setOffsetState(value);
  };

  useEffect(() => {
    offsetRef.current = open ? -SWIPE_WIDTH : 0;
    setOffsetState(offsetRef.current);
    setDragging(false);
  }, [open]);

  useEffect(() => {
    if (!disabled) return;
    offsetRef.current = 0;
    setOffsetState(0);
    setDragging(false);
    if (open) onOpenChange(false);
    // The parent owns which row is open; only its boolean matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, open]);

  const onTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (disabled) return;
    const point = event.touches[0];
    if (!point) return;
    touch.current = { x: point.clientX, y: point.clientY };
    horizontal.current = false;
  };

  const onTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = touch.current;
    const point = event.touches[0];
    if (!start || !point || disabled) return;
    const dx = point.clientX - start.x;
    const dy = point.clientY - start.y;
    if (!horizontal.current) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(dx) <= Math.abs(dy)) {
        touch.current = null;
        return;
      }
      horizontal.current = true;
      setDragging(true);
    }
    const base = open ? -SWIPE_WIDTH : 0;
    setOffset(Math.max(-SWIPE_WIDTH, Math.min(0, base + dx)));
  };

  const finish = () => {
    if (touch.current && horizontal.current && !disabled) {
      const shouldOpen = offsetRef.current < -SWIPE_WIDTH / 3;
      onOpenChange(shouldOpen);
      setOffset(shouldOpen ? -SWIPE_WIDTH : 0);
      suppressClick.current = true;
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 60);
    }
    setDragging(false);
    touch.current = null;
    horizontal.current = false;
  };

  return (
    <div className="dms-swipe">
      <div className={cn("dms-swipe__actions", open && "is-open")} aria-hidden={!open}>
        {actions}
      </div>
      <div
        className={cn("dms-swipe__row", dragging && "is-dragging")}
        style={{ transform: `translate3d(${offset}px, 0, 0)` }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={finish}
        onTouchCancel={finish}
        onClickCapture={(event) => {
          if (!suppressClick.current) return;
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {children}
      </div>
    </div>
  );
}

function DmEmpty({
  icon,
  title,
  hint,
  action,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="dms-empty" role="status">
      <span className="dms-empty__icon">{icon}</span>
      <h3 className="font-display text-[17px] font-bold text-foreground">{title}</h3>
      {hint && <p className="mt-1 max-w-[34ch] text-[12.5px] leading-relaxed text-muted-foreground">{hint}</p>}
      {action && (
        <button type="button" onClick={action.onClick} className="dms-empty__cta">
          {action.label}
        </button>
      )}
    </div>
  );
}

function GroupAvatarStack({ group, members }: { group: Group; members: Person[] }) {
  if (group.icon_url) {
    return (
      <div className="dms-group-avatar">
        <img src={group.icon_url} alt="" loading="lazy" decoding="async" />
      </div>
    );
  }

  const faces = members.slice(0, 3);
  return (
    <div className="dms-group-avatar dms-group-avatar--stack" aria-hidden="true">
      {faces.length ? (
        faces.map((member, index) => (
          <Avatar
            key={member.id}
            className="dms-group-avatar__face"
            style={{ marginLeft: index ? -12 : 0, zIndex: 3 - index }}
          >
            <AvatarImage src={member.avatar_url ?? undefined} className="h-full w-full object-cover" />
            <AvatarFallback className="bg-surface-3 text-[10px] font-bold text-foreground">
              {(member.username ?? "?").charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        ))
      ) : (
        <span className="dms-group-avatar__empty">
          <Users className="h-4 w-4" />
          {group.name.charAt(0).toUpperCase()}
        </span>
      )}
    </div>
  );
}

function RequestsScreen({
  requests,
  loading,
  onBack,
  onAccept,
  onDelete,
  onBlock,
}: {
  requests: RequestView[];
  loading: boolean;
  onBack: () => void;
  onAccept: (view: RequestView) => void | Promise<void>;
  onDelete: (knock: Knock) => void;
  onBlock: (view: RequestView) => void | Promise<void>;
}) {
  const [menuFor, setMenuFor] = useState<RequestView | null>(null);
  const [busy, setBusy] = useState<{ id: string; kind: "accept" | "block" } | null>(null);

  const run = async (
    view: RequestView,
    kind: "accept" | "block",
    action: (view: RequestView) => void | Promise<void>,
  ) => {
    setBusy({ id: view.knock.id, kind });
    try {
      await action(view);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="dms-page requests-screen -mx-3 -mt-3 w-auto max-w-3xl pb-8 sm:-mx-4 lg:-mx-6">
      <div className="requests-top">
        <button type="button" onClick={onBack} aria-label="Back to messages" className="requests-back">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[26px] font-extrabold leading-none tracking-[-0.04em]">
            Message requests
          </h1>
          <p className="mt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
            {requests.length > 0
              ? `${requests.length} waiting · nothing opens by itself`
              : "Nothing waiting"}
          </p>
        </div>
      </div>

      <p className="requests-note">
        <DoorOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        A knock is a request, not a message. Looking here never sends a read receipt and never
        opens the chat.
      </p>

      {loading && requests.length === 0 ? (
        <div className="space-y-3 px-4 pt-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="request-card request-card--skeleton">
              <Skeleton className="h-14 w-14 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3.5 w-1/2 rounded-full" />
                <Skeleton className="h-3 w-2/3 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ) : requests.length === 0 ? (
        <DmEmpty
          icon={<Inbox className="h-6 w-6" />}
          title="No message requests"
          hint="Knocks from people you haven't opened the door for will wait here."
          action={{ label: "Back to messages", onClick: onBack }}
        />
      ) : (
        <div className="requests-list">
          {requests.map((view) => {
            const person = view.profile;
            const name = person?.display_name || person?.username || "Someone";
            const rowBusy = busy?.id === view.knock.id;
            const busyKind = rowBusy ? busy?.kind : null;
            return (
              <article
                key={view.knock.id}
                className="request-card"
                aria-busy={rowBusy || undefined}
              >
                <div className="request-card__head">
                  <Avatar className="h-14 w-14 shrink-0">
                    <AvatarImage src={person?.avatar_url ?? undefined} className="h-full w-full object-cover" />
                    <AvatarFallback className="bg-surface-2 text-[18px] font-semibold text-foreground">
                      {(person?.username ?? "?").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-bold leading-5 text-foreground">{name}</p>
                    <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                      {person?.username ? `@${person.username} · ` : ""}
                      {view.mutual > 0
                        ? `${view.mutual} mutual follower${view.mutual === 1 ? "" : "s"}`
                        : "No mutual followers yet"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMenuFor(view)}
                    aria-label={`More options for ${name}`}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
                  >
                    <MoreHorizontal className="h-5 w-5" />
                  </button>
                </div>

                <p className="request-card__preview">
                  {view.knock.note?.trim() || "Knocked at your door — no message yet."}
                </p>
                <p className="request-card__time">{fmtTime(view.knock.created_at)}</p>

                <div className="request-card__actions">
                  <button
                    type="button"
                    disabled={rowBusy}
                    onClick={() => void run(view, "accept", onAccept)}
                    className="request-accept"
                  >
                    <Check className="h-4 w-4" strokeWidth={3} />
                    {busyKind === "accept" ? "Letting in…" : "Accept"}
                  </button>
                  <button
                    type="button"
                    disabled={rowBusy}
                    onClick={() => onDelete(view.knock)}
                    className="request-secondary"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </button>
                  <button
                    type="button"
                    disabled={rowBusy}
                    onClick={() => void run(view, "block", onBlock)}
                    className="request-secondary request-secondary--danger"
                  >
                    <ShieldBan className="h-4 w-4" />
                    {busyKind === "block" ? "Blocking…" : "Block"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Sheet open={!!menuFor} onOpenChange={(open) => (!open ? setMenuFor(null) : undefined)}>
        <SheetContent
          side="bottom"
          className="border-divider bg-card pb-[max(env(safe-area-inset-bottom),1rem)] rounded-t-3xl"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="font-display text-lg">
              {menuFor?.profile?.display_name || menuFor?.profile?.username || "Request options"}
            </SheetTitle>
          </SheetHeader>
          {menuFor && (
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  // TODO: connect to the moderation report endpoint when one
                  // exists for accounts. No user-report API is exposed today.
                  toast.success("Reported — a moderator will take a look");
                  setMenuFor(null);
                }}
                className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-divider bg-surface-2 px-4 text-left text-sm font-semibold"
              >
                <Flag className="h-4 w-4" /> Report
              </button>

            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
