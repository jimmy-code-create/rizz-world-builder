import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, Bot as BotIcon, ChevronDown, Crown, Flag,
  ChevronRight, Copy, Gauge, Hash, Heart, ListOrdered, Lock, LogOut, Megaphone, MessageSquareWarning, MessagesSquare, Plus,
  ScrollText, Search, Shield, ShieldCheck, SmilePlus, Sparkles, Trash2, UserCog, UserMinus, UserX,
  Volume2, X,
} from "lucide-react";
import { toast } from "@/lib/toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { RealmBotsSheet } from "@/components/bots/RealmBotsSheet";
import { ChannelPermissionsPanel } from "@/components/realms/ChannelPermissionsSheet";
import {
  banRealmMember, createRealmInvite, createRealmRoom, deleteRealm, deleteRealmRoom,
  fetchRealmBySlug, fetchRealmRooms, kickRealmMember, leaveRealmSecure, listRealmMembers,
  setRealmMemberRole, unbanRealmMember, type RealmRoom, type RealmRoomKind,
} from "@/lib/realms";
import type { ReactionsMode } from "@/lib/realm-permissions";
import {
  PERMISSION_LABELS, clearRealmWarns, fetchRealmAudit, fetchRealmBans, fetchRealmInvites,
  fetchRealmMemberStatus, fetchRealmReports, inviteState, realmAuditKey, realmBansKey, realmCan,
  realmInvitesKey, realmMemberStatusKey, realmReportsKey, realmSettingsKey, moderateDeleteMessage,
  reorderRealmRooms, resolveRealmReport, revokeRealmInviteById, setRealmAutomod,
  setRealmRoleSettings, timeoutRealmMember, transferRealmOwnership, updateRealmOverview,
  updateRealmRoomSettings, useRealmSettings, warnRealmMember, type RealmMemberStatus,
  type RealmPermission,
} from "@/lib/realm-settings";
import { useAuth } from "@/lib/auth";
import { usePurify } from "@/lib/purify";
import { openPurifyPaywall } from "@/lib/purify-paywall";
import { supabase } from "@/integrations/supabase/client";
import { setRealmWelcome, setRealmXpEnabled } from "@/lib/realm-xp";
import {
  deleteRealmEmoji, fetchRealmEmoji, realmEmojiKey, saveRealmEmoji, uploadRealmEmoji,
  type RealmEmoji,
} from "@/lib/realm-emoji";
import {
  deleteReactionRole, fetchReactionRoles, reactionRolesKey, type ReactionRole,
} from "@/lib/reaction-roles";

/**
 * /r/$slug/settings — the full realm settings page.
 *
 * Phones get a scrolling list of sections, wide screens a sticky sidebar. Every
 * control calls a SECURITY DEFINER RPC that re-checks the caller, and the page
 * simply greys out what the server would refuse.
 */
export const Route = createFileRoute("/_app/r/$slug_/settings")({
  // `?section=channels` (and friends) deep-links into one panel, so "Manage
  // channels" from the realm lands on the channel manager, not the overview.
  validateSearch: (search: Record<string, unknown>): { section?: string } => ({
    section: typeof search.section === "string" && search.section ? search.section : undefined,
  }),
  head: ({ params }) => ({ meta: [{ title: `Settings · ${params.slug} · RIZZ` }] }),
  component: RealmSettingsPage,
});

const SECTIONS = [
  { key: "overview", label: "Overview", icon: Sparkles },
  { key: "welcome", label: "Welcome & levels", icon: Heart },
  { key: "emoji", label: "Custom emoji", icon: SmilePlus },
  { key: "reactions", label: "Reaction roles", icon: UserCog },
  { key: "roles", label: "Roles & permissions", icon: ShieldCheck },
  { key: "members", label: "Members", icon: Shield },
  { key: "channels", label: "Channels", icon: Hash },
  { key: "permissions", label: "Channel permissions", icon: Lock },
  { key: "automod", label: "Moderation", icon: Gauge },
  { key: "reports", label: "Reports", icon: Flag },
  { key: "bans", label: "Bans", icon: UserX },
  { key: "invites", label: "Invites", icon: ListOrdered },
  { key: "bots", label: "Bots & integrations", icon: BotIcon },
  { key: "audit", label: "Audit log", icon: ScrollText },
  { key: "danger", label: "Danger zone", icon: AlertTriangle },
  { key: "leave", label: "Leave realm", icon: LogOut },
] as const;

/** The sections an ordinary member is allowed to see. Owner and mod get the lot. */
const MEMBER_SECTIONS: ReadonlyArray<SectionKey> = ["overview", "leave"];

type SectionKey = (typeof SECTIONS)[number]["key"];

const SETTINGS_CATEGORIES = [
  { label: "Realm identity", keys: ["overview", "welcome", "emoji"] },
  { label: "Channels & spaces", keys: ["channels", "permissions"] },
  { label: "Community & safety", keys: ["members", "roles", "reactions", "automod", "reports", "bans", "invites"] },
  { label: "Apps & activity", keys: ["bots", "audit"] },
  { label: "Realm actions", keys: ["leave", "danger"] },
];

