import { createFileRoute } from "@tanstack/react-router";
import { RealmPageShell } from "@/components/realms/RealmPageShell";
import { RealmBotsSheet } from "@/components/bots/RealmBotsSheet";
import { useRealmPageData } from "@/lib/realm-page";
import { displayRoomName, type RealmRoom } from "@/lib/realms";

export const Route = createFileRoute("/_app/r/$slug_/bots")({
  head: ({ params }) => ({ meta: [{ title: `Bots · ${params.slug} · RIZZ` }] }),
  component: RealmBotsPage,
});

/**
 * /r/$slug/bots — the realm's bots and integrations as a screen.
 *
 * RealmBotsSheet already renders a body-only `embedded` mode (the settings
 * page uses it); this page is that same body inside the full-screen shell, so
 * there is one bots UI, not two.
 */
function RealmBotsPage() {
  const { slug } = Route.useParams();
  const { user, realm, rooms, myRole, canModerate } = useRealmPageData(slug);
  const c = realm.data;

  return (
    <RealmPageShell
      title="Bots"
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
        <RealmBotsSheet
          embedded
          open
          onOpenChange={() => {
            // The page owns the screen; the embedded body never opens a sheet.
          }}
          realmId={c.id}
          realmName={c.name}
          rooms={(rooms.data ?? []) as RealmRoom[]}
          isOwner={myRole === "owner" || c.owner_id === user?.id}
          canModerate={
            canModerate || myRole === "owner" || myRole === "mod" || c.owner_id === user?.id
          }
        />
      )}
    </RealmPageShell>
  );
}
