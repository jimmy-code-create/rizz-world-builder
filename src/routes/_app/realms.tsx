import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  joinRealmPublic,
  previewRealmInvite,
  acceptRealmInvite,
  extractRealmInviteCode,
  displayRoomName,
} from "@/lib/realms";
import { OFFICIAL_REALMS, type OfficialRealm } from "@/lib/official-realms";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  ArrowUpRight,
  BadgeCheck,
  Check,
  Compass,
  Crown,
  Globe,
  Hash,
  KeyRound,
  Loader2,
  Lock,
  Megaphone,
  Mic,
  Plus,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { goRealmPage, takeRealmEnterClass } from "@/lib/realm-page-transition";

export const Route = createFileRoute("/_app/realms")({
  head: () => ({ meta: [{ title: "Realms · RIZZ" }] }),
  component: RealmsPage,
});

const KIND_ICON = { text: Hash, announcement: Megaphone, voice: Mic };

type RealmRow = {
  id: string;
  slug: string;
  name: string;
  topic: string | null;
  icon_url: string | null;
  accent_color: string | null;
  kind: "text" | "announcement" | "voice" | "drops";
  is_public: boolean;
  member_count: number;
  created_at?: string | null;
  owner?: { username: string };
};

type Membership = {
  realm_id: string;
  role: "owner" | "mod" | "member";
  realm: RealmRow | null;
};

const MY_SCOPES = [
  { key: "all", label: "All" },
  { key: "public", label: "Public" },
  { key: "private", label: "Private" },
  { key: "owned", label: "Yours" },
] as const;

type MyScope = (typeof MY_SCOPES)[number]["key"];

const DISCOVER_CATEGORIES = [
  { key: "all", label: "All", Icon: Compass },
  { key: "text", label: "Text", Icon: Hash },
  { key: "voice", label: "Voice", Icon: Mic },
  { key: "announcement", label: "News", Icon: Megaphone },
] as const;

type DiscoverCategory = (typeof DISCOVER_CATEGORIES)[number]["key"];

const ROLE_LABEL: Record<Membership["role"], string> = {
  owner: "Owner",
  mod: "Mod",
  member: "Member",
};

const KIND_LABEL: Record<RealmRow["kind"], string> = {
  text: "Text room",
  announcement: "News room",
  voice: "Voice room",
  drops: "Drops room",
};

/** Official realms keep their own cover colour; everything else uses its accent. */
function realmAccent(realm: RealmRow, official?: OfficialRealm | null) {
  if (!official) return realm.accent_color || "#c9ff3d";
  return official.key === "official" ? "#e5484d" : official.accent;
}

function roomCount(count: number) {
  return `${count.toLocaleString()} ${count === 1 ? "room" : "rooms"}`;
}

function memberLabel(count: number) {
  return `${count.toLocaleString()} ${count === 1 ? "member" : "members"}`;
}

function isFreshRealm(realm: RealmRow) {
  if (!realm.created_at) return false;
  const created = Date.parse(realm.created_at);
  return Number.isFinite(created) && Date.now() - created < 7 * 24 * 60 * 60 * 1000;
}

function RealmArt({
  realm,
  official = null,
  size = "md",
  className,
}: {
  realm: RealmRow;
  official?: OfficialRealm | null;
  size?: "md" | "lg";
  className?: string;
}) {
  const accent = realmAccent(realm, official);
  const initial = (official?.name || displayRoomName(realm.name)).charAt(0).toUpperCase();
  const image = realm.icon_url;

  return (
    <div
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-[8px] border border-divider",
        className,
      )}
      style={{ backgroundColor: `color-mix(in srgb, ${accent} 22%, var(--bg))` }}
    >
      {image ? (
        <img
          src={image}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          width={size === "lg" ? 40 : 56}
          height={size === "lg" ? 40 : 56}
          className="h-full w-full object-cover"
        />
      ) : (
        <span
          className={cn(
            "font-display font-extrabold",
            size === "lg" ? "text-[20px]" : "text-[16px]",
          )}
          style={{ color: accent }}
        >
          {initial}
        </span>
      )}
    </div>
  );
}

