/** A song attached to a post: a 30-second preview played inline on the feed. */
export type PostMusic = {
  title: string;
  artist: string;
  artworkUrl: string | null;
  previewUrl: string;
  trackUrl?: string | null;
};

type ItunesTrack = {
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
};

/** Maps an iTunes search hit to a PostMusic, or null when it can't be played. */
export function toPostMusic(hit: ItunesTrack): PostMusic | null {
  if (!hit.trackName || !hit.previewUrl || !/^https:\/\//i.test(hit.previewUrl)) return null;
  return {
    title: hit.trackName.slice(0, 200),
    artist: (hit.artistName ?? "Unknown artist").slice(0, 200),
    artworkUrl: hit.artworkUrl100 ? hit.artworkUrl100.replace("100x100", "300x300") : null,
    previewUrl: hit.previewUrl,
    trackUrl: hit.trackViewUrl ?? null,
  };
}

/** Reads the stored jsonb back into a PostMusic, ignoring malformed rows. */
export function parsePostMusic(value: unknown): PostMusic | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.title !== "string" || typeof v.previewUrl !== "string" || !v.previewUrl.startsWith("https://")) return null;
  return {
    title: v.title,
    artist: typeof v.artist === "string" ? v.artist : "",
    artworkUrl: typeof v.artworkUrl === "string" ? v.artworkUrl : null,
    previewUrl: v.previewUrl,
    trackUrl: typeof v.trackUrl === "string" ? v.trackUrl : null,
  };
}

export async function searchMusic(term: string, signal?: AbortSignal): Promise<PostMusic[]> {
  const q = term.trim();
  if (!q) return [];
  const res = await fetch(
    `https://itunes.apple.com/search?media=music&entity=song&limit=20&term=${encodeURIComponent(q)}`,
    { signal },
  );
  if (!res.ok) throw new Error("Music search is unavailable right now");
  const json = (await res.json()) as { results?: ItunesTrack[] };
  return (json.results ?? []).map(toPostMusic).filter((m): m is PostMusic => m !== null);
}
