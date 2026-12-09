import { supabase } from "@/integrations/supabase/client";
import { untypedFrom } from "@/lib/untyped-db";

/** Starting accent for a new realm — also the accent picker's first colour. */
export const DEFAULT_REALM_ACCENT = "#c9ff3d";

/**
 * A realm or channel name safe to show. Rows created before name checks could
 * be "...", "," or an empty string; those read as an untitled room instead.
 */
export function displayRoomName(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  return trimmed && /[\p{L}\p{N}]/u.test(trimmed) ? trimmed : "Untitled room";
}

export type Realm = {
  id: string;
  slug: string;
  name: string;
  topic: string | null;
  icon_url: string | null;
  /** Wide discovery cover. GIF/WebP animate; null means no cover. */
  cover_url: string | null;
  accent_color: string | null;
  kind: "text" | "announcement" | "drops" | "voice";
  is_public: boolean;
  member_count: number;
  owner_id: string;
  created_at: string;
  updated_at: string;
  owner?: { username: string; display_name: string | null; avatar_url: string | null };
};

export type RealmMessage = {
  id: string;
  realm_id: string;
  /** Set when the message lives in a room rather than the realm's main channel. */
  realm_room_id?: string | null;
  /** Set when the message is a voice note. */
  audio_url?: string | null;
  /** Null on a bot message: bots have no user account. */
  sender_id: string | null;
  /** Set only on a bot message. */
  bot_id?: string | null;
  bot?: { id: string; name: string; avatar_url: string | null; is_builtin: boolean } | null;
  /** Set only on a realm webhook-bot message (pending migration column). */
  webhook_bot_id?: string | null;
  webhook_meta?: { name?: string; avatar_url?: string } | null;
  /** Discord-style embed cards (pending migration column, max 10). */
  embeds?: import("@/lib/embeds").EmbedData[] | null;
  body: string;
  created_at: string;
  reply_to: string | null;
  attachment_url: string | null;
  sender?: {
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    accent_color: string | null;
  };
};

export type RealmMember = {
  realm_id: string;
  user_id: string;
  role: "owner" | "mod" | "member";
  joined_at: string;
  profile?: {
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    accent_color: string | null;
  };
};

export type RealmInvitePreview = {
  status: "valid" | "already_member" | "expired" | "limit_reached" | "invalid" | "banned";
  realm_id: string | null;
  realm_name: string | null;
  topic: string | null;
  icon_url: string | null;
  accent_color: string | null;
  member_count: number | null;
};

/**
 * A room's kind. `forum` is a room like any other, but the realm page renders
 * the forum surface in its place: threads, tags, statuses and templates instead
 * of a message list.
 */
export type RealmRoomKind = "text" | "announcement" | "voice" | "forum";

export type RealmRoom = {
  id: string;
  realm_id: string;
  name: string;
  kind: RealmRoomKind;
  topic: string | null;
  position: number;
  is_default: boolean;
  /** "Mods only": everyone can read, only owner/admins/mods can write or join. */
  mods_only: boolean;
  /** Seconds between messages for a normal member; 0 is off. */
  slowmode_seconds?: number;
  /** Hidden from members who lack the "view private channels" permission. */
  is_private?: boolean;
  /** Owner-made heading this channel sits under; null means its kind's group. */
  category_id?: string | null;
  created_at: string;
};

/** A custom channel heading an owner made for a realm ("WELCOME", "GAMING"). */
export type RealmCategory = {
  id: string;
  realm_id: string;
  name: string;
  position: number;
};

export type RealmRole = "owner" | "mod" | "member";

const REALM_OWNER_SELECT = "owner:profiles!realms_owner_id_fkey(username,display_name,avatar_url)";
const MESSAGE_SENDER_SELECT =
  "sender:profiles!messages_author_id_fkey(username,display_name,avatar_url,accent_color)";
// Bot messages carry no sender, so the chat joins the bot row for the name and
// avatar it renders next to a BOT badge.
const MESSAGE_BOT_SELECT = "bot:bots!messages_bot_id_fkey(id,name,avatar_url,is_builtin)";

