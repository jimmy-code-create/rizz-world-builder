import type { PostMusic } from "@/lib/post-music";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Badge } from "@/lib/badges";
import { startTrace } from "@/lib/upload-trace";
import { parseExternalReelLink, type ExternalReelPlatform } from "@/lib/external-reels";
import { validatePostImages } from "@/lib/post-quality";
import { createPoll } from "@/lib/polls";
import { awardRizz, RIZZ_RULES } from "@/lib/rizz";

export type FeedPost = {
  id: string;
  author_id: string;
  caption: string | null;
  media_url: string | null;
  media_urls?: string[];
  moderation_status?: string;
  moderation_reason?: string | null;
  moderation_rule?: string | null;
  media_type: "image" | "video" | "none" | null;
  like_count: number;
  comment_count: number;
  reaction_count: number;
  created_at: string;
  is_pinned?: boolean;
  visibility?: "public" | "close_friends";
  quote_post_id?: string | null;
  /** Root post of a thread; null for a standalone post or the root itself. */
  thread_id?: string | null;
  remix_of?: string | null;
  edited_at?: string | null;
  has_poll?: boolean;
  music?: unknown;
  location?: string | null;
  author: {
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    accent_color: string | null;
    verified_creator?: boolean;
    badges?: Badge[];
  } | null;
};

const FEED_COLS =
  "id, author_id, caption, media_url, media_urls, moderation_status, moderation_reason, moderation_rule, thread_id, media_type, like_count, comment_count, reaction_count, created_at, visibility, quote_post_id, remix_of, edited_at, music, location, author:profiles!posts_author_id_fkey(username, display_name, avatar_url, accent_color)";
const FEED_COLS_WITHOUT_COUNTS =
  "id, author_id, caption, media_url, media_urls, moderation_status, moderation_reason, moderation_rule, thread_id, media_type, reaction_count, created_at, visibility, quote_post_id, remix_of, edited_at, music, location, author:profiles!posts_author_id_fkey(username, display_name, avatar_url, accent_color)";

function isMissingCountColumn(error: { message?: string } | null) {
  const message = (error?.message ?? "").toLowerCase();
  return (message.includes("like_count") || message.includes("comment_count"))
    && (message.includes("does not exist") || message.includes("schema cache") || message.includes("column"));
}

/** Optional columns arrive with their own SQL migrations; the feed keeps
 *  loading without them until those have been applied. */
function isMissingOptionalColumn(error: { message?: string } | null, columns: string[]) {
  const message = (error?.message ?? "").toLowerCase();
  if (!(message.includes("does not exist") || message.includes("schema cache") || message.includes("column"))) {
    return false;
  }
  return columns.some((column) => message.includes(column));
}

