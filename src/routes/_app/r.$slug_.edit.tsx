import { createFileRoute } from "@tanstack/react-router";
import { RealmPageShell, useRealmPageBack } from "@/components/realms/RealmPageShell";
import { EditRealmForm } from "@/components/realms/EditRealmSheet";
import { useRealmPageData } from "@/lib/realm-page";
import { displayRoomName } from "@/lib/realms";

export const Route = createFileRoute("/_app/r/$slug_/edit")({
  head: ({ params }) => ({ meta: [{ title: `Edit realm · ${params.slug} · RIZZ` }] }),
  component: EditRealmPage,
});

/** /r/$slug/edit — the Edit realm flow as its own screen, not a bottom sheet. */
function EditRealmPage() {
  const { slug } = Route.useParams();
  const { realm } = useRealmPageData(slug);
  const leave = useRealmPageBack("/r/$slug", { slug });
  const c = realm.data;

  return (
    <RealmPageShell
      title="Edit realm"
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
        <EditRealmForm
          realm={{
            id: c.id,
            slug: c.slug ?? slug,
            name: c.name,
            topic: c.topic ?? null,
            icon_url: c.icon_url ?? null,
          }}
          onSaved={leave}
          onCancel={leave}
        />
      )}
    </RealmPageShell>
  );
}
