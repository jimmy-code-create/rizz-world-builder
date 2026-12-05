import { useState } from "react";
import { MediaViewer } from "@/components/media/MediaViewer";
import { PostPhotoRail } from "@/components/post/PostPhotoRail";

/**
 * Post photos: one Threads-style swipe rail, shared with the composer.
 *
 * The viewer is unchanged — tapping any photo opens the full-screen media
 * viewer on that photo, and it can swipe the rest of the set.
 */
export function PostGallery({ urls }: { urls: string[] }) {
  const [viewing, setViewing] = useState<number | null>(null);
  if (!urls.length) return null;

  return (
    <>
      <PostPhotoRail
        items={urls.map((src, index) => ({ src, alt: `Post photo ${index + 1}` }))}
        onOpen={setViewing}
        className="mb-1.5"
      />
      <MediaViewer
        open={viewing !== null}
        src={urls[viewing ?? 0] ?? ""}
        srcs={urls}
        startIndex={viewing ?? 0}
        alt={`Post photo ${(viewing ?? 0) + 1}`}
        onClose={() => setViewing(null)}
      />
    </>
  );
}
