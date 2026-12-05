import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  FileText,
  Hash,
  Image as ImageIcon,
  Link2,
  Loader2,
  MessagesSquare,
  Pin,
  Search,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { PublicPresence } from "@/lib/presence";
import { searchReady, searchRealmMessages } from "@/lib/realm-search";
import { EmojiText } from "@/components/emoji/EmojiText";

export type SearchPageMember = {
  userId: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  role: "owner" | "mod" | "member";
  status: PublicPresence;
};

export type SearchPageMessage = {
  id: string;
  body: string;
  author: string;
  createdAt: string;
  attachmentUrl: string | null;
};

export type SearchPagePin = {
  id: string;
  body: string;
  author: string | null;
};

type TabKey = "messages" | "members" | "media" | "pins" | "threads" | "links" | "files";

const TABS: { key: TabKey; label: string }[] = [
  { key: "messages", label: "Messages" },
  { key: "members", label: "Members" },
  { key: "media", label: "Media" },
  { key: "pins", label: "Pins" },
  { key: "threads", label: "Threads" },
  { key: "links", label: "Links" },
  { key: "files", label: "Files" },
];

const ROLE_TITLES: Record<SearchPageMember["role"], string> = {
  owner: "Owner",
  mod: "Moderator",
  member: "Members",
};

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif)(\?|$)/i;
const URL_RE = /https?:\/\/[^\s<>"')]+/gi;

function isImage(url: string | null | undefined) {
  if (!url) return false;
  return IMAGE_EXT.test(url) || url.includes("/storage/v1/object/public/");
}

function shortTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

/**
 * The realm search page: a query bar pinned over tabs, the way a phone app
 * searches inside a server.
 *
 * Messages run through `search_realm_messages` (the server hides private
 * channels); everything else is a view over what is already on screen — the
 * member list, this channel's media, links and files, and the channel's pins —
 * so a tab never shows a spinner for data the page already has.
 */
export function RealmSearchPage({
  open,
  onOpenChange,
  realmName,
  channelName,
  realmId,
  roomId,
  members,
  messages,
  pins,
  onJumpMessage,
  onOpenMember,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  realmName: string;
  channelName: string;
  realmId: string;
  roomId: string | null;
  members: SearchPageMember[];
  messages: SearchPageMessage[];
  pins: SearchPagePin[];
  onJumpMessage: (messageId: string) => void;
  onOpenMember: (userId: string) => void;
}) {
  const [term, setTerm] = useState("");
  const [tab, setTab] = useState<TabKey>("messages");
  // The chat panel is a transformed layer, which traps `position: fixed` and
  // its stacking context: the composer could paint over the search page and
  // the page started below the composer. Portal it to the body so it is a
  // real full-screen screen, above the channel.
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  useEffect(() => {
    if (!open) return;
    setTerm("");
    setTab("messages");
  }, [open]);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const query = term.trim();
  const needle = query.toLowerCase();

  const results = useQuery({
    queryKey: ["realm-search", realmId, roomId ?? "", query],
    // The Members tab is local-only, so it should not hit the message search.
    enabled: open && tab === "messages" && searchReady(query),
    staleTime: 15_000,
    queryFn: () => searchRealmMessages({ realmId, query, roomId, limit: 30 }),
  });

  const filteredMembers = useMemo(
    () =>
      needle
        ? members.filter(
            (member) =>
              member.name.toLowerCase().includes(needle) ||
              (member.username ?? "").toLowerCase().includes(needle),
          )
        : members,
    [members, needle],
  );

  const groupedMembers = useMemo(() => {
    const groups: Record<SearchPageMember["role"], SearchPageMember[]> = {
      owner: [],
      mod: [],
      member: [],
    };
    for (const member of filteredMembers) groups[member.role].push(member);
    const rank: Record<PublicPresence, number> = {
      online: 0,
      idle: 1,
      dnd: 2,
      invisible: 3,
      offline: 4,
    };
    for (const role of ["owner", "mod", "member"] as const) {
      groups[role].sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name));
    }
    return groups;
  }, [filteredMembers]);

  const media = useMemo(
    () =>
      messages.filter(
        (message) =>
          isImage(message.attachmentUrl) &&
          (!needle ||
            message.body.toLowerCase().includes(needle) ||
            message.author.toLowerCase().includes(needle)),
      ),
    [messages, needle],
  );

  const files = useMemo(
    () =>
      messages.filter(
        (message) =>
          message.attachmentUrl &&
          !isImage(message.attachmentUrl) &&
          (!needle ||
            message.body.toLowerCase().includes(needle) ||
            message.author.toLowerCase().includes(needle)),
      ),
    [messages, needle],
  );

  const links = useMemo(() => {
    const out: { message: SearchPageMessage; url: string }[] = [];
    for (const message of messages) {
      const found = message.body.match(URL_RE);
      if (!found) continue;
      for (const url of found) {
        if (
          needle &&
          !url.toLowerCase().includes(needle) &&
          !message.author.toLowerCase().includes(needle)
        ) {
          continue;
        }
        out.push({ message, url });
      }
    }
    return out.slice(0, 60);
  }, [messages, needle]);

  const filteredPins = useMemo(
    () =>
      pins.filter(
        (pin) =>
          !needle ||
          pin.body.toLowerCase().includes(needle) ||
          (pin.author ?? "").toLowerCase().includes(needle),
      ),
    [pins, needle],
  );

  const page = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Search ${realmName}`}
      aria-hidden={!open}
      className={cn(
        "realm-search-page realm-fullpage fixed inset-0 z-[90] flex h-[100dvh] w-full flex-col bg-background",
        open ? "pointer-events-auto translate-y-0" : "pointer-events-none translate-y-full",
      )}
    >
      <div
        className="shrink-0 border-b border-divider px-2 pb-2"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.5rem)" }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close search"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground/85 transition-colors hover:bg-foreground/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-divider bg-foreground/[0.045] px-2.5">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="flex shrink-0 items-center gap-1 rounded-md bg-foreground/[0.07] px-1.5 py-0.5 text-[11px] font-semibold text-foreground/80">
              <Hash className="h-3 w-3" aria-hidden="true" />
              {channelName}
            </span>
            <input
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Search"
              aria-label={`Search in ${channelName}`}
              className="h-full min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted-foreground/70"
            />
            {term && (
              <button
                type="button"
                onClick={() => setTerm("")}
                aria-label="Clear search"
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-foreground/10 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-1 flex gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
          {TABS.map((entry) => {
            const active = tab === entry.key;
            return (
              <button
                key={entry.key}
                type="button"
                onClick={() => setTab(entry.key)}
                aria-pressed={active}
                className={cn(
                  "relative shrink-0 rounded-full px-3 py-2 text-[12.5px] font-semibold transition-colors",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground/85",
                )}
              >
                {entry.label}
                <span
                  className={cn(
                    "absolute inset-x-2 -bottom-0.5 h-[2px] rounded-full transition-opacity",
                    active ? "bg-primary opacity-100" : "opacity-0",
                  )}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-3 [touch-action:pan-y]">
        {tab === "messages" && (
          <div className="space-y-2">
            {!query && (
              <p className="px-1 py-6 text-center text-[12.5px] text-muted-foreground">
                Type to search this channel&apos;s messages.
              </p>
            )}
            {query.length === 1 && (
              <p className="px-1 py-6 text-center text-[12.5px] text-muted-foreground">
                Type at least two characters.
              </p>
            )}
            {searchReady(query) && results.isLoading && (
              <p className="flex items-center justify-center gap-2 py-6 text-[13px] text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Searching…
              </p>
            )}
            {searchReady(query) && !results.isLoading && (results.data ?? []).length === 0 && (
              <p className="px-1 py-6 text-center text-[12.5px] text-muted-foreground">
                Nothing matched that.
              </p>
            )}
            {(results.data ?? []).map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onJumpMessage(row.id);
                }}
                className="block w-full rounded-2xl border border-divider bg-foreground/[0.03] p-3 text-left transition-colors hover:bg-foreground/[0.06]"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-[12px] font-semibold">
                    {row.bot_name || row.author_name || "Member"}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground">
                    <Hash className="h-3 w-3" aria-hidden="true" />
                    {row.room_name ?? channelName}
                  </span>
                </span>
                <span className="mt-1 line-clamp-3 block whitespace-pre-wrap break-words text-[13.5px]">
                  <EmojiText text={row.body} />
                </span>
                <span className="mt-1 block text-[10px] text-muted-foreground">
                  {shortTime(row.created_at)}
                  {row.reply_count > 0 ? ` · ${row.reply_count} replies` : ""}
                </span>
              </button>
            ))}
          </div>
        )}

        {tab === "members" && (
          <div className="space-y-4">
            {(["owner", "mod", "member"] as const).map((role) => {
              const rows = groupedMembers[role];
              if (rows.length === 0) return null;
              return (
                <section key={role}>
                  <h3 className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
                    {ROLE_TITLES[role]} — {rows.length}
                  </h3>
                  <div className="overflow-hidden rounded-2xl border border-divider">
                    {rows.map((member) => (
                      <button
                        key={member.userId}
                        type="button"
                        onClick={() => onOpenMember(member.userId)}
                        className="flex min-h-14 w-full items-center gap-3 border-b border-divider bg-foreground/[0.025] px-3 py-2 text-left transition-colors last:border-b-0 hover:bg-foreground/[0.05]"
                      >
                        <span className="relative shrink-0">
                          <span className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-foreground/[0.08] text-[12px] font-bold">
                            {member.avatarUrl ? (
                              <img
                                src={member.avatarUrl}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              member.name.charAt(0).toUpperCase()
                            )}
                          </span>
                          <span
                            className={cn(
                              "absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-divider",
                              member.status === "online" && "bg-success",
                              member.status === "idle" && "bg-warning",
                              member.status === "dnd" && "bg-danger",
                              (member.status === "offline" || member.status === "invisible") &&
                                "bg-surface-2",
                            )}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-semibold">
                            {member.name}
                          </span>
                          {member.username && (
                            <span className="block truncate text-[11px] text-muted-foreground">
                              @{member.username}
                            </span>
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              );
            })}
            {filteredMembers.length === 0 && (
              <p className="px-1 py-6 text-center text-[12.5px] text-muted-foreground">
                No members match that.
              </p>
            )}
          </div>
        )}

        {tab === "media" && (
          <>
            {media.length === 0 ? (
              <EmptyTab icon={ImageIcon} text="No photos or videos in this channel yet." />
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {media.slice(0, 90).map((message) => (
                  <button
                    key={message.id}
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onJumpMessage(message.id);
                    }}
                    className="relative aspect-square overflow-hidden rounded-xl bg-foreground/[0.05]"
                    aria-label={`Photo from ${message.author}`}
                  >
                    <img
                      src={message.attachmentUrl ?? ""}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {tab === "pins" && (
          <>
            {filteredPins.length === 0 ? (
              <EmptyTab icon={Pin} text="Nothing is pinned in this channel yet." />
            ) : (
              <div className="space-y-2">
                {filteredPins.map((pin) => (
                  <button
                    key={pin.id}
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onJumpMessage(pin.id);
                    }}
                    className="block w-full rounded-2xl border border-divider bg-foreground/[0.03] p-3 text-left transition-colors hover:bg-foreground/[0.06]"
                  >
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      {pin.author ?? "Member"}
                    </span>
                    <span className="mt-1 line-clamp-3 block whitespace-pre-wrap break-words text-[13.5px]">
                      <EmojiText text={pin.body} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {tab === "threads" && (
          <EmptyTab
            icon={MessagesSquare}
            text="Threads open from a message's long-press menu; none are open in this channel."
          />
        )}

        {tab === "links" && (
          <>
            {links.length === 0 ? (
              <EmptyTab icon={Link2} text="No links in this channel yet." />
            ) : (
              <div className="space-y-2">
                {links.map(({ message, url }) => (
                  <button
                    key={`${message.id}-${url}`}
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onJumpMessage(message.id);
                    }}
                    className="block w-full rounded-2xl border border-divider bg-foreground/[0.03] p-3 text-left transition-colors hover:bg-foreground/[0.06]"
                  >
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                      <Link2 className="h-3 w-3" aria-hidden="true" />
                      <span className="truncate">{message.author}</span>
                      <span className="shrink-0">· {shortTime(message.createdAt)}</span>
                    </span>
                    <span className="mt-1 block truncate text-[13.5px] text-primary">{url}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {tab === "files" && (
          <>
            {files.length === 0 ? (
              <EmptyTab icon={FileText} text="No files in this channel yet." />
            ) : (
              <div className="space-y-2">
                {files.map((message) => (
                  <button
                    key={message.id}
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onJumpMessage(message.id);
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl border border-divider bg-foreground/[0.03] p-3 text-left transition-colors hover:bg-foreground/[0.06]"
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-foreground/[0.06]">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">
                        {(message.attachmentUrl ?? "").split("/").pop()?.split("?")[0] ?? "File"}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {message.author} · {shortTime(message.createdAt)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  return portalTarget ? createPortal(page, portalTarget) : page;
}

function EmptyTab({ icon: Icon, text }: { icon: typeof Users; text: string }) {
  return (
    <div className="grid min-h-48 place-items-center px-6 text-center">
      <div>
        <Icon className="mx-auto h-7 w-7 text-muted-foreground" aria-hidden="true" />
        <p className="mt-3 text-[13px] text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}
