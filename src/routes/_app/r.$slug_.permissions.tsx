import { createFileRoute } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { RealmPageShell } from "@/components/realms/RealmPageShell";
import { ChannelPermissionsBody } from "@/components/realms/ChannelPermissionsSheet";
import { useRealmPageData } from "@/lib/realm-page";
import { displayRoomName } from "@/lib/realms";
import type { ReactionsMode } from "@/lib/realm-permissions";

export const Route = createFileRoute("/_app/r/$slug_/permissions")({
  head: ({ params }) => ({
    meta: [{ title: `Channels & permissions · ${params.slug} · RIZZ` }],
  }),
  component: ChannelPermissionsPage,
});

/**
 * /r/$slug/permissions — channel permissions as a deep-linkable screen.
 *
 * The body is the same ChannelPermissionsBody the realm chat and the settings
 * page already used; only the sheet around it is gone.
 */
function ChannelPermissionsPage() {
  const { slug } = Route.useParams();
  const { user, realm, rooms, myRole, canModerate } = useRealmPageData(slug);
  const c = realm.data;

  if (realm.isLoading) {
    return (
      <RealmPageShell
        title="Channels & permissions"
        backTo="/r/$slug"
        backParams={{ slug }}
      >
        <div className="h-64 animate-pulse rounded-3xl glass" aria-busy="true" />
      </RealmPageShell>
    );
  }

  if (!c) {
    return (
      <RealmPageShell
        title="Channels & permissions"
        backTo="/r/$slug"
        backParams={{ slug }}
      >
        <div className="py-16 text-center">
          <h2 className="font-display text-xl font-bold">Realm not found</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            That room may have been deleted or renamed.
          </p>
        </div>
      </RealmPageShell>
    );
  }

  const allowed =
    canModerate || myRole === "owner" || myRole === "mod" || c.owner_id === user?.id;
  const reactionsMode =
    ((c as { reactions_mode?: ReactionsMode | null }).reactions_mode ?? "everyone") as ReactionsMode;

  return (
    <RealmPageShell
      title="Channels & permissions"
      subtitle={displayRoomName(c.name)}
      backTo="/r/$slug"
      backParams={{ slug }}
    >
      <div className="mb-4 flex items-start gap-2 rounded-2xl border border-divider bg-foreground/[0.03] p-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="min-w-0 text-[11px] leading-relaxed text-muted-foreground">
          Pick a channel, then choose who may send messages and who may add reactions there. The
          server enforces both rules; owners and moderators always keep full access.
        </p>
      </div>
      <ChannelPermissionsBody
        realmId={c.id}
        realmName={c.name}
        ownerId={c.owner_id}
        rooms={rooms.data ?? []}
        canModerate={allowed}
        realmReactionsMode={reactionsMode}
        active
      />
    </RealmPageShell>
  );
}