function RealmSettingsPage() {
  const { slug } = Route.useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const search = Route.useSearch();
  const [section, setSection] = useState<SectionKey | "home">(() => {
    const requested = search.section;
    return SECTIONS.some((entry) => entry.key === requested)
      ? (requested as SectionKey)
      : "home";
  });

  const realm = useQuery({ queryKey: ["realm", slug], queryFn: () => fetchRealmBySlug(slug) });
  const realmId = realm.data?.id ?? null;
  const settings = useRealmSettings(realmId);
  const can = (permission: RealmPermission) => realmCan(settings.data, permission);
  // A plain member has nothing to configure here, so channels, roles, mod tools
  // and bots are not even listed — the page shows the realm's info and the way
  // out. Hooks stay above the early returns below.
  const myRole = settings.data?.my_role ?? null;
  const isStaff = myRole === "owner" || myRole === "mod";
  const visibleSections = useMemo(
    () => (isStaff ? SECTIONS : SECTIONS.filter((entry) => MEMBER_SECTIONS.includes(entry.key))),
    [isStaff],
  );
  useEffect(() => {
    if (!settings.data) return;
    if (section !== "home" && !visibleSections.some((entry) => entry.key === section)) setSection("home");
  }, [settings.data, visibleSections, section]);

  useEffect(() => {
    const requested = search.section;
    setSection(SECTIONS.some((entry) => entry.key === requested) ? requested as SectionKey : "home");
  }, [search.section]);

  if (realm.isLoading) return <div className="mx-auto mt-6 h-64 w-full max-w-5xl animate-pulse rounded-3xl glass" />;
  if (!realm.data) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center">
        <h1 className="font-display text-2xl font-bold">Realm not found</h1>
        <Button asChild className="mt-4 h-11 border-0 bg-primary text-primary-foreground">
          <Link to="/realms">Browse realms</Link>
        </Button>
      </div>
    );
  }

  const payload = settings.data;
  const openSection = (next: SectionKey | "home") => {
    setSection(next);
    void nav({ to: "/r/$slug/settings", params: { slug }, search: next === "home" ? {} : { section: next } });
  };
  const copyInvite = async () => {
    try {
      const code = await createRealmInvite({ realmId: realm.data.id, expiresInDays: 7 });
      await navigator.clipboard.writeText(`${window.location.origin}/join-realm/${code}`);
      toast.success("7-day invite link copied");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't copy the invite");
    }
  };

  return (
    <div className="realm-settings-page h-full min-h-0 w-full overflow-y-auto bg-background">
      <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-4 sm:px-6">
      <header className="realm-settings-header sticky top-0 z-20 mb-5 flex items-center gap-3 border-b border-divider bg-background py-3">
        {section === "home" ? (
          <Button asChild variant="ghost" size="icon" className="h-11 w-11 shrink-0">
            <Link to="/r/$slug" params={{ slug }} aria-label="Back to the realm"><ArrowLeft className="h-5 w-5" /></Link>
          </Button>
        ) : (
          <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" onClick={() => openSection("home")} aria-label="Back to Realm settings"><ArrowLeft className="h-5 w-5" /></Button>
        )}
        <Avatar className="h-11 w-11 rounded-lg border border-divider">
          <AvatarImage src={realm.data.icon_url ?? undefined} alt="" />
          <AvatarFallback className="rounded-lg bg-secondary">{realm.data.name.charAt(0)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-xl font-bold">{section === "home" ? realm.data.name : SECTIONS.find((entry) => entry.key === section)?.label}</h1>
          <p className="truncate text-xs text-muted-foreground">{section === "home" ? "Realm settings" : realm.data.name}</p>
        </div>
        <span className="text-xs capitalize text-primary">{myRole ?? "Member"}</span>
      </header>

      {settings.isError && (
        <div role="alert" className="mb-4 rounded-2xl border border-warning bg-warning p-4 text-sm text-warning">
          <p className="font-semibold">Couldn&apos;t load these settings</p>
          <p className="mt-1 text-warning">
            {(settings.error instanceof Error && settings.error.message) || "Try again in a moment."}
          </p>
        </div>
      )}

      <div className={section === "home" ? "" : "lg:grid lg:grid-cols-[15rem_1fr] lg:gap-8"}>
        <nav aria-label="Settings sections" className={section === "home" ? "" : "hidden lg:block"}>
          {section === "home" && payload && (
            <div className="mb-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Button variant="outline" className="realm-settings-tile" onClick={() => void copyInvite()}><Copy className="h-6 w-6 text-primary" /><span>Copy invite</span></Button>
              {isStaff ? <>
                <Button variant="outline" className="realm-settings-tile" onClick={() => openSection("channels")}><Hash className="h-6 w-6 text-primary" /><span>Channels</span></Button>
                <Button variant="outline" className="realm-settings-tile" onClick={() => openSection("members")}><Shield className="h-6 w-6 text-primary" /><span>Members</span></Button>
                <Button variant="outline" className="realm-settings-tile" onClick={() => openSection("bots")}><BotIcon className="h-6 w-6 text-primary" /><span>Bots</span></Button>
              </> : <Button variant="outline" className="realm-settings-tile" onClick={() => openSection("overview")}><Sparkles className="h-6 w-6 text-primary" /><span>Realm info</span></Button>}
            </div>
          )}
          <div className={section === "home" ? "grid gap-6 md:grid-cols-2" : "sticky top-24 space-y-5"}>
            {SETTINGS_CATEGORIES.map((category) => {
              const entries = visibleSections.filter((entry) => category.keys.includes(entry.key));
              if (!entries.length) return null;
              return <section key={category.label} className="min-w-0">
                <h2 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">{category.label}</h2>
                <div className="divide-y divide-divider border-y border-divider">
                  {entries.map((entry) => {
                    const Icon = entry.icon;
                    const destructive = entry.key === "danger" || entry.key === "leave";
                    const badge = entry.key === "reports" ? payload?.counts.open_reports : entry.key === "bans" ? payload?.counts.bans : null;
                    return <Button key={entry.key} variant="ghost" aria-current={section === entry.key ? "page" : undefined} onClick={() => openSection(entry.key)} className={`h-auto min-h-12 w-full justify-start gap-3 rounded-none px-2 py-3 text-left ${destructive ? "text-destructive" : section === entry.key ? "bg-secondary text-primary" : "text-foreground"}`}>
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 flex-1 whitespace-normal">{entry.label}</span>
                      {badge ? <span className="text-xs text-primary">{badge}</span> : null}
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Button>;
                  })}
                </div>
              </section>;
            })}
          </div>
        </nav>

        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="min-w-0">
          {!payload ? (
            <div className="h-40 animate-pulse rounded-3xl glass" />
          ) : section === "home" ? null : section === "overview" ? (
            <OverviewSection realmId={payload.realm.id} realm={payload.realm} canManage={can("manage_realm")} />
          ) : section === "welcome" ? (
            <WelcomeSection realmId={payload.realm.id} realmName={payload.realm.name} canManage={can("moderate_messages")} />
          ) : section === "emoji" ? (
            <EmojiSection realmId={payload.realm.id} canManage={can("moderate_messages")} />
          ) : section === "reactions" ? (
            <ReactionRolesSection realmId={payload.realm.id} canManage={can("moderate_messages")} />
          ) : section === "roles" ? (
            <RolesSection
              realmId={payload.realm.id}
              roles={payload.roles}
              canManage={can("manage_roles")}
              onOpenPermissions={() => openSection("permissions")}
            />
          ) : section === "permissions" ? (
            <PermissionsSection
              realmId={payload.realm.id}
              realmName={payload.realm.name}
              ownerId={payload.realm.owner_id}
              reactionsMode={(payload.realm as { reactions_mode?: ReactionsMode | null }).reactions_mode ?? "everyone"}
              // The server rule is role-based (is_realm_moderator), not the
              // per-role switches above, so owner and mod both get the toggles.
              canManage={myRole === "owner" || myRole === "mod"}
            />
          ) : section === "members" ? (
            <MembersSection realmId={payload.realm.id} ownerId={payload.realm.owner_id} canManage={can("manage_members")} />
          ) : section === "channels" ? (
            <ChannelsSection realmId={payload.realm.id} slug={slug} canManage={can("manage_channels")} />
          ) : section === "automod" ? (
            <AutomodSection realmId={payload.realm.id} payload={payload} canManage={can("manage_automod")} />
          ) : section === "reports" ? (
            <ReportsSection realmId={payload.realm.id} canModerate={can("moderate_messages")} />
          ) : section === "bans" ? (
            <BansSection realmId={payload.realm.id} canManage={can("moderate_messages")} />
          ) : section === "invites" ? (
            <InvitesSection realmId={payload.realm.id} canManage={can("manage_members")} />
          ) : section === "bots" ? (
            <BotsSection realmId={payload.realm.id} realmName={payload.realm.name} installed={payload.counts.installed_bots} isOwner={myRole === "owner"} canModerate={isStaff} />
          ) : section === "audit" ? (
            <AuditSection realmId={payload.realm.id} canView={can("view_audit")} />
          ) : section === "leave" ? (
            <LeaveRealmSection
              realmId={payload.realm.id}
              realmName={payload.realm.name}
              isOwner={payload.realm.owner_id === user?.id}
              onLeft={() => {
                void qc.invalidateQueries({ queryKey: ["realms"] });
                void nav({ to: "/realms" });
              }}
            />
          ) : (
            <DangerSection
              realmId={payload.realm.id}
              realmName={payload.realm.name}
              isOwner={payload.realm.owner_id === user?.id}
              onDeleted={() => {
                void qc.invalidateQueries({ queryKey: ["realms"] });
                nav({ to: "/realms" });
              }}
            />
          )}
        </motion.div>
      </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- leave realm

/**
 * The one action an ordinary member has in realm settings. Owners are told to
 * delete or hand the realm over instead — leaving your own realm is how realms
 * end up orphaned.
 */
function LeaveRealmSection({
  realmId,
  realmName,
  isOwner,
  onLeft,
}: {
  realmId: string;
  realmName: string;
  isOwner: boolean;
  onLeft: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Panel
      title="Leave realm"
      description={`You will stop seeing ${realmName}'s channels and voice rooms until you join again.`}
    >
      {isOwner ? (
        <p className="text-sm text-muted-foreground">
          You own this realm. Hand ownership over to someone you trust in Members, or
          delete the realm from the Danger zone.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Your messages stay where they are. Someone can invite you back at any time.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(true)}
            className="mt-3 gap-2 border-destructive/40 text-destructive hover:text-destructive"
          >
            <LogOut className="h-4 w-4" /> Leave {realmName}
          </Button>
        </>
      )}

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Leave ${realmName}?`}
        description="You can rejoin with an invite or from Explore."
        confirmLabel="Leave realm"
        tone="danger"
        onConfirm={async () => {
          try {
            await leaveRealmSecure(realmId);
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Couldn't leave this realm");
            throw error;
          }
          toast.success(`Left ${realmName}`);
          onLeft();
        }}
      />
    </Panel>
  );
}

// ---------------------------------------------------------------- shells

function Panel({
  title,
  description,
  children,
  action,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="min-w-0 py-2">
      <header className="mb-4 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex min-h-12 items-center gap-3 rounded-xl border border-divider bg-foreground/[0.03] px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
      </div>
      <Switch checked={checked} disabled={disabled} aria-label={label} onCheckedChange={onChange} />
    </div>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-2xl border border-divider bg-foreground/[0.03] p-4 text-sm text-muted-foreground">{children}</p>
  );
}

function useInvalidate(realmId: string) {
  const qc = useQueryClient();
  return async (...keys: readonly (readonly unknown[])[]) => {
    for (const key of keys) await qc.invalidateQueries({ queryKey: key as unknown[] });
    await qc.invalidateQueries({ queryKey: realmSettingsKey(realmId) });
  };
}

// ---------------------------------------------------------------- overview

function OverviewSection({
  realmId,
  realm,
  canManage,
}: {
  realmId: string;
  realm: { name: string; topic: string | null; icon_url: string | null; accent_color: string | null };
  canManage: boolean;
}) {
  const invalidate = useInvalidate(realmId);
  const qc = useQueryClient();
  const [name, setName] = useState(realm.name);
  const [topic, setTopic] = useState(realm.topic ?? "");
  const [iconUrl, setIconUrl] = useState(realm.icon_url ?? "");
  const [accent, setAccent] = useState(realm.accent_color ?? "#c9ff3d");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await updateRealmOverview({ realmId, name, topic, iconUrl, accentColor: accent });
      await invalidate(["realms"], ["realm"]);
      await qc.invalidateQueries({ queryKey: ["realm"] });
      toast.success("Realm updated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save that");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Overview" description="The name, icon and description everyone sees.">
      <div className="space-y-3">
        <Field label="Realm name">
          <Input value={name} maxLength={40} disabled={!canManage} onChange={(e) => setName(e.target.value)} className="glass border-divider" />
        </Field>
        <Field label="Description">
          <Textarea value={topic} maxLength={160} rows={3} disabled={!canManage} onChange={(e) => setTopic(e.target.value)} className="glass border-divider" placeholder="What is this realm about?" />
        </Field>
        <Field label="Icon URL" hint="https:// link to an image">
          <Input value={iconUrl} disabled={!canManage} onChange={(e) => setIconUrl(e.target.value)} className="glass border-divider" placeholder="https://…" />
        </Field>
        <Field label="Accent colour">
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={accent}
              disabled={!canManage}
              aria-label="Accent colour"
              onChange={(e) => setAccent(e.target.value)}
              className="h-11 w-14 cursor-pointer rounded-xl border border-divider bg-transparent"
            />
            <Input value={accent} disabled={!canManage} onChange={(e) => setAccent(e.target.value)} className="glass border-divider font-mono" />
          </div>
        </Field>
        <div className="settings-savebar">
          <Button
            type="button"
            disabled={!canManage || busy}
            onClick={() => void save()}
            className="h-11 w-full border-0 bg-primary text-primary-foreground"
          >
            {busy ? "Saving…" : canManage ? "Save changes" : "Only the owner can edit this"}
          </Button>
        </div>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- roles

function RolesSection({
  realmId,
  roles,
  canManage,
  onOpenPermissions,
}: {
  realmId: string;
  roles: { role: "mod" | "member"; color: string | null; permissions: string[] }[];
  canManage: boolean;
  onOpenPermissions: () => void;
}) {
  const invalidate = useInvalidate(realmId);
  const [draft, setDraft] = useState<Record<string, { color: string; permissions: string[] }>>(() =>
    Object.fromEntries(
      roles.map((entry) => [
        entry.role,
        { color: entry.color ?? "", permissions: entry.permissions ?? [] },
      ]),
    ),
  );
  const [busy, setBusy] = useState<string | null>(null);

  const toggle = (role: string, permission: string, next: boolean) => {
    setDraft((current) => {
      const entry = current[role] ?? { color: "", permissions: [] };
      return {
        ...current,
        [role]: {
          ...entry,
          permissions: next
            ? [...new Set([...entry.permissions, permission])]
            : entry.permissions.filter((p) => p !== permission),
        },
      };
    });
  };

  const save = async (role: "mod" | "member") => {
    setBusy(role);
    try {
      await setRealmRoleSettings({
        realmId,
        role,
        color: draft[role]?.color ?? null,
        permissions: draft[role]?.permissions ?? [],
      });
      await invalidate([]);
      toast.success(`${role === "mod" ? "Moderator" : "Member"} role saved`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save that role");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <Panel
        title="Roles & permissions"
        description="Owner always has everything. These switches decide what moderators and members may do."
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-10 shrink-0 border-divider bg-foreground/5"
            onClick={onOpenPermissions}
          >
            <Lock className="h-4 w-4" /> Per-channel
          </Button>
        }
      >
        <div className="space-y-4">
          {(["mod", "member"] as const).map((role) => (
            <div key={role} className="rounded-2xl border border-divider bg-foreground/[0.03] p-3">
              <div className="mb-3 flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid h-9 w-9 place-items-center rounded-xl text-xs font-bold"
                  style={{ background: `${draft[role]?.color || "#c9ff3d"}33`, color: draft[role]?.color || undefined }}
                >
                  {role === "mod" ? <ShieldCheck className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display font-bold capitalize">{role === "mod" ? "Moderator" : "Member"}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {draft[role]?.permissions.length ?? 0} permission(s)
                  </p>
                </div>
                <input
                  type="color"
                  value={draft[role]?.color || "#c9ff3d"}
                  disabled={!canManage}
                  aria-label={`${role} colour`}
                  onChange={(e) =>
                    setDraft((current) => ({ ...current, [role]: { ...current[role], color: e.target.value } }))
                  }
                  className="h-10 w-12 cursor-pointer rounded-xl border border-divider bg-transparent"
                />
              </div>

              <div className="space-y-1.5">
                {PERMISSION_LABELS.map((permission) => (
                  <label
                    key={permission.key}
                    className="flex min-h-11 items-center gap-3 rounded-xl px-2 transition-colors hover:bg-foreground/5"
                  >
                    <input
                      type="checkbox"
                      checked={draft[role]?.permissions.includes(permission.key) ?? false}
                      disabled={!canManage || busy === role}
                      onChange={(e) => toggle(role, permission.key, e.target.checked)}
                      className="h-4 w-4 accent-primary"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm">{permission.label}</span>
                      <span className="block text-[11px] text-muted-foreground">{permission.hint}</span>
                    </span>
                  </label>
                ))}
              </div>

              <Button
                type="button"
                disabled={!canManage || busy === role}
                onClick={() => void save(role)}
                className="mt-3 h-11 w-full border-0 bg-primary text-primary-foreground"
              >
                {busy === role ? "Saving…" : `Save ${role === "mod" ? "moderator" : "member"} role`}
              </Button>
            </div>
          ))}
        </div>
      </Panel>

      <p className="text-xs text-muted-foreground">
        Per-channel overrides live in the Channel permissions section.
      </p>
    </div>
  );
}

// -------------------------------------------------- channel permissions

/**
 * Channel permissions used to be a sheet behind the Roles section's button,
 * which never opened on phones. It is a first-class section of the page now:
 * pick a channel, then switch who may write or react in it.
 */
function PermissionsSection({
  realmId,
  realmName,
  ownerId,
  reactionsMode,
  canManage,
}: {
  realmId: string;
  realmName: string;
  ownerId?: string | null;
  reactionsMode: ReactionsMode;
  canManage: boolean;
}) {
  const rooms = useQuery({ queryKey: ["realm-rooms", realmId], queryFn: () => fetchRealmRooms(realmId) });

  return (
    <ChannelPermissionsPanel
      realmId={realmId}
      realmName={realmName}
      ownerId={ownerId}
      rooms={(rooms.data ?? []) as RealmRoom[]}
      canModerate={canManage}
      realmReactionsMode={reactionsMode}
    />
  );
}

// ---------------------------------------------------------------- members

function MembersSection({
  realmId,
  ownerId,
  canManage,
}: {
  realmId: string;
  ownerId: string;
  canManage: boolean;
}) {
  const invalidate = useInvalidate(realmId);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [banTarget, setBanTarget] = useState<{ id: string; name: string } | null>(null);

  const members = useQuery({
    queryKey: ["realm-members", realmId],
    queryFn: () => listRealmMembers(realmId),
  });
  const status = useQuery({
    queryKey: realmMemberStatusKey(realmId),
    queryFn: () => fetchRealmMemberStatus(realmId),
    enabled: canManage,
  });

  const statusById = useMemo(() => {
    const map = new Map<string, RealmMemberStatus>();
    for (const row of status.data ?? []) map.set(row.user_id, row);
    return map;
  }, [status.data]);

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const list = members.data ?? [];
    if (!needle) return list;
    return list.filter((member) =>
      `${member.profile?.display_name ?? ""} ${member.profile?.username ?? ""}`.toLowerCase().includes(needle),
    );
  }, [members.data, search]);

  const run = async (key: string, action: () => Promise<void>, success: string) => {
    setBusy(key);
    try {
      await action();
      await invalidate(["realm-members", realmId], realmMemberStatusKey(realmId), realmAuditKey(realmId), realmBansKey(realmId));
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That didn't work");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel
      title="Members"
      description={`${members.data?.length ?? 0} member(s). Warnings, timeouts, kicks and bans all land in the audit log.`}
    >
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search members…"
          className="h-11 border-divider glass pl-9"
        />
      </div>

      <ul className="space-y-2">
        {rows.map((member) => {
          const name = member.profile?.display_name || member.profile?.username || "Member";
          const state = statusById.get(member.user_id);
          const isOwner = member.user_id === ownerId;
          const timedOut = state?.timeout_until ? new Date(state.timeout_until).getTime() > Date.now() : false;
          const key = `m:${member.user_id}`;
          return (
            <li key={member.user_id} className="rounded-2xl border border-divider bg-foreground/[0.03] p-3">
              <div className="flex items-center gap-3">
                <Avatar className="h-9 w-9 shrink-0 ring-1 ring-border">
                  <AvatarImage src={member.profile?.avatar_url ?? undefined} alt="" />
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
                    {name.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {name} {isOwner && <Crown className="ml-1 inline h-3.5 w-3.5 text-warning" aria-label="Owner" />}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {isOwner ? "Owner" : member.role}
                    {state?.warn_points ? ` · ${state.warn_points} warn point(s)` : ""}
                    {timedOut ? " · timed out" : ""}
                  </p>
                </div>
              </div>

              {canManage && !isOwner && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Select
                    value={member.role}
                    onValueChange={(value) =>
                      void run(
                        `role:${member.user_id}`,
                        () => setRealmMemberRole(realmId, member.user_id, value as "member" | "mod"),
                        `${name} is now a ${value}`,
                      )
                    }
                  >
                    <SelectTrigger className="glass h-10 w-32 border-divider" aria-label={`Role for ${name}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="member">Member</SelectItem>
                      <SelectItem value="mod">Moderator</SelectItem>
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy === key}
                    className="h-10 border-divider bg-foreground/5"
                    onClick={() =>
                      void run(
                        key,
                        async () => {
                          const result = await warnRealmMember({ realmId, userId: member.user_id, reason: "From realm settings" });
                          if (result.message) toast.info(result.message);
                        },
                        `Warned ${name}`,
                      )
                    }
                  >
                    <MessageSquareWarning className="h-4 w-4" /> Warn
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy === key}
                    className="h-10 border-divider bg-foreground/5"
                    onClick={() =>
                      void run(key, () => timeoutRealmMember(realmId, member.user_id, 10, "From realm settings"), `${name} timed out for 10 minutes`)
                    }
                  >
                    <Gauge className="h-4 w-4" /> Timeout 10m
                  </Button>

                  {(state?.warn_points || timedOut) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy === key}
                      className="h-10 border-divider bg-foreground/5"
                      onClick={() => void run(key, () => clearRealmWarns(realmId, member.user_id), `Cleared ${name}'s warns`)}
                    >
                      <X className="h-4 w-4" /> Clear
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy === key}
                    className="h-10 border-divider bg-foreground/5"
                    onClick={() => void run(key, () => kickRealmMember(realmId, member.user_id), `${name} was kicked`)}
                  >
                    <UserMinus className="h-4 w-4" /> Kick
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-10 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => setBanTarget({ id: member.user_id, name })}
                  >
                    <UserX className="h-4 w-4" /> Ban
                  </Button>
                </div>
              )}
            </li>
          );
        })}
        {rows.length === 0 && <EmptyState>Nobody matches that search.</EmptyState>}
      </ul>

      <AlertDialog open={!!banTarget} onOpenChange={(open) => { if (!open) setBanTarget(null); }}>
        <AlertDialogContent className="glass-strong border-divider">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Ban {banTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They are removed from the realm and cannot rejoin until you unban them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                const target = banTarget;
                setBanTarget(null);
                if (target) {
                  void run(
                    `ban:${target.id}`,
                    () => banRealmMember(realmId, target.id, "From realm settings"),
                    `${target.name} was banned`,
                  );
                }
              }}
            >
              Ban member
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Panel>
  );
}

