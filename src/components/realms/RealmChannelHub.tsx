import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ChevronDown,
  Hash,
  LockKeyhole,
  Megaphone,
  MessagesSquare,
  MicOff,
  Search,
  Users,
  Volume2,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { CallParticipantRow } from "@/components/voice/VoiceCallProvider";
import type { RealmCategory, RealmRoom } from "@/lib/realms";
import { rememberCollapsed, rememberedCollapsed } from "@/lib/realm-hub-memory";

type CategoryKey = "text" | "announcements" | "voice" | "forums";

type VoiceRosterMember = Pick<CallParticipantRow, "user_id" | "muted" | "user">;

type RealmChannelHubProps = {
  open: boolean;
  /**
   * Rendered as the page the chat is pushed over, not as a fixed overlay: it
   * fills its parent, never slides up from the bottom, and picking a channel
   * leaves it in place so the shared chat transition can move it.
   */
  inline?: boolean;
  onOpenChange: (open: boolean) => void;
  /** The page's own back arrow: leaves the realm's channel list. */
  onBack: () => void;
  /** Used to key the remembered categories; the same realm reopens collapsed. */
  realmId?: string | null;
  realmName: string;
  realmIconUrl?: string | null;
  realmAccent?: string | null;
  memberCount?: number;
  onlineCount?: number;
  rooms: RealmRoom[];
  /** Owner-made headings; channels under one skip the built-in kind groups. */
  categories?: RealmCategory[];
  /** True while the first channel list is still in flight: rows, not "empty". */
  loading?: boolean;
  activeRoomId: string | null;
  voiceByRoom: ReadonlyMap<string, VoiceRosterMember[]>;
  activeCallRoomId: string | null;
  speakingUserIds: string[];
  joiningVoice: boolean;
  /** A mods-only voice room is joinable only for moderators. */
  canModerate: boolean;
  onSelectRoom: (roomId: string) => void;
  onJoinVoice: (room: RealmRoom) => void;
  onSearch: () => void;
};

const CATEGORY_ORDER: CategoryKey[] = ["text", "announcements", "voice", "forums"];

const CATEGORY_META: Record<CategoryKey, { title: string }> = {
  text: { title: "Text Channels" },
  announcements: { title: "Announcements" },
  voice: { title: "Voice Channels" },
  forums: { title: "Community Boards" },
};

function categoryForRoom(room: RealmRoom): CategoryKey {
  if (room.kind === "announcement") return "announcements";
  if (room.kind === "voice") return "voice";
  if (room.kind === "forum") return "forums";
  return "text";
}

function roomIcon(room: RealmRoom) {
  if (room.kind === "announcement") return Megaphone;
  if (room.kind === "voice") return Volume2;
  if (room.kind === "forum") return MessagesSquare;
  return Hash;
}

function memberLabel(member: VoiceRosterMember) {
  return member.user?.display_name || member.user?.username || "Member";
}

/**
 * The channel list page: a full screen of its own, not a sheet.
 *
 * A realm opens here — everything the chat had underneath is gone behind an
 * opaque black page with its own header, so the list reads as a real page the
 * way a phone app moves between screens. Picking a channel slides this page away
 * and the chat is already live beneath it; the chat's back arrow brings this
 * page back so a different channel is one tap away.
 *
 * Owner-made categories come first, in their own order, and every channel
 * without one falls back to the heading for its kind.
 */