export async function fetchRealms() {
  const { data, error } = await supabase
    .from("realms")
    .select(`*, ${REALM_OWNER_SELECT}`)
    .order("member_count", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as Realm[];
}

export async function fetchRealmBySlug(slug: string) {
  const { data, error } = await supabase
    .from("realms")
    .select(`*, ${REALM_OWNER_SELECT}`)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return (data ?? null) as Realm | null;
}

export async function fetchRealmMessages(realmId: string, limit = 100) {
  const { data, error } = await supabase
    .from("messages")
    .select(`*, ${MESSAGE_SENDER_SELECT}, ${MESSAGE_BOT_SELECT}`)
    .eq("realm_id", realmId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  // `messages.bot_id` and the bots relation are added by the realm-bots
  // migration; the generated Supabase types still predate them.
  return ((data ?? []) as unknown as RealmMessage[]).reverse();
}

/** One message by id, used when a quoted original is outside the loaded window. */
export async function fetchRealmMessageById(messageId: string) {
  const { data, error } = await supabase
    .from("messages")
    .select(`*, ${MESSAGE_SENDER_SELECT}, ${MESSAGE_BOT_SELECT}`)
    .eq("id", messageId)
    .maybeSingle();
  if (error) throw error;
  return (data ?? null) as unknown as RealmMessage | null;
}

export async function sendRealmMessage(
  realmId: string,
  senderId: string,
  body: string,
  attachmentUrl?: string | null,
  replyToId?: string | null,
  card?: import("@/integrations/supabase/types").Database["public"]["Tables"]["messages"]["Insert"]["card"],
): Promise<RealmMessage> {
  const { data, error } = await supabase
    .from("messages")
    .insert({
      realm_id: realmId,
      sender_id: senderId,
      body,
      ...(attachmentUrl ? { attachment_url: attachmentUrl } : {}),
      ...(replyToId ? { reply_to: replyToId } : {}),
      ...(card ? { card } : {}),
    })
    .select(`*, ${MESSAGE_SENDER_SELECT}, ${MESSAGE_BOT_SELECT}`)
    .single();
  if (error) throw error;
  return data as unknown as RealmMessage;
}

/**
 * Membership changes what the emoji picker may offer (join a realm, gain its
 * emoji; leave it, lose them), so the cached answer is dropped here instead of
 * waiting out its stale window.
 */
const EMOJI_QUERY_KEYS = [
  ["available-emojis"],
  ["emoji-lookup"],
  ["joined-realms"],
  ["shared-emoji"],
];

async function forgetEmojiCache() {
  const { getQueryClient } = await import("@/lib/query-client");
  const qc = getQueryClient();
  if (!qc) return;
  for (const queryKey of EMOJI_QUERY_KEYS) void qc.invalidateQueries({ queryKey });
}

export async function joinRealm(realmId: string, userId: string) {
  const { error } = await supabase
    .from("realm_members")
    .insert({ realm_id: realmId, user_id: userId });
  if (error && !error.message.includes("duplicate")) throw error;
  await forgetEmojiCache();
}

export async function leaveRealm(realmId: string, userId: string) {
  await supabase.from("realm_members").delete().eq("realm_id", realmId).eq("user_id", userId);
  await forgetEmojiCache();
}

export async function isRealmMember(realmId: string, userId: string) {
  const { data } = await supabase
    .from("realm_members")
    .select("user_id")
    .eq("realm_id", realmId)
    .eq("user_id", userId)
    .maybeSingle();
  return !!data;
}

export async function createRealmSecure(input: {
  name: string;
  topic?: string;
  kind?: "text" | "announcement" | "voice" | "drops";
  accent_color?: string;
  is_public?: boolean;
}) {
  const { data, error } = await supabase.rpc("create_realm_secure", {
    _name: input.name,
    _topic: input.topic,
    _accent_color: input.accent_color ?? "#c9ff3d",
    _kind: input.kind ?? "text",
    _is_public: input.is_public ?? true,
  });
  if (error) throw error;
  const realmId = data as string;
  const { data: created, error: fetchError } = await supabase
    .from("realms")
    .select(`*, ${REALM_OWNER_SELECT}`)
    .eq("id", realmId)
    .single();
  if (fetchError) throw fetchError;
  return created as Realm;
}

// Back-compat wrapper for direct inserts (RLS still limits to the owner).
export async function createRealm(input: {
  owner_id: string;
  name: string;
  slug: string;
  topic?: string;
  kind?: "text" | "announcement" | "voice" | "drops";
  accent_color?: string;
  is_public?: boolean;
}) {
  const { data, error } = await supabase.from("realms").insert(input).select().single();
  if (error) throw error;
  return data as Realm;
}

export async function joinRealmPublic(realmId: string): Promise<"joined" | RealmRole> {
  const { data, error } = await supabase.rpc("join_realm", { _realm_id: realmId });
  if (error) throw error;
  await forgetEmojiCache();
  return data as string as "joined" | RealmRole;
}

export async function leaveRealmSecure(realmId: string) {
  const { error } = await supabase.rpc("leave_realm", { _realm_id: realmId });
  if (error) throw error;
  await forgetEmojiCache();
}

export async function createRealmInvite(input: {
  realmId: string;
  expiresInDays?: number | null;
  maxUses?: number | null;
}) {
  const expiresAt =
    input.expiresInDays && input.expiresInDays > 0
      ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000).toISOString()
      : undefined;
  const { data, error } = await supabase.rpc("create_realm_invite", {
    _realm_id: input.realmId,
    _expires_at: expiresAt,
    _max_uses: input.maxUses ?? undefined,
  });
  if (error) throw error;
  return data as string;
}

/**
 * Pulls the invite code out of whatever was pasted: a bare code or a full
 * `/join-realm/<code>` link, with query strings and trailing slashes included.
 */
export function extractRealmInviteCode(value: string): string {
  const input = value.trim();
  if (!input) return "";
  const withoutQuery = input.split(/[?#]/, 1)[0];
  const lastSegment = withoutQuery.split("/").filter(Boolean).at(-1) ?? input;
  try {
    return decodeURIComponent(lastSegment)
      .replace(/[^a-z0-9]/gi, "")
      .toLowerCase();
  } catch {
    return lastSegment.replace(/[^a-z0-9]/gi, "").toLowerCase();
  }
}

export async function previewRealmInvite(code: string): Promise<RealmInvitePreview> {
  const { data, error } = await supabase.rpc("preview_realm_invite", { _code: code });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return (row ?? {
    status: "invalid",
    realm_id: null,
    realm_name: null,
    topic: null,
    icon_url: null,
    accent_color: null,
    member_count: null,
  }) as RealmInvitePreview;
}

export async function acceptRealmInvite(code: string): Promise<string> {
  const { data, error } = await supabase.rpc("accept_realm_invite", { _code: code });
  if (error) throw error;
  return data as string;
}

export async function revokeRealmInvite(inviteId: string) {
  const { error } = await supabase.rpc("revoke_realm_invite", { _invite_id: inviteId });
  if (error) throw error;
}

export async function updateRealm(input: {
  realmId: string;
  name?: string;
  topic?: string;
  iconUrl?: string;
  accentColor?: string;
  isPublic?: boolean;
}) {
  const { error } = await supabase.rpc("update_realm", {
    _realm_id: input.realmId,
    _name: input.name,
    _topic: input.topic,
    _icon_url: input.iconUrl,
    _accent_color: input.accentColor,
    _is_public: input.isPublic,
  });
  if (error) throw error;
}

export async function deleteRealm(realmId: string) {
  const { error } = await supabase.rpc("delete_realm", { _realm_id: realmId });
  if (error) throw error;
}

export async function realmRoleOf(realmId: string, userId: string): Promise<RealmRole | null> {
  const { data, error } = await supabase.rpc("realm_role_of", { _realm: realmId, _user: userId });
  if (error) throw error;
  return data as string | null as RealmRole | null;
}

export async function listRealmMembers(realmId: string) {
  const { data, error } = await supabase
    .from("realm_members")
    .select(
      "realm_id, user_id, role, joined_at, profile:profiles!realm_members_user_id_fkey(username,display_name,avatar_url,accent_color)",
    )
    .eq("realm_id", realmId)
    .order("joined_at");
  if (error) throw error;
  return (data ?? []) as RealmMember[];
}

// ---------- Realm rooms ----------

export async function fetchRealmRooms(realmId: string): Promise<RealmRoom[]> {
  const { data, error } = await supabase
    .from("realm_rooms")
    .select("*")
    .eq("realm_id", realmId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as RealmRoom[];
}

export async function createRealmRoom(input: {
  realmId: string;
  name: string;
  kind: RealmRoomKind;
  topic?: string;
  /** Omitted when the caller has no category list (pre-migration database). */
  categoryId?: string | null;
}) {
  // Untyped so the pending `category_id` column exists for TypeScript before
  // the generated Supabase types are refreshed; only sent when it is set, so a
  // database without the categories migration still creates channels.
  const { data, error } = await untypedFrom(supabase)("realm_rooms")
    .insert({
      realm_id: input.realmId,
      name: input.name,
      kind: input.kind,
      topic: input.topic || null,
      ...(input.categoryId ? { category_id: input.categoryId } : {}),
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as RealmRoom;
}

/** Custom channel headings. Empty when the categories migration is not applied. */
export async function fetchRealmCategories(realmId: string): Promise<RealmCategory[]> {
  try {
    const { data, error } = await untypedFrom(supabase)("realm_room_categories")
      .select("id, realm_id, name, position")
      .eq("realm_id", realmId)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw error;
    return ((data ?? []) as RealmCategory[]).sort((a, b) => a.position - b.position);
  } catch {
    // No migration yet: the channel page keeps its built-in kind headings.
    return [];
  }
}

export async function createRealmCategory(input: {
  realmId: string;
  name: string;
  position?: number;
}): Promise<RealmCategory> {
  const { data, error } = await untypedFrom(supabase)("realm_room_categories")
    .insert({
      realm_id: input.realmId,
      name: input.name.trim(),
      position: input.position ?? 0,
    })
    .select("id, realm_id, name, position")
    .single();
  if (error) throw error;
  return data as RealmCategory;
}

export async function renameRealmCategory(categoryId: string, name: string) {
  const { error } = await untypedFrom(supabase)("realm_room_categories")
    .update({ name: name.trim() })
    .eq("id", categoryId);
  if (error) throw error;
}

/** Deleting a heading keeps its channels, which fall back to their kind group. */
export async function deleteRealmCategory(categoryId: string) {
  const { error } = await untypedFrom(supabase)("realm_room_categories")
    .delete()
    .eq("id", categoryId);
  if (error) throw error;
}

/** Renames a channel, edits its topic or moves it under a heading. */
export async function updateRealmRoom(input: {
  roomId: string;
  name?: string;
  topic?: string | null;
  categoryId?: string | null;
}) {
  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.topic !== undefined) patch.topic = input.topic?.trim() || null;
  if (input.categoryId !== undefined) patch.category_id = input.categoryId;
  if (Object.keys(patch).length === 0) return;
  const { error } = await untypedFrom(supabase)("realm_rooms").update(patch).eq("id", input.roomId);
  if (error) throw error;
}

/** Writes a whole new order in one pass (positions are what the list sorts by). */
export async function reorderRealmRooms(realmId: string, orderedIds: string[]) {
  const results = await Promise.all(
    orderedIds.map((id, position) =>
      untypedFrom(supabase)("realm_rooms")
        .update({ position })
        .eq("id", id)
        .eq("realm_id", realmId),
    ),
  );
  const failed = results.find((result) => result?.error);
  if (failed?.error) throw failed.error;
}

export async function deleteRealmRoom(roomId: string) {
  const { error } = await supabase.from("realm_rooms").delete().eq("id", roomId);
  if (error) throw error;
}

/**
 * Flips a channel's "Mods only" switch. The RPC re-checks the caller's role
 * server-side and empties a newly locked voice channel of non-mods.
 */
export async function setRealmRoomLock(roomId: string, locked: boolean): Promise<boolean> {
  const { data, error } = await (supabase.rpc as any)("set_realm_room_lock", {
    _room_id: roomId,
    _locked: locked,
  });
  if (error) throw error;
  return data === true;
}

export async function fetchRealmRoomMessages(roomId: string, limit = 100) {
  const { data, error } = await supabase
    .from("messages")
    .select(`*, ${MESSAGE_SENDER_SELECT}, ${MESSAGE_BOT_SELECT}`)
    .eq("realm_room_id", roomId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data ?? []) as unknown as RealmMessage[]).reverse();
}

export async function sendRealmRoomMessage(
  roomId: string,
  senderId: string,
  body: string,
  attachmentUrl?: string | null,
  replyToId?: string | null,
  card?: import("@/integrations/supabase/types").Database["public"]["Tables"]["messages"]["Insert"]["card"],
  realmIdHint?: string,
): Promise<RealmMessage> {
  // Callers that already know the realm (the realm page) pass it so the send
  // is a single insert instead of lookup-then-insert.
  let realmId = realmIdHint;
  if (!realmId) {
    const { data: room, error: roomError } = await supabase
      .from("realm_rooms")
      .select("realm_id")
      .eq("id", roomId)
      .maybeSingle();
    if (roomError) throw roomError;
    if (!room) throw new Error("Room not found");
    realmId = room.realm_id;
  }
  const { data, error } = await supabase
    .from("messages")
    .insert({
      realm_id: realmId,
      realm_room_id: roomId,
      sender_id: senderId,
      body,
      ...(attachmentUrl ? { attachment_url: attachmentUrl } : {}),
      ...(replyToId ? { reply_to: replyToId } : {}),
      ...(card ? { card } : {}),
    })
    .select(`*, ${MESSAGE_SENDER_SELECT}, ${MESSAGE_BOT_SELECT}`)
    .single();
  if (error) throw error;
  return data as unknown as RealmMessage;
}

export async function kickRealmMember(realmId: string, userId: string) {
  const { error } = await supabase.rpc("kick_realm_member", {
    _realm_id: realmId,
    _user_id: userId,
  });
  if (error) throw error;
}

export async function banRealmMember(realmId: string, userId: string, reason?: string) {
  const { error } = await supabase.rpc("ban_realm_member", {
    _realm_id: realmId,
    _user_id: userId,
    _reason: reason?.trim() || undefined,
  });
  if (error) throw error;
}

export async function unbanRealmMember(realmId: string, userId: string) {
  const { error } = await supabase.rpc("unban_realm_member", {
    _realm_id: realmId,
    _user_id: userId,
  });
  if (error) throw error;
}

export async function setRealmMemberRole(realmId: string, userId: string, role: "member" | "mod") {
  const { error } = await supabase.rpc("set_realm_member_role", {
    _realm_id: realmId,
    _user_id: userId,
    _role: role,
  });
  if (error) throw error;
}
