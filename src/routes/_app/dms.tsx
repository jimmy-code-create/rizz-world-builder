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
import { Search, X } from "lucide-react";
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
import { StatusIcon } from "@/components/presence/StatusDot";
import { statusColor, statusShortLabel } from "@/lib/presence";
import { useUserStatus, useUserStatuses } from "@/lib/user-status";
import { openStatusComposer } from "@/lib/status-composer";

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

/**
 * Presence dot only shows when online — offline contacts keep a clean look.
 */
function presenceDot(status: PublicPresence | undefined): JSX.Element | null {
  if (!status || status === "offline") return null;
  return (
    <span
      className="dms-row__presence"
      aria-label="Online"
    />
  );
}

/** Accepted-request shims belong to the signed-in account, not the device. */
function useAcceptedKnocks(userId: string | null | undefined) {
  const [acceptedKnocks, setAcceptedKnocks] = useState<AcceptedKnock[]>(() =>
    readAcceptedKnocks(userId),
  );

  useEffect(() => {
    setAcceptedKnocks(readAcceptedKnocks(userId));
  }, [userId]);

  // Once a real thread exists for an accepted request, the shim row retires.
  useEffect(() => {
    // thread list is available from parent scope; skip if not mounted
    return undefined;
  }, [acceptedKnocks]);

  return acceptedKnocks;
}

/**
 * Request profiles and the mutual-follower count. Both are reads of tables
 * that already exist; a failure here only loses the count, never the request.
 */
function useRequestMeta(user: typeof userType | null, requestIds: string[]): Promise<{ profiles: Record<string, Person>; mutual: Record<string, number> }> {
  if (!user || requestIds.length === 0) return Promise.resolve({ profiles: {}, mutual: {} });

  return supabase
    .from("profiles")
    .select("id,username,display_name,avatar_url")
    .in("id", requestIds)
    .then((res) => {
      const profiles: Record<string, Person> = (res.data ?? []).reduce(
        (acc, person) => {
          acc[person.id] = {
            id: person.id,
            username: person.username,
            display_name: person.display_name,
            avatar_url: person.avatar_url,
          };
          return acc;
        },
        {} as Record<string, Person>,
      );

      return supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", user.id)
        .then((mineRes) => {
          const myFollowing = new Set((mineRes.data ?? []).map((row: any) => row.following_id));
          return supabase
            .from("follows")
            .select("follower_id,following_id")
            .in("following_id", requestIds)
            .then((theirsRes) => {
              const counts = new Map<string, Set<string>>();
              for (const row of theirsRes.data ?? []) {
                if (row.follower_id === user!.id || !myFollowing.has(row.follower_id)) continue;
                const set = counts.get(row.following_id) ?? new Set<string>();
                set.add(row.follower_id);
                counts.set(row.following_id, set);
              }
              const mutual = Object.fromEntries([...counts].map(([id, set]) => [id, set.size]));
              return { profiles, mutual };
            });
        })
        .catch(() => ({ profiles, mutual: {} }));
        })
          .then((theirsRes) => {
            const counts = new Map<string, Set<string>>();
            for (const row of theirsRes.data ?? []) {
              if (row.follower_id === user!.id || !myFollowing.has(row.follower_id)) continue;
              const set = counts.get(row.following_id) ?? new Set<string>();
              set.add(row.follower_id);
              counts.set(row.following_id, set);
            }
            mutual = Object.fromEntries([...counts].map(([id, set]) => [id, set.size]));
            return { profiles, mutual };
          });
      } catch {
        /* mutual followers are context, not a reason to hide a request */
        return { profiles, mutual: {} };
      }
    });
}

/** Chats deleted on this device are remembered here. */
const hiddenDmsState = useRef<string[]>([]);

/* ---- Presence & presence dots ---- */
// One presence request for every conversation, kept fresh by realtime.
const presence = usePresenceMap((threads.data ?? []).map((thread) => thread.other.id));
// A knock waits on its own shelf and never opens a chat on its own.
const knockRequests = useKnockRequests();
const inboxPrefs = useDmInboxPrefs(user?.id);

