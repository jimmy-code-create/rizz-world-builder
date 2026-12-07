import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchRealmBySlug,
  fetchRealmRooms,
  listRealmMembers,
  type Realm,
} from "@/lib/realms";
import { useMyRealmRole } from "@/lib/realm-permissions";
import { canModerateRealm } from "@/lib/realm-roles";
import { useAuth } from "@/lib/auth";

/**
 * The data every realm flow page needs, loaded by slug.
 *
 * These pages are deep-linkable, so they cannot rely on the realm chat having
 * been opened first — each one fetches the realm, its channels, its members and
 * the viewer's role itself. Queries share the realm chat's cache keys, so
 * arriving from the chat is instant and leaving refreshes the same rows.
 */
export function useRealmPageData(slug: string) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const realm = useQuery({
    queryKey: ["realm", slug],
    queryFn: () => fetchRealmBySlug(slug),
    // A flow opened from the rooms list already has the realm row in cache.
    // Seed it so the page paints (and its channels/members start loading) in
    // the same tick instead of waiting a round trip for the id.
    placeholderData: () =>
      (qc.getQueryData<Realm[]>(["realms"]) ?? []).find((row) => row.slug === slug),
    staleTime: 5 * 60_000,
  });
  const realmId = realm.data?.id;

  const rooms = useQuery({
    queryKey: ["realm-rooms", realmId],
    enabled: !!realmId,
    queryFn: () => fetchRealmRooms(realmId!),
    // Realtime in the chat keeps these current; a refocus does not need a fetch.
    staleTime: 60_000,
  });

  const members = useQuery({
    queryKey: ["realm-members", realmId],
    enabled: !!realmId,
    queryFn: () => listRealmMembers(realmId!),
    staleTime: 60_000,
  });

  const roleQuery = useMyRealmRole(realmId ?? null);
  const myRole =
    roleQuery.role ??
    (members.data ?? []).find((member) => member.user_id === user?.id)?.role ??
    (realm.data?.owner_id && realm.data.owner_id === user?.id ? "owner" : null);
  const canModerate = canModerateRealm(myRole, realm.data?.owner_id, user?.id);

  return { user, realm, rooms, members, myRole, canModerate };
}
