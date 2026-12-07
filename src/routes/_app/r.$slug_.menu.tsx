import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { RealmPageShell } from "@/components/realms/RealmPageShell";
import { RealmMenuContent } from "@/components/realms/RealmServerMenu";
import { useRealmPageData } from "@/lib/realm-page";
import { createRealmInvite, displayRoomName } from "@/lib/realms";
import { usePresenceMap } from "@/lib/presence";
import { toast } from "@/lib/toast";
import { goRealmPage } from "@/lib/realm-page-transition";

export const Route = createFileRoute("/_app/r/$slug_/menu")({
  head: ({ params }) => ({ meta: [{ title: `Server menu · ${params.slug} · RIZZ` }] }),
  component: RealmMenuPage,
});

/**
 * /r/$slug/menu — the realm server menu as its own screen.
 *
 * Discord opens the same menu as a screen behind the server icon; this used to
 * be a long-press sheet, which phone back could not close. The quick actions
 * still open their own sheets (levels, members, search) on top of the realm.
 */
function RealmMenuPage() {
  const { slug } = Route.useParams();
  const nav = useNavigate();
  const { user, realm, members, myRole, canModerate } = useRealmPageData(slug);
  const c = realm.data;
  const memberRows = members.data ?? [];
  const presence = usePresenceMap(memberRows.map((member) => member.user_id));
  const onlineCount = memberRows.filter(
    (member) => presence.statusOf(member.user_id) !== "offline",
  ).length;
  const allowed = canModerate || myRole === "owner" || myRole === "mod" || c?.owner_id === user?.id;

  const copyInvite = async () => {
    if (!c) return;
    try {
      const code = await createRealmInvite({ realmId: c.id, expiresInDays: 7 });
      await navigator.clipboard.writeText(`${window.location.origin}/join-realm/${code}`);
      toast.success("7-day invite link copied");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't copy the invite");
    }
  };

  const openPanel = (panel: "search" | "levels" | "members" | "channels") => {
    goRealmPage(() =>
      nav({ to: "/r/$slug", params: { slug }, search: { panel } }),
    );
  };

  return (
    <RealmPageShell
      title="Server menu"
      subtitle={c ? displayRoomName(c.name) : undefined}
      backTo="/r/$slug"
      backParams={{ slug }}
    >
      {realm.isLoading ? (
        <div className="h-64 animate-pulse rounded-3xl glass" aria-busy="true" />
      ) : !c ? (
        <div className="py-16 text-center">
          <h2 className="font-display text-xl font-bold">Realm not found</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            That room may have been deleted or renamed.
          </p>
        </div>
      ) : (
        <RealmMenuContent
          realmName={displayRoomName(c.name)}
          realmIconUrl={c.icon_url}
          realmAccent={c.accent_color}
          memberCount={c.member_count}
          onlineCount={onlineCount}
          canModerate={allowed}
          onSearch={() => openPanel("search")}
          onInvite={() => void copyInvite()}
          onLevels={() => openPanel("levels")}
          onMembers={() => openPanel("members")}
          onSettings={() =>
            goRealmPage(() =>
              nav({ to: "/r/$slug/settings", params: { slug }, search: {} }),
            )
          }
          onManageChannels={() => openPanel("channels")}
          onEdit={
            allowed
              ? () => goRealmPage(() => nav({ to: "/r/$slug/edit", params: { slug } }))
              : undefined
          }
          onBots={
            allowed
              ? () => goRealmPage(() => nav({ to: "/r/$slug/bots", params: { slug } }))
              : undefined
          }
        />
      )}
    </RealmPageShell>
  );
}
