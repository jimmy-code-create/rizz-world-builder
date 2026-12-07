import {
  Bot,
  ChevronRight,
  Pencil,
  Search,
  Settings,
  SlidersHorizontal,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";

/**
 * The server menu — the block behind the "…" in a realm's channel header.
 *
 * It is deliberately *not* the channel list: who you are in this server (icon,
 * name, how many people are here), a search door, the four things people come
 * to a server menu for, and the manage-channels door for moderators. Channels
 * live in their own full-height surface (`RealmChannelHub`), which is what
 * opens when someone enters a realm.
 *
 * This used to be a SwipeSheet on long-press. It is now the body of
 * `/r/$slug/menu`, rendered inside RealmPageShell, so the phone back button
 * leaves the menu instead of the app. The quick actions still open their own
 * sheets (levels, members) — only this menu moved.
 */
export function RealmMenuContent({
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
  onEdit,
  onBots,
}: {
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
  /** The Edit realm screen; shown to owners and moderators only. */
  onEdit?: () => void;
  /** The Bots screen; shown to owners and moderators only. */
  onBots?: () => void;
}) {
  const accent = realmAccent || "var(--accent)";
  const initial = (realmName || "?").charAt(0).toUpperCase();

  const quickActions = [
    { label: "Invite", icon: UserPlus, onClick: onInvite },
    { label: "Levels", icon: Trophy, onClick: onLevels },
    { label: "Members", icon: Users, onClick: onMembers },
    { label: "Settings", icon: Settings, onClick: onSettings },
  ];

  return (
    <div>
      <div className="flex min-w-0 items-center gap-3">
        <span
          className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl text-[20px] font-bold text-foreground ring-1 ring-border"
          style={{ background: accent }}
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
              <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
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
        onClick={onSearch}
        className="mt-4 flex h-11 w-full items-center gap-2 rounded-lg bg-foreground/[0.055] px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.09] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">Search {realmName}</span>
      </button>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {quickActions.map(({ label, icon: Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className="flex min-h-11 min-w-0 flex-col items-center gap-1.5 rounded-xl px-1 py-1.5 transition-[background-color,transform] hover:bg-foreground/[0.04] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-foreground/[0.065] text-foreground/90">
              <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
            </span>
            <span className="max-w-full truncate text-[10.5px] font-semibold text-muted-foreground">
              {label}
            </span>
          </button>
        ))}
      </div>

      {/* Everyone gets the channel list; only moderators get the editor. */}
      <div className="mt-5 divide-y divide-divider border-y border-divider">
        <button
          type="button"
          onClick={onManageChannels}
          className="flex min-h-12 w-full items-center gap-2.5 px-2 text-[13.5px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="grid h-5 w-5 place-items-center text-muted-foreground">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="truncate">{canModerate ? "Manage Channels" : "Channels"}</span>
          <ChevronRight className="ml-auto h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
        </button>
        {onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className="flex min-h-12 w-full items-center gap-2.5 px-2 text-[13.5px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="grid h-5 w-5 place-items-center text-muted-foreground">
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="truncate">Edit realm</span>
            <ChevronRight className="ml-auto h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
          </button>
        ) : null}
        {onBots ? (
          <button
            type="button"
            onClick={onBots}
            className="flex min-h-12 w-full items-center gap-2.5 px-2 text-[13.5px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="grid h-5 w-5 place-items-center text-muted-foreground">
              <Bot className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="truncate">Bots</span>
            <ChevronRight className="ml-auto h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
