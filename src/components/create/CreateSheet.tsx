import { Clapperboard, Heart, Mic, PenLine, Sparkles, Upload } from "lucide-react";
import { SwipeSheet } from "@/components/ui/swipe-sheet";
import { CloseButton } from "@/components/ui/close-button";

/**
 * One Create surface for the whole app.
 *
 * The bottom bar used to swap its center control by route (a live orb on Reels,
 * a plus everywhere else), so the primary action changed shape under the
 * thumb. These rows reuse the editors and rooms that already exist; this sheet
 * only chooses which one opens.
 */

const ROWS = [
  {
    id: "post",
    title: "Post",
    subtitle: "Share a thought, photo or link",
    icon: PenLine,
  },
  {
    id: "reel",
    title: "Reel",
    subtitle: "Upload or record a short video",
    icon: Clapperboard,
  },
  {
    id: "bulk-reels",
    title: "Bulk Upload Reels",
    subtitle: "Upload multiple videos at once",
    icon: Upload,
  },
  {
    id: "story",
    title: "Story",
    subtitle: "24 hours, then it's gone",
    icon: Sparkles,
  },
  {
    id: "date",
    title: "Go on a date",
    subtitle: "Random video or text date",
    icon: Heart,
  },
  {
    id: "voice",
    title: "Start a voice room",
    subtitle: "Pick a realm and open voice",
    icon: Mic,
  },
] as const;

export type CreateAction = (typeof ROWS)[number]["id"];

export function CreateSheet({
  open,
  onOpenChange,
  onAction,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAction: (action: CreateAction) => void;
}) {
  return (
    <SwipeSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Create"
      cardClassName="max-h-[86dvh]"
      bodyClassName="pb-[max(env(safe-area-inset-bottom),1rem)]"
      header={
        <div className="flex items-center justify-between px-4 pb-1">
          <h2 className="font-display text-xl">Create</h2>
          <CloseButton onClick={() => onOpenChange(false)} />
        </div>
      }
    >
      <div className="space-y-1">
          {ROWS.map((row) => {
            const Icon = row.icon;
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => onAction(row.id)}
                className="flex min-h-[56px] w-full items-center gap-3 rounded-xl px-2 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:bg-surface-3"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">{row.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {row.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
      </div>
    </SwipeSheet>
  );
}
