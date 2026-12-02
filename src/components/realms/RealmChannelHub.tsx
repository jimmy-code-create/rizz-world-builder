import { useMemo, useState } from "react";
import {
  ChevronDown,
  Hash,
  LockKeyhole,
  Megaphone,
  MessagesSquare,
  MicOff,
  Plus,
  Search,
  Settings,
  Trophy,
  Users,
  Volume2,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { CallParticipantRow } from "@/components/voice/VoiceCallProvider";
import type { RealmRoom } from "@/lib/realms";

type CategoryKey = "text" | "announcements" | "voice" | "forums";

type VoiceRosterMember = Pick<CallParticipantRow, "user_id" | "muted" | "user">;

type RealmChannelHubProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  realmName: string;
  realmIconUrl?: string | null;
  realmAccent?: string | null;
  memberCount?: number;
  rooms: RealmRoom[];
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
};

const CATEGORY_ORDER: CategoryKey[] = ["text", "announcements", "voice", "forums"];

const CATEGORY_META: Record<CategoryKey, { title: string; icon: typeof Hash }> = {
  text: { title: "Text Channels", icon: Hash },
  announcements: { title: "Announcements", icon: Megaphone },
  voice: { title: "Voice Channels", icon: Volume2 },
  forums: { title: "Community Boards", icon: MessagesSquare },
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

const ROW_BASE =
  "flex w-full min-w-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors";

export function RealmChannelHub({
  open,
  onOpenChange,
  realmName,
  realmIconUrl,
  realmAccent,
  memberCount,
  rooms,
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

  const [collapsed, setCollapsed] = useState<Set<CategoryKey>>(() => new Set());

  const toggleCategory = (key: CategoryKey) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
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
    { label: "Search", icon: Search, onClick: () => closeThen(onSearch) },
    { label: "Levels", icon: Trophy, onClick: () => closeThen(onLevels) },
    { label: "Members", icon: Users, onClick: () => closeThen(onMembers) },
    { label: "Settings", icon: Settings, onClick: () => closeThen(onSettings) },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden rounded-t-2xl border-border bg-background p-0 sm:mx-auto sm:max-w-xl"
      >
        <SheetTitle className="sr-only">{realmName} channels</SheetTitle>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(env(safe-area-inset-bottom),1rem)] pt-[max(env(safe-area-inset-top),0.75rem)]">
          {/* Server card */}
          <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl text-[18px] font-bold text-white"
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
                <p className="truncate font-display text-base font-bold leading-tight">
                  {realmName}
                </p>
                <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  {memberCount ?? 0} Members
                </p>
              </div>
              {canModerate && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Manage channels"
                  className="h-9 w-9 shrink-0 text-muted-foreground"
                  onClick={() => closeThen(onManageChannels)}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              )}
            </div>

            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {quickActions.map(({ label, icon: Icon, onClick }) => (
                <button
                  key={label}
                  type="button"
                  onClick={onClick}
                  className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg bg-background/60 px-1 py-2 text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span className="text-[10.5px] font-semibold leading-none">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {rooms.length === 0 ? (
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
            <div className="mt-3 space-y-1">
              {CATEGORY_ORDER.map((key) => {
                const category = CATEGORY_META[key];
                const Icon = category.icon;
                const categoryRooms = groupedRooms[key];
                if (categoryRooms.length === 0) return null;
                const isCollapsed = collapsed.has(key);

                return (
                  <section key={key} className="pt-2 first:pt-0">
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleCategory(key)}
                      className="flex w-full items-center gap-1.5 px-1 py-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 transition-transform ${isCollapsed ? "-rotate-90" : ""}`}
                        aria-hidden="true"
                      />
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{category.title}</span>
                      <span className="ml-auto text-[10px] font-semibold tabular-nums">
                        {categoryRooms.length}
                      </span>
                    </button>

                    {!isCollapsed && (
                      <div className="space-y-0.5">
                        {categoryRooms.map((room) => {
                          const RoomIcon = roomIcon(room);
                          const isActive = room.id === activeRoomId;
                          const people = voiceByRoom.get(room.id) ?? [];
                          const inThisCall = activeCallRoomId === room.id;

                          if (room.kind === "voice") {
                            return (
                              <div key={room.id}>
                                <div
                                  className={`${ROW_BASE} ${
                                    isActive
                                      ? "bg-accent font-semibold text-accent-foreground"
                                      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => selectRoom(room.id)}
                                    aria-pressed={isActive}
                                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                                  >
                                    <RoomIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                                      {room.name}
                                    </span>
                                    {room.mods_only && (
                                      <LockKeyhole
                                        className="h-3.5 w-3.5 shrink-0"
                                        aria-label="Mods only"
                                      />
                                    )}
                                  </button>
                                  {people[0]?.muted && (
                                    <MicOff
                                      className="h-3.5 w-3.5 shrink-0"
                                      aria-label="Some members are muted"
                                    />
                                  )}
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={inThisCall ? "secondary" : "outline"}
                                    disabled={joiningVoice || (room.mods_only && !canModerate)}
                                    aria-label={
                                      inThisCall ? `Open ${room.name}` : `Join ${room.name}`
                                    }
                                    className="h-7 shrink-0 px-2.5 text-[11px]"
                                    onClick={() => onJoinVoice(room)}
                                  >
                                    {inThisCall ? "Open" : "Join Voice"}
                                  </Button>
                                </div>
                                {people.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2 pt-0.5 pl-9">
                                    {people.slice(0, 8).map((person) => {
                                      const speaking = speakingUserIds.includes(person.user_id);
                                      return (
                                        <span
                                          key={person.user_id}
                                          className={`relative rounded-full transition-[box-shadow] ${
                                            speaking
                                              ? "ring-2 ring-emerald-500 ring-offset-1 ring-offset-background"
                                              : "ring-1 ring-border"
                                          }`}
                                          title={memberLabel(person)}
                                        >
                                          <Avatar className="h-6 w-6">
                                            <AvatarImage
                                              src={person.user?.avatar_url ?? undefined}
                                            />
                                            <AvatarFallback className="bg-muted text-[9px] font-semibold">
                                              {memberLabel(person).charAt(0).toUpperCase()}
                                            </AvatarFallback>
                                          </Avatar>
                                        </span>
                                      );
                                    })}
                                    <span className="ml-1 text-[10.5px] text-muted-foreground">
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
                              className={`${ROW_BASE} ${
                                isActive
                                  ? "bg-accent font-semibold text-accent-foreground"
                                  : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                              }`}
                            >
                              <RoomIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                                {room.name}
                              </span>
                              {room.mods_only && (
                                <LockKeyhole
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-label="Mods only"
                                />
                              )}
                              {isActive && (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-current"
                                  aria-label="Current channel"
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
      </SheetContent>
    </Sheet>
  );
}
