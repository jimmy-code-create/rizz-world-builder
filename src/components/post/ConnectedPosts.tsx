import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/ui/avatar";
import { EmojiText } from "@/components/emoji/EmojiText";
import { useAuth } from "@/lib/auth";
import { createPost, fetchPostThread, type FeedPost } from "@/lib/posts";
import { formatRelativeTime } from "@/lib/i18n";
import { toast } from "@/lib/toast";

/**
 * Connected posts — a thread of one author's posts linked together.
 *
 * A post can continue an earlier one without quoting it: the follow-up stores
 * the chain's root in `posts.thread_id`, so the whole story reads in order on
 * every part's page. Only the author can add to the chain, and the database
 * trigger keeps every connection inside that author's own thread.
 *
 * The other parts stay compact, like replies in a thread: one avatar line, a
 * few lines of caption and small square photos — never a second full post card.
 *
 * Until the migration is applied the query fails, and the section hides itself
 * rather than offering a composer that cannot save.
 */
export function ConnectedPosts({ post }: { post: FeedPost }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const rootId = post.thread_id ?? post.id;
  const [caption, setCaption] = useState("");

  const thread = useQuery({
    queryKey: ["post-thread", rootId],
    queryFn: () => fetchPostThread(post),
    retry: false,
  });

  const add = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to connect a post.");
      return createPost({ authorId: user.id, caption, threadId: rootId });
    },
    onSuccess: () => {
      setCaption("");
      void qc.invalidateQueries({ queryKey: ["post-thread", rootId] });
      void qc.invalidateQueries({ queryKey: ["feed"] });
      void qc.invalidateQueries({ queryKey: ["user-posts"] });
      toast.success("Connected to the thread");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (thread.isError) return null;

  const parts = thread.data ?? [];
  const position = parts.findIndex((part) => part.id === post.id);
  const others = parts.filter((part) => part.id !== post.id);
  const isAuthor = !!user && user.id === post.author_id;

  if (!thread.isLoading && parts.length <= 1 && !isAuthor) return null;

  return (
    <section aria-label="Connected posts" className="mt-3 border-t border-divider pt-3">
      <header className="flex items-center gap-2 px-1 pb-2">
        <Link2 className="h-3.5 w-3.5 shrink-0 text-primary" />
        <p className="min-w-0 flex-1 truncate text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          Connected
          <span className="ml-1.5 font-medium normal-case tracking-normal text-muted-foreground/80">
            {parts.length > 1
              ? `${parts.length} posts${position >= 0 ? ` · part ${position + 1} of ${parts.length}` : ""}`
              : isAuthor
                ? "start a chain"
                : "one post"}
          </span>
        </p>
        {post.thread_id ? (
          <Link
            to="/p/$postId"
            params={{ postId: rootId }}
            className="shrink-0 text-[11px] font-semibold text-primary"
          >
            Start
          </Link>
        ) : null}
      </header>

      {others.length > 0 ? (
        <ol>
          {others.map((part) => {
            const index = parts.findIndex((item) => item.id === part.id) + 1;
            const photos = (
              part.media_urls?.length ? part.media_urls : part.media_url ? [part.media_url] : []
            ).slice(0, 3);
            return (
              <li key={part.id}>
                <Link
                  to="/p/$postId"
                  params={{ postId: part.id }}
                  className="flex gap-2.5 rounded-2xl px-1 py-2.5 transition-colors hover:bg-foreground/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="flex flex-col items-center">
                    <UserAvatar
                      src={part.author?.avatar_url}
                      fallback={part.author?.username?.slice(0, 1).toUpperCase() || "?"}
                      size="sm"
                    />
                    <span className="mt-1 font-mono text-[10px] font-semibold text-muted-foreground/70">
                      {index}/{parts.length}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-1.5">
                      <span className="truncate text-[13px] font-semibold text-foreground">
                        {part.author?.username ? `@${part.author.username}` : "Post"}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {formatRelativeTime(part.created_at)}
                      </span>
                    </span>
                    {part.caption ? (
                      <span className="mt-0.5 line-clamp-3 block text-[13.5px] leading-snug text-foreground">
                        <EmojiText text={part.caption} />
                      </span>
                    ) : (
                      <span className="mt-0.5 block text-[13px] text-muted-foreground">
                        Photo post
                      </span>
                    )}
                    {photos.length > 0 ? (
                      <span className="mt-1.5 flex gap-1.5">
                        {photos.map((url) => (
                          <img
                            key={url}
                            src={url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-24 w-[72px] rounded-lg bg-surface-2 object-cover"
                          />
                        ))}
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      ) : thread.isLoading ? (
        <div className="flex items-center gap-2 px-1 py-3 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading the thread…
        </div>
      ) : null}

      {isAuthor ? (
        <div className="mt-1 flex items-end gap-2 rounded-2xl bg-surface-2 p-2">
          <Textarea
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            placeholder="Add to this thread…"
            rows={1}
            maxLength={2000}
            className="max-h-32 min-h-[40px] flex-1 resize-none border-0 bg-transparent px-1.5 py-2 text-sm shadow-none focus-visible:ring-0"
          />
          <Button
            type="button"
            size="icon"
            disabled={!caption.trim() || add.isPending}
            onClick={() => add.mutate()}
            aria-label="Connect a post"
            className="h-9 w-9 shrink-0 rounded-full"
          >
            {add.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
