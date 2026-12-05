import { memo, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  Heart,
  MessageCircle,
  Plus,
  SmilePlus,
  Trash2,
} from "lucide-react";
import { MORE_REACTIONS, QUICK_REACTIONS, type ReactionGroup } from "@/lib/reactions";
import { MAX_COMMENT_INDENT_DEPTH, type CommentTree } from "@/lib/comment-tree";
import {
  timeAgo,
  type CommentReactionMap,
  type CommentRow,
  type CommentVotes,
} from "@/lib/comment-thread";
import { cn, formatCount } from "@/lib/utils";
import { emojiTextClass } from "@/lib/text-size";
import { AnimatedEmoji } from "@/components/motion/AnimatedEmoji";
import { RizzEmojiPanel } from "@/components/emoji/RizzEmojiPicker";
import { InteractiveAvatar } from "@/components/ui/avatar";
import { ProfilePreviewTrigger } from "@/components/ProfilePreview";
import { CommentBody } from "./CommentBody";

/**
 * The threaded comment list, shared by the post sheet, the feed card's inline
 * thread, the desktop discussion pane and reel comments.
 *
 * Replies are grouped under the comment they answer, so a conversation reads
 * top-down instead of as one chronological queue. Each row can be voted on,
 * answered, reacted to with the app's own emoji set, and — when it is yours —
 * soft-deleted; a deleted comment that still holds replies stays as a
 * tombstone, because removing it would orphan the whole branch.
 */
export type CommentThreadProps = {
  tree: CommentTree<CommentRow>;
  /** Ids that survived pruning — deleted leaves are not rendered at all. */
  visible: Set<string>;
  votes?: CommentVotes;
  reactions?: CommentReactionMap;
  signedIn: boolean;
  /** The signed-in member's id, so a row knows whether Delete is its own. */
  myId?: string;
  /** The comment the composer is currently answering, for the ring. */
  replyingTo?: string | null;
  compact?: boolean;
  onReply: (comment: CommentRow) => void;
  onVote: (commentId: string) => void;
  onReact: (commentId: string, emoji: string) => void;
  onDelete: (comment: CommentRow) => void;
};

/**
 * Reactions that appeared on this row since the last render.
 *
 * The pill for an emoji you just added mounts with `pop`, so the reaction
 * visibly lands. Whatever was already there only wobbles on hover, which keeps
 * a thread full of reactions calm instead of permanently bouncing.
 */
function useFreshEmoji(emoji: string[]): Set<string> {
  const previous = useRef<Set<string>>(new Set(emoji));
  const [held, setHeld] = useState<Set<string>>(new Set());
  // Joining makes the dependency stable: the array is new every render, its
  // contents usually are not.
  const key = emoji.join("|");
  useEffect(() => {
    const next = new Set(emoji);
    const fresh = [...next].filter((value) => !previous.current.has(value));
    previous.current = next;
    if (!fresh.length) return;
    setHeld(new Set(fresh));
    // Hold the pop long enough to finish even if the thread re-renders.
    const timer = window.setTimeout(() => setHeld(new Set()), 600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the content of `emoji`
  }, [key]);
  return held;
}

function ReactionTray({ onPick, compact }: { onPick: (emoji: string) => void; compact: boolean }) {
  const [showMore, setShowMore] = useState(false);
  const size = compact ? "h-9 w-9" : "h-11 w-11";
  return (
    <div
      className="mt-1.5 animate-in fade-in-0 zoom-in-95 rounded-xl border border-divider bg-surface-2 p-1"
      data-comment-reaction-tray
    >
      <div className="flex flex-wrap items-center gap-0.5">
        {QUICK_REACTIONS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onPick(emoji)}
            aria-label={`React with ${emoji}`}
            className={cn(
              "grid shrink-0 place-items-center rounded-md transition-colors hover:bg-foreground/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70",
              size,
            )}
          >
            <AnimatedEmoji emoji={emoji} size={compact ? 19 : 22} motion="hover" />
          </button>
        ))}
        <button
          type="button"
          onClick={() => setShowMore((value) => !value)}
          aria-expanded={showMore}
          aria-label={showMore ? "Fewer reactions" : "More reactions"}
          className={cn(
            "grid shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70",
            size,
          )}
        >
          <Plus className={cn("motion-icon h-4 w-4", showMore && "rotate-45")} />
        </button>
      </div>
      {showMore && (
        <>
          <div className="mt-1 grid grid-cols-8 gap-0.5 border-t border-divider pt-1">
            {MORE_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onPick(emoji)}
                aria-label={`React with ${emoji}`}
                className="grid h-8 w-8 place-items-center rounded transition-colors hover:bg-foreground/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
              >
                <AnimatedEmoji emoji={emoji} size={17} motion="hover" />
              </button>
            ))}
          </div>
          {/* The shared pack: search + recents, same component as posts,
              Reels and Messages. */}
          <div className="mt-1 border-t border-divider pt-1.5">
            <RizzEmojiPanel compact onPick={onPick} columns={8} />
          </div>
        </>
      )}
    </div>
  );
}

