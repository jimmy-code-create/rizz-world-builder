import {
  ChevronRight,
  Search,
  Settings,
  SlidersHorizontal,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { SwipeSheet } from "@/components/ui/swipe-sheet";

/**
 * The server menu — the block behind the "…" in a realm's channel header.
 *
 * It is deliberately *not* the channel list: who you are in this server (icon,
 * name, how many people are here), a search door, the four things people come
 * to a server menu for, and the manage-channels door for moderators. Channels
 * live in their own full-height sheet (`RealmChannelHub`), which is what opens
 * when someone enters a realm.
 *
 * Every action closes the card first and then runs, so the sheet is gone before
 * the next surface starts moving — one transition at a time.
 */
export function RealmServerMenu({
  open,
  onOpenChange,
  realmName,
  realmIconUrl,
  realmAccent,
  memberCount = 0,
  onlineCount = 0,
  canModerate,
  onSearch,
  onInvite,
  onLevels,
  onMembers,
  onSettings,
  onManageChannels,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  realmName: string;
  realmIconUrl?: string | null;
  realmAccent?: string | null;
  memberCount?: number;
  onlineCount?: number;
  canModerate: boolean;
  onSearch: () => void;
  onInvite: () => void;
  onLevels: () => void;
  onMembers: () => void;
  onSettings: () => void;
  onManageChannels: () => void;
}) {
  const accent = realmAccent || "#5865F2";
  const initial = (realmName || "?").charAt(0).toUpperCase();

  const closeThen = (action: () => void) => {
    onOpenChange(false);
    action();
  };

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
      title={`${realmName} menu`}
      showClose
      className="realm-menu-sheet max-h-[86dvh]"
      bodyClassName="px-2"
      header={
        <div className="px-4 pb-2.5">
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
                  <span className="tabular-nums">{onlineCount} Online</span>
                </span>
                <span aria-hidden className="text-muted-foreground/50">
                  ·
                </span>
                <span className="truncate tabular-nums">{memberCount} Members</span>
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
                className="flex min-h-11 min-w-0 flex-col items-center gap-1.5 rounded-xl px-1 py-1.5 transition-[background-color,transform] hover:bg-white/[0.04] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
      {canModerate ? (
        <button
          type="button"
          onClick={() => closeThen(onManageChannels)}
          className="mt-1 flex min-h-11 w-full items-center gap-2.5 rounded-[12px] px-2 text-[13.5px] font-medium text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="grid h-5 w-5 place-items-center text-muted-foreground">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="truncate">Manage Channels</span>
          <ChevronRight className="ml-auto h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
        </button>
      ) : (
        <div className="h-2" aria-hidden="true" />
      )}
    </SwipeSheet>
  );
}
