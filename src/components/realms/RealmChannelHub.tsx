import { useMemo, useState } from "react";
import {
  ChevronDown,
  Hash,
  LockKeyhole,
  Megaphone,
  MessageSquareText,
  MessagesSquare,
  Mic,
  MicOff,
  Plus,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { CallParticipantRow } from "@/components/voice/VoiceCallProvider";
import type { RealmRoom } from "@/lib/realms";

type CategoryKey = "text" | "announcements" | "forums" | "voice";

type VoiceRosterMember = Pick<CallParticipantRow, "user_id" | "muted" | "user">;

type RealmChannelHubProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  realmName: string;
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
};

const CATEGORY_META: Record<
  CategoryKey,
  { title: string; caption: string; icon: typeof Hash }
> = {
  text: { title: "Hangouts", caption: "Text channels", icon: MessageSquareText },
  announcements: { title: "Announcements", caption: "Updates from the team", icon: Megaphone },
  forums: { title: "Community boards", caption: "Forums and shared threads", icon: MessagesSquare },
  voice: { title: "Voice rooms", caption: "Drop in and talk live", icon: Mic },
};

function categoryForRoom(room: RealmRoom): CategoryKey {
  if (room.kind === "announcement") return "announcements";
  if (room.kind === "forum") return "forums";
  if (room.kind === "voice") return "voice";
  return "text";
}

function roomIcon(room: RealmRoom) {
  if (room.kind === "announcement") return Megaphone;
  if (room.kind === "forum") return MessagesSquare;
  if (room.kind === "voice") return Mic;
  return Hash;
}

function memberLabel(member: VoiceRosterMember) {
  return member.user?.display_name || member.user?.username || "Member";
}

