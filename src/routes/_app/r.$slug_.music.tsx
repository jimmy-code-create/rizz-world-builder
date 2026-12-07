import { createFileRoute } from "@tanstack/react-router";
import { Music } from "lucide-react";
import { RealmPageShell } from "@/components/realms/RealmPageShell";
import { RealmMusicBody } from "@/components/realms/RealmMusicHub";
import { useRealmPageData } from "@/lib/realm-page";
import { displayRoomName } from "@/lib/realms";

export const Route = createFileRoute("/_app/r/$slug_/music")({
  validateSearch: (search: Record<string, unknown>): { room?: string } => ({
    room: typeof search.room === "string" && search.room ? search.room : undefined,
  }),
  head: ({ params }) => ({ meta: [{ title: `Music · ${params.slug} · RIZZ` }] }),
  component: RealmMusicPage,
});

/**
 * /r/$slug/music?room=<voice room> — the MUSIC BOT hub as a screen.
 *
 * Same queue, transport and queue sheet as the old bottom sheet; the screen is
 * now addressable, so a link can drop someone straight into the call's music.
 */
function RealmMusicPage() {
  const { slug } = Route.useParams();
  const { room } = Route.useSearch();
  const { realm, rooms } = useRealmPageData(slug);
  const c = realm.data;
  const voiceRooms = (rooms.data ?? []).filter((entry) => entry.kind === "voice");
  const voiceRoom = voiceRooms.find((entry) => entry.id === room) ?? voiceRooms[0] ?? null;

  return (
    <RealmPageShell
      title="Music"
      subtitle={
        voiceRoom
          ? `${displayRoomName(voiceRoom.name)} · ${c ? displayRoomName(c.name) : ""}`
          : undefined
      }
      backTo="/r/$slug"
      backParams={{ slug }}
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
          <Music className="mx-auto h-8 w-8 text-muted-foreground/60" aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-bold">No voice channels yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            MUSIC BOT sings inside a voice channel. Create one in {displayRoomName(c.name)} to
            queue a song.
          </p>
        </div>
      ) : (
        <RealmMusicBody
          realmId={c.id}
          roomId={voiceRoom.id}
          roomName={displayRoomName(voiceRoom.name)}
        />
      )}
    </RealmPageShell>
  );
}
