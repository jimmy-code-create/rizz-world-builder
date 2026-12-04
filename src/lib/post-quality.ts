export const MAX_POST_IMAGES = 6;
export const RIZZ_OFFICIAL_ID = "dacc9709-7123-4ce2-af4f-ea0101c9ffc7";

export function validatePostImages(files: readonly File[]) {
  if (files.length > MAX_POST_IMAGES) throw new Error("You can attach up to six photos.");
  for (const file of files) {
    if (!file.type.startsWith("image/")) throw new Error("Choose image files for a photo post.");
    if (!file.size || file.size > 50 * 1024 * 1024) throw new Error("Each photo must be between 1 byte and 50MB.");
  }
}

export function postImages(post: { media_urls?: string[] | null; media_url?: string | null; media_type?: string | null }) {
  if (post.media_type === "video") return [];
  return post.media_urls?.length ? post.media_urls : post.media_url ? [post.media_url] : [];
}