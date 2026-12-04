import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CornerDownRight, Link2, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
    <section
      aria-label="Connected posts"
      className="glass mt-3 overflow-hidden rounded-3xl border border-divider"
    >
      <header className="flex items-center gap-2.5 border-b border-divider px-4 py-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
          <Link2 className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">Connected</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {parts.length > 1
              ? `${parts.length} posts · ${position >= 0 ? `part ${position + 1} of ${parts.length}` : "linked"}`
              : isAuthor
                ? "Keep the story going"
                : "One post in this thread"}
          </p>
        </div>
        {post.thread_id ? (
          <Link
            to="/p/$postId"
            params={{ postId: rootId }}
            className="shrink-0 rounded-full border border-divider px-2.5 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/10"
          >
            Start
          </Link>
        ) : null}
      </header>

      {others.length > 0 ? (
        <ol className="divide-y divide-divider">
          {others.map((part) => {
            const index = parts.findIndex((item) => item.id === part.id) + 1;
            return (
              <li key={part.id}>
                <Link
                  to="/p/$postId"
                  params={{ postId: part.id }}
                  className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-foreground/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-divider font-mono text-[10px] font-semibold text-muted-foreground">
                    {index}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-semibold text-muted-foreground">
                      {part.author?.username ? `@${part.author.username}` : "Post"} ·{" "}
                      {formatRelativeTime(part.created_at)}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-sm leading-snug text-foreground">
                      {part.caption ? <EmojiText text={part.caption} /> : "Photo post"}
                    </span>
                  </span>
                  {part.media_url && part.media_type === "image" ? (
                    <img
                      src={part.media_url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-12 w-12 shrink-0 rounded-lg border border-divider object-cover"
                    />
                  ) : (
                    <CornerDownRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      ) : thread.isLoading ? (
        <div className="flex items-center gap-2 px-4 py-4 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading the thread…
        </div>
      ) : null}

      {isAuthor ? (
        <div className="border-t border-divider p-3">
          <Textarea
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            placeholder="Connect another post to this thread…"
            rows={2}
            maxLength={2000}
            className="min-h-[64px] resize-none rounded-2xl border-divider bg-surface-2 text-sm"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground">
              Same author, same thread.
            </span>
            <Button
              type="button"
              size="sm"
              disabled={!caption.trim() || add.isPending}
              onClick={() => add.mutate()}
              className="h-9 gap-1.5 rounded-full px-4"
            >
              {add.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Connect
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