function MetaDot() {
  return (
    <span aria-hidden className="h-[3px] w-[3px] shrink-0 rounded-full bg-current opacity-50" />
  );
}

function RealmMeta({
  realm,
  official = null,
  role,
  joined = false,
  fresh = false,
  showMembers = true,
  className,
}: {
  realm: RealmRow;
  official?: OfficialRealm | null;
  role?: Membership["role"];
  joined?: boolean;
  fresh?: boolean;
  /** The spotlight already prints the count in its subtitle. */
  showMembers?: boolean;
  className?: string;
}) {
  const kind = KIND_LABEL[realm.kind] ?? "Room";
  const hasLead = Boolean(role || official || joined || fresh);

  return (
    <div
      className={cn(
        // One line, never a wrapped "New" above the type: the leading badge and
        // the type stay inline and the tail truncates instead.
        "flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[10.5px] font-medium leading-4 text-muted-foreground",
        className,
      )}
    >
      {role ? (
        <span className="font-semibold text-primary">{ROLE_LABEL[role]}</span>
      ) : official ? (
        <span className="inline-flex items-center gap-1 font-semibold text-primary">
          <BadgeCheck className="h-3 w-3" />
          {official.label}
        </span>
      ) : joined ? (
        <span className="inline-flex items-center gap-1 font-semibold text-primary">
          <Check className="h-3 w-3" />
          Joined
        </span>
      ) : fresh ? (
        <span className="font-semibold text-primary">New</span>
      ) : null}
      {hasLead ? <MetaDot /> : null}
      {!realm.is_public ? (
        <>
          <span className="inline-flex items-center gap-1">
            <Lock className="h-2.5 w-2.5" />
            Private
          </span>
          <MetaDot />
        </>
      ) : null}
      <span className="truncate">{kind}</span>
      {showMembers ? (
        <>
          <MetaDot />
          <span className="shrink-0 tabular-nums">
            {memberLabel(realm.member_count ?? 0)}
          </span>
        </>
      ) : null}
    </div>
  );
}

function JoinButton({
  joining,
  onJoin,
  compact = false,
}: {
  joining: boolean;
  onJoin: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onJoin}
      disabled={joining}
      className={cn(
        "pointer-events-auto relative z-20 inline-flex shrink-0 items-center justify-center gap-1 rounded-[6px] font-bold transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        compact
          ? "h-10 border border-primary/40 px-2.5 text-[11px] text-primary hover:bg-primary/10"
          : "h-11 bg-primary px-4 text-[12px] text-primary-foreground hover:bg-primary/90",
      )}
    >
      {joining ? (
        <Loader2 className="h-3 w-3 animate-spin" />
      ) : (
        <Plus className="h-3 w-3 stroke-[2.6]" />
      )}
      {joining ? "Joining" : compact ? "Join" : "Join room"}
    </button>
  );
}

function RealmSpotlight({
  realm,
  official = null,
  role,
  joined = false,
  fresh = false,
  joining = false,
  onJoin,
}: {
  realm: RealmRow;
  official?: OfficialRealm | null;
  role?: Membership["role"];
  joined?: boolean;
  fresh?: boolean;
  joining?: boolean;
  onJoin?: () => void;
}) {
  const description = official?.blurb ?? realm.topic;

  // A 48px pill, not a cover: the room list below is the point, so the lead
  // room costs one row instead of half a screen. The cover still sets the tint.
  return (
    <article className="group relative">
      <Link
        to="/r/$slug"
        params={{ slug: realm.slug }}
        search={{ channels: "1" }}
        aria-label={`Open ${official?.name ?? displayRoomName(realm.name)}`}
        className="absolute inset-0 z-10 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div className="relative flex h-12 w-full items-center gap-2.5 overflow-hidden rounded-full border border-divider bg-secondary pl-1.5 pr-2 transition-colors group-hover:border-divider">
        <RealmArt
          realm={realm}
          official={official}
          className="h-9 w-9 shrink-0 rounded-full"
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-[14px] font-bold leading-tight tracking-[-0.02em]">
            {official?.name ?? displayRoomName(realm.name)}
          </h3>
          <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-medium text-muted-foreground">
            <Users className="h-3 w-3 shrink-0" />
            {memberLabel(realm.member_count)}
            {description ? (
              <span className="hidden truncate sm:inline"> · {description}</span>
            ) : null}
          </p>
        </div>
        <RealmMeta
          realm={realm}
          official={official}
          role={role}
          joined={joined}
          fresh={fresh}
          showMembers={false}
        />
        <span className="shrink-0">
          {onJoin && !joined ? (
            <JoinButton joining={joining} onJoin={onJoin} compact />
          ) : (
            <span
              aria-hidden
              className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors group-hover:text-foreground"
            >
              <ArrowUpRight className="h-4 w-4" />
            </span>
          )}
        </span>
      </div>
    </article>
  );
}

