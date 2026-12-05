import { useEffect, useState, type ReactNode } from "react";
import { BarChart3, ImagePlus, ListPlus, Music2, PenLine } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { UserAvatar } from "@/components/ui/avatar";
import { useI18n } from "@/lib/i18n";
import { POST_DRAFT_EVENT, draftSnippet, loadPostDraft, type PostDraft } from "@/lib/post-draft";
import { openPostComposer } from "@/lib/composer";
import { cn } from "@/lib/utils";

/**
 * The feed's doorway into the composer.
 *
 * It looks like the first line of a post — avatar, prompt, a quiet row of
 * tools — so writing starts in place. Tapping anywhere opens the full-screen
 * composer; tapping a tool opens it with that tool already out. A saved draft
 * is surfaced as a snippet so closing the composer never feels like losing it.
 */
export function ComposerTrigger() {
  const { profile } = useAuth();
  const { t } = useI18n();
  const [draft, setDraft] = useState<PostDraft | null>(null);

  useEffect(() => {
    const sync = () => setDraft(loadPostDraft());
    sync();
    window.addEventListener(POST_DRAFT_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(POST_DRAFT_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const snippet = draftSnippet(draft);
  const initial = (profile?.display_name || profile?.username || "?").charAt(0).toUpperCase();

  return (
    <div
      id="feed-composer"
      data-tour="composer"
      className="rounded-[26px] border border-divider bg-surface p-3"
    >
      <div className="flex items-start gap-3">
        <UserAvatar src={profile?.avatar_url} fallback={initial} size="md" className="shrink-0" />
        <button
          type="button"
          onClick={() => openPostComposer()}
          className={cn(
            "group flex min-h-[52px] min-w-0 flex-1 items-center gap-2.5 rounded-full border border-divider bg-transparent px-4 text-left text-[16px] transition-colors",
            "hover:border-foreground/20",
          )}
        >
          <PenLine className="h-[18px] w-[18px] shrink-0 text-muted-foreground" />
          <span
            className={cn("truncate", snippet ? "text-foreground/90" : "text-muted-foreground")}
          >
            {snippet ?? t("drop_placeholder")}
          </span>
          {snippet && (
            <span className="ml-auto hidden shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-primary sm:inline">
              Draft
            </span>
          )}
        </button>
      </div>

      <div className="mt-3 flex items-center gap-1 border-t border-divider pt-1.5">
        <QuickAction
          label="Photo"
          onClick={() => openPostComposer("photo")}
          icon={<ImagePlus className="h-[22px] w-[22px]" strokeWidth={1.8} />}
        />
        <QuickAction
          label="Music"
          onClick={() => openPostComposer("music")}
          icon={<Music2 className="h-[22px] w-[22px]" strokeWidth={1.8} />}
        />
        <QuickAction
          label="Poll"
          onClick={() => openPostComposer("poll")}
          icon={<BarChart3 className="h-[22px] w-[22px]" strokeWidth={1.8} />}
        />
        <QuickAction
          label="Thread"
          onClick={() => openPostComposer("thread")}
          icon={<ListPlus className="h-[22px] w-[22px]" strokeWidth={1.8} />}
        />
      </div>
    </div>
  );
}

function QuickAction({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid h-10 w-10 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
    >
      {icon}
    </button>
  );
}
