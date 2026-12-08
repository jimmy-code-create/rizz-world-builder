const MAX_IMAGE_EDGE = 1600;
const JPEG_QUALITY = 0.82;
const VIDEO_EXTENSION = /\.(mp4|m4v|mov|webm|ogv|3gp)$/i;

/**
 * Video travels in the same `attachment_url` column as a photo, so the reader
 * decides by extension. Query strings and fragments are ignored: a stored URL
 * can carry a cache buster or a playback start.
 */
export function isVideoAttachment(url: string | null | undefined) {
  if (!url) return false;
  return VIDEO_EXTENSION.test(url.split(/[?#]/)[0] ?? "");
}

/**
 * One frame of a freshly picked video, as a JPEG object URL. The composer chip
 * can then show a real thumbnail while the bytes upload, exactly like a photo's
 * local preview — no second upload, no stored poster, no DB change.
 */
export async function prepareChatVideoPoster(file: File): Promise<string | null> {
  if (!file.type.startsWith("video/")) return null;
  const url = URL.createObjectURL(file);
  let video: HTMLVideoElement | null = null;
  try {
    video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(resolve, 4000);
      video!.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video!.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("This video could not be read."));
      };
    });
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) return null;
    const scale = Math.min(1, 480 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.72),
    );
    return blob ? URL.createObjectURL(blob) : null;
  } catch {
    return null;
  } finally {
    video?.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}

/** A small preview URL for a photo the member just picked. */
export async function prepareChatImagePreview(file: File): Promise<string> {
  const blob = await compressChatImage(file);
  return URL.createObjectURL(blob);
}

export async function compressChatImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }

  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));

  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser couldn't prepare the image.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("This browser couldn't compress the image.")),
      "image/jpeg",
      JPEG_QUALITY,
    );
  });
}
