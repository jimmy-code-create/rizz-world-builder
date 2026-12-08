import { useEffect, useState } from "react";
import {
  Camera,
  ChevronLeft,
  FileText,
  Image as ImageIcon,
  MapPin,
  Mic,
  Video,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * The DM composer's `+`.
 *
 * A short, thumb-sized sheet instead of a docked panel: the things people
 * actually share in a direct message are one tap away, and the composer keeps
 * its own height while the sheet comes and goes over it.
 *
 * Video is one tile with two ways in — record now, or pick a clip — instead of
 * two tiles that would make the row six wide.
 */
export function DmAttachSheet({
  open,
  onOpenChange,
  onCamera,
  onGallery,
  onVideo,
  onRecordVideo,
  onFile,
  onVoice,
  onLocation,
  disabled = false,
  canVoice = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCamera: () => void;
  onGallery: () => void;
  /** Pick a video from the gallery. */
  onVideo: () => void;
  /** Open the camera in video mode. */
  onRecordVideo: () => void;
  onFile: () => void;
  onVoice: () => void;
  onLocation: () => void;
  disabled?: boolean;
  canVoice?: boolean;
}) {
  const [videoStep, setVideoStep] = useState(false);

  useEffect(() => {
    if (!open) setVideoStep(false);
  }, [open]);

  // Close first, then let the sheet's exit frame pass before a file dialog or
  // the microphone prompt steals focus. iOS drops the dialog otherwise.
  const run = (action: () => void) => {
    if (disabled) return;
    onOpenChange(false);
    window.setTimeout(action, 70);
  };

  const actions = [
    { id: "camera", label: "Camera", icon: Camera, onSelect: onCamera, disabled },
    {
      id: "video",
      label: "Video",
      icon: Video,
      onSelect: () => setVideoStep(true),
      disabled,
    },
    { id: "gallery", label: "Gallery", icon: ImageIcon, onSelect: onGallery, disabled },
    { id: "file", label: "File", icon: FileText, onSelect: onFile, disabled },
    {
      id: "voice",
      label: "Voice",
      icon: Mic,
      onSelect: onVoice,
      disabled: disabled || !canVoice,
    },
    { id: "location", label: "Location", icon: MapPin, onSelect: onLocation, disabled },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        hideClose
        className="dm-attach-sheet"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <SheetTitle className="sr-only">Add to your message</SheetTitle>
        <div className="dm-attach-sheet__grabber" aria-hidden="true" />

        <div className="dm-attach-sheet__head">
          {videoStep ? (
            <button
              type="button"
              onClick={() => setVideoStep(false)}
              className="dm-attach-sheet__back"
              aria-label="Back to attachments"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back
            </button>
          ) : null}
          <p className="dm-attach-sheet__title">
            {videoStep ? "Send a video" : "Add to your message"}
          </p>
        </div>

        {videoStep ? (
          <div className="dm-attach-sheet__grid dm-attach-sheet__grid--video">
            <button
              type="button"
              onClick={() => run(onRecordVideo)}
              disabled={disabled}
              className="dm-attach-sheet__action"
              aria-label="Record a video"
            >
              <span className="dm-attach-sheet__icon">
                <Video aria-hidden="true" />
              </span>
              <span className="dm-attach-sheet__label">Record video</span>
            </button>
            <button
              type="button"
              onClick={() => run(onVideo)}
              disabled={disabled}
              className="dm-attach-sheet__action"
              aria-label="Choose a video from your gallery"
            >
              <span className="dm-attach-sheet__icon">
                <ImageIcon aria-hidden="true" />
              </span>
              <span className="dm-attach-sheet__label">Choose video</span>
            </button>
          </div>
        ) : (
          <div className="dm-attach-sheet__grid">
            {actions.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => (action.id === "video" ? setVideoStep(true) : run(action.onSelect))}
                disabled={action.disabled}
                className="dm-attach-sheet__action"
                aria-label={action.label}
              >
                <span
                  className={cn(
                    "dm-attach-sheet__icon",
                    action.id === "voice" && "dm-attach-sheet__icon--voice",
                  )}
                >
                  <action.icon aria-hidden="true" />
                </span>
                <span className="dm-attach-sheet__label">{action.label}</span>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="dm-attach-sheet__cancel"
        >
          Cancel
        </button>
      </SheetContent>
    </Sheet>
  );
}