function RealmRow({
  realm,
  official = null,
  role,
  joined = false,
  fresh = false,
  joining = false,
  onJoin,
}: {
  realm: RealmRow;
  official?: OfficialRealm | null;
  role?: Membership["role"];
  joined?: boolean;
  fresh?: boolean;
  joining?: boolean;
  onJoin?: () => void;
}) {
  return (
    <article className="group relative -mx-2 flex items-center gap-3 border-b border-divider px-2 py-3 transition-colors hover:bg-foreground/[0.025]">
      <Link
        to="/r/$slug"
        params={{ slug: realm.slug }}
        search={{ channels: "1" }}
        aria-label={`Open ${official?.name ?? displayRoomName(realm.name)}`}
        className="absolute inset-0 z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      />
      <RealmArt realm={realm} official={official} className="h-14 w-14" />
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-display text-[17px] font-bold leading-tight tracking-[-0.02em]">
          {official?.name ?? displayRoomName(realm.name)}
        </h3>
        <RealmMeta
          realm={realm}
          official={official}
          role={role}
          joined={joined}
          fresh={fresh}
          className="mt-1"
        />
      </div>
      {onJoin && !joined ? (
        <JoinButton joining={joining} onJoin={onJoin} compact />
      ) : (
        <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
      )}
    </article>
  );
}

function SectionHeading({ title, count, note }: { title: string; count?: number; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="font-display text-[15px] font-bold tracking-[-0.01em]">{title}</h2>
      {note ? (
        <span className="text-[10.5px] font-medium text-muted-foreground">{note}</span>
      ) : count !== undefined ? (
        <span className="text-[11px] font-medium tabular-nums text-muted-foreground">{count}</span>
      ) : null}
    </div>
  );
}

function RealmsEmpty({
  Icon,
  title,
  body,
  children,
}: {
  Icon: typeof Compass;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <div className="border-y border-divider py-8">
      <div className="flex items-start gap-4">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] border border-divider text-primary">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h2 className="font-display text-[20px] font-bold tracking-[-0.02em]">{title}</h2>
          <p className="mt-1.5 max-w-[36ch] text-[12.5px] leading-relaxed text-muted-foreground">
            {body}
          </p>
          {children ? <div className="mt-4 flex flex-wrap gap-2">{children}</div> : null}
        </div>
      </div>
    </div>
  );
}

function EmptyButton({
  children,
  onClick,
  variant = "quiet",
}: {
  children: ReactNode;
  onClick: () => void;
  variant?: "quiet" | "primary";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-10 items-center gap-1.5 rounded-[6px] px-3.5 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        variant === "primary"
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "border border-divider text-foreground hover:border-divider",
      )}
    >
      {children}
    </button>
  );
}

