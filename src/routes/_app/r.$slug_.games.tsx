import { createFileRoute } from "@tanstack/react-router";
import { Gamepad2 } from "lucide-react";
import { RealmPageShell, useRealmPageBack } from "@/components/realms/RealmPageShell";
import { RealmGamesBody } from "@/components/realms/RealmGamesHub";
import { useRealmPageData } from "@/lib/realm-page";
import { displayRoomName } from "@/lib/realms";

export const Route = createFileRoute("/_app/r/$slug_/games")({
  validateSearch: (search: Record<string, unknown>): { room?: string } => ({
    room: typeof search.room === "string" && search.room ? search.room : undefined,
  }),
  head: ({ params }) => ({ meta: [{ title: `Games · ${params.slug} · RIZZ` }] }),
  component: RealmGamesPage,
});

/**
 * /r/$slug/games?room=<voice room> — the Games hub as a screen.
 *
 * The voice bar passes its room in the URL, so the screen is shareable and the
 * phone back button returns to the call. A deep link without a room lands on
 * the first voice channel; a realm with none says so instead of rendering an
 * empty catalog.
 */
function RealmGamesPage() {
  const { slug } = Route.useParams();
  const { room } = Route.useSearch();
  const { realm, rooms } = useRealmPageData(slug);
  const leave = useRealmPageBack("/r/$slug", { slug });
  const c = realm.data;
  const voiceRooms = (rooms.data ?? []).filter((entry) => entry.kind === "voice");
  const voiceRoom = voiceRooms.find((entry) => entry.id === room) ?? voiceRooms[0] ?? null;

  return (
    <RealmPageShell
      title="Games"
      subtitle={
        voiceRoom ? `${displayRoomName(voiceRoom.name)} · ${c ? displayRoomName(c.name) : ""}` : undefined
      }
      backTo="/r/$slug"
      backParams={{ slug }}
      width="wide"
    >
      {realm.isLoading || rooms.isLoading ? (
        <div className="h-64 animate-pulse rounded-3xl glass" aria-busy="true" />
      ) : !c ? (
        <div className="py-16 text-center">
          <h2 className="font-display text-xl font-bold">Realm not found</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            That room may have been deleted or renamed.
          </p>
        </div>
      ) : !voiceRoom ? (
        <div className="rounded-3xl border border-divider glass p-8 text-center">
          <Gamepad2 className="mx-auto h-8 w-8 text-muted-foreground/60" aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-bold">No voice channels yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            GAME BOT plays inside a voice channel. Create one in {displayRoomName(c.name)} to start
            a game.
          </p>
        </div>
      ) : (
        <RealmGamesBody
          realmId={c.id}
          roomId={voiceRoom.id}
          roomName={displayRoomName(voiceRoom.name)}
          onClose={leave}
        />
      )}
    </RealmPageShell>
  );
}
