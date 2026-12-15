import { supabase } from "@/integrations/supabase/client";

/**
 * Reel view marks.
 *
 * A view is one person opening a reel in the Reels feed. The feed marks a reel
 * once per (viewer, reel, day) in `reel_view_marks` — see
 * 20261215000000_reel_view_marks.sql. Marking is best-effort and fire-and-forget:
 * the feed never waits on it, and a missing table simply means no counts yet,
 * which is the honest failure (the analytics page shows "—").
 */

const viewMarksTable = () =>
  (supabase as unknown as { from: (table: string) => any }).from("reel_view_marks");

type ViewMarkRow = { post_id: string; viewed_at: string };

const markedToday = new Set<string>();

/** Marks one reel as viewed today by the signed-in viewer. Never throws. */
export function markReelViewed(postId: string | null | undefined) {
  if (!postId) return;
  const day = new Date().toISOString().slice(0, 10);
  const key = `${postId}:${day}`;
  if (markedToday.has(key)) return;
  markedToday.add(key);
  try {
    void supabase.auth
      .getUser()
      .then(({ data }) => {
        const viewerId = data?.user?.id;
        if (!viewerId) return;
        return viewMarksTable().upsert(
          { post_id: postId, viewer_id: viewerId },
          { onConflict: "post_id,viewer_id,view_day", ignoreDuplicates: true },
        );
      })
      .catch(() => undefined);
  } catch {
    /* private mode / no session service: viewing still works */
  }
}

/** Total marks for a set of posts, grouped by post id. */
export async function fetchReelViewCounts(postIds: string[]): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  if (postIds.length === 0) return counts;
  const { data, error } = await viewMarksTable()
    .select("post_id")
    .in("post_id", postIds)
    .limit(10000);
  if (error) throw error;
  for (const row of (data ?? []) as Array<{ post_id: string }>) {
    counts[row.post_id] = (counts[row.post_id] ?? 0) + 1;
  }
  return counts;
}

export type ReelViewMarkRow = { post_id: string; viewed_at: string };

/** Raw marks in a window so the analytics page can graph them by day/hour. */
export async function fetchReelViewMarks(
  postIds: string[],
  sinceIso: string,
): Promise<ReelViewMarkRow[]> {
  if (postIds.length === 0) return [];
  const { data, error } = await viewMarksTable()
    .select("post_id, viewed_at")
    .in("post_id", postIds)
    .gte("viewed_at", sinceIso)
    .order("viewed_at", { ascending: true })
    .limit(10000);
  if (error) throw error;
  return (data ?? []) as ReelViewMarkRow[];
}