function RealmsSkeleton() {
  return (
    <div className="mt-4 animate-pulse" aria-hidden>
      <div className="flex h-12 items-center gap-2.5 rounded-full border border-divider bg-foreground/[0.04] px-2">
        <div className="h-9 w-9 rounded-full bg-foreground/[0.06]" />
        <div className="h-3 w-32 rounded-full bg-foreground/[0.06]" />
      </div>
      <div className="mt-4 border-t border-divider">
        {[0, 1, 2].map((index) => (
          <div key={index} className="flex items-center gap-3 border-b border-divider py-3">
            <div className="h-14 w-14 rounded-[8px] bg-foreground/[0.04]" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-36 rounded-[4px] bg-foreground/[0.06]" />
              <div className="h-2.5 w-24 rounded-full bg-foreground/[0.04]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function RealmsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const nav = useNavigate();

  // Create is its own screen now: /realms/new.
  const openCreate = () => goRealmPage(() => nav({ to: "/realms/new" }));

  const [joinOpen, setJoinOpen] = useState(false);
  const [code, setCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof previewRealmInvite>> | null>(
    null,
  );

  const [view, setView] = useState<"mine" | "discover">("mine");
  const [realmScope, setRealmScope] = useState<MyScope>("all");
  const [category, setCategory] = useState<DiscoverCategory>("all");
  const [search, setSearch] = useState("");
  const [quickJoining, setQuickJoining] = useState<string | null>(null);
  // The list you came back to slides in from the left, matching the screen you
  // just left. A normal load has no marker and paints at rest.
  const [enterClass] = useState(() => takeRealmEnterClass());

  const realms = useQuery({
    queryKey: ["realms"],
    // The directory changes when someone makes a room, and that path
    // invalidates this key explicitly. Re-opening the tab should not refetch
    // 200 rows and repaint every row while the reader is looking at it.
    staleTime: 2 * 60_000,
    gcTime: 30 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("realms")
        // `*` keeps the list readable on a database that has not run the cover
        // migration yet: the column is simply absent, not a broken query.
        .select("*, owner:profiles!realms_owner_id_fkey(username)")
        .order("member_count", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as RealmRow[];
    },
  });

  const myMemberships = useQuery({
    queryKey: ["my-realms", user?.id],
    enabled: !!user,
    staleTime: 2 * 60_000,
    gcTime: 30 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("realm_members")
        .select("realm_id, role, realm:realms!realm_members_realm_id_fkey(*)")
        .eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []) as unknown as Membership[];
    },
  });

  const myRealmIds = useMemo(
    () => new Set((myMemberships.data ?? []).map((membership) => membership.realm_id)),
    [myMemberships.data],
  );

  const myRows = useMemo(
    () =>
      (myMemberships.data ?? []).filter(
        (row): row is Membership & { realm: RealmRow } => !!row.realm,
      ),
    [myMemberships.data],
  );
  const scopeCounts = useMemo(
    () => ({
      all: myRows.length,
      public: myRows.filter((row) => row.realm.is_public).length,
      private: myRows.filter((row) => !row.realm.is_public).length,
      owned: myRows.filter((row) => row.role === "owner").length,
    }),
    [myRows],
  );
  const myShown = useMemo(() => {
    const rank: Record<Membership["role"], number> = { owner: 0, mod: 1, member: 2 };
    return myRows
      .filter((row) => {
        if (realmScope === "owned") return row.role === "owner";
        if (realmScope === "public") return row.realm.is_public;
        if (realmScope === "private") return !row.realm.is_public;
        return true;
      })
      .sort(
        (a, b) =>
          rank[a.role] - rank[b.role] ||
          b.realm.member_count - a.realm.member_count ||
          a.realm.name.localeCompare(b.realm.name),
      );
  }, [myRows, realmScope]);

  const term = search.trim().toLowerCase();
  const matchesSearch = useCallback(
    (realm: RealmRow) =>
      !term || `${realm.name} ${realm.topic ?? ""} ${realm.slug}`.toLowerCase().includes(term),
    [term],
  );

  // The two RIZZ-run realms are matched from the same rows everyone else is,
  // then lifted into their own strip. Matching by name too means a row created
  // by hand before the slug rule still gets featured.
  const featured = useMemo(
    () =>
      OFFICIAL_REALMS.map((official) => ({
        official,
        realm:
          (realms.data ?? []).find(
            (realm) => realm.is_public !== false && official.matches(realm),
          ) ?? null,
      })).filter((entry): entry is { official: OfficialRealm; realm: RealmRow } => !!entry.realm),
    [realms.data],
  );
  const featuredIds = useMemo(() => new Set(featured.map((entry) => entry.realm.id)), [featured]);
  // RIZZ-run rooms are the Spotlight. There is no separate "Official" filter:
  // one card must not be reachable under two labels.
  const shownFeatured = useMemo(
    () => featured.filter((entry) => matchesSearch(entry.realm) && category === "all"),
    [featured, matchesSearch, category],
  );

  // Typing in the search field or flipping a category re-renders this page; it
  // must not re-scan and re-sort the directory on every keystroke.
  const publicRealms = useMemo(
    () =>
      (realms.data ?? []).filter((realm) => {
        if (!realm.is_public) return false;
        // The spotlight carries the lead room; the other categories still list it.
        if (category === "all" && featuredIds.has(realm.id)) return false;
        if (!matchesSearch(realm)) return false;
        if (category === "text") return realm.kind === "text" || realm.kind === "drops";
        if (category !== "all" && realm.kind !== category) return false;
        return true;
      }),
    [realms.data, category, featuredIds, matchesSearch],
  );
  const availableCount = shownFeatured.length + publicRealms.length;

  // One room carries the page: your top room when you're home, or the first
  // RIZZ-run room in the directory. Everything else becomes a ruled row, so
  // the page has hierarchy instead of a stack of identical cards.
  const discoverLead = shownFeatured[0] ?? null;
  const discoverRows = useMemo<{ realm: RealmRow; official: OfficialRealm | null }[]>(() => {
    if (!discoverLead) return publicRealms.map((realm) => ({ realm, official: null }));
    return [
      ...shownFeatured.slice(1).map((entry) => ({ realm: entry.realm, official: entry.official })),
      ...publicRealms.map((realm) => ({ realm, official: null })),
    ];
  }, [shownFeatured, publicRealms, discoverLead]);
  const roomsNote = myMemberships.isLoading
    ? "Loading your rooms"
    : myMemberships.isError
      ? "Couldn't load your rooms"
      : myRows.length === 0
        ? "No rooms yet"
        : `${roomCount(myRows.length)}${scopeCounts.owned ? `, ${scopeCounts.owned} owned` : ""}`;
  const directoryNote = realms.isLoading
    ? "Loading the directory"
    : realms.isError
      ? "Couldn't load the directory"
      : `${availableCount} public ${availableCount === 1 ? "room" : "rooms"}`;

  const runPreview = async (raw: string) => {
    const cleaned = extractRealmInviteCode(raw).slice(0, 32);
    setCode(raw);
    if (!cleaned) {
      setPreview(null);
      return;
    }
    try {
      setPreview(await previewRealmInvite(cleaned));
    } catch {
      setPreview(null);
    }
  };

  const handleAcceptInvite = async () => {
    if (!user) {
      toast.error("Sign in first");
      return;
    }
    if (!code.trim()) return;
    setJoining(true);
    try {
      const cleaned = extractRealmInviteCode(code);
      if (!cleaned) throw new Error("Paste a valid invite code or link.");
      const realmId = await acceptRealmInvite(cleaned);
      qc.invalidateQueries({ queryKey: ["my-realms", user.id] });
      qc.invalidateQueries({ queryKey: ["realms"] });
      toast.success("Realm joined!");
      setJoinOpen(false);
      setCode("");
      setPreview(null);
      const { data } = await supabase.from("realms").select("slug").eq("id", realmId).maybeSingle();
      if (data?.slug) nav({ to: "/r/$slug", params: { slug: data.slug } });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Couldn't join with that code");
    } finally {
      setJoining(false);
    }
  };

  const handleQuickJoin = async (realmId: string) => {
    if (!user) {
      toast.error("Sign in to join a realm");
      return;
    }
    setQuickJoining(realmId);
    try {
      await joinRealmPublic(realmId);
      qc.invalidateQueries({ queryKey: ["my-realms", user.id] });
      qc.invalidateQueries({ queryKey: ["realms"] });
      toast.success("Joined!");
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Couldn't join this realm");
    } finally {
      setQuickJoining(null);
    }
  };

  return (
    <div
      className={cn(
        "-mx-3 -mt-3 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] sm:mx-0 sm:mt-0",
        enterClass,
      )}
    >
      <div className="mx-auto w-full max-w-[520px] px-4 pt-5 sm:max-w-2xl sm:px-0 sm:pt-1">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 pb-0.5">
            <h1 className="font-display text-[2.5rem] font-extrabold leading-[0.92] tracking-[-0.05em] sm:text-[3rem]">
              Realms
            </h1>
            <p className="mt-2 text-[12px] font-medium text-muted-foreground">
              {view === "mine" ? roomsNote : directoryNote}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Dialog
              open={joinOpen}
              onOpenChange={(next) => {
                setJoinOpen(next);
                if (!next) {
                  setCode("");
                  setPreview(null);
                }
              }}
            >
              <button
                type="button"
                onClick={() => setJoinOpen(true)}
                aria-label="Join a realm with an invite code"
                title="Join with a code"
                className="inline-flex h-11 items-center gap-1.5 rounded-[14px] border border-divider bg-surface-1 px-3.5 text-[12px] font-semibold text-foreground transition-[background-color,border-color,transform] duration-150 hover:border-divider hover:bg-surface-2 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Code
              </button>
              <DialogContent className="rounded-[28px] border-divider bg-surface p-5 shadow-2xl">
                <DialogHeader>
                  <DialogTitle className="font-display">Join a realm</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                  <Input
                    placeholder="Invite code or link"
                    value={code}
                    onChange={(e) => {
                      void runPreview(e.target.value);
                    }}
                    maxLength={200}
                    className="h-12 rounded-2xl border-divider bg-foreground/[0.045]"
                    autoFocus
                  />
                  {preview && (
                    <div className="rounded-2xl border border-divider bg-foreground/[0.04] p-4 text-sm">
                      {preview.status === "valid" && (
                        <p className="font-medium">
                          ✨ {preview.realm_name} —{" "}
                          <span className="text-muted-foreground">
                            {preview.topic || "no topic"}
                          </span>{" "}
                          · {preview.member_count} members
                        </p>
                      )}
                      {preview.status === "already_member" && (
                        <p className="text-info">
                          You're already a member of {preview.realm_name}.
                        </p>
                      )}
                      {preview.status === "expired" && (
                        <p className="text-danger">That invite has expired.</p>
                      )}
                      {preview.status === "limit_reached" && (
                        <p className="text-danger">That invite ran out of uses.</p>
                      )}
                      {preview.status === "banned" && (
                        <p className="text-danger">You are banned from that realm.</p>
                      )}
                      {preview.status === "invalid" && (
                        <p className="text-danger">That code isn't valid.</p>
                      )}
                    </div>
                  )}
                  <Button
                    onClick={handleAcceptInvite}
                    disabled={joining || !code.trim() || preview?.status === "banned"}
                    className="h-11 w-full rounded-2xl border-0 bg-primary font-bold text-primary-contrast shadow-md"
                  >
                    {joining ? <Loader2 className="h-4 w-4 animate-spin" /> : "Join realm"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>

            <button
              type="button"
              onClick={openCreate}
              aria-label="Create a new realm"
              title="New realm"
              className="inline-flex h-11 items-center gap-1.5 rounded-[14px] bg-primary px-3.5 text-[12px] font-bold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-primary/90 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.8]" />
              New
            </button>
          </div>
        </div>

        {/* Tabs are an index, not another pill: a rule with a lime selected mark. */}
        <div
          role="tablist"
          aria-label="Realms view"
          className="mt-6 flex items-center gap-1 rounded-full border border-divider bg-surface-1 p-1"
        >
          {[
            { key: "mine" as const, label: "My rooms" },
            { key: "discover" as const, label: "Discover" },
          ].map((tab) => {
            const active = view === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setView(tab.key)}
                className={cn(
                  "relative inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-bold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-surface-3 text-foreground shadow-[inset_0_1px_0_color-mix(in_srgb,var(--text)_6%,transparent)]"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
                {tab.key === "mine" && !myMemberships.isLoading ? (
                  <span className="text-[10.5px] font-medium tabular-nums text-muted-foreground">
                    {myRows.length}
                  </span>
                ) : null}

              </button>
            );
          })}
        </div>

        {view === "mine" ? (
          <section aria-label="Your rooms">
            <h2 className="sr-only">Your rooms</h2>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {MY_SCOPES.map(({ key, label }) => {
                const active = realmScope === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRealmScope(key)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-[12px] font-semibold transition-colors duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "border-primary/50 bg-primary/15 text-primary"
                        : "border-divider bg-surface-1 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                    <span className="text-[10px] font-medium tabular-nums opacity-70">
                      {scopeCounts[key]}
                    </span>
                  </button>
                );
              })}
            </div>

            {myMemberships.isLoading ? <RealmsSkeleton /> : null}

            {!myMemberships.isLoading && myMemberships.isError ? (
              <div className="mt-5">
                <RealmsEmpty
                  Icon={RefreshCw}
                  title="Couldn't load your rooms"
                  body="Check your connection and try again."
                >
                  <EmptyButton onClick={() => void myMemberships.refetch()}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    Try again
                  </EmptyButton>
                </RealmsEmpty>
              </div>
            ) : null}

            {!myMemberships.isLoading && !myMemberships.isError && myRows.length === 0 ? (
              <div className="mt-5">
                <RealmsEmpty
                  Icon={Globe}
                  title="No realms yet"
                  body="A realm is a room for your people — a place to talk, share and hang out."
                >
                  <EmptyButton variant="primary" onClick={() => setJoinOpen(true)}>
                    <KeyRound className="h-3.5 w-3.5" />
                    Join with a code
                  </EmptyButton>
                  <EmptyButton onClick={openCreate}>
                    <Plus className="h-3.5 w-3.5" />
                    Create a realm
                  </EmptyButton>
                </RealmsEmpty>
              </div>
            ) : null}

            {!myMemberships.isLoading &&
            !myMemberships.isError &&
            myRows.length > 0 &&
            myShown.length === 0 ? (
              <div className="mt-5">
                <RealmsEmpty
                  Icon={realmScope === "owned" ? Crown : realmScope === "private" ? Lock : Globe}
                  title={
                    realmScope === "owned"
                      ? "You don't own a room yet"
                      : realmScope === "private"
                        ? "No private rooms yet"
                        : realmScope === "public"
                          ? "No public rooms yet"
                          : "Find your first room"
                  }
                  body={
                    realmScope === "owned"
                      ? "Start a room for your people and it will live here."
                      : realmScope === "private"
                        ? "Invite-only rooms you join will show up here."
                        : realmScope === "public"
                          ? "Rooms you join that anyone can find will show up here."
                          : "Browse public rooms, use an invite code, or start one of your own."
                  }
                >
                  {realmScope !== "owned" ? (
                    <EmptyButton variant="primary" onClick={() => setView("discover")}>
                      <Compass className="h-3.5 w-3.5" />
                      {realmScope === "all" ? "Browse rooms" : "Find a room"}
                    </EmptyButton>
                  ) : null}
                  <EmptyButton onClick={openCreate}>
                    <Plus className="h-3.5 w-3.5" />
                    New room
                  </EmptyButton>
                </RealmsEmpty>
              </div>
            ) : null}

            {/* One row per room, yours included: the room you happen to use most
                (or the official one) is not drawn as a different kind of thing. */}
            {!myMemberships.isLoading && !myMemberships.isError && myShown.length > 0 ? (
              <div className="mt-3 border-t border-divider">
                {myShown.map((membership) => (
                  <RealmRow
                    key={membership.realm.id}
                    realm={membership.realm}
                    role={membership.role}
                  />
                ))}
              </div>
            ) : null}
          </section>
        ) : (
          <section aria-label="Discover rooms">
            <div className="relative mt-4 border-b border-divider transition-colors focus-within:border-primary">
              <Search className="pointer-events-none absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search rooms"
                aria-label="Search rooms"
                maxLength={80}
                className="h-11 rounded-none border-0 bg-transparent pl-7 pr-9 text-[13.5px] shadow-none placeholder:text-muted-foreground focus-visible:ring-0 md:text-[13.5px]"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear room search"
                  className="absolute right-0 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-[4px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {DISCOVER_CATEGORIES.map(({ key, label }) => {
                const active = category === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCategory(key)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex min-h-8 shrink-0 items-center rounded-full border px-3 text-[12px] font-semibold transition-colors duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "border-primary/50 bg-primary/15 text-primary"
                        : "border-divider bg-surface-1 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {realms.isLoading ? <RealmsSkeleton /> : null}

            {!realms.isLoading && realms.isError ? (
              <div className="mt-5">
                <RealmsEmpty
                  Icon={RefreshCw}
                  title="Couldn't load the directory"
                  body="Check your connection and try again."
                >
                  <EmptyButton onClick={() => void realms.refetch()}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    Try again
                  </EmptyButton>
                </RealmsEmpty>
              </div>
            ) : null}

            {!realms.isLoading && !realms.isError && availableCount === 0 ? (
              <div className="mt-5">
                <RealmsEmpty
                  Icon={term ? Search : Compass}
                  title={
                    term
                      ? `No rooms for “${search.trim()}”`
                      : category === "all"
                        ? "No public rooms yet"
                        : "Nothing in that category yet"
                  }
                  body={
                    term
                      ? "Try a shorter name, a topic, or a different category."
                      : category === "all"
                        ? "When someone opens a room to everyone, it shows up here."
                        : "Try another category or look through every room."
                  }
                >
                  <EmptyButton
                    variant="primary"
                    onClick={() => {
                      if (term) setSearch("");
                      else setCategory("all");
                    }}
                  >
                    {term ? <X className="h-3.5 w-3.5" /> : <Compass className="h-3.5 w-3.5" />}
                    {term ? "Clear search" : "Show all rooms"}
                  </EmptyButton>
                  {!term && category === "all" ? (
                    <EmptyButton onClick={openCreate}>
                      <Plus className="h-3.5 w-3.5" />
                      New room
                    </EmptyButton>
                  ) : null}
                </RealmsEmpty>
              </div>
            ) : null}

            {!realms.isLoading && !realms.isError && availableCount > 0 ? (
              <>
                {discoverLead ? (
                  <section className="mt-6">
                    <SectionHeading title="Spotlight" note="Rizz-run rooms" />
                    <div className="mt-3">
                      <RealmSpotlight
                        realm={discoverLead.realm}
                        official={discoverLead.official}
                        joined={myRealmIds.has(discoverLead.realm.id)}
                        fresh={
                          !myRealmIds.has(discoverLead.realm.id) && isFreshRealm(discoverLead.realm)
                        }
                        joining={quickJoining === discoverLead.realm.id}
                        onJoin={() => void handleQuickJoin(discoverLead.realm.id)}
                      />
                    </div>
                  </section>
                ) : null}

                {discoverRows.length > 0 ? (
                  <section className={discoverLead ? "mt-7" : "mt-5"}>
                    <SectionHeading title="Open rooms" />
                    <div className="mt-2 border-t border-divider">
                      {discoverRows.map(({ realm, official }) => {
                        const joined = myRealmIds.has(realm.id);
                        return (
                          <RealmRow
                            key={realm.id}
                            realm={realm}
                            official={official}
                            joined={joined}
                            fresh={!official && !joined && isFreshRealm(realm)}
                            joining={quickJoining === realm.id}
                            onJoin={() => void handleQuickJoin(realm.id)}
                          />
                        );
                      })}
                    </div>
                  </section>
                ) : null}
              </>
            ) : null}
          </section>
        )}
      </div>
    </div>
  );
}
