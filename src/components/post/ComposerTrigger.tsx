import { useEffect, useState, type ReactNode } from "react";
import { BarChart3, ImagePlus, ListPlus, Music2, PenLine, Sparkles } from "lucide-react";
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
      className="rounded-2xl border border-divider bg-card/80 p-3 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] sm:p-4"
    >
      <div className="flex items-center gap-3">
        <UserAvatar src={profile?.avatar_url} fallback={initial} size="md" className="shrink-0" />
        <button
          type="button"
          onClick={() => openPostComposer()}
          className={cn(
            "group flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-divider bg-surface-2/70 px-4 text-left text-[15px] transition-colors",
            "hover:border-primary/35 hover:bg-surface-2",
          )}
        >
          <PenLine className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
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

      <div className="mt-2.5 flex items-center gap-0.5 border-t border-divider/60 pt-2 sm:gap-1">
        <QuickAction
          label="Photo"
          onClick={() => openPostComposer("photo")}
          icon={<ImagePlus className="h-[18px] w-[18px]" />}
        />
        <QuickAction
          label="Music"
          onClick={() => openPostComposer("music")}
          icon={<Music2 className="h-[18px] w-[18px]" />}
        />
        <QuickAction
          label="Poll"
          onClick={() => openPostComposer("poll")}
          icon={<BarChart3 className="h-[18px] w-[18px]" />}
        />
        <QuickAction
          label="Thread"
          onClick={() => openPostComposer("thread")}
          icon={<ListPlus className="h-[18px] w-[18px]" />}
        />
        <button
          type="button"
          onClick={() => openPostComposer()}
          className="ml-auto hidden h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-[12px] font-bold text-primary-foreground transition-opacity hover:opacity-90 sm:flex"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {t("create_post")}
        </button>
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
      className="flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
