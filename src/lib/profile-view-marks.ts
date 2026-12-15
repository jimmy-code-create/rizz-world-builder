import { supabase } from "@/integrations/supabase/client";

const table = () => (supabase as any).from("profile_view_marks");
const marked = new Set<string>();

export function markProfileViewed(profileId: string | null | undefined) {
  if (!profileId) return;
  const day = new Date().toISOString().slice(0, 10);
  const key = `${profileId}:${day}`;
  if (marked.has(key)) return;
  marked.add(key);
  try {
    void supabase.auth.getUser().then(async ({ data }: any) => {
      const viewerId = data?.user?.id;
      if (!viewerId || viewerId === profileId) return;
      await table().upsert({ profile_id: profileId, viewer_id: viewerId }, { onConflict: "profile_id,viewer_id,view_day", ignoreDuplicates: true });
    }).catch(() => undefined);
  } catch {}
}

export async function fetchProfileViewMarks(profileId: string, sinceIso: string) {
  const { data, error } = await table().select("profile_id,viewer_id,viewed_at").eq("profile_id", profileId).gte("viewed_at", sinceIso).order("viewed_at", { ascending: true }).limit(10000);
  if (error) throw error;
  return (data ?? []) as Array<{ profile_id: string; viewer_id: string; viewed_at: string }>;
}