export function RealmChannelHub({
  open,
  inline = false,
  onOpenChange,
  onBack,
  realmId,
  realmName,
  realmIconUrl,
  realmAccent,
  memberCount,
  onlineCount,
  rooms,
  categories,
  loading = false,
  activeRoomId,
  voiceByRoom,
  activeCallRoomId,
  speakingUserIds,
  joiningVoice,
  canModerate,
  onSelectRoom,
  onJoinVoice,
  onSearch,
}: RealmChannelHubProps) {
  const customGroups = useMemo(
    () =>
      (categories ?? []).map((category) => ({
        category,
        rooms: rooms.filter((room) => room.category_id === category.id),
      })),
    [categories, rooms],
  );

  const groupedRooms = useMemo(() => {
    const groups: Record<CategoryKey, RealmRoom[]> = {
      text: [],
      announcements: [],
      voice: [],
      forums: [],
    };
    // Channels with a heading of their own are not repeated under their kind.
    for (const room of rooms) {
      if (room.category_id) continue;
      groups[categoryForRoom(room)].push(room);
    }
    return groups;
  }, [rooms]);

  // Collapsed groups come back collapsed next time this realm is opened; they
  // are stored per realm so two servers never share a fold.
  const [collapsed, setCollapsed] = useState<Set<string>>(
    () => new Set(rememberedCollapsed(realmId)),
  );

  useEffect(() => {
    setCollapsed(new Set(rememberedCollapsed(realmId)));
  }, [realmId]);

  // A page behind a page should not scroll the chat underneath it. Inline, the
  // page owns only its own column, so the document keeps its scroll.
  useEffect(() => {
    if (inline || !open || typeof document === "undefined") return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open, inline]);

  const toggleGroup = (key: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      rememberCollapsed(realmId, [...next]);
      return next;
    });
  };

  const selectRoom = (roomId: string) => {
    onSelectRoom(roomId);
    // Inline the page stays: the chat slides in over it and the list is the
    // thing that shifts, so closing it again never has to rebuild a page.
    if (!inline) onOpenChange(false);
  };

  const accent = realmAccent || "var(--accent)";
  const reduceMotion = useReducedMotion();
  const initial = (realmName || "?").charAt(0).toUpperCase();

  const rowToneFor = (room: RealmRoom) =>
    room.id === activeRoomId
      ? "bg-foreground/[0.09] font-semibold text-foreground"
      : "text-muted-foreground hover:bg-foreground/[0.045] hover:text-foreground";

  /** One channel row; text rooms are a button, voice rooms carry a Join split. */
  const renderRoom = (room: RealmRoom, roomIndex = 0) => {
    const RoomIcon = roomIcon(room);
    const isActive = room.id === activeRoomId;
    const people = voiceByRoom.get(room.id) ?? [];
    const inThisCall = activeCallRoomId === room.id;
    const rowTone = rowToneFor(room);

    if (room.kind === "voice") {
      return (
        <motion.div
          key={room.id}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: Math.min(roomIndex * 0.03, 0.3), ease: "easeOut" }}
        >
          <div
            className={`relative flex min-h-12 w-full min-w-0 items-center gap-1 rounded-2xl px-2.5 py-1 transition-colors ${rowTone}`}
          >
            {isActive && (
              <motion.span
                layoutId={`realm-active-channel-${realmId ?? "realm"}`}
                aria-hidden="true"
                className="absolute inset-0 rounded-2xl bg-primary/[0.14] ring-1 ring-primary/30"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <button
              type="button"
              onClick={() => selectRoom(room.id)}
              aria-pressed={isActive}
              className="relative z-10 flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none"
            >
              <span
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-[10px] ${
                  isActive
                    ? "bg-primary/20 text-primary"
                    : "bg-foreground/[0.06] text-muted-foreground"
                }`}
              >
                <RoomIcon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 truncate text-[15px]">{room.name}</span>
              {room.mods_only && (
                <LockKeyhole className="h-3.5 w-3.5 shrink-0 opacity-70" aria-label="Mods only" />
              )}
              {people[0]?.muted && (
                <MicOff
                  className="h-3.5 w-3.5 shrink-0 opacity-70"
                  aria-label="Some members are muted"
                />
              )}
            </button>
            <button
              type="button"
              disabled={joiningVoice || (room.mods_only && !canModerate)}
              aria-label={inThisCall ? `Open ${room.name}` : `Join ${room.name}`}
              onClick={() => onJoinVoice(room)}
              className={`relative z-10 h-9 shrink-0 rounded-full px-3.5 text-[12px] font-bold transition-transform active:scale-95 disabled:opacity-40 ${
                inThisCall
                  ? "bg-primary/20 text-primary"
                  : "bg-foreground/[0.07] text-foreground/85 hover:bg-foreground/[0.12]"
              }`}
            >
              {inThisCall ? "Open" : "Join"}
            </button>
          </div>

          {people.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pb-2 pl-8 pr-2 pt-1">
              {people.slice(0, 8).map((person) => {
                const speaking = speakingUserIds.includes(person.user_id);
                return (
                  <span
                    key={person.user_id}
                    className={`relative rounded-full transition-[box-shadow] ${
                      speaking
                        ? "ring-2 ring-success ring-offset-1 ring-offset-background"
                        : "ring-1 ring-border"
                    }`}
                    title={memberLabel(person)}
                  >
                    <Avatar className="h-6 w-6">
                      <AvatarImage src={person.user?.avatar_url ?? undefined} />
                      <AvatarFallback className="bg-muted text-[9px] font-semibold">
                        {memberLabel(person).charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </span>
                );
              })}
              <span className="ml-0.5 text-[10.5px] text-muted-foreground">
                {people.length} in voice
              </span>
            </div>
          )}
        </motion.div>
      );
    }

    return (
      <motion.button
        key={room.id}
        type="button"
        aria-pressed={isActive}
        onClick={() => selectRoom(room.id)}
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, delay: Math.min(roomIndex * 0.03, 0.3), ease: "easeOut" }}
        className={`relative flex min-h-12 w-full min-w-0 items-center gap-2.5 rounded-2xl px-2.5 text-left text-[15px] transition-[color,transform] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${rowTone}`}
      >
        {isActive && (
          <motion.span
            layoutId={`realm-active-channel-${realmId ?? "realm"}`}
            aria-hidden="true"
            className="absolute inset-0 rounded-2xl bg-primary/[0.14] ring-1 ring-primary/30"
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
          />
        )}
        <span
          className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-[10px] ${
            isActive ? "bg-primary/20 text-primary" : "bg-foreground/[0.06] text-muted-foreground"
          }`}
        >
          <RoomIcon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <span className="relative z-10 min-w-0 flex-1 truncate">{room.name}</span>
        {room.mods_only && (
          <LockKeyhole
            className="relative z-10 h-3.5 w-3.5 shrink-0 opacity-70"
            aria-label="Mods only"
          />
        )}
        {isActive && (
          <span
            className="relative z-10 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
            aria-hidden="true"
          />
        )}
      </motion.button>
    );
  };

  const renderGroup = (key: string, title: string, groupRooms: RealmRoom[]) => {
    const isCollapsed = collapsed.has(key);
    return (
      <section key={key}>
        <button
          type="button"
          aria-expanded={!isCollapsed}
          onClick={() => toggleGroup(key)}
          className="flex min-h-9 w-full items-center gap-1 px-2 pb-1 pt-2 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 transition-transform ${isCollapsed ? "-rotate-90" : ""}`}
            aria-hidden="true"
          />
          <span className="truncate">{title}</span>
          <span className="ml-auto rounded-full bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-muted-foreground">
            {groupRooms.length}
          </span>
        </button>

        {!isCollapsed && (
          <div className="space-y-1">{groupRooms.map((room, i) => renderRoom(room, i))}</div>
        )}
      </section>
    );
  };

  return (
    <div
      role={inline ? undefined : "dialog"}
      aria-modal={inline ? undefined : "true"}
      aria-label={`${realmName} channels`}
      aria-hidden={inline ? undefined : !open}
      className={cn(
        "realm-channels-page flex w-full flex-col bg-background",
        inline
          ? "h-full min-h-0"
          : cn(
              "realm-fullpage fixed inset-0 z-[80] h-[100dvh]",
              open ? "pointer-events-auto translate-y-0" : "pointer-events-none translate-y-full",
            ),
      )}
    >
      <div
        className="flex shrink-0 items-center gap-2 border-b border-divider px-2 pb-2.5"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.5rem)" }}
      >
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to realms"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground/85 transition-colors hover:bg-foreground/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <span
          className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-2xl text-[17px] font-extrabold text-foreground shadow-sm ring-2 ring-white/10"
          style={{ background: accent }}
        >
          {realmIconUrl ? (
            <img src={realmIconUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            initial
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[19px] font-extrabold leading-tight tracking-tight">
            {realmName}
          </h1>
          <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[11.5px] text-muted-foreground">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-success/[0.14] px-2 py-0.5 font-bold text-success">
              <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
              <span className="tabular-nums">{onlineCount ?? 0} Online</span>
            </span>
            <span className="inline-flex shrink-0 items-center rounded-full bg-foreground/[0.06] px-2 py-0.5 font-semibold tabular-nums">
              {memberCount ?? 0} Members
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onSearch}
          aria-label={`Search ${realmName}`}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
        >
          <Search className="h-[19px] w-[19px]" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-[max(env(safe-area-inset-bottom),0.85rem)] pt-1 [touch-action:pan-y]">
        {/* A new realm's list fades in rather than re-entering the page. */}
        <div key={realmId ?? realmName} className="realm-hub-swap">
          {loading && rooms.length === 0 ? (
            // Skeletons, not "No channels yet": the list is on its way.
            <div className="space-y-1.5 px-2 py-2" aria-hidden="true">
              {Array.from({ length: 7 }, (_, index) => (
                <div key={index} className="flex items-center gap-2.5 py-1.5">
                  <span className="h-[18px] w-[18px] shrink-0 rounded-md bg-foreground/[0.07]" />
                  <span
                    className="h-3 rounded-full bg-foreground/[0.07]"
                    style={{ width: `${52 + ((index * 13) % 34)}%` }}
                  />
                </div>
              ))}
            </div>
          ) : rooms.length === 0 ? (
            <div className="grid min-h-52 place-items-center px-6 text-center">
              <div>
                <Users className="mx-auto h-7 w-7 text-muted-foreground" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold">No channels yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Open the server menu to create the first one.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-0.5">
              {customGroups.map(({ category, rooms: categoryRooms }) =>
                categoryRooms.length > 0
                  ? renderGroup(`category:${category.id}`, category.name, categoryRooms)
                  : null,
              )}
              {CATEGORY_ORDER.map((key) =>
                groupedRooms[key].length > 0
                  ? renderGroup(key, CATEGORY_META[key].title, groupedRooms[key])
                  : null,
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