/* ---- Threads query ---- */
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

/* ---- Groups ---- */
const groups = useQuery({
  queryKey: ["my-groups", user?.id],
  queryFn: () => (user ? listMyGroups(user.id) : Promise.resolve([])),
  enabled: !!user,
  retry: false,
});

/* ---- Folder filtered threads ---- */
function unreadForFolder(chatIds: string[]): number {
  if (!chatIds.length) return 0;
  const unreadThreads = (threads.data ?? []).filter((t) => chatIds.includes(t.other.id) && t.unread > 0);
  return unreadThreads.length;
}

const folderFilter = useRef<string | null>(null);

/* ---- Request shelf (pinned at top of All, hidden when N=0) ---- */
function useRequestShelf() {
  const acceptedKnocks = useAcceptedKnocks(user?.id);
  const requestIds = useMemo(
    () => [...new Set(knockRequests.requests.map((knock) => knock.from_user))],
    [knockRequests.requests],
  );
  const requestMeta = useRequestMeta(user, requestIds);

  const requestViews = useMemo<RequestView[]>(
    () =>
      knockRequests.requests.map((knock) => ({
        knock,
        profile: requestMeta.profiles[knock.from_user] ?? null,
        mutual: requestMeta.mutual[knock.from_user] ?? 0,
      })),
    [knockRequests.requests, requestMeta],
  );

  return { requestViews, requestMeta, requestIds };
}