// ---------------------------------------------------------------- channels

const ROOM_KIND_LABEL: Record<RealmRoomKind, string> = {
  text: "Text",
  announcement: "Announcement",
  voice: "Voice",
  forum: "Forum",
};

/** The one icon per channel kind, used in the list and the kind picker. */
function RoomKindIcon({ kind, className }: { kind: RealmRoomKind; className?: string }) {
  if (kind === "voice") return <Volume2 className={className} />;
  if (kind === "announcement") return <Megaphone className={className} />;
  if (kind === "forum") return <MessagesSquare className={className} />;
  return <Hash className={className} />;
}

function ChannelsSection({
  realmId,
  slug,
  canManage,
}: {
  realmId: string;
  slug: string;
  canManage: boolean;
}) {
  const invalidate = useInvalidate(realmId);
  const qc = useQueryClient();
  const nav = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<RealmRoomKind>("text");
  const [newPrivate, setNewPrivate] = useState(false);
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RealmRoom | null>(null);
  const [draft, setDraft] = useState<Record<string, { name: string; topic: string; slowmode: number; isPrivate: boolean }>>({});

  const rooms = useQuery({ queryKey: ["realm-rooms", realmId], queryFn: () => fetchRealmRooms(realmId) });

  const entryOf = (room: RealmRoom) =>
    draft[room.id] ?? {
      name: room.name,
      topic: room.topic ?? "",
      slowmode: room.slowmode_seconds ?? 0,
      isPrivate: room.is_private ?? false,
    };

  const update = (roomId: string, patch: Partial<{ name: string; topic: string; slowmode: number; isPrivate: boolean }>) =>
    setDraft((current) => {
      const room = (rooms.data ?? []).find((r) => r.id === roomId);
      const base = current[roomId] ??
        (room
          ? { name: room.name, topic: room.topic ?? "", slowmode: room.slowmode_seconds ?? 0, isPrivate: room.is_private ?? false }
          : { name: "", topic: "", slowmode: 0, isPrivate: false });
      return { ...current, [roomId]: { ...base, ...patch } };
    });

  const save = async (room: RealmRoom) => {
    const entry = entryOf(room);
    setBusy(room.id);
    try {
      await updateRealmRoomSettings({
        roomId: room.id,
        name: entry.name,
        topic: entry.topic,
        slowmodeSeconds: entry.slowmode,
        isPrivate: entry.isPrivate,
      });
      await invalidate(["realm-rooms", realmId]);
      await qc.invalidateQueries({ queryKey: ["realm-rooms", realmId] });
      toast.success(`#${entry.name} saved`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save that channel");
    } finally {
      setBusy(null);
    }
  };

  const move = async (index: number, direction: -1 | 1) => {
    const list = [...(rooms.data ?? [])].sort((a, b) => a.position - b.position);
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    const reordered = [...list];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setBusy("order");
    try {
      await reorderRealmRooms(realmId, reordered.map((room) => room.id));
      await invalidate(["realm-rooms", realmId]);
      await qc.invalidateQueries({ queryKey: ["realm-rooms", realmId] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't reorder channels");
    } finally {
      setBusy(null);
    }
  };

  const create = async () => {
    if (!newName.trim()) return;
    setBusy("create");
    try {
      const room = await createRealmRoom({
        realmId,
        name: newName.trim(),
        kind: newKind,
      });
      // A private channel is one follow-up call: creation covers the name and
      // kind, while privacy is a room setting.
      if (newPrivate) {
        await updateRealmRoomSettings({
          roomId: room.id,
          name: room.name,
          topic: room.topic ?? "",
          slowmodeSeconds: 0,
          isPrivate: true,
        });
      }
      setNewName("");
      setNewPrivate(false);
      setNewKind("text");
      setCreatingOpen(false);
      setExpandedId(room.id);
      await qc.invalidateQueries({ queryKey: ["realm-rooms", realmId] });
      toast.success(`${ROOM_KIND_LABEL[newKind]} channel created`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't create that channel");
    } finally {
      setBusy(null);
    }
  };

  const ordered = [...(rooms.data ?? [])].sort((a, b) => a.position - b.position);
  const textChannels = ordered.filter((room) => room.kind !== "voice");

  /**
   * Deleting a channel is destructive and easy to misfire, so the rules are
   * explicit: never the default channel (it is the realm's front door) and
   * never the last text channel (the realm would have nowhere to talk).
   */
  const deleteBlockedReason = (room: RealmRoom): string | null => {
    if (!canManage) return "You don't have permission to manage channels.";
    if (room.is_default) return "This is the default channel and can't be deleted.";
    if (ordered.length <= 1) return "A realm needs at least one channel.";
    if (room.kind !== "voice" && textChannels.length <= 1) {
      return "A realm needs at least one text channel.";
    }
    return null;
  };

  const remove = async () => {
    const room = deleteTarget;
    if (!room) return;
    const blocked = deleteBlockedReason(room);
    if (blocked) {
      toast.error(blocked);
      throw new Error(blocked);
    }
    setBusy(`delete:${room.id}`);
    try {
      await deleteRealmRoom(room.id);
      if (expandedId === room.id) setExpandedId(null);
      setDraft((current) => {
        const next = { ...current };
        delete next[room.id];
        return next;
      });
      await qc.invalidateQueries({ queryKey: ["realm-rooms", realmId] });
      await qc.invalidateQueries({ queryKey: ["realm-channel-calls", realmId] });
      await qc.invalidateQueries({ queryKey: ["realm", slug] });
      toast.success(`#${room.name} deleted`);
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete that channel");
      throw error;
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel
      title="Channels"
      description="Create, rename, reorder, slow down or hide a channel. Private channels are visible to moderators only, plus anyone you grant the permission to."
    >
      <div className="space-y-2.5">
        {canManage && (
          <div className="overflow-hidden rounded-2xl border border-divider bg-foreground/[0.03]">
            <button
              type="button"
              onClick={() => setCreatingOpen((open) => !open)}
              aria-expanded={creatingOpen}
              className="flex min-h-[52px] w-full items-center gap-2.5 px-3 text-left transition-colors hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
                <Plus className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Create a channel</span>
                <span className="block text-[11px] text-muted-foreground">
                  Text, voice, forum or announcements
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${creatingOpen ? "rotate-180" : ""}`}
              />
            </button>

            {creatingOpen && (
              <div className="space-y-2.5 border-t border-divider p-3">
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {(["text", "voice", "forum", "announcement"] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setNewKind(kind)}
                      aria-pressed={newKind === kind}
                      className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2 text-[12px] font-semibold transition-colors ${
                        newKind === kind
                          ? "border-primary/60 bg-primary/15 text-primary"
                          : "border-divider bg-foreground/[0.03] text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <RoomKindIcon kind={kind} className="h-4 w-4" />
                      {ROOM_KIND_LABEL[kind]}
                    </button>
                  ))}
                </div>

                <Input
                  value={newName}
                  maxLength={40}
                  placeholder={`New ${ROOM_KIND_LABEL[newKind].toLowerCase()} channel name`}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void create();
                  }}
                  className="glass h-11 border-divider"
                />

                <label className="flex min-h-10 items-center gap-2 text-xs text-muted-foreground">
                  <Switch checked={newPrivate} onCheckedChange={setNewPrivate} />
                  Private channel (moderators only)
                </label>

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setCreatingOpen(false)}
                    className="h-11 flex-1"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    disabled={busy === "create" || !newName.trim()}
                    onClick={() => void create()}
                    className="h-11 flex-1 border-0 bg-primary text-primary-foreground"
                  >
                    {busy === "create" ? "Creating…" : "Create channel"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {ordered.map((room, index) => {
          const entry = entryOf(room);
          const expanded = expandedId === room.id;
          const blocked = deleteBlockedReason(room);
          return (
            <div
              key={room.id}
              className={`overflow-hidden rounded-2xl border transition-colors ${
                expanded ? "border-primary/30 bg-foreground/[0.04]" : "border-divider bg-foreground/[0.02]"
              }`}
            >
              <div className="flex items-center gap-1.5 p-2">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-foreground/5 text-foreground/80">
                  <RoomKindIcon kind={room.kind} className="h-4 w-4" />
                </span>
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : room.id)}
                  aria-expanded={expanded}
                  className="min-w-0 flex-1 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold">{room.name}</span>
                    {room.is_default && (
                      <span className="shrink-0 rounded-full bg-foreground/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                        Default
                      </span>
                    )}
                    {entry.isPrivate && (
                      <Lock className="h-3 w-3 shrink-0 text-warning" aria-label="Private channel" />
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                    {ROOM_KIND_LABEL[room.kind]}
                    {entry.topic.trim() ? ` · ${entry.topic.trim()}` : " · No topic"}
                    {entry.slowmode > 0 ? ` · ${entry.slowmode}s slowmode` : ""}
                  </span>
                </button>

                <div className="flex shrink-0 flex-col gap-0.5">
                  <button
                    type="button"
                    aria-label={`Move ${room.name} up`}
                    disabled={!canManage || index === 0 || busy === "order"}
                    onClick={() => void move(index, -1)}
                    className="grid h-6 w-7 place-items-center rounded text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${room.name} down`}
                    disabled={!canManage || index === ordered.length - 1 || busy === "order"}
                    onClick={() => void move(index, 1)}
                    className="grid h-6 w-7 place-items-center rounded text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : room.id)}
                  aria-label={`${expanded ? "Close" : "Manage"} ${room.name}`}
                  aria-expanded={expanded}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`}
                  />
                </button>
              </div>

              {expanded && (
                <div className="space-y-2.5 border-t border-divider p-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      value={entry.name}
                      maxLength={40}
                      disabled={!canManage}
                      aria-label={`Name of ${room.name}`}
                      onChange={(e) => update(room.id, { name: e.target.value })}
                      className="glass h-10 border-divider"
                    />
                    <Input
                      value={entry.topic}
                      maxLength={160}
                      placeholder="Channel topic"
                      disabled={!canManage}
                      aria-label={`Topic of ${room.name}`}
                      onChange={(e) => update(room.id, { topic: e.target.value })}
                      className="glass h-10 border-divider"
                    />
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={0}
                        max={21600}
                        value={entry.slowmode}
                        disabled={!canManage}
                        aria-label={`Slowmode for ${room.name}`}
                        onChange={(e) => update(room.id, { slowmode: Number(e.target.value) || 0 })}
                        className="glass h-10 border-divider"
                      />
                      <span className="shrink-0 text-[11px] text-muted-foreground">s slowmode</span>
                    </div>
                    <label className="flex min-h-10 items-center gap-2 text-xs text-muted-foreground">
                      <Switch
                        checked={entry.isPrivate}
                        disabled={!canManage}
                        aria-label={`${room.name} is private`}
                        onCheckedChange={(next) => update(room.id, { isPrivate: next })}
                      />
                      Private channel
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-9 gap-1.5 text-[12px] text-muted-foreground"
                      onClick={() =>
                        nav({
                          to: "/r/$slug",
                          params: { slug },
                          search: { room: room.id },
                        })
                      }
                    >
                      Open channel
                    </Button>
                    <span className="flex-1" />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!!busy || !!blocked}
                      title={blocked ?? `Delete #${room.name}`}
                      onClick={() => setDeleteTarget(room)}
                      className="h-9 gap-1.5 rounded-lg px-2 text-[12px] text-danger hover:bg-danger/14 hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!canManage || busy === room.id || !entry.name.trim()}
                      onClick={() => void save(room)}
                      className="h-9 border-0 bg-primary text-primary-foreground"
                    >
                      {busy === room.id ? "Saving…" : "Save"}
                    </Button>
                  </div>
                  {blocked && (
                    <p className="text-[10.5px] leading-snug text-muted-foreground">{blocked}</p>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {ordered.length === 0 && <EmptyState>No channels yet. Create the first one above.</EmptyState>}
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
        title={deleteTarget ? `Delete #${deleteTarget.name}?` : "Delete channel?"}
        description={
          deleteTarget
            ? `Deleting the ${ROOM_KIND_LABEL[deleteTarget.kind].toLowerCase()} channel #${deleteTarget.name} also deletes every message posted in it. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete channel"
        tone="danger"
        onConfirm={remove}
      />
    </Panel>
  );
}

// ---------------------------------------------------------------- automod

const VERIFICATION_LEVELS = [
  { value: "0", label: "None", hint: "Everyone can post" },
  { value: "1", label: "Low", hint: "Account older than a few minutes" },
  { value: "2", label: "Medium", hint: "Member for 5 minutes" },
  { value: "3", label: "High", hint: "Member for 10 minutes" },
  { value: "4", label: "Highest", hint: "Account older than a day" },
];

function AutomodSection({
  realmId,
  payload,
  canManage,
}: {
  realmId: string;
  payload: {
    realm: { mod_log_room_id: string | null; verification_level: number; warn_threshold: number; warn_timeout_minutes: number };
    automod: { banned_words: string[]; block_links: boolean; mention_limit: number; raid_mode: boolean; min_account_age_days: number };
  };
  canManage: boolean;
}) {
  const invalidate = useInvalidate(realmId);
  const [words, setWords] = useState((payload.automod.banned_words ?? []).join(", "));
  const [blockLinks, setBlockLinks] = useState(payload.automod.block_links);
  const [mentionLimit, setMentionLimit] = useState(payload.automod.mention_limit);
  const [raidMode, setRaidMode] = useState(payload.automod.raid_mode);
  const [minAge, setMinAge] = useState(payload.automod.min_account_age_days);
  const [level, setLevel] = useState(String(payload.realm.verification_level));
  const [modLog, setModLog] = useState(payload.realm.mod_log_room_id ?? "none");
  const [threshold, setThreshold] = useState(payload.realm.warn_threshold);
  const [timeoutMinutes, setTimeoutMinutes] = useState(payload.realm.warn_timeout_minutes);
  const [busy, setBusy] = useState(false);

  const rooms = useQuery({ queryKey: ["realm-rooms", realmId], queryFn: () => fetchRealmRooms(realmId) });
  const textRooms = (rooms.data ?? []).filter((room) => room.kind !== "voice");

  const save = async () => {
    setBusy(true);
    try {
      await setRealmAutomod({
        realmId,
        bannedWords: words.split(/[,\n]/).map((word) => word.trim()).filter(Boolean),
        blockLinks,
        mentionLimit,
        raidMode,
        minAccountAgeDays: minAge,
        verificationLevel: Number(level),
        modLogRoomId: modLog === "none" ? null : modLog,
        warnThreshold: threshold,
        warnTimeoutMinutes: timeoutMinutes,
      });
      await invalidate(["realm-rooms", realmId]);
      toast.success("AutoMod saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save AutoMod");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Moderation & AutoMod" description="Filters and gates run inside Postgres on every message, so they apply to the app and to any client.">
      <div className="space-y-3">
        <Field label="Banned words" hint="Comma or line separated. Matched as whole words, case-insensitively.">
          <Textarea
            value={words}
            rows={3}
            disabled={!canManage}
            onChange={(e) => setWords(e.target.value)}
            placeholder="slur, scam, …"
            className="glass border-divider"
          />
        </Field>

        <ToggleRow
          label="Block links"
          hint="Moderators still bypass this."
          checked={blockLinks}
          disabled={!canManage}
          onChange={setBlockLinks}
        />

        <Field label="Mention limit" hint="0 turns the limit off. Counts @mentions per message.">
          <Input
            type="number"
            min={0}
            max={50}
            value={mentionLimit}
            disabled={!canManage}
            onChange={(e) => setMentionLimit(Number(e.target.value) || 0)}
            className="glass h-11 border-divider"
          />
        </Field>

        <ToggleRow
          label="Raid mode"
          hint="Blocks accounts younger than a day and caps everyone at 5 messages a minute."
          checked={raidMode}
          disabled={!canManage}
          onChange={setRaidMode}
        />

        <Field label="Minimum account age" hint="Days. 0 turns the gate off.">
          <Input
            type="number"
            min={0}
            max={3650}
            value={minAge}
            disabled={!canManage}
            onChange={(e) => setMinAge(Number(e.target.value) || 0)}
            className="glass h-11 border-divider"
          />
        </Field>

        <Field label="Verification level">
          <Select value={level} onValueChange={setLevel} disabled={!canManage}>
            <SelectTrigger className="glass h-11 border-divider">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {VERIFICATION_LEVELS.map((entry) => (
                <SelectItem key={entry.value} value={entry.value}>
                  {entry.label} — {entry.hint}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Mod log channel" hint="Every moderation action is posted here as a system line.">
          <Select value={modLog} onValueChange={setModLog} disabled={!canManage}>
            <SelectTrigger className="glass h-11 border-divider">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No mod log</SelectItem>
              {textRooms.map((room) => (
                <SelectItem key={room.id} value={room.id}>
                  #{room.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Warns before a timeout">
            <Input
              type="number"
              min={0}
              max={20}
              value={threshold}
              disabled={!canManage}
              onChange={(e) => setThreshold(Number(e.target.value) || 0)}
              className="glass h-11 border-divider"
            />
          </Field>
          <Field label="Auto-timeout length" hint="Minutes">
            <Input
              type="number"
              min={0}
              max={40320}
              value={timeoutMinutes}
              disabled={!canManage}
              onChange={(e) => setTimeoutMinutes(Number(e.target.value) || 0)}
              className="glass h-11 border-divider"
            />
          </Field>
        </div>

        <Button
          type="button"
          disabled={!canManage || busy}
          onClick={() => void save()}
          className="h-11 w-full border-0 bg-primary text-primary-foreground"
        >
          {busy ? "Saving…" : "Save AutoMod"}
        </Button>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- reports

function ReportsSection({ realmId, canModerate }: { realmId: string; canModerate: boolean }) {
  const invalidate = useInvalidate(realmId);
  const [busy, setBusy] = useState<string | null>(null);
  const reports = useQuery({
    queryKey: realmReportsKey(realmId),
    queryFn: () => fetchRealmReports(realmId),
    enabled: canModerate,
  });

  const run = async (key: string, action: () => Promise<void>, success: string) => {
    setBusy(key);
    try {
      await action();
      await invalidate(realmReportsKey(realmId), realmAuditKey(realmId));
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That didn't work");
    } finally {
      setBusy(null);
    }
  };

  if (!canModerate) {
    return (
      <Panel title="Reports" description="Only moderators can work the reports queue.">
        <EmptyState>You don&apos;t have permission to moderate messages here.</EmptyState>
      </Panel>
    );
  }

  return (
    <Panel title="Reports" description="Reports members filed. Remove the message and mark it actioned, or dismiss it.">
      <ul className="space-y-2">
        {(reports.data ?? []).map((report) => (
          <li key={report.id} className="rounded-2xl border border-divider bg-foreground/[0.03] p-3">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
              {report.reporter ?? "someone"} reported {report.author ?? "a message"}
              {report.deleted ? " · message already deleted" : ""}
            </p>
            <p className="mt-1 rounded-xl border border-divider bg-overlay/30 p-2 text-sm">
              {report.body || "(no longer available)"}
            </p>
            {report.reason && <p className="mt-1 text-[11px] text-muted-foreground">Reason: {report.reason}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy === report.id || report.deleted || !report.message_id}
                className="h-10 border-divider bg-foreground/5"
                onClick={() =>
                  void run(
                    report.id,
                    () => moderateDeleteMessage(report.message_id!, "From the reports queue"),
                    "Message removed",
                  )
                }
              >
                <Trash2 className="h-4 w-4" /> Delete message
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy === report.id}
                className="h-10 border-0 bg-primary text-primary-foreground"
                onClick={() => void run(report.id, () => resolveRealmReport(report.id, "actioned"), "Report actioned")}
              >
                Actioned
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy === report.id}
                className="h-10"
                onClick={() => void run(report.id, () => resolveRealmReport(report.id, "dismissed"), "Report dismissed")}
              >
                Dismiss
              </Button>
            </div>
          </li>
        ))}
        {(reports.data ?? []).length === 0 && <EmptyState>The queue is empty. Nice.</EmptyState>}
      </ul>
    </Panel>
  );
}

// ---------------------------------------------------------------- bans

function BansSection({ realmId, canManage }: { realmId: string; canManage: boolean }) {
  const invalidate = useInvalidate(realmId);
  const [busy, setBusy] = useState<string | null>(null);
  const bans = useQuery({ queryKey: realmBansKey(realmId), queryFn: () => fetchRealmBans(realmId) });

  return (
    <Panel title="Bans" description="Banned people cannot rejoin until you unban them.">
      <ul className="space-y-2">
        {(bans.data ?? []).map((ban) => (
          <li key={ban.user_id} className="flex items-center gap-3 rounded-2xl border border-divider bg-foreground/[0.03] p-3">
            <Avatar className="h-9 w-9 shrink-0 ring-1 ring-border">
              <AvatarImage src={ban.avatar_url ?? undefined} alt="" />
              <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
                {(ban.display_name || ban.username || "?").charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{ban.display_name || ban.username || "Member"}</p>
              <p className="text-[11px] text-muted-foreground">
                {ban.reason ? `“${ban.reason}” · ` : ""}
                {new Date(ban.created_at).toLocaleDateString()}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canManage || busy === ban.user_id}
              className="h-10 shrink-0 border-divider bg-foreground/5"
              onClick={() => {
                setBusy(ban.user_id);
                void unbanRealmMember(realmId, ban.user_id)
                  .then(async () => {
                    await invalidate(realmBansKey(realmId), ["realm-members", realmId]);
                    toast.success("Unbanned");
                  })
                  .catch((error: unknown) =>
                    toast.error(error instanceof Error ? error.message : "Couldn't unban them"),
                  )
                  .finally(() => setBusy(null));
              }}
            >
              Unban
            </Button>
          </li>
        ))}
        {(bans.data ?? []).length === 0 && <EmptyState>Nobody is banned.</EmptyState>}
      </ul>
    </Panel>
  );
}

// ---------------------------------------------------------------- invites

function InvitesSection({ realmId, canManage }: { realmId: string; canManage: boolean }) {
  const invalidate = useInvalidate(realmId);
  const [days, setDays] = useState(7);
  const [uses, setUses] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const invites = useQuery({ queryKey: realmInvitesKey(realmId), queryFn: () => fetchRealmInvites(realmId) });

  const create = async () => {
    setBusy("create");
    try {
      await createRealmInvite({ realmId, expiresInDays: days || null, maxUses: uses || null });
      await invalidate(realmInvitesKey(realmId));
      toast.success("Invite created");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't create that invite");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel title="Invites" description="Expiry and use limits are enforced when someone opens the link.">
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <Field label="Expires in (days)" hint="0 = never">
          <Input
            type="number"
            min={0}
            value={days}
            disabled={!canManage}
            onChange={(e) => setDays(Number(e.target.value) || 0)}
            className="glass h-11 border-divider"
          />
        </Field>
        <Field label="Max uses" hint="0 = unlimited">
          <Input
            type="number"
            min={0}
            value={uses}
            disabled={!canManage}
            onChange={(e) => setUses(Number(e.target.value) || 0)}
            className="glass h-11 border-divider"
          />
        </Field>
        <div className="flex items-end">
          <Button
            type="button"
            disabled={!canManage || busy === "create"}
            onClick={() => void create()}
            className="h-11 w-full border-0 bg-primary text-primary-foreground"
          >
            New invite
          </Button>
        </div>
      </div>

      <ul className="space-y-2">
        {(invites.data ?? []).map((invite) => {
          const state = inviteState(invite);
          return (
            <li key={invite.id} className="flex items-center gap-3 rounded-2xl border border-divider bg-foreground/[0.03] p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-sm">{invite.code}</p>
                <p className="text-[11px] text-muted-foreground">
                  {state.label} · {invite.uses}
                  {invite.max_uses ? `/${invite.max_uses}` : ""} uses
                  {invite.expires_at ? ` · expires ${new Date(invite.expires_at).toLocaleDateString()}` : ""}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 shrink-0 border-divider bg-foreground/5"
                onClick={() => {
                  const link = `${window.location.origin}/join-realm/${invite.code}`;
                  void navigator.clipboard.writeText(link).then(
                    () => toast.success("Invite link copied"),
                    () => toast.error("Couldn't copy that link"),
                  );
                }}
              >
                Copy link
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!canManage || busy === invite.id || !invite.is_active}
                className="h-10 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => {
                  setBusy(invite.id);
                  void revokeRealmInviteById(invite.id)
                    .then(async () => {
                      await invalidate(realmInvitesKey(realmId));
                      toast.success("Invite revoked");
                    })
                    .catch((error: unknown) =>
                      toast.error(error instanceof Error ? error.message : "Couldn't revoke that invite"),
                    )
                    .finally(() => setBusy(null));
                }}
              >
                Revoke
              </Button>
            </li>
          );
        })}
        {(invites.data ?? []).length === 0 && <EmptyState>No invites yet.</EmptyState>}
      </ul>
    </Panel>
  );
}

// ---------------------------------------------------------------- bots

function BotsSection({ realmId, realmName, installed, isOwner, canModerate }: { realmId: string; realmName: string; installed: number; isOwner: boolean; canModerate: boolean }) {
  const rooms = useQuery({ queryKey: ["realm-rooms", realmId], queryFn: () => fetchRealmRooms(realmId) });
  return <Panel title="Bots & integrations" description={`${installed} bot(s) installed.`}>
    <RealmBotsSheet embedded open onOpenChange={() => {}} realmId={realmId} realmName={realmName} rooms={rooms.data ?? []} isOwner={isOwner} canModerate={canModerate} />
  </Panel>;
}

// ---------------------------------------------------------------- audit

const AUDIT_TONES: Record<string, string> = {
  "member.warn": "text-warning",
  "member.timeout": "text-warning",
  "message.delete": "text-danger",
  "report.resolved": "text-success",
  "report.dismissed": "text-muted-foreground",
};

function AuditSection({ realmId, canView }: { realmId: string; canView: boolean }) {
  const audit = useQuery({
    queryKey: realmAuditKey(realmId),
    queryFn: () => fetchRealmAudit(realmId, 150),
    enabled: canView,
  });

  if (!canView) {
    return (
      <Panel title="Audit log" description="Moderators only.">
        <EmptyState>You don&apos;t have permission to read the audit log.</EmptyState>
      </Panel>
    );
  }

  return (
    <Panel title="Audit log" description="Every moderation action, newest first. The mod-log channel gets the same lines live.">
      <ul className="space-y-1.5">
        {(audit.data ?? []).map((entry) => (
          <li key={entry.id} className="rounded-xl border border-divider bg-foreground/[0.03] px-3 py-2">
            <p className={`text-sm ${AUDIT_TONES[entry.action] ?? "text-foreground"}`}>
              {entry.detail || entry.action}
            </p>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {entry.action} · {entry.actor ?? "system"} · {new Date(entry.created_at).toLocaleString()}
            </p>
          </li>
        ))}
        {(audit.data ?? []).length === 0 && <EmptyState>Nothing logged yet.</EmptyState>}
      </ul>
    </Panel>
  );
}

// ---------------------------------------------------------------- danger

function DangerSection({
  realmId,
  realmName,
  isOwner,
  onDeleted,
}: {
  realmId: string;
  realmName: string;
  isOwner: boolean;
  onDeleted: () => void;
}) {
  const invalidate = useInvalidate(realmId);
  const [transferTo, setTransferTo] = useState<string>("");
  const [busy, setBusy] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const members = useQuery({
    queryKey: ["realm-members", realmId],
    queryFn: () => listRealmMembers(realmId),
    enabled: isOwner,
  });

  return (
    <div className="space-y-4">
      <Panel title="Transfer ownership" description="The new owner takes over instantly and you become a member.">
        {isOwner ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select value={transferTo} onValueChange={setTransferTo}>
              <SelectTrigger className="glass h-11 border-divider">
                <SelectValue placeholder="Choose a member" />
              </SelectTrigger>
              <SelectContent>
                {(members.data ?? []).map((member) => (
                  <SelectItem key={member.user_id} value={member.user_id}>
                    {member.profile?.display_name || member.profile?.username || "Member"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              disabled={!transferTo || busy === "transfer"}
              className="h-11 shrink-0 border-0 bg-primary text-primary-foreground"
              onClick={() => {
                setBusy("transfer");
                void transferRealmOwnership(realmId, transferTo)
                  .then(async () => {
                    await invalidate(["realm-members", realmId]);
                    toast.success("Ownership transferred");
                  })
                  .catch((error: unknown) =>
                    toast.error(error instanceof Error ? error.message : "Couldn't transfer this realm"),
                  )
                  .finally(() => setBusy(null));
              }}
            >
              Transfer
            </Button>
          </div>
        ) : (
          <EmptyState>Only the current owner can transfer this realm.</EmptyState>
        )}
      </Panel>

      <Panel title="Delete this realm" description="Channels, messages, invites and voice rooms go with it. There is no undo.">
        {isOwner ? (
          <Button
            type="button"
            className="h-11 w-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" /> Delete “{realmName}”
          </Button>
        ) : (
          <EmptyState>Only the owner can delete this realm.</EmptyState>
        )}
      </Panel>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="glass-strong border-divider">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-destructive" /> Delete “{realmName}”?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the realm for everyone. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                setBusy("delete");
                void deleteRealm(realmId)
                  .then(() => {
                    toast.success("Realm deleted");
                    setDeleteOpen(false);
                    onDeleted();
                  })
                  .catch((error: unknown) =>
                    toast.error(error instanceof Error ? error.message : "Couldn't delete this realm"),
                  )
                  .finally(() => setBusy(null));
              }}
            >
              {busy === "delete" ? "Deleting…" : "Delete permanently"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ---------------------------------------------------------------- welcome & levels

type RealmFlags = { welcome_enabled: boolean; welcome_message: string | null; xp_enabled: boolean };

/** The phase-5 columns on `realms`, which the generated Supabase types predate. */
async function fetchRealmFlags(realmId: string): Promise<RealmFlags> {
  const { data, error } = await (supabase.from as any)("realms")
    .select("welcome_enabled, welcome_message, xp_enabled")
    .eq("id", realmId)
    .maybeSingle();
  if (error) throw error;
  const row = (data ?? {}) as Partial<RealmFlags>;
  return {
    welcome_enabled: row.welcome_enabled ?? true,
    welcome_message: row.welcome_message ?? null,
    xp_enabled: row.xp_enabled ?? true,
  };
}

function WelcomeSection({
  realmId,
  realmName,
  canManage,
}: {
  realmId: string;
  realmName: string;
  canManage: boolean;
}) {
  const invalidate = useInvalidate(realmId);
  const qc = useQueryClient();
  const flags = useQuery({ queryKey: ["realm-flags", realmId], queryFn: () => fetchRealmFlags(realmId) });
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState<"welcome" | "levels" | "message" | null>(null);

  const message = draft ?? flags.data?.welcome_message ?? "";
  const welcomeOn = flags.data?.welcome_enabled ?? true;
  const levelsOn = flags.data?.xp_enabled ?? true;

  const run = async (
    key: "welcome" | "levels" | "message",
    action: () => Promise<void>,
    success: string,
  ) => {
    setBusy(key);
    try {
      await action();
      await qc.invalidateQueries({ queryKey: ["realm-flags", realmId] });
      await invalidate(["realm-leaderboard"], ["realm-my-xp"]);
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save that");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel
      title="Welcome & levels"
      description="The WELCOME BOT greets everybody who joins, and levels are this realm's XP board."
    >
      <div className="space-y-3">
        <ToggleRow
          label="Welcome new members"
          hint="Posts a greeting in the realm when somebody joins."
          checked={welcomeOn}
          disabled={!canManage || busy === "welcome" || flags.isLoading}
          onChange={(next) =>
            void run(
              "welcome",
              () => setRealmWelcome({ realmId, enabled: next, message }),
              next ? "Welcome messages are on" : "Welcome messages are off",
            )
          }
        />

        <Field label="Extra welcome line" hint={`Added after the greeting in ${realmName}. 300 characters, plain text.`}>
          <Textarea
            value={message}
            rows={3}
            maxLength={300}
            disabled={!canManage}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Say hi, read the rules, and grab a role below 👋"
            className="glass border-divider"
          />
          <Button
            type="button"
            disabled={!canManage || busy === "message" || message === (flags.data?.welcome_message ?? "")}
            onClick={() =>
              void run(
                "message",
                () => setRealmWelcome({ realmId, enabled: welcomeOn, message }),
                "Welcome message saved",
              )
            }
            className="h-11 w-full border-0 bg-primary text-primary-foreground"
          >
            {busy === "message" ? "Saving…" : "Save welcome message"}
          </Button>
        </Field>

        <ToggleRow
          label="Levels"
          hint="Counts XP for messages and shows the leaderboard. Turning it off keeps the points already earned."
          checked={levelsOn}
          disabled={!canManage || busy === "levels" || flags.isLoading}
          onChange={(next) =>
            void run(
              "levels",
              () => setRealmXpEnabled(realmId, next),
              next ? "Levels are on" : "Levels are off",
            )
          }
        />
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- custom emoji

function EmojiSection({ realmId, canManage }: { realmId: string; canManage: boolean }) {
  const { user } = useAuth();
  const purify = usePurify();
  const qc = useQueryClient();
  const emoji = useQuery({ queryKey: realmEmojiKey(realmId), queryFn: () => fetchRealmEmoji(realmId) });
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<"add" | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const cleanName = name.trim().toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 32);

  /** Shared tail of both add paths: the image already has a public URL here. */
  const add = async (imageUrl: string) => {
    await saveRealmEmoji({ realmId, name: cleanName, url: imageUrl });
    setName("");
    setUrl("");
    if (fileRef.current) fileRef.current.value = "";
    await qc.invalidateQueries({ queryKey: realmEmojiKey(realmId) });
    toast.success(`:${cleanName}: is ready to use`);
  };

  const guard = () => {
    if (cleanName.length < 2) {
      toast.error("Name it first — a-z, 0-9 and _ (2 to 32 characters)");
      return false;
    }
    // Uploading shared emoji is a Purify perk — they land in every realm's
    // picker, not just this one. Viewing and using them stay free.
    if (!purify.allowed) {
      openPurifyPaywall("Shared realm emoji");
      return false;
    }
    return true;
  };

  const runAdd = async (action: () => Promise<void>) => {
    if (!guard()) return;
    setBusy("add");
    try {
      await action();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't add that emoji");
    } finally {
      setBusy(null);
    }
  };

  const remove = async (row: RealmEmoji) => {
    try {
      await deleteRealmEmoji(row.id);
      await qc.invalidateQueries({ queryKey: realmEmojiKey(realmId) });
      toast.success(`Removed :${row.name}:`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't remove that emoji");
    }
  };

  return (
    <Panel
      title="Custom emoji"
      description="Type :name: in any message and it renders as this image. Moderators can manage them."
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(emoji.data ?? []).map((row) => (
          <div key={row.id} className="flex items-center gap-2 rounded-2xl border border-divider bg-foreground/[0.03] p-2">
            <img
              src={row.url}
              alt={`:${row.name}:`}
              loading="lazy"
              decoding="async"
              className="h-9 w-9 shrink-0 rounded-lg object-contain"
            />
            <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">:{row.name}:</span>
            <button
              type="button"
              aria-label={`Remove :${row.name}:`}
              disabled={!canManage}
              onClick={() => void remove(row)}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive disabled:opacity-40"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
      {(emoji.data ?? []).length === 0 && <EmptyState>No custom emoji yet.</EmptyState>}

      {canManage && (
        <div className="mt-3 space-y-3 rounded-2xl border border-divider bg-foreground/[0.03] p-3">
          <Field label="Name" hint="Used as :name: — a-z, 0-9 and _ only.">
            <Input
              value={name}
              maxLength={32}
              onChange={(e) => setName(e.target.value)}
              placeholder="rizz_smile"
              className="glass h-11 border-divider font-mono"
            />
          </Field>
          <Field label="Upload an image" hint="PNG, GIF or WebP up to a couple of megabytes.">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/gif,image/webp"
              disabled={busy === "add" || !user}
              aria-label="Emoji image file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file || !user) return;
                void runAdd(async () => add(await uploadRealmEmoji(file, user.id, cleanName || "emoji")));
              }}
              className="w-full rounded-xl border border-divider bg-transparent p-2 text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-foreground/10 file:px-3 file:py-2 file:text-foreground"
            />
          </Field>
          <Field label="Or paste an https image link">
            <div className="flex gap-2">
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://…"
                className="glass h-11 border-divider"
              />
              <Button
                type="button"
                disabled={busy === "add" || !url.trim()}
                onClick={() => void runAdd(() => add(url.trim()))}
                className="h-11 shrink-0 border-0 bg-primary text-primary-foreground"
              >
                {busy === "add" ? "Adding…" : "Add"}
              </Button>
            </div>
          </Field>
        </div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- reaction roles

function ReactionRolesSection({ realmId, canManage }: { realmId: string; canManage: boolean }) {
  const qc = useQueryClient();
  const roles = useQuery({ queryKey: reactionRolesKey(realmId), queryFn: () => fetchReactionRoles(realmId) });
  const [busy, setBusy] = useState<string | null>(null);

  const remove = async (row: ReactionRole) => {
    setBusy(row.id);
    try {
      await deleteReactionRole(row.id);
      await qc.invalidateQueries({ queryKey: reactionRolesKey(realmId) });
      toast.success(`${row.emoji} no longer grants a role`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't remove that reaction role");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel
      title="Reaction roles"
      description="Reacting to a message with the emoji grants the role; un-reacting takes it back. Set one up from a message's ⋯ menu → Reaction roles."
    >
      <ul className="space-y-2">
        {(roles.data ?? []).map((row) => (
          <li key={row.id} className="flex items-center gap-3 rounded-2xl border border-divider bg-foreground/[0.03] p-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-overlay/30 text-lg">{row.emoji}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold capitalize">Grants {row.role === "mod" ? "Moderator" : "Member"}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                Message {row.message_id.slice(0, 8)} · added {new Date(row.created_at).toLocaleDateString()}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canManage || busy === row.id}
              className="h-10 shrink-0 border-divider bg-foreground/5"
              onClick={() => void remove(row)}
            >
              Remove
            </Button>
          </li>
        ))}
        {(roles.data ?? []).length === 0 && (
          <EmptyState>
            No reaction roles yet. Open a message in the realm and pick “Reaction roles” to attach one.
          </EmptyState>
        )}
      </ul>
    </Panel>
  );
}

