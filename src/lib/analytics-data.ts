import { supabase } from "@/integrations/supabase/client";
import { fetchUserPosts, type FeedPost } from "@/lib/posts";
import { fetchReelViewCounts, fetchReelViewMarks } from "@/lib/reel-view-marks";
import { fetchProfileViewMarks } from "@/lib/profile-view-marks";
import {
  applyEvents,
  buildDayBuckets,
  percentChange,
  rankTopPosts,
  rankTopReels,
  rankTopStories,
  sumBuckets,
  sumField,
  type DayBucket,
} from "@/lib/analytics";

export type AnalyticsRange = 7 | 28 | 90;
type Row = Record<string, any>;

async function safeRows(run: () => PromiseLike<{ data: any; error: any }>) {
  try {
    const r: any = await run();
    if (r.error) return { rows: [] as Row[], ok: false };
    return { rows: (r.data ?? []) as Row[], ok: true };
  } catch {
    return { rows: [] as Row[], ok: false };
  }
}

export function rangeStart(days: number, offsetBlocks = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (days - 1) - days * offsetBlocks);
  return d;
}

export async function loadAnalytics(uid: string, rangeDays: AnalyticsRange) {
  const now = new Date();
  const since = rangeStart(rangeDays).toISOString();
  const sincePrev = rangeStart(rangeDays, 1).toISOString();
  const prevEnd = since;

  const posts: FeedPost[] = await fetchUserPosts(uid).catch(() => []);
  const postIds = posts.map((p) => p.id);
  const reelIds = posts.filter((p) => p.media_type === "video").map((p) => p.id);
  const postTypes = new Map(posts.map((p) => [p.id, p.media_type]));

  const [
    likesR, commentsR, reactionsR, savesR, followsR, storiesR,
    profileViewsR, viewMarksRes,
  ] = await Promise.all([
    postIds.length ? safeRows(() => supabase.from("post_likes" as any).select("post_id,created_at").in("post_id", postIds).gte("created_at", sincePrev).limit(10000)) : Promise.resolve({ rows: [] as Row[], ok: true }),
    postIds.length ? safeRows(() => (supabase.from("post_comments" as any) as any).select("post_id,created_at").in("post_id", postIds).is("deleted_at", null).gte("created_at", sincePrev).limit(10000)) : Promise.resolve({ rows: [] as Row[], ok: true }),
    postIds.length ? safeRows(() => supabase.from("post_reactions" as any).select("post_id,created_at,emoji,kind").in("post_id", postIds).gte("created_at", sincePrev).limit(10000)) : Promise.resolve({ rows: [] as Row[], ok: true }),
    postIds.length ? safeRows(() => supabase.from("bookmarks" as any).select("post_id,created_at").in("post_id", postIds).gte("created_at", sincePrev).limit(10000)) : Promise.resolve({ rows: [] as Row[], ok: true }),
    safeRows(() => supabase.from("follows" as any).select("created_at,follower_id").eq("following_id", uid).gte("created_at", sincePrev).limit(10000)),
    safeRows(() => supabase.from("stories" as any).select("id,created_at,view_count,like_count,media_url,media_type,caption,visibility").eq("author_id", uid).gte("created_at", sincePrev).order("created_at", { ascending: false }).limit(1000)),
    Promise.allSettled([fetchProfileViewMarks(uid, sincePrev), fetchProfileViewMarks(uid, "1970-01-01T00:00:00Z")]).then(async ([a, total]) => ({
      marks: a.status === "fulfilled" ? a.value : [] as any[],
      total: total.status === "fulfilled" ? total.value.length : null,
    })).catch(() => ({ marks: [], total: null })),
    Promise.allSettled([fetchReelViewMarks(reelIds, sincePrev), fetchReelViewCounts(postIds)]).then(async ([m, c]) => ({
      marks: m.status === "fulfilled" ? m.value : [],
      counts: c.status === "fulfilled" ? c.value : null,
    })),
  ]);

  // Story rows fetched; now fetch dependent story_view/like/reaction rows by real ids.
  const storyRows = storiesR.rows;
  const storyIds = storyRows.map((s: any) => s.id).filter(Boolean);
  const [storyViews2, storyLikes2, storyReactions2] = await Promise.all([
    storyIds.length ? safeRows(() => supabase.from("story_views" as any).select("story_id,viewed_at,viewer_id").in("story_id", storyIds).gte("viewed_at", sincePrev).limit(10000)) : Promise.resolve({ rows: [] as Row[], ok: true }),
    storyIds.length ? safeRows(() => supabase.from("story_likes" as any).select("story_id,user_id").in("story_id", storyIds).limit(10000)) : Promise.resolve({ rows: [] as Row[], ok: true }),
    storyIds.length ? safeRows(() => supabase.from("story_reactions" as any).select("story_id,emoji,created_at,user_id").in("story_id", storyIds).gte("created_at", sincePrev).limit(10000)) : Promise.resolve({ rows: [] as Row[], ok: true }),
  ]);

  function buildBuckets(rowsByKind: Record<string, Row[]>, marks: any[], opts?: { postType?: string; storyMode?: boolean }) {
    const make = (from: string, to: string | null) => {
      const events: any[] = [];
      const inWin = (at: any) => typeof at === "string" && at >= from && (!to || at < to);
      for (const [kind, rows] of Object.entries(rowsByKind)) {
        for (const r of rows) {
          if (opts?.postType && r.post_id && postTypes.get(r.post_id) !== opts.postType) continue;
          if (inWin(r.created_at)) events.push({ kind, at: r.created_at });
        }
      }
      for (const m of marks) if (inWin(m.viewed_at)) events.push({ kind: "views", at: m.viewed_at });
      // storyViews by real viewed_at if available, else by story creation (labelled in UI)
      const svRows = storyViews2.rows;
      if (svRows.length) {
        for (const r of svRows) if (inWin(r.viewed_at)) events.push({ kind: "storyViews", at: r.viewed_at });
      } else if (!opts?.storyMode) {
        for (const s of storyRows) {
          const c = typeof s.view_count === "number" ? s.view_count : 0;
          if (inWin(s.created_at)) for (let i = 0; i < c; i++) events.push({ kind: "storyViews", at: s.created_at });
        }
      }
      if (!opts?.postType) {
        for (const p of posts) {
          if (inWin(p.created_at)) {
            events.push({ kind: "posts", at: p.created_at });
            if (p.media_type === "video") events.push({ kind: "reels", at: p.created_at });
          }
        }
      }
      const base = buildDayBuckets(rangeDays, to ? new Date(new Date(to).getTime() - 1) : now);
      return applyEvents(base, events);
    };
    return { cur: make(since, null), prev: make(sincePrev, prevEnd) };
  }

  const allRows: Record<string, Row[]> = {
    likes: likesR.rows, comments: commentsR.rows, reactions: reactionsR.rows, saves: savesR.rows, follows: followsR.rows,
  };
  const main = buildBuckets(allRows, viewMarksRes.marks);
  const reelsB = buildBuckets(allRows, viewMarksRes.marks, { postType: "video" });
  const postsB = buildBuckets(allRows, [], { postType: "image" });

  // Profile views per day, folded into every bucket set so the main graph
  // can show them like any other metric.
  const foldProfileViews = (arr: DayBucket[]) => {
    const byDay = new Map(arr.map((b) => [b.day, b]));
    const keyOf = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    for (const m of profileViewsR.marks as any[]) {
      const b = byDay.get(keyOf(m.viewed_at ?? ""));
      if (b) (b as any).profileViews = (((b as any).profileViews as number) ?? 0) + 1;
    }
    return arr;
  };
  foldProfileViews(main.cur); foldProfileViews(main.prev);
  foldProfileViews(reelsB.cur); foldProfileViews(reelsB.prev);
  foldProfileViews(postsB.cur); foldProfileViews(postsB.prev);

  const storyViewTotal = storyViews2.rows.length ? storyViews2.rows.length : sumField(storyRows, "view_count");
  const storyLikeTotal = sumField(storyRows, "like_count");
  const storyReactionTotal = storyReactions2.rows.length;

  // profile viewers names
  const viewerIds = [...new Set(profileViewsR.marks.map((m: any) => m.viewer_id).filter(Boolean))].slice(0, 300);
  let viewerProfiles: any[] = [];
  if (viewerIds.length) {
    const r: any = await supabase.from("profiles" as any).select("id,username,display_name,avatar_url").in("id", viewerIds);
    if (!r.error) viewerProfiles = r.data ?? [];
  }
  const profileById = new Map(viewerProfiles.map((p: any) => [p.id, p]));
  const recentViewers = (profileViewsR.marks as any[]).slice(-20).reverse().map((m: any) => ({ ...m, profile: profileById.get(m.viewer_id) ?? null }));

  return {
    posts, buckets: main.cur, prevBuckets: main.prev,
    reelBuckets: reelsB.cur, prevReelBuckets: reelsB.prev,
    postBuckets: postsB.cur, prevPostBuckets: postsB.prev,
    likesRows: likesR.rows, commentsRows: commentsR.rows, reactionsRows: reactionsR.rows, savesRows: savesR.rows, followsRows: followsR.rows,
    storyRows, storyViewsRows: storyViews2.rows, storyLikesRows: storyLikes2.rows, storyReactionsRows: storyReactions2.rows,
    profileViewMarks: profileViewsR.marks, profileViewTotal: profileViewsR.total, recentViewers,
    reelViewMarks: viewMarksRes.marks,
    topReels: rankTopReels(posts, viewMarksRes.counts, 200),
    topPosts: rankTopPosts(posts, 200),
    topStories: rankTopStories(storyRows, storyViews2.rows, storyLikes2.rows, storyReactions2.rows, 200),
    reelCounts: viewMarksRes.counts,
    reelMarksByPost: Object.fromEntries(reelIds.map((id) => [id, (viewMarksRes.marks as any[]).filter((m) => m.post_id === id).map((m) => m.viewed_at)])),
    savesByPost: Object.fromEntries(postIds.map((id) => [id, (savesR.rows as any[]).filter((r) => r.post_id === id).length])),
    tracked: {
      likes: likesR.ok, comments: commentsR.ok, reactions: reactionsR.ok, saves: savesR.ok, follows: followsR.ok,
      stories: storiesR.ok, storyViews: storyViews2.ok || storiesR.ok, storyLikes: storyLikes2.ok, storyReactions: storyReactions2.ok,
      reels: viewMarksRes.counts !== null, profileViews: profileViewsR.total !== null,
    },
    totals: {
      likes: sumField(posts as any, "like_count"), comments: sumField(posts as any, "comment_count"), reactions: sumField(posts as any, "reaction_count"),
      storyViews: storyViewTotal, storyLikes: storyLikeTotal, storyReactions: storyReactionTotal,
    },
  };
}

export type AnalyticsData = Awaited<ReturnType<typeof loadAnalytics>>;

export function deltaOf(cur: number, prev: number) { return percentChange(cur, prev); }
export function avgOf(buckets: DayBucket[], field: keyof DayBucket) {
  if (!buckets.length) return 0;
  return Math.round(buckets.reduce((s, b) => s + (b[field] as number), 0) / buckets.length);
}
