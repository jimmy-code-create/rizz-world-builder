import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Hash,
  LockKeyhole,
  Megaphone,
  MessagesSquare,
  MicOff,
  Plus,
  Search,
  Settings,
  Trophy,
  UserPlus,
  Users,
  Volume2,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SwipeSheet } from "@/components/ui/swipe-sheet";
import type { CallParticipantRow } from "@/components/voice/VoiceCallProvider";
import type { RealmRoom } from "@/lib/realms";
import { rememberCollapsed, rememberedCollapsed } from "@/lib/realm-hub-memory";

type CategoryKey = "text" | "announcements" | "voice" | "forums";

type VoiceRosterMember = Pick<CallParticipantRow, "user_id" | "muted" | "user">;

type RealmChannelHubProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Used to key the remembered categories; the same realm reopens collapsed. */
  realmId?: string | null;
  realmName: string;
  realmIconUrl?: string | null;
  realmAccent?: string | null;
  memberCount?: number;
  onlineCount?: number;
  rooms: RealmRoom[];
  /** True while the first channel list is still in flight: rows, not "empty". */
  loading?: boolean;
  activeRoomId: string | null;
  voiceByRoom: ReadonlyMap<string, VoiceRosterMember[]>;
  activeCallRoomId: string | null;
  speakingUserIds: string[];
  joiningVoice: boolean;
  canModerate: boolean;
  onSelectRoom: (roomId: string) => void;
  onJoinVoice: (room: RealmRoom) => void;
  onManageChannels: () => void;
  onSearch: () => void;
  onLevels: () => void;
  onMembers: () => void;
  onSettings: () => void;
  onInvite: () => void;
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
 * The server menu: a slide-up sheet with the realm's channels.
 *
 * Built on `SwipeSheet`, so the whole card is one black surface that follows a
 * pull and springs back, the backdrop dims with it, and the X lives in the grab
 * strip. The server header is a fixed block; only the channel list below it
 * scrolls.
 */
