import { Camera, FileText, Image as ImageIcon, MapPin, Mic } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * The DM composer's `+`.
 *
 * A short, thumb-sized sheet instead of a docked panel: the five things people
 * actually share in a direct message are all one tap away, and the composer
 * keeps its own height while the sheet comes and goes over it.
 */
export function DmAttachSheet({
  open,
  onOpenChange,
  onCamera,
  onGallery,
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
  onFile: () => void;
  onVoice: () => void;
  onLocation: () => void;
  disabled?: boolean;
  canVoice?: boolean;
}) {
  // Close first, then let the sheet's exit frame pass before a file dialog or
  // the microphone prompt steals focus. iOS drops the dialog otherwise.
  const run = (action: () => void) => {
    if (disabled) return;
    onOpenChange(false);
    window.setTimeout(action, 70);
  };

  const actions = [
    { id: "camera", label: "Camera", icon: Camera, onSelect: onCamera, disabled },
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
          <p className="dm-attach-sheet__title">Add to your message</p>
        </div>

        <div className="dm-attach-sheet__grid">
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              onClick={() => run(action.onSelect)}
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
