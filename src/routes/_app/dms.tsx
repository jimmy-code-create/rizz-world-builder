import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { UserAvatar, Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { previewText } from "@/lib/formatters";
import {
  MessageCircle,
  Search,
  X,
  Check,
  Users,
  UsersRound,
  Camera,
  Loader2,
  Plus,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CloseButton } from "@/components/ui/close-button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";
import { toast } from "@/lib/toast";
import { listMyGroups, type Group } from "@/lib/groups";
import { MAX_GROUP_PICKS, createGroupChat } from "@/lib/groups.functions";
import { squareImageFile } from "@/lib/image-square";
import { AvatarStatusCutout, StatusIcon } from "@/components/presence/StatusDot";
import { usePresenceMap } from "@/lib/presence";
import { RizzCat } from "@/components/RizzCat";
import { OfficialRizzBadge } from "@/components/OfficialRizzBadge";
import { RIZZ_OFFICIAL_ID } from "@/lib/post-quality";
import { OFFICIAL_HQ, officialPreviewText } from "@/lib/official";

export const Route = createFileRoute("/_app/dms")({
  head: () => ({ meta: [{ title: "Messages · RIZZ" }] }),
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
  const [tab, setTab] = useState<"all" | "direct" | "groups">("all");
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
    queryFn: () => listMyGroups(user!.id),
    enabled: !!user,
    retry: false,
  });

  // One presence request for every conversation, kept fresh by realtime.
  const presence = usePresenceMap((threads.data ?? []).map((thread) => thread.other.id));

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
    <div className="pb-2">
      {selecting ? (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 flex items-center gap-2 rounded-2xl glass border border-divider p-2"
        >
          <CloseButton
            onClick={exitSelection}
            aria-label="Cancel selection"
            className="rounded-xl"
          />
          <span className="min-w-0 flex-1 text-sm font-semibold">
            {selected.length} selected{" "}
            <span className="font-normal text-muted-foreground">(max {MAX_GROUP_PICKS})</span>
          </span>
          <Button
            onClick={() => setGroupSheetOpen(true)}
            disabled={selected.length < 1}
            className="min-h-12 shrink-0 rounded-xl border-0 bg-primary text-primary-foreground shadow-md px-4"
          >
            <UsersRound className="h-4 w-4" /> Create group
          </Button>
        </motion.div>
      ) : (
        <>
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-between gap-3 mb-3"
          >
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                Messages
              </h1>
              <p className="text-xs text-muted-foreground">Start a conversation.</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setGroupSheetOpen(true)}
              className="glass border-divider h-9 rounded-xl gap-1.5 shrink-0 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> New group
            </Button>
          </motion.div>
        </>
      )}

      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={
            tab === "groups"
              ? "Search groups…"
              : tab === "direct"
                ? "Search messages…"
                : "Search conversations…"
          }
          className="pl-9 h-11 border-divider bg-card"
        />
      </div>

      {/* Segmented Filter Tabs */}
      {!selecting && (
        <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-2 border border-divider mb-4">
          <button
            type="button"
            onClick={() => setTab("all")}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors ${
              tab === "all"
                ? "bg-card text-foreground shadow-sm border border-divider"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            All ({activeThreads.length + filteredGroups.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("direct")}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors ${
              tab === "direct"
                ? "bg-card text-foreground shadow-sm border border-divider"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Direct ({activeThreads.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("groups")}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors ${
              tab === "groups"
                ? "bg-card text-foreground shadow-sm border border-divider"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Groups ({filteredGroups.length})
          </button>
        </div>
      )}

      {/* "All" view: Groups Rail + Direct messages */}
      {tab === "all" && !selecting && filteredGroups.length > 0 && (
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Groups
            </h2>
            <button
              type="button"
              onClick={() => setTab("groups")}
              className="text-xs font-semibold text-primary hover:underline"
            >
              See all ({filteredGroups.length})
            </button>
          </div>
          {/* A grid, not a scrolling rail: half a circle at the screen edge
              read as broken. Every group circle fits whole, and See all opens
              the full Groups tab. */}
          <div className="grid grid-cols-5 gap-x-2 gap-y-3 pb-1 sm:grid-cols-6 md:grid-cols-8">
            <button
              type="button"
              onClick={() => setGroupSheetOpen(true)}
              className="group flex min-w-0 flex-col items-center gap-1.5"
            >
              <div className="h-12 w-12 rounded-full border border-dashed border-divider bg-card group-hover:border-primary/50 group-hover:bg-surface-2 flex items-center justify-center transition-colors">
                <Plus className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
              </div>
              <span className="w-full truncate text-center text-[11px] font-medium text-muted-foreground">
                New
              </span>
            </button>
            {filteredGroups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => nav({ to: "/g/$id", params: { id: g.id } })}
                className="group flex min-w-0 flex-col items-center gap-1.5"
              >
                <div className="relative">
                  <span className="block rounded-full p-[2px] ring-1 ring-border transition-colors group-hover:ring-primary/40">
                    <span className="block overflow-hidden rounded-full">
                      <GroupAvatar group={g} size="md" />
                    </span>
                  </span>
                  <span className="absolute -bottom-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-surface-3 px-1 text-[9px] font-bold text-foreground border border-divider">
                    {g.member_count}
                  </span>
                </div>
                <span className="w-full truncate text-center text-[11px] font-medium text-foreground">
                  {g.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* "Groups" dedicated tab */}
      {tab === "groups" && !selecting && (
        <div className="mb-4">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Your Groups
            </h2>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setGroupSheetOpen(true)}
              className="h-8 text-xs gap-1.5 rounded-lg border-divider bg-card"
            >
              <Plus className="h-3.5 w-3.5" /> Create
            </Button>
          </div>
          {filteredGroups.length === 0 ? (
            <div className="rounded-2xl border border-divider bg-card p-6 text-center">
              <p className="text-sm text-muted-foreground mb-3">No groups found.</p>
              <Button
                onClick={() => setGroupSheetOpen(true)}
                size="sm"
                className="bg-primary text-primary-foreground font-semibold"
              >
                <Plus className="h-4 w-4 mr-1" /> New group
              </Button>
            </div>
          ) : (
            filteredGroups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => nav({ to: "/g/$id", params: { id: g.id } })}
                className="w-full border-b border-divider/40 px-4 py-2.5 hover:bg-muted/30 active:bg-muted/40 flex items-center gap-3 text-left transition-colors"
              >
                <GroupAvatar group={g} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="truncate text-[15px] font-medium text-foreground">{g.name}</p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-muted-foreground">
                    <Users className="h-3.5 w-3.5 shrink-0" /> {g.member_count} member
                    {g.member_count === 1 ? "" : "s"}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {/* Direct messages list (shown on "all" and "direct") */}
      {tab !== "groups" && (
        <div className="-mx-3 sm:-mx-4">
          {tab === "all" && filteredGroups.length > 0 && activeThreads.length > 0 && (
            <h2 className="px-4 pb-1 pt-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Direct Messages
            </h2>
          )}
          {threads.isError && (
            <div className="mx-4 rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-muted-foreground">
              Messages couldn’t load. Check your connection, then refresh to try again.
            </div>
          )}
          {threads.isPending && !threads.isError && (
            <div className="space-y-2 px-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 rounded-xl" />
              ))}
            </div>
          )}
          <div>
          {activeThreads.map(({ other, last, unread }) => {
            const isSelected = selectedSet.has(other.id);
            return (
              <Fragment key={other.id}>
                <button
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
                    const wasLongPress = endLongPress();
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
                  className={`flex w-full cursor-pointer items-center gap-3 border-b border-divider/40 px-4 py-2.5 text-left transition-colors ${
                    isSelected ? "bg-primary/10" : "hover:bg-muted/30 active:bg-muted/40"
                  }`}
                >
                  <div className="relative shrink-0">
                    {/* Instagram story ring for a hot conversation: unread or picked. */}
                    <span
                      className={`block rounded-full p-[2px] ${
                        unread > 0 || isSelected
                          ? "bg-primary"
                          : "bg-transparent"
                      }`}
                    >
                      <Avatar
                        className={`h-11 w-11 border-2 ${isSelected ? "border-primary" : "border-background"}`}
                      >
                        <AvatarImage src={other.avatar_url ?? undefined} />
                        <AvatarFallback className="bg-surface-2 text-foreground text-[13px] font-semibold">
                          {(other.username ?? "?").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    </span>
                    <span
                      className="absolute -bottom-0.5 -right-0.5 z-[2] grid h-[15px] w-[15px] place-items-center"
                      aria-hidden="true"
                    >
                      <AvatarStatusCutout size={11} />
                      <StatusIcon status={presence.statusOf(other.id)} size={11} />
                    </span>
                    {isSelected && (
                      <span className="absolute -right-1 -top-1 z-[2] grid h-5 w-5 place-items-center rounded-full bg-primary text-primary-foreground ring-2 ring-background">
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <p
                        className={`flex min-w-0 flex-1 items-center gap-2 text-[15px] text-foreground ${
                          unread > 0 ? "font-semibold" : "font-medium"
                        }`}
                      >
                        <span className="truncate">
                          {other.id === RIZZ_OFFICIAL_ID ? OFFICIAL_HQ.name : other.display_name || other.username}
                        </span>
                        {other.id === RIZZ_OFFICIAL_ID && <OfficialRizzBadge />}
                      </p>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">
                        {fmtTime(last.created_at)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <p
                        className={`min-w-0 flex-1 truncate text-sm ${
                          unread > 0 ? "font-medium text-foreground" : "text-muted-foreground"
                        }`}
                      >
                        {previewText(
                          officialPreviewText((last as { card?: unknown }).card) ?? last.body,
                        )}
                      </p>
                      {unread > 0 && (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-primary"
                          aria-label={`${unread} unread`}
                        />
                      )}
                    </div>
                  </div>
                </button>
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
                      <button
                        type="button"
                        onClick={() => void deleteThread(other)}
                        className="w-full rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-left text-sm font-semibold text-destructive transition hover:bg-destructive/20"
                      >
                        Delete chat
                      </button>
                      <p className="px-1 pt-1 text-[11px] text-muted-foreground">
                        Deleting removes the messages you sent and hides this chat from your inbox.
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

      {!threads.isError && !threads.isPending && filtered.length === 0 && (
        <div className="glass rounded-3xl p-8 text-center">
          <RizzCat mood={q ? "searching" : "peek"} size={112} className="mx-auto mb-1" />
          <p className="text-sm text-muted-foreground">
            {q ? "No matches." : "No conversations yet. Go say hi from someone's profile."}
          </p>
        </div>
      )}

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

function GroupAvatar({ group, size = "md" }: { group: Group; size?: "sm" | "md" }) {
  const dim = size === "sm" ? "h-11 w-11 text-sm rounded-xl" : "h-12 w-12 text-base rounded-2xl";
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