export function RealmChannelHub({
  open,
  onOpenChange,
  realmName,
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
}: RealmChannelHubProps) {
  const groupedRooms = useMemo(() => {
    const groups: Record<CategoryKey, RealmRoom[]> = {
      text: [],
      announcements: [],
      forums: [],
      voice: [],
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

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden rounded-t-2xl border-border bg-background p-0 sm:mx-auto sm:max-w-2xl"
      >
        <SheetHeader className="shrink-0 border-b border-border px-5 pb-4 pt-5 text-left">
          <div className="flex items-center gap-3 pr-9">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Hash className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <SheetTitle className="truncate font-display text-lg">Channels</SheetTitle>
              <SheetDescription className="truncate">{realmName}</SheetDescription>
            </div>
            {canModerate && (
              <Button
                type="button"
                variant="outline"
                className="h-10 shrink-0 gap-1.5 border-border px-3"
                onClick={() => {
                  onOpenChange(false);
                  onManageChannels();
                }}
              >
                <Plus className="h-4 w-4" />
                <span className="hidden min-[380px]:inline">Manage</span>
              </Button>
            )}
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3">
          {rooms.length === 0 ? (
            <div className="grid min-h-44 place-items-center px-6 text-center">
              <div>
                <Users className="mx-auto h-7 w-7 text-muted-foreground" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold">No channels yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {canModerate ? "Create the first room for this Realm." : "Check back soon."}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {(Object.keys(CATEGORY_META) as CategoryKey[]).map((key) => {
                const category = CATEGORY_META[key];
                const Icon = category.icon;
                const categoryRooms = groupedRooms[key];
                if (categoryRooms.length === 0) return null;
                const isCollapsed = collapsed.has(key);

                return (
                  <section key={key} className="overflow-hidden rounded-xl border border-border/70">
                    <Button
                      type="button"
                      variant="ghost"
                      aria-expanded={!isCollapsed}
                      className="h-auto min-h-14 w-full justify-start gap-3 rounded-none px-3 py-2.5 text-left hover:bg-accent/50"
                      onClick={() => toggleCategory(key)}
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-foreground">{category.title}</span>
                        <span className="block truncate text-[11px] font-normal text-muted-foreground">
                          {category.caption}
                        </span>
                      </span>
                      <span className="mr-1 text-xs tabular-nums text-muted-foreground">
                        {categoryRooms.length}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isCollapsed ? "-rotate-90" : ""}`}
                        aria-hidden="true"
                      />
                    </Button>

                    {!isCollapsed && (
                      <div className="space-y-1 px-2 pb-2">
                        {categoryRooms.map((room) => {
                          const RoomIcon = roomIcon(room);
                          const isActive = room.id === activeRoomId;
                          const people = voiceByRoom.get(room.id) ?? [];
                          const inThisCall = activeCallRoomId === room.id;

                          if (room.kind === "voice") {
                            return (
                              <div
                                key={room.id}
                                className={`rounded-lg border px-2.5 py-2 transition-colors ${
                                  isActive
                                    ? "border-primary/40 bg-primary/5"
                                    : "border-transparent bg-transparent"
                                }`}
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    aria-pressed={isActive}
                                    className="h-auto min-h-10 min-w-0 flex-1 justify-start gap-2.5 rounded-md px-1.5 text-left"
                                    onClick={() => selectRoom(room.id)}
                                  >
                                    <RoomIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                    <span className="min-w-0 flex-1">
                                      <span className="flex items-center gap-1.5">
                                        <span className="truncate text-sm font-medium">{room.name}</span>
                                        {room.mods_only && (
                                          <LockKeyhole className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Mods only" />
                                        )}
                                      </span>
                                      <span className="block truncate text-[11px] font-normal text-muted-foreground">
                                        {room.topic?.trim() || (people.length ? `${people.length} in the room` : "Ready when you are")}
                                      </span>
                                    </span>
                                    {people.length > 0 && (
                                      <span className="flex shrink-0 -space-x-2" aria-label={`${people.length} people in voice`}>
                                        {people.slice(0, 3).map((person) => {
                                          const isSpeaking = speakingUserIds.includes(person.user_id);
                                          return (
                                            <Avatar
                                              key={person.user_id}
                                              className={`h-7 w-7 ring-2 ring-background ${isSpeaking ? "outline outline-2 outline-primary" : ""}`}
                                              title={memberLabel(person)}
                                            >
                                              <AvatarImage src={person.user?.avatar_url ?? undefined} />
                                              <AvatarFallback className="bg-muted text-[9px] font-semibold">
                                                {memberLabel(person).charAt(0).toUpperCase()}
                                              </AvatarFallback>
                                            </Avatar>
                                          );
                                        })}
                                      </span>
                                    )}
                                  </Button>
                                  {people.length > 0 && people[0]?.muted && (
                                    <MicOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Some members are muted" />
                                  )}
                                  <Button
                                    type="button"
                                    variant={inThisCall ? "secondary" : "outline"}
                                    size="sm"
                                    disabled={joiningVoice || (room.mods_only && !canModerate)}
                                    aria-label={inThisCall ? `Open ${room.name} call` : `Join ${room.name}`}
                                    className="h-9 shrink-0 px-3 text-xs"
                                    onClick={() => onJoinVoice(room)}
                                  >
                                    {inThisCall ? "Open" : "Join"}
                                  </Button>
                                </div>
                              </div>
                            );
                          }

                          return (
                            <Button
                              key={room.id}
                              type="button"
                              variant="ghost"
                              aria-pressed={isActive}
                              className={`h-auto min-h-12 w-full justify-start gap-2.5 rounded-lg px-2.5 py-2 text-left ${
                                isActive ? "bg-primary/10 text-primary hover:bg-primary/15" : "text-foreground"
                              }`}
                              onClick={() => selectRoom(room.id)}
                            >
                              <RoomIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-1.5">
                                  <span className="truncate text-sm font-medium">{room.name}</span>
                                  {room.mods_only && (
                                    <LockKeyhole className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Mods only" />
                                  )}
                                </span>
                                {room.topic?.trim() && (
                                  <span className="block truncate text-[11px] font-normal text-muted-foreground">
                                    {room.topic}
                                  </span>
                                )}
                              </span>
                              {isActive && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Current channel" />}
                            </Button>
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