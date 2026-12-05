import { useEffect, type RefObject } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUp, CornerDownRight, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { GifPicker } from "@/components/GifPicker";
import { useAuth } from "@/lib/auth";
import { defaultAvatarFor } from "@/lib/default-avatars";
import { cn } from "@/lib/utils";

/**
 * The comment box, shared by every comment surface.
 *
 * It always says who is being answered (with a way out of that state), keeps
 * the draft when a send fails, sends on Enter and breaks the line on
 * Shift+Enter, and only grows as tall as the reader needs — one line at rest,
 * capped so a wall of text never swallows the thread.
 */
export function CommentComposer({
  value,
  onChange,
  onSend,
  pending,
  replyTo,
  onCancelReply,
  maxLength,
  compact = false,
  textareaRef,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  pending: boolean;
  replyTo: { id: string; username: string } | null;
  onCancelReply: () => void;
  maxLength: number;
  compact?: boolean;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  placeholder?: string;
}) {
  const { user, profile } = useAuth();
  const signedIn = Boolean(user);
  const nearLimit = value.length > maxLength * 0.8;
  // A real photo when there is one; otherwise the account's own cat, which is
  // the same face the profile shows. Never a bare initial.
  const avatarSrc =
    profile?.avatar_url ?? defaultAvatarFor(profile?.username ?? user?.id ?? "you");
  const avatarLetter = (profile?.display_name || profile?.username || "you")
    .charAt(0)
    .toUpperCase();

  // Grow with the draft, up to 8rem, then scroll inside the box.
  useEffect(() => {
    const node = textareaRef?.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 128)}px`;
  }, [value, textareaRef]);

  return (
    <div
      className={cn(
        "shrink-0 border-t border-divider bg-background",
        compact ? "px-3 py-2" : "px-3 pb-3 pt-2.5",
      )}
    >
      {replyTo && (
        <div className="mb-1.5 flex items-center justify-between gap-2 px-1 text-[12px] text-muted-foreground">
          <span className="flex min-w-0 items-center gap-1.5">
            <CornerDownRight className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Replying to <span className="font-semibold text-foreground">@{replyTo.username}</span>
            </span>
          </span>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="Cancel reply"
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full transition-colors hover:bg-foreground/10 hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {signedIn ? (
        <>
          <div className="flex items-end gap-2">
            {/* Threads' composer: one soft pill with the face, the field and the
                picker inside, and a round send beside it. */}
            <div
              className={cn(
                "flex min-w-0 flex-1 items-end rounded-[24px] bg-foreground/[0.06] pl-1.5 pr-1 transition-colors focus-within:bg-foreground/[0.09]",
                compact ? "py-0.5" : "py-1",
              )}
            >
              <Avatar className={cn("my-1 shrink-0", compact ? "h-7 w-7" : "h-8 w-8")}>
                <AvatarImage src={avatarSrc} alt="" />
                <AvatarFallback className="bg-primary/20 text-[10px] font-bold text-primary">
                  {avatarLetter}
                </AvatarFallback>
              </Avatar>
              <Textarea
                ref={textareaRef}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    if (value.trim() && !pending) onSend();
                  }
                }}
                rows={1}
                maxLength={maxLength}
                placeholder={
                  placeholder ?? (replyTo ? `Reply to @${replyTo.username}…` : "Add a comment…")
                }
                aria-label={replyTo ? `Reply to ${replyTo.username}` : "Write a comment"}
                className={cn(
                  "min-h-8 flex-1 resize-none border-0 bg-transparent px-2 py-2 shadow-none focus-visible:ring-0",
                  compact ? "text-[13px]" : "text-[14px]",
                )}
              />
              <GifPicker
                triggerClassName={compact ? "h-9 w-9" : "h-10 w-10"}
                onSelect={(marker) =>
                  onChange(`${value}${value ? " " : ""}${marker}`.slice(0, maxLength))
                }
              />
            </div>
            <Button
              type="button"
              size="icon"
              disabled={!value.trim() || pending}
              onClick={onSend}
              className={cn(
                "shrink-0 rounded-full border-0 bg-primary text-primary-foreground shadow-md",
                compact ? "h-9 w-9" : "h-10 w-10",
              )}
              aria-label="Send comment"
            >
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className={compact ? "h-4 w-4" : "h-[18px] w-[18px]"} strokeWidth={2.4} />
              )}
            </Button>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
            <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line</span>
            <span className={cn("tabular-nums", nearLimit ? "text-warning" : "opacity-70")}>
              {nearLimit ? `${value.length}/${maxLength}` : ""}
            </span>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-3 px-1 py-1.5">
          <p className="text-xs text-muted-foreground">Sign in to join the conversation.</p>
          <Button asChild size="sm" className="h-8 shrink-0 border-0 bg-primary text-primary-foreground">
            <Link to="/login">Sign in</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