async function countRows(table: "post_likes" | "post_comments", postId: string) {
  const source = (supabase.from as any)(table);
  let query = source.select("post_id", { count: "exact", head: true }).eq("post_id", postId);
  if (table === "post_comments") {
    const active = await query.is("deleted_at", null);
    if (!active.error) return active.count ?? 0;
    const message = String(active.error.message ?? "").toLowerCase();
    if (!message.includes("deleted_at") && !message.includes("schema cache")) throw active.error;
    query = source.select("post_id", { count: "exact", head: true }).eq("post_id", postId);
  }
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

async function hydrateMissingCounts<T extends { id: string; like_count?: number; comment_count?: number }>(rows: T[]) {
  const missing = rows.filter((row) => row.like_count == null || row.comment_count == null);
  if (!missing.length) return rows as (T & Pick<FeedPost, "like_count" | "comment_count">)[];
  const ids = missing.map((row) => row.id);
  const { data, error } = await (supabase.rpc as any)("get_post_counts", { _post_ids: ids });
  const counts = new Map<string, { like_count: number; comment_count: number }>();
  if (!error && Array.isArray(data)) {
    for (const row of data) counts.set(row.post_id, {
      like_count: Number(row.like_count ?? 0),
      comment_count: Number(row.comment_count ?? 0),
    });
  }
  const fallbackIds = ids.filter((id) => !counts.has(id));
  await Promise.all(fallbackIds.map(async (id) => {
    const [like_count, comment_count] = await Promise.all([
      countRows("post_likes", id),
      countRows("post_comments", id),
    ]);
    counts.set(id, { like_count, comment_count });
  }));
  return rows.map((row) => {
    const count = counts.get(row.id);
    return {
      ...row,
      like_count: row.like_count ?? count?.like_count ?? 0,
      comment_count: row.comment_count ?? count?.comment_count ?? 0,
    };
  }) as (T & Pick<FeedPost, "like_count" | "comment_count">)[];
}

async function queryFeedPosts<T extends { id: string; like_count?: number; comment_count?: number }>(
  query: (columns: string) => PromiseLike<{ data: unknown[] | null; error: { message?: string } | null }>,
) {
  let result = await query(FEED_COLS);
  if (isMissingCountColumn(result.error)) result = await query(FEED_COLS_WITHOUT_COUNTS);
  if (isMissingOptionalColumn(result.error, ["moderation_rule", "thread_id"])) {
    // Optional columns arrive with their own SQL migrations; hide the feature
    // until the migration lands instead of taking the whole feed down.
    result = await query(
      FEED_COLS_WITHOUT_COUNTS
        .replace(", moderation_rule", "")
        .replace(", thread_id", ""),
    );
  }
  if (result.error) throw result.error;
  return hydrateMissingCounts((result.data ?? []) as T[]);
}

export async function addVerifiedCreatorFlags<T extends { author_id: string; author: FeedPost["author"] }>(posts: T[]): Promise<T[]> {
  const authorIds = [...new Set(posts.map((post) => post.author_id).filter(Boolean))];
  if (!authorIds.length) return posts;

  const { data, error } = await supabase
    .from("user_badges")
    .select("user_id, badges!inner(id,slug,name,description,icon,color,rarity)")
    .in("user_id", authorIds);
  if (error) throw error;

  const badgesByUser = new Map<string, Badge[]>();
  for (const row of (data ?? []) as unknown as Array<{
    user_id: string;
    badges: Badge | Badge[] | null;
  }>) {
    const badge = Array.isArray(row.badges) ? row.badges[0] : row.badges;
    if (!badge) continue;
    const list = badgesByUser.get(row.user_id) ?? [];
    list.push(badge);
    badgesByUser.set(row.user_id, list);
  }
  const verifiedIds = new Set(
    [...badgesByUser.entries()]
      .filter(([, badges]) => badges.some((badge) => badge.slug === "verified" || badge.slug === "no-cap"))
      .map(([userId]) => userId),
  );
  return posts.map((post) => ({
    ...post,
    author: post.author
      ? {
          ...post.author,
          verified_creator: verifiedIds.has(post.author_id),
          badges: badgesByUser.get(post.author_id) ?? [],
        }
      : null,
  }));
}

export async function fetchFeed(limit = 30): Promise<FeedPost[]> {
  const data = await queryFeedPosts<FeedPost>((columns) => supabase
    .from("posts")
    .select(columns)
    .eq("moderation_status", "approved")
    .neq("media_type", "video")
    .order("created_at", { ascending: false })
    .limit(limit));
  return addVerifiedCreatorFlags(data);
}

/** Fetch a single post for quote-embeds. */
export async function fetchPostById(id: string): Promise<FeedPost | null> {
  const rows = await queryFeedPosts<FeedPost>((columns) => supabase.from("posts").select(columns).eq("id", id));
  if (!rows.length) return null;
  const [post] = await addVerifiedCreatorFlags(rows);
  return post;
}

/**
 * A thread: the root post plus every follow-up connected to it.
 *
 * A follow-up stores the root in `posts.thread_id`, so the whole story reads in
 * order on every part's page. Throws when the optional column has not been
 * migrated yet, and callers hide the rail rather than showing an empty thread.
 */
export async function fetchPostThread(post: Pick<FeedPost, "id" | "thread_id">): Promise<FeedPost[]> {
  const rootId = post.thread_id ?? post.id;
  const rows = await queryFeedPosts<FeedPost>((columns) => supabase
    .from("posts")
    .select(columns.replace("moderation_reason,", "moderation_reason, is_pinned, pinned_at,"))
    .or(`id.eq.${rootId},thread_id.eq.${rootId}`)
    .order("created_at", { ascending: true })
    .limit(25));
  return addVerifiedCreatorFlags(rows);
}

/**
 * Orders a feed page so a thread reads top-to-bottom instead of newest part
 * first. Follow-ups whose root is outside this page stay where they are and
 * show their own "thread" chip.
 */
export function groupFeedThreads(posts: FeedPost[]): FeedPost[] {
  const byRoot = new Map<string, FeedPost[]>();
  const rootIds = new Set<string>();
  for (const post of posts) {
    if (!post.thread_id) {
      rootIds.add(post.id);
      continue;
    }
    const list = byRoot.get(post.thread_id) ?? [];
    list.push(post);
    byRoot.set(post.thread_id, list);
  }
  const ordered: FeedPost[] = [];
  for (const post of posts) {
    if (post.thread_id && rootIds.has(post.thread_id)) continue;
    if (post.thread_id && !rootIds.has(post.thread_id)) {
      ordered.push(post);
      continue;
    }
    ordered.push(post);
    const parts = (byRoot.get(post.id) ?? []).slice().sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
    ordered.push(...parts);
  }
  return ordered;
}

/** Position of each post inside its thread, for the feed's "2/3" chip. */
export function threadPositions(posts: FeedPost[]): Map<string, { index: number; total: number }> {
  const byRoot = new Map<string, FeedPost[]>();
  for (const post of posts) {
    if (!post.thread_id) continue;
    const list = byRoot.get(post.thread_id) ?? [];
    list.push(post);
    byRoot.set(post.thread_id, list);
  }
  const positions = new Map<string, { index: number; total: number }>();
  for (const [rootId, parts] of byRoot) {
    const root = posts.find((post) => post.id === rootId);
    // Without the root on this page the chain's numbers would be a guess, so
    // the card shows a plain "Thread" chip instead.
    if (!root) continue;
    const chain = [root, ...parts].slice().sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
    if (chain.length < 2) continue;
    chain.forEach((post, index) => positions.set(post.id, { index: index + 1, total: chain.length }));
  }
  return positions;
}

export async function fetchUserPosts(userId: string): Promise<FeedPost[]> {
  const data = await queryFeedPosts<FeedPost>((columns) => supabase
    .from("posts")
    .select(columns.replace("edited_at,", "edited_at, is_pinned, pinned_at,"))
    .eq("author_id", userId)
    .order("is_pinned", { ascending: false })
    .order("pinned_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false }));
  return addVerifiedCreatorFlags(data);
}

export async function createPost(input: {
  authorId: string;
  caption: string;
  file?: File | null;
  files?: File[];
  externalSourceUrl?: string | null;
  kind?: "post" | "reel" | "story";
  visibility?: "public" | "close_friends";
  quotePostId?: string | null;
  /** Root post of a thread, when this row is a follow-up. */
  threadId?: string | null;
  /** Poll-only and quote-only posts have no caption of their own. */
  allowEmptyCaption?: boolean;
  remixOf?: string | null;
  music?: PostMusic | null;
  location?: string | null;
  onProgress?: (stage: "uploading" | "saving") => void;
}) {
  const files = input.files ?? (input.file ? [input.file] : []);
  if (input.files) validatePostImages(files);
  if (files.length > 1 && files.some((file) => !file.type.startsWith("image/"))) throw new Error("Only photos can be combined in a gallery.");
  const mediaPaths: string[] = [];
  const mediaUrls: string[] = [];
  const trace = startTrace(input.kind ?? "post");
  let media_url: string | null = null;
  let mediaPath: string | null = null;
  let media_type: "image" | "video" | "none" = "none";
  let sourcePlatform: ExternalReelPlatform | null = null;
  if (input.externalSourceUrl) {
    const parsed = parseExternalReelLink(input.externalSourceUrl);
    if (!parsed.ok) throw new Error(parsed.error);
    if (parsed.value.platform === "instagram") {
      throw new Error("This video link isn't supported here.");
    }
    if (files.length) throw new Error("Choose a video file or an external link, not both.");
    media_url = parsed.value.sourceUrl;
    media_type = "video";
    sourcePlatform = parsed.value.platform;
    trace.step("validate external reel", sourcePlatform);
  }
  try {
  for (const file of files) {
    trace.step("validate file", `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)}MB · ${file.type || "unknown type"}`);
    // Client-side guards for a friendly error before hitting the wire.
    const MAX = 50 * 1024 * 1024;
    if (file.size > MAX) {
      throw new Error(trace.fail("validate file", `That file is ${(file.size / 1024 / 1024).toFixed(1)}MB — max is 50MB. Try a smaller/compressed clip.`));
    }
    if (file.size === 0) throw new Error(trace.fail("validate file", "That file is empty. Pick another one."));
    const okType = file.type.startsWith("image/") || file.type.startsWith("video/");
    if (!okType) throw new Error(trace.fail("validate file", "Only image or video files can be uploaded."));
    // Sanitize extension to avoid weird storage paths
    const rawExt = (file.name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6) || "bin";
    mediaPath = `${input.authorId}/${Date.now()}-${crypto.randomUUID()}.${rawExt}`;
    trace.step("storage upload", `post-media/${mediaPath}`);
    input.onProgress?.("uploading");
    const { error: upErr } = await supabase.storage
      .from("post-media")
      .upload(mediaPath, file, { contentType: file.type, upsert: false });
    if (upErr) {
      const m = upErr.message || "";
      trace.fail("storage upload", m);
      if (/exceeded|too large|payload/i.test(m)) throw new Error("Upload rejected — file is too large. Compress and retry.");
      if (/permission|unauth|forbidden|rls/i.test(m)) throw new Error("You're not signed in. Sign back in and try again.");
      if (/mime|content.type/i.test(m)) throw new Error("That file type isn't allowed. Use JPG/PNG/MP4/MOV.");
      throw new Error(`Upload failed: ${m}`);
    }
    mediaPaths.push(mediaPath);
    const { data: pub } = supabase.storage.from("post-media").getPublicUrl(mediaPath);
    media_url = pub?.publicUrl ?? null;
    if (!media_url || !/^https?:\/\//i.test(media_url)) {
      await supabase.storage.from("post-media").remove([mediaPath]);
      throw new Error(trace.fail("public url", "The upload finished but no public media URL was returned. Please try again."));
    }
    media_type = file.type.startsWith("video/") ? "video" : "image";
    mediaUrls.push(media_url);
    trace.step("public url", media_url);
  }
  const caption = (input.caption ?? "").trim().slice(0, 2000) || null;
  if (!caption && !media_url && !input.quotePostId && !input.allowEmptyCaption) throw new Error(trace.fail("validate content", "Add a caption or media before posting"));

  input.onProgress?.("saving");
  trace.step("direct authenticated insert", "posts");
  const { data: row, error } = await supabase
    .from("posts")
    .insert({
      author_id: input.authorId,
      caption: caption || null,
      media_url: mediaUrls[0] ?? media_url ?? null,
      media_urls: media_type === "image" ? mediaUrls : [],
      media_type: media_type || "none",
      ...(sourcePlatform ? { source_platform: sourcePlatform } : {}),
      visibility: input.visibility ?? "public",
      quote_post_id: input.quotePostId ?? null,
      ...(input.threadId ? { thread_id: input.threadId } : {}),
      remix_of: input.remixOf ?? null,
      music: (input.music ?? null) as any,
      location: input.location?.trim().slice(0, 80) || null,
    })
    .select()
    .single();
  if (error) {
    trace.fail("direct authenticated insert", error.message);
    throw new Error(error.message);
  }
  trace.done();
  // Creating a post is worth rizz. The server awards it when the scoring
  // pipeline is deployed; until then the client credits the author, who can
  // only ever credit themselves.
  if (row.moderation_status !== "removed") void awardRizz(input.authorId, RIZZ_RULES.post, "post").catch(() => false);
  return row;
  } catch (error) {
    if (mediaPaths.length) {
      const result = await supabase.storage.from("post-media").remove(mediaPaths);
      if (result.error) throw new Error(`${error instanceof Error ? error.message : "Post failed"}. Uploaded photo cleanup failed; please retry.`);
    }
    throw error;
  }
}

export type PostThreadPartInput = {
  caption: string;
  files?: File[];
  music?: PostMusic | null;
  poll?: { question: string; options: string[]; hours: number } | null;
};

/**
 * Publishes a thread in order.
 *
 * The first row is the root; every follow-up points at it through
 * `posts.thread_id`, which a database trigger flattens back to the root and
 * refuses to connect into someone else's thread. A failure anywhere rolls the
 * whole thread back, media included, so a half-posted thread never appears.
 */
export async function createPostThread(input: {
  authorId: string;
  parts: PostThreadPartInput[];
  visibility?: "public" | "close_friends";
  quotePostId?: string | null;
  onProgress?: (partIndex: number, totalParts: number, stage: "uploading" | "saving") => void;
}): Promise<FeedPost[]> {
  if (!input.parts.length) throw new Error("Add something before posting");
  const rows: FeedPost[] = [];
  const created: Array<{ id: string; media: string[] | string | null }> = [];
  let rootId: string | null = null;
  try {
    for (let index = 0; index < input.parts.length; index += 1) {
      const part = input.parts[index];
      const row = await createPost({
        authorId: input.authorId,
        caption: part.caption,
        files: part.files,
        music: part.music ?? null,
        quotePostId: index === 0 ? (input.quotePostId ?? null) : null,
        threadId: rootId,
        allowEmptyCaption: Boolean(part.poll) || Boolean(part.music) || (index === 0 && Boolean(input.quotePostId)),
        visibility: input.visibility,
        onProgress: (stage) => input.onProgress?.(index, input.parts.length, stage),
      });
      rows.push(row as unknown as FeedPost);
      created.push({
        id: row.id,
        media: row.media_urls?.length ? row.media_urls : (row.media_url ?? null),
      });
      if (!rootId) rootId = row.id;
      if (part.poll) {
        await createPoll(
          row.id,
          part.poll.question || part.caption || "Poll",
          part.poll.options,
          part.poll.hours,
        );
      }
      input.onProgress?.(index, input.parts.length, "saving");
    }
    return rows;
  } catch (error) {
    let cleanupFailed = false;
    for (const row of created.slice().reverse()) {
      try {
        await rollbackCreatedPost(row.id, row.media);
      } catch {
        cleanupFailed = true;
      }
    }
    if (cleanupFailed) {
      throw new Error(
        `${error instanceof Error ? error.message : "The thread failed to post"}. Some cleanup also failed — check your posts before retrying.`,
      );
    }
    throw error;
  }
}

/** Remove a post created as part of a failed multi-step publish, plus its uploaded media. */
export async function rollbackCreatedPost(postId: string, mediaUrl?: string | string[] | null) {
  const { error } = await supabase.from("posts").delete().eq("id", postId);
  if (error) throw new Error(`The poll failed and its post could not be removed: ${error.message}`);

  for (const url of Array.isArray(mediaUrl) ? mediaUrl : mediaUrl ? [mediaUrl] : []) {
    const marker = "/post-media/";
    const suffix = url.split(marker)[1]?.split(/[?#]/)[0];
    if (suffix) {
      const { error: storageError } = await supabase.storage
        .from("post-media")
        .remove([decodeURIComponent(suffix)]);
      if (storageError) throw new Error(`The post was removed, but uploaded media cleanup failed: ${storageError.message}`);
    }
  }
}

export async function toggleLike(postId: string, userId: string, liked: boolean) {
  void userId;
  void liked;
  const { data, error } = await (supabase.rpc as any)("toggle_like", { _post_id: postId });
  if (error) throw error;
  return data as { liked: boolean; like_count: number };
}

export async function fetchMyLikes(userId: string, postIds: string[]) {
  if (postIds.length === 0) return new Set<string>();
  const { data, error } = await supabase
    .from("post_likes")
    .select("post_id")
    .eq("user_id", userId)
    .in("post_id", postIds);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.post_id));
}

export type PostReactionRow = {
  emoji: string;
  user_id: string;
  /** `super` until the 20261112000000 migration lands; older rows are normal. */
  kind?: "normal" | "super";
};

/** A missing `kind` column is a migration gap, not a real query failure. */
function isMissingKind(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "42703" || error.code === "PGRST204") return true;
  return /kind|column.*does not exist|schema cache/i.test(error.message ?? "");
}

/**
 * Whether the database can store super reactions yet. The column is added by
 * `20261112000000_post_super_reactions.sql`; until it is applied the toggle is
 * hidden instead of failing on every tap.
 */
export function useSuperReactionsSupport() {
  return useQuery({
    queryKey: ["post-reactions-kind"],
    queryFn: async () => {
      const { error } = await (supabase.from("post_reactions") as any).select("kind").limit(1);
      return !isMissingKind(error);
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export async function toggleSuperReaction(postId: string, emoji: string) {
  const { data, error } = await (supabase.rpc as any)("toggle_post_super_reaction", {
    _post_id: postId,
    _emoji: emoji,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function addReaction(postId: string, userId: string, emoji: string) {
  void userId;
  const { data, error } = await (supabase.rpc as any)("toggle_post_reaction", {
    _post_id: postId,
    _emoji: emoji,
  });
  if (error) throw error;
  return data;
}

export async function removeReaction(postId: string, userId: string, emoji: string) {
  const { data, error } = await (supabase.rpc as any)("toggle_post_reaction", { _post_id: postId, _emoji: emoji });
  if (error) throw error;
  return data;
}

export async function fetchReactions(postId: string): Promise<PostReactionRow[]> {
  const source = supabase.from("post_reactions") as any;
  const { data, error } = await source
    .select("emoji, user_id, kind")
    .eq("post_id", postId);
  if (!error) return data ?? [];
  if (!isMissingKind(error)) throw error;

  // Pre-migration database: read the rows that exist and treat them all as
  // normal, so the feed keeps working while the SQL is waiting to be applied.
  const fallback = await source.select("emoji, user_id").eq("post_id", postId);
  if (fallback.error) throw fallback.error;
  return (fallback.data ?? []).map((row: { emoji: string; user_id: string }) => ({
    ...row,
    kind: "normal" as const,
  }));
}

export async function fetchComments(postId: string) {
  const source = (supabase.from as any)("post_comments");
  const columns =
    "id, body, created_at, author_id, parent_comment_id, deleted_at, author:profiles!post_comments_author_id_fkey(username, display_name, avatar_url)";
  let { data, error } = await source
    .select(columns)
    .eq("post_id", postId)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error && /deleted_at|parent_comment_id|schema cache/i.test(error.message ?? "")) {
    ({ data, error } = await source
      .select("id, body, created_at, author_id, author:profiles!post_comments_author_id_fkey(username, display_name, avatar_url)")
      .eq("post_id", postId)
      .order("created_at", { ascending: true })
      .limit(100));
  }
  if (error) throw error;
  return (data ?? []).filter((comment: { deleted_at?: string | null }) => !comment.deleted_at);
}

export async function addComment(postId: string, userId: string, body: string, parentCommentId?: string) {
  const payload = {
    post_id: postId,
    author_id: userId,
    body,
    ...(parentCommentId ? { parent_comment_id: parentCommentId } : {}),
  };
  const { error } = await (supabase.from as any)("post_comments")
    .insert(payload);
  if (error && parentCommentId && /parent_comment_id|schema cache/i.test(error.message ?? "")) {
    throw new Error("Replies need the comment-count setup in backend-sql/12_comment_counts.sql.");
  }
  if (error) throw error;
}

export async function toggleCommentLike(commentId: string) {
  const { data, error } = await (supabase.rpc as any)("toggle_comment_like", { _comment_id: commentId });
  if (error) throw error;
  return data as { liked: boolean; like_count: number };
}

export async function toggleCommentReaction(commentId: string, emoji: string) {
  const { data, error } = await (supabase.rpc as any)("toggle_comment_reaction", {
    _comment_id: commentId,
    _emoji: emoji,
  });
  if (error) throw error;
  return data as { emoji: string; count: number; mine: boolean }[];
}

export async function deletePost(postId: string) {
  const { error } = await supabase.from("posts").delete().eq("id", postId);
  if (error) throw error;
}

export async function updatePostCaption(postId: string, caption: string) {
  // Keep an edit-history entry so the card can show "Edited".
  const { data: prev } = await supabase.from("posts").select("caption").eq("id", postId).maybeSingle();
  if (prev) {
    await supabase.from("post_edits").insert({ post_id: postId, previous_caption: prev.caption });
  }
  const { error } = await supabase
    .from("posts")
    .update({ caption: caption.trim() || null, updated_at: new Date().toISOString() })
    .eq("id", postId);
  if (error) throw error;
}

export async function fetchPostEdits(postId: string) {
  const { data, error } = await supabase
    .from("post_edits")
    .select("id, previous_caption, edited_at")
    .eq("post_id", postId)
    .order("edited_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function togglePinPost(postId: string, isPinned: boolean) {
  const { error } = await supabase
    .from("posts")
    .update({ is_pinned: !isPinned, pinned_at: !isPinned ? new Date().toISOString() : null } as any)
    .eq("id", postId);
  if (error) throw error;
}

export async function reportPost(input: {
  postId: string;
  reporterId: string;
  reason: string;
  details?: string;
}) {
  const { error } = await (supabase.from as any)("post_reports").insert({
    post_id: input.postId,
    reporter_id: input.reporterId,
    reason: input.reason,
    details: input.details ?? null,
  });
  if (error && !error.message.includes("duplicate")) throw error;
}

export async function fetchReels(limit = 30): Promise<FeedPost[]> {
  const data = await queryFeedPosts<FeedPost>((columns) => supabase
    .from("posts")
    .select(columns)
    .eq("moderation_status", "approved")
    .eq("media_type", "video")
    .order("created_at", { ascending: false })
    .limit(limit));
  const supportedReels = data.filter((post) => {
    if (!post.media_url) return true;
    const externalLink = parseExternalReelLink(post.media_url);
    return !(externalLink.ok && externalLink.value.platform === "rednote");
  });
  return addVerifiedCreatorFlags(supportedReels);
}

/** Reels that remix a given reel. */
export async function fetchRemixes(postId: string): Promise<FeedPost[]> {
  const data = await queryFeedPosts<FeedPost>((columns) => supabase
    .from("posts")
    .select(columns)
    .eq("moderation_status", "approved")
    .eq("remix_of", postId)
    .order("created_at", { ascending: false }));
  return addVerifiedCreatorFlags(data);
}