const CommentNodeView = memo(function CommentNodeView({
  comment,
  depth,
  tree,
  visible,
  votes,
  reactions,
  signedIn,
  myId,
  replyingTo,
  compact,
  onReply,
  onVote,
  onReact,
  onDelete,
}: { comment: CommentRow; depth: number } & CommentThreadProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const deleted = Boolean(comment.deleted_at);
  const author = comment.author;
  const name = author?.display_name || author?.username || "someone";
  const children = (tree.children.get(comment.id) ?? []).filter((child) => visible.has(child.id));
  const branchSize = children.reduce(
    (total, child) => total + 1 + (tree.descendants.get(child.id) ?? 0),
    0,
  );
  const voted = votes?.mine.has(comment.id) ?? false;
  const voteCount = votes?.counts.get(comment.id) ?? 0;
  const groups: ReactionGroup[] = reactions?.get(comment.id) ?? [];
  const freshEmoji = useFreshEmoji(groups.map((group) => group.emoji));
  const owned = signedIn && !deleted && !!myId && comment.author_id === myId;

  return (
    <div data-comment-id={comment.id}>
      <div
        className={cn(
          "flex gap-3 px-1 transition-colors",
          compact ? "py-2" : "py-3",
          replyingTo === comment.id && "rounded-2xl bg-primary/[0.06]",
        )}
      >
        {/* Threads row: a big avatar in its own column, then the name, body and
            icon actions all starting to its right. */}
        <div className="flex shrink-0 flex-col items-center">
          {deleted ? (
            <span
              aria-hidden="true"
              className={cn(
                "grid place-items-center rounded-full border border-dashed border-divider text-[10px] text-muted-foreground",
                compact ? "h-[30px] w-[30px]" : "h-9 w-9",
              )}
            >
              ×
            </span>
          ) : (
            <InteractiveAvatar
              src={author?.avatar_url}
              fallback={name.charAt(0).toUpperCase()}
              size={compact ? 30 : 36}
              userId={comment.author_id}
              username={author?.username}
            />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            {deleted ? (
              <span className="text-[13px] italic text-muted-foreground">deleted</span>
            ) : (
              <ProfilePreviewTrigger
                username={author?.username ?? null}
                className="min-w-0 max-w-[12rem] truncate text-[13px] font-semibold"
              >
                {name}
              </ProfilePreviewTrigger>
            )}
            <span className="shrink-0 text-[12px] text-muted-foreground">
              {timeAgo(comment.created_at)}
            </span>
          </div>

          {!deleted && depth > 0 && tree.byId.get(comment.parent_comment_id ?? "")?.deleted_at && (
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
              <CornerDownRight className="h-3 w-3 shrink-0" />
              replying to a deleted comment
            </p>
          )}

          {deleted ? (
            <p className="mt-0.5 text-[14px] italic text-muted-foreground/80">
              This comment was deleted.
            </p>
          ) : (
            <p
              className={cn(
                "mt-0.5 whitespace-pre-wrap break-words leading-[1.45]",
                compact ? "text-[13px]" : "text-[14px]",
                emojiTextClass(comment.body, "comment"),
              )}
            >
              <CommentBody body={comment.body} />
            </p>
          )}

          {groups.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {groups.slice(0, 6).map((group) => (
                <button
                  key={group.emoji}
                  type="button"
                  onClick={() => onReact(comment.id, group.emoji)}
                  aria-pressed={group.mine}
                  aria-label={`${group.emoji} ${group.count}${group.mine ? ", including you" : ""}`}
                  disabled={!signedIn}
                  className={cn(
                    "flex h-6 items-center gap-1 rounded-full border px-1.5 text-[11px] leading-none transition",
                    group.mine
                      ? "border-primary/45 bg-primary/15 text-foreground"
                      : "border-divider bg-foreground/[0.05] text-muted-foreground hover:border-divider hover:text-foreground",
                    !signedIn && "cursor-default",
                  )}
                >
                  <AnimatedEmoji
                    emoji={group.emoji}
                    size={14}
                    motion={freshEmoji.has(group.emoji) ? "pop" : "hover"}
                  />
                  <span className="tabular-nums">{group.count}</span>
                </button>
              ))}
              {groups.length > 6 && (
                <span className="text-[10px] text-muted-foreground">+{groups.length - 6}</span>
              )}
            </div>
          )}

          {!deleted && (
            <div className={cn("mt-1 flex flex-wrap items-center text-muted-foreground", compact ? "gap-3.5" : "gap-4")}>
              <button
                type="button"
                onClick={() => onVote(comment.id)}
                aria-pressed={voted}
                data-comment-vote
                aria-label={voted ? "Remove your like" : "Like this comment"}
                className={cn(
                  "flex h-8 items-center gap-1 rounded-full text-[12px] transition-colors hover:text-foreground",
                  voted && "text-destructive",
                )}
              >
                <Heart
                  className={cn(
                    "motion-icon",
                    compact ? "h-[17px] w-[17px]" : "h-[19px] w-[19px]",
                    voted && "fill-current",
                  )}
                  strokeWidth={1.8}
                />
                {voteCount > 0 && <span className="tabular-nums">{formatCount(voteCount)}</span>}
              </button>
              {signedIn && (
                <button
                  type="button"
                  onClick={() => onReply(comment)}
                  aria-label="Reply to this comment"
                  className="flex h-8 items-center gap-1 rounded-full text-[12px] transition-colors hover:text-foreground"
                >
                  <MessageCircle
                    className={compact ? "h-[17px] w-[17px]" : "h-[19px] w-[19px]"}
                    strokeWidth={1.8}
                  />
                  {branchSize > 0 && <span className="tabular-nums">{branchSize}</span>}
                </button>
              )}
              {signedIn && (
                <button
                  type="button"
                  onClick={() => setPickerOpen((open) => !open)}
                  aria-expanded={pickerOpen}
                  aria-label="React with an emoji"
                  className={cn(
                    "flex h-8 items-center rounded-full transition-colors hover:text-foreground",
                    pickerOpen && "text-primary",
                  )}
                >
                  <SmilePlus
                    className={compact ? "h-[17px] w-[17px]" : "h-[19px] w-[19px]"}
                    strokeWidth={1.8}
                  />
                </button>
              )}
              {owned && (
                <button
                  type="button"
                  onClick={() => onDelete(comment)}
                  aria-label="Delete comment"
                  className="flex h-8 items-center rounded-full transition-colors hover:text-destructive"
                >
                  <Trash2
                    className={compact ? "h-[17px] w-[17px]" : "h-[19px] w-[19px]"}
                    strokeWidth={1.8}
                  />
                </button>
              )}
              {children.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCollapsed((value) => !value)}
                  className="ml-auto flex items-center gap-1 rounded-full py-0.5 text-[11px] font-medium transition-colors hover:text-foreground"
                >
                  {collapsed ? (
                    <ChevronDown className="motion-icon h-3 w-3" />
                  ) : (
                    <ChevronUp className="motion-icon h-3 w-3" />
                  )}
                  {collapsed
                    ? `Show ${branchSize} ${branchSize === 1 ? "reply" : "replies"}`
                    : "Hide replies"}
                </button>
              )}
            </div>
          )}

          {pickerOpen && !deleted && (
            <ReactionTray
              compact={Boolean(compact)}
              onPick={(emoji) => {
                onReact(comment.id, emoji);
                setPickerOpen(false);
              }}
            />
          )}
        </div>
      </div>

      {children.length > 0 && !collapsed && (
        <div
          className={cn(
            "border-l border-divider",
            depth < MAX_COMMENT_INDENT_DEPTH
              ? compact
                ? "ml-[15px] pl-3"
                : "ml-[18px] pl-3"
              : "ml-0 pl-0",
          )}
        >
          {children.map((child) => (
            <CommentNodeView
              key={child.id}
              comment={child}
              depth={depth + 1}
              tree={tree}
              visible={visible}
              votes={votes}
              reactions={reactions}
              signedIn={signedIn}
              myId={myId}
              replyingTo={replyingTo}
              compact={compact}
              onReply={onReply}
              onVote={onVote}
              onReact={onReact}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
});

export function CommentThread(props: CommentThreadProps) {
  const { tree, visible } = props;
  return (
    <div className="[&>div+div]:border-t [&>div+div]:border-divider" role="list">
      {tree.roots
        .filter((root) => visible.has(root.id))
        .map((root) => (
          <div key={root.id} role="listitem">
            <CommentNodeView comment={root} depth={0} {...props} />
          </div>
        ))}
    </div>
  );
}