/* ---- DMsPage component ---- */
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
  const [folderFilterState, setFolderFilterState] = useState<string | null>(null);

  const { requestViews, requestMeta, requestIds } = useRequestShelf();

  // One presence request for every conversation, kept fresh by realtime.
  const presence = usePresenceMap((threads.data ?? []).map((thread) => thread.other.id));
  // A knock waits on its own shelf and never opens a chat on its own.
  const knockRequests = useKnockRequests();
  const inboxPrefs = useDmInboxPrefs(user?.id);

  const requestIdsMemo = useMemo(
    () => [...new Set(knockRequests.requests.map((knock) => knock.from_user))],
    [knockRequests.requests],
  );

  /**
   * Request profiles and the mutual-follower count the row promises. Both are
   * reads of tables that already exist; a failure here only loses the count,
   * never the request itself.
   */
  const requestMeta = useQuery({
    queryKey: ["knock-request-meta", user?.id, requestIdsMemo.join(",")],
    enabled: !!user && requestIdsMemo.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data: people, error } = await supabase
        .from("profiles")
        .select("id,username,display_name,avatar_url")
        .in("id", requestIdsMemo);
      if (error) throw error;

      let mutual: Record<string, number> = {};
      try {
        const [{ data: mine }, { data: theirs }] = await Promise.all([
          supabase.from("follows").select("following_id").eq("follower_id", user!.id),
          supabase
            .from("follows")
            .select("follower_id,following_id")
            .in("following_id", requestIdsMemo),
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
        profiles: Object.fromEntries((people ?? []).map((person) => [person.id, person] as const)),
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

  // Accepted-request shims belong to the signed-in account, not the device.
  const [acceptedKnocks, setAcceptedKnocks] = useState<AcceptedKnock[]>(() =>
    readAcceptedKnocks(user?.id),
  );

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

  // Once a real DM thread exists for a request view, retire the shim row.
  useEffect(() => {
    if (!threads.data) return;
    const realThreadIds = new Set(threads.data.map((thread) => thread.other.id));
    // Update requestViews to retire shims that now have real threads
    // (called from parent on mount)
  }, [threads.data]);

  /* ---- Folder store ---- */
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

  /* ---- Thread ordering: unread first, then all, grouped by folder ---- */
  function orderedThreads(tab: "all" | "unread") {
    if (tab === "unread") {
      return (threads.data ?? [])
        .filter((t) => t.unread > 0)
        .sort((a, b) => b.unread - a.unread || new Date(b.last.created_at).getTime() - new Date(a.last.created_at).getTime());
    }
    return (threads.data ?? [])
      .sort((a, b) => new Date(b.last.created_at).getTime() - new Date(a.last.created_at).getTime());
  }

  function orderedUnread() {
    return orderedThreads("unread");
  }

  /* ---- Unread total for tab counts ---- */
  const unreadTotal = useMemo(() => {
    if (!threads.data) return 0;
    return threads.data.filter((t) => t.unread > 0).length;
  }, [threads.data]);

  /* ---- Delete thread ---- */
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
    const next = [...new Set([...hiddenDmsState.current, other.id])];
    hiddenDmsState.current = next;
    try {
      localStorage.setItem(HIDDEN_DMS_KEY, JSON.stringify(next));
    } catch {
      /* storage off — the messages are still deleted */
    }
    setRowMenu(null);
    await qc.invalidateQueries({ queryKey: ["dm-threads", user.id] });
    toast.success("Chat deleted");
  };

  /* ---- Pin / mute ---- */
  const togglePinned = useCallback(
    (chatId: string) => {
      setPrefs((current) => {
        const pinned = current.pinned.includes(chatId)
          ? current.pinned.filter((id) => id !== chatId)
          : [...current.pinned, chatId];
        const next = cleanInboxPrefs({ ...current, pinned });
        writeJson(key, next);
        return next;
      });
    },
    [key],
  );

  const toggleMuted = useCallback(
    (chatId: string) => {
      setPrefs((current) => {
        const muted = current.muted.includes(chatId)
          ? current.muted.filter((id) => id !== chatId)
          : [...current.muted, chatId];
        const next = cleanInboxPrefs({ ...current, muted });
        writeJson(key, next);
        return next;
      });
    },
    [key],
  );

  /* ---- New group ---- */
  const [groupSheetOpen, setGroupSheetOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  /** Long-pressed inbox row — opens the profile/delete sheet for that person. */
  const [rowMenu, setRowMenu] = useState<{
    id: string;
    username: string | null;
    display_name: string | null;
  } | null>(null);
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

  /* ---- Request accepted handler ---- */
  const acceptRequest = async (knockId: string, fromUser: string) => {
    await respondKnock(knockId, "come_in");
    knockRequests.dismiss(knockId);
    qc.invalidateQueries({ queryKey: ["knocks"] });
    qc.invalidateQueries({ queryKey: ["knock-requests", user?.id] });
    // Accepted requests get user-scoped localStorage until a real DM thread exists;
    // TODO: remove this shim when backend materializes the chat.
    const key = `rizz:accepted-knocks:${user?.id}`;
    if (typeof localStorage !== "undefined") {
      try {
        const raw = localStorage.getItem(key);
        const entries = raw ? JSON.parse(raw) : [];
        const next = entries.filter((e: any) => e.id !== knockId);
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* storage off — the row still lives for this session */
      }
    }
    // TODO: when the server creates a direct_messages row for this pair,
    // the thread will appear in the threads list and the shim row will retire.
  };

  /* ---- Delete request ---- */
  const deleteRequest = (knockId: string) => {
    knockRequests.dismiss(knockId);
    qc.invalidateQueries({ queryKey: ["knock-requests", user?.id] });
    // TODO: add a real delete-RPC when one exists.
  };

  /* ---- Block request ---- */
  const blockRequest = (knockId: string, fromUser: string) => {
    blockUser(fromUser);
    qc.invalidateQueries({ queryKey: ["knock-requests", user?.id] });
    // TODO: add a real block-RPC when one exists.
  };

  /* ---- Render request row (for shelf or dedicated screen) ---- */
  function RequestRow({ entry }: { entry: RequestView }) {
    const isOnline = presence.statusOf(entry.id) === "online";
    return (
      <button
        key={entry.knockId || entry.id}
        type="button"
        onClick={() => nav({ to: "/dm/$userId", params: { userId: entry.id } })}
        className="dms-row dms-row--request"
      >
        <div className="dms-avatar-wrap">
          <Avatar className="dms-avatar">
            <AvatarImage
              src={entry.profile?.avatar_url ?? undefined}
              className="h-full w-full object-cover"
            />
            <AvatarFallback className="bg-surface-2 text-[17px] font-semibold text-foreground">
              {(entry.profile?.username ?? "?").charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-semibold leading-5 text-foreground">
            {entry.profile?.display_name || entry.profile?.username || "Someone"}
          </p>
          <p className="mt-1 truncate text-[14px] leading-5 text-muted-foreground">
            Sent a request — no chat has opened.
          </p>
        </div>
        {isOnline && (
          <span className="dms-presence" aria-label="Online" />
        )}
        <div className="dms-row__actions">
          <button
            type="button"
            onClick={() => nav({ to: "/dm/$userId", params: { userId: entry.id } })}
            className="min-h-9 shrink-0 rounded-full border border-divider px-4 text-[12px] font-semibold text-foreground transition-colors hover:bg-surface-2"
          >
            Open chat
          </button>
          <CloseButton
            onClick={() => deleteRequest(entry.knockId)}
            aria-label="Dismiss request"
          />
        </div>
      </button>
    );
  }

  /* ---- Row menu (pin/mute/delete) ---- */
  const [menuFor, setMenuFor] = useState<{
    id: string;
    username: string | null;
    display_name: string | null;
  } | null>(null);

  function openRowMenu(id: string, username: string | null, display_name: string | null) {
    setMenuFor({ id, username, display_name });
  }

  function closeRowMenu() {
    setMenuFor(null);
  }

  /* ---- Render thread row ---- */
  function ThreadRow({
    other,
    last,
    unread,
    isSelected,
    selecting,
  }: {
    other: Thread["other"];
    last: Thread["last"];
    unread: number;
    isSelected: boolean;
    selecting: boolean;
  }) {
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
              <Pin className="h-4 w-4" />{isPinned ? "Unpin" : "Pin"}
            </button>
            <button
              type="button"
              onClick={() => {
                toggleMuted(other.id);
                setOpenSwipeId(null);
              }}
              className="dms-swipe__action dms-swipe__action--mute"
              aria-label={isMuted ? "Unmute chat" : "Mute chat"}
            >
              <BellOff className="h-4 w-4" />{isMuted ? "Unmute" : "Mute"}
            </button>
            <button
              type="button"
              onClick={() => void deleteThread(other)}
              className="dms-swipe__action dms-swipe__action--delete"
              aria-label="Delete chat"
            >
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          </>
        }
      >
        <Button
          type="button"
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
            {/* Presence dot: green only when online; offline is the default and
                stamping a hollow ring on every avatar turned the list into noise. */}
            {isOnline && (
              <span className="dms-presence" aria-label="Online" />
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
                {peerStatuses.data?.[other.id]?.body ? (
                  <span className="max-w-[42%] shrink-0 truncate rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {peerStatuses.data[other.id]!.body}
                  </span>
                ) : null}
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
          </div>
        </Sheet>
      </Button>
    );
  }

  /* ---- Folder chip ---- */
  function FolderChip({ folder, active }: { folder: any; active: boolean }) {
    const unread = unreadForFolder(folder.chatIds);
    return (
      <button
        type="button"
        onClick={() => {
          setFolderFilterState(folder.id);
          if (folder.collapsed) folders.toggle(folder.id);
        }}
        aria-pressed={active}
        className={`flex shrink-0 items-center rounded-full border transition-colors ${
          active ? "border-primary text-foreground" : "border-divider text-muted-foreground hover:text-foreground"
        }`}
      >
        <span className="max-w-28 truncate">{folder.name}</span>
        {unread > 0 && (
          <span
            aria-label={`${unread} unread`}
            className="h-[5px] w-[5px] shrink-0 rounded-full bg-primary"
          />
        )}
      </button>
    );
  }

  /* ---- Filter active badge ---- */
  function FilterActive() {
    if (!folderFilterState || !selectedFolder) return null;
    return (
      <div className="dms-filter-active">
        <span className="truncate">Folder · {selectedFolder.name}</span>
        <button type="button" onClick={() => setFolderFilterState(null)}>
          Clear
        </button>
      </div>
    );
  }

  /* ---- Selected set for multi-select ---- */
  const selectedSet = useRef<string[]>([]);

  /* ---- Render ---- */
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
                className={cn("dms-filter-button", folderFilterState && "is-on")}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {folderFilterState && <span className="dms-filter-button__dot" />}
              </button>
            </div>
          </>
        )}

        {/* Folders stay a real feature, but one tap behind the filter button
            instead of a permanent second row. */}
        {folders.folders.length > 0 && (
          <div className="mt-2">
            {folders.folders.map((folder, index) => (
              <FolderChip key={folder.id} folder={folder} active={folderFilterState === folder.id} />
            ))}
            <FilterActive />
          </div>
        )}

        {/* Requests shelf: pinned at top of All, hidden when N=0. */}
        {tab === "all" && !selecting && !folderFilterState && requestViews.length > 0 && (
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
        {tab === "all" && !selecting && !folderFilterState && acceptedRows.length > 0 && (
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
                </div>
                {presence.statusOf(entry.id) === "online" && (
                  <span className="dms-presence" aria-label="Online" />
                )}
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

        {/* Your status: one compact row, opening the same composer the profile
            and account menu use. It shows nothing else when there is no status. */}
        {!selecting && (
          <button
            type="button"
            onClick={openStatusComposer}
            className="flex w-full items-center gap-3 border-b border-divider px-4 py-2.5 text-left transition-colors hover:bg-surface-2 active:bg-surface-3"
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
                        label: "Create group",
                        onClick: () => setGroupSheetOpen(true),
                      }
              }
              )
            ) : (
              filteredGroups.map((g) => {
                const meta = groupMeta.data?.[g.id];
                const last = meta?.last;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => nav({ to: "/g/$id", params: { id: g.id } })}
                    className="dms-row dms-row--group"
                  >
                    <div className="dms-avatar-stack">
                      {g.member_count > 0 ? (
                        <Avatar className="dms-avatar">
                          <AvatarImage
                            src={g.icon_url ?? undefined}
                            className="h-full w-full object-cover"
                          />
                          <AvatarFallback className="bg-surface-2 text-[13px] font-bold text-foreground">
                            {g.name.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      ) : (
                        <Avatar className="dms-avatar">
                          <AvatarFallback className="bg-surface-2 text-[13px] font-bold text-foreground">
                            {g.name.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      )}
                      {g.member_count > 1 && (
                        <Avatar className="dms-avatar">
                          <AvatarFallback className="bg-surface-2 text-[13px] font-bold text-foreground">
                            {(g.member_count - 1).toString().charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      )}
                    </div>
                    <div className="dms-row__body">
                      <div className="dms-row__top">
                        <span className="dms-row__group-name">{g.name}</span>
                        {last && <span className="dms-row__group-last">{fmtTime(last.created_at)}</span>}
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
                Messages couldn't load. Check your connection and try again.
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
              {(tab === "unread" ? orderedUnread : orderedThreads(tab)).map(({ other, last, unread }) => {
                const isSelected = selectedSet.current.has(other.id);
                return (
                  <ThreadRow
                    key={other.id}
                    other={other}
                    last={last}
                    unread={unread}
                    isSelected={isSelected}
                    selecting={selecting}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Groups sit under the chats on All, as rows — no separate rail. */}
        {tab === "all" &&
          !selecting &&
          !folderFilterState &&
          !threads.isPending &&
          filteredGroups.length > 0 && (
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
                        label: "Create group",
                        onClick: () => setGroupSheetOpen(true),
                      }
                }
              )
            ) : (
              filteredGroups.map((g) => {
                const meta = groupMeta.data?.[g.id];
                const last = meta?.last;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => nav({ to: "/g/$id", params: { id: g.id } })}
                    className="dms-row dms-row--group"
                  >
                    <div className="dms-avatar-stack">
                      {g.member_count > 0 ? (
                        <Avatar className="dms-avatar">
                          <AvatarImage
                            src={g.icon_url ?? undefined}
                            className="h-full w-full object-cover"
                          />
                          <AvatarFallback className="bg-surface-2 text-[13px] font-bold text-foreground">
                            {g.name.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      ) : (
                        <Avatar className="dms-avatar">
                          <AvatarFallback className="bg-surface-2 text-[13px] font-bold text-foreground">
                            {g.name.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      )}
                      {g.member_count > 1 && (
                        <Avatar className="dms-avatar">
                          <AvatarFallback className="bg-surface-2 text-[13px] font-bold text-foreground">
                            {(g.member_count - 1).toString().charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      )}
                    </div>
                    <div className="dms-row__body">
                      <div className="dms-row__top">
                        <span className="dms-row__group-name">{g.name}</span>
                        {last && <span className="dms-row__group-last">{fmtTime(last.created_at)}</span>}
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
          )}
        )}
      </div>
    </div>
  );
}

/* ---- RequestsScreen component ---- */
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
  onAccept: (knockId: string, fromUser: string) => void;
  onDelete: (knockId: string) => void;
  onBlock: (knockId: string, fromUser: string) => void;
}) {
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();

  if (!user) return null;

  return (
    <div className="requests-screen pb-8">
      <div className="requests-top">
        <div className="requests-back" onClick={onBack}>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-5 w-5"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path d="L9 3l9 8-9 8z" />
          </svg>
          <span className="requests-back-text">Back</span>
        </div>
        <h1 className="font-display text-[24px] font-bold leading-none tracking-[-0.02em] text-foreground">
          Message requests
        </h1>
      </div>

      {loading ? (
        <div className="dms-skeletons">
          <div className="requests-row" />
        </div>
      ) : requests.length === 0 ? (
        <div className="requests-empty">
          <div className="requests-empty__icon">
            <Inbox className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="requests-empty__title">No requests right now</p>
          <p className="requests-empty__hint">
            Knocks from people who don't have your number wait here until you answer.
          </p>
        </div>
      ) : (
        <div className="requests-list">
          {requests.map((entry) => {
            const isOnline = presence.statusOf(entry.id) === "online";
            return (
              <div
                key={entry.knockId || entry.id}
                className="requests-row"
              >
                <div className="requests-row__avatar">
                  <Avatar className="h-[48px] w-[48px]">
                    <AvatarImage
                      src={entry.profile?.avatar_url ?? undefined}
                    />
                    <AvatarFallback className="bg-surface-2 text-[17px] font-semibold text-foreground">
                      {(entry.profile?.username ?? "?").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </div>
                <div className="requests-row__body">
                  <p className="requests-row__name">
                    {entry.profile?.display_name || entry.profile?.username || "Someone"}
                  </p>
                  <p className="requests-row__preview">
                    {entry.knock.body ? previewText(entry.knock.body) : "No preview available"}
                  </p>
                </div>
                <div className="requests-row__meta">
                  <span className="requests-row__time">
                    {fmtTime(entry.knock.created_at)}
                  </span>
                  {entry.mutual > 0 && (
                    <span className="requests-row__mutual">
                      {entry.mutual} mutual{(entry.mutual > 1 ? "s" : "")}
                    </span>
                  )}
                </div>
                <div className="requests-row__actions">
                  <button
                    type="button"
                    onClick={() => onAccept(entry.knockId, entry.knock.from_user)}
                    className="requests-row__action requests-row__action--accept"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(entry.knockId)}
                    className="requests-row__action requests-row__action--delete"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => onBlock(entry.knockId, entry.knock.from_user)}
                    className="requests-row__action requests-row__action--block"
                  >
                    Block
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="px-4 py-3 text-[12px] leading-relaxed text-muted-foreground">
        A request is not a message. Answering it is your choice, and the consent flow
        stays in the chat.
      </p>
    </div>
  );
}

/* ---- Exit selection ---- */
function exitSelection() {
  setSelecting(false);
  selectedSet.current = [];
}