export function RealmChannelHub({
  open,
  onOpenChange,
  realmId,
  realmName,
  realmIconUrl,
  realmAccent,
  memberCount,
  onlineCount,
  rooms,
  loading = false,
  activeRoomId,
  voiceByRoom,
  activeCallRoomId,
  speakingUserIds,
  joiningVoice,
  canModerate,
  onSelectRoom,
  onJoinVoice,
  onManageChannels,
  onSearch,
  onLevels,
  onMembers,
  onSettings,
  onInvite,
}: RealmChannelHubProps) {
  const groupedRooms = useMemo(() => {
    const groups: Record<CategoryKey, RealmRoom[]> = {
      text: [],
      announcements: [],
      voice: [],
      forums: [],
    };
    for (const room of rooms) groups[categoryForRoom(room)].push(room);
    return groups;
  }, [rooms]);

  // Collapsed groups come back collapsed next time this realm is opened; they
  // are stored per realm so two servers never share a fold.
  const storedCollapsed = (id: string | null | undefined) =>
    new Set(
      [...rememberedCollapsed(id)].filter((key): key is CategoryKey =>
        (CATEGORY_ORDER as readonly string[]).includes(key),
      ),
    );

  const [collapsed, setCollapsed] = useState<Set<CategoryKey>>(() => storedCollapsed(realmId));

  useEffect(() => {
    setCollapsed(storedCollapsed(realmId));
  }, [realmId]);

  const toggleCategory = (key: CategoryKey) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      rememberCollapsed(realmId, next);
      return next;
    });
  };

  const selectRoom = (roomId: string) => {
    onSelectRoom(roomId);
    onOpenChange(false);
  };

  const closeThen = (action: () => void) => {
    onOpenChange(false);
    action();
  };

  const accent = realmAccent || "#5865F2";
  const initial = (realmName || "?").charAt(0).toUpperCase();

  const quickActions = [
    { label: "Invite", icon: UserPlus, onClick: () => closeThen(onInvite) },
    { label: "Levels", icon: Trophy, onClick: () => closeThen(onLevels) },
    { label: "Members", icon: Users, onClick: () => closeThen(onMembers) },
    { label: "Settings", icon: Settings, onClick: () => closeThen(onSettings) },
  ];

  return (
    <SwipeSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`${realmName} channels`}
      showClose
      className="realm-hub-sheet"
      bodyClassName="px-2"
      header={
        <div className="px-4 pb-3">
          <div className="flex min-w-0 items-center gap-3 pr-10">
            <span
              className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl text-[20px] font-bold text-white ring-1 ring-white/10"
              style={{ background: `linear-gradient(135deg, ${accent}, ${accent}aa)` }}
            >
              {realmIconUrl ? (
                <img
                  src={realmIconUrl}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                initial
              )}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-display text-[19px] font-bold leading-tight">
                {realmName}
              </h2>
              <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground">
                <span className="inline-flex shrink-0 items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                  <span className="tabular-nums">{onlineCount ?? 0} Online</span>
                </span>
                <span aria-hidden className="text-muted-foreground/50">
                  ·
                </span>
                <span className="truncate tabular-nums">{memberCount ?? 0} Members</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => closeThen(onSearch)}
            className="mt-3 flex h-10 w-full items-center gap-2 rounded-lg bg-white/[0.055] px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-white/[0.09] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Search {realmName}</span>
          </button>

          <div className="mt-2 grid grid-cols-4 gap-2">
            {quickActions.map(({ label, icon: Icon, onClick }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                className="flex min-h-11 min-w-0 flex-col items-center gap-1.5 rounded-xl px-1 py-1.5 transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/[0.065] text-foreground/90">
                  <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
                </span>
                <span className="max-w-full truncate text-[10.5px] font-semibold text-muted-foreground">
                  {label}
                </span>
              </button>
            ))}
          </div>
        </div>
      }
    >
      {/* A new realm swaps in with a fade instead of the sheet re-entering. */}
      <div key={realmId ?? realmName} className="realm-hub-swap">
        {canModerate && (
          <button
            type="button"
            onClick={() => closeThen(onManageChannels)}
            className="mb-1 flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2 text-[13.5px] font-medium text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="grid h-[18px] w-[18px] place-items-center rounded-full border border-white/25">
              <Plus className="h-3 w-3" aria-hidden="true" />
            </span>
            <span className="truncate">Manage Channels</span>
            <ChevronRight className="ml-auto h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
          </button>
        )}

        {loading && rooms.length === 0 ? (
          // Skeletons, not "No channels yet": the list is on its way.
          <div className="space-y-1.5 px-2 py-2" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="flex items-center gap-2.5 py-1">
                <span className="h-[18px] w-[18px] shrink-0 rounded-md bg-white/[0.07]" />
                <span
                  className="h-3 rounded-full bg-white/[0.07]"
                  style={{ width: `${52 + ((index * 13) % 34)}%` }}
                />
              </div>
            ))}
          </div>
        ) : rooms.length === 0 ? (
          <div className="grid min-h-40 place-items-center px-6 text-center">
            <div>
              <Users className="mx-auto h-7 w-7 text-muted-foreground" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold">No channels yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {canModerate ? "Create the first room for this Realm." : "Check back soon."}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-0.5">
            {CATEGORY_ORDER.map((key) => {
              const category = CATEGORY_META[key];
              const categoryRooms = groupedRooms[key];
              if (categoryRooms.length === 0) return null;
              const isCollapsed = collapsed.has(key);

              return (
                <section key={key}>
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleCategory(key)}
                    className="flex min-h-9 w-full items-center gap-1 px-2 pb-1 pt-2 text-[11px] font-bold uppercase tracking-[0.05em] text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 transition-transform ${isCollapsed ? "-rotate-90" : ""}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{category.title}</span>
                    <span className="ml-auto pr-1 text-[10px] font-semibold tabular-nums opacity-60">
                      {categoryRooms.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="space-y-px">
                      {categoryRooms.map((room) => {
                        const RoomIcon = roomIcon(room);
                        const isActive = room.id === activeRoomId;
                        const people = voiceByRoom.get(room.id) ?? [];
                        const inThisCall = activeCallRoomId === room.id;
                        const rowTone = isActive
                          ? "bg-white/[0.09] font-semibold text-foreground"
                          : "text-muted-foreground hover:bg-white/[0.045] hover:text-foreground";

                        if (room.kind === "voice") {
                          return (
                            <div key={room.id}>
                              <div
                                className={`flex min-h-11 w-full min-w-0 items-center gap-1 rounded-[12px] pl-2 pr-1.5 transition-colors ${rowTone}`}
                              >
                                <button
                                  type="button"
                                  onClick={() => selectRoom(room.id)}
                                  aria-pressed={isActive}
                                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none"
                                >
                                  <RoomIcon
                                    className="h-[18px] w-[18px] shrink-0 opacity-80"
                                    aria-hidden="true"
                                  />
                                  <span className="min-w-0 flex-1 truncate text-[14px]">
                                    {room.name}
                                  </span>
                                  {room.mods_only && (
                                    <LockKeyhole
                                      className="h-3.5 w-3.5 shrink-0 opacity-70"
                                      aria-label="Mods only"
                                    />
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
                                  aria-label={
                                    inThisCall ? `Open ${room.name}` : `Join ${room.name}`
                                  }
                                  onClick={() => onJoinVoice(room)}
                                  className={`h-8 shrink-0 rounded-full px-2.5 text-[11px] font-semibold transition-transform active:scale-95 disabled:opacity-40 ${
                                    inThisCall
                                      ? "bg-primary/20 text-primary"
                                      : "bg-white/[0.07] text-foreground/85 hover:bg-white/[0.12]"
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
                                            ? "ring-2 ring-emerald-500 ring-offset-1 ring-offset-background"
                                            : "ring-1 ring-white/10"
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
                            </div>
                          );
                        }

                        return (
                          <button
                            key={room.id}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => selectRoom(room.id)}
                            className={`flex min-h-11 w-full min-w-0 items-center gap-2 rounded-[12px] px-2 text-left text-[14px] transition-[background-color,color,transform] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${rowTone}`}
                          >
                            <RoomIcon
                              className="h-[18px] w-[18px] shrink-0 opacity-80"
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1 truncate">{room.name}</span>
                            {room.mods_only && (
                              <LockKeyhole
                                className="h-3.5 w-3.5 shrink-0 opacity-70"
                                aria-label="Mods only"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </SwipeSheet>
  );
}
