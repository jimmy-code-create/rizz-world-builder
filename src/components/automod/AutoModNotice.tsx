import { Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { RIZZ_OFFICIAL_ID } from "@/lib/post-quality";

/**
 * A removed post, the way Reddit shows an AutoModerator removal.
 *
 * The post was published first, then taken down by the queue a few seconds
 * later, so the owner still sees what they wrote with a clear stamp on it
 * instead of the post silently vanishing.
 */
export function AutoModNotice({
  post,
}: {
  post: { caption?: string | null; moderation_reason?: string | null };
}) {
  return (
    <article className="automod-notice">
      <div className="automod-notice__head">
        <span className="automod-notice__badge">
          <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" />
          AUTOMOD
        </span>
        <span className="automod-notice__by">Removed by RIZZ AutoMod</span>
      </div>
      <p className="automod-notice__reason">
        {post.moderation_reason ?? "This post broke the feed rules."}
      </p>
      {post.caption ? (
        <p className="automod-notice__caption">
          <span aria-hidden="true">“</span>
          {post.caption.slice(0, 160)}
          <span aria-hidden="true">”</span>
        </p>
      ) : null}
      <Link
        to="/dm/$userId"
        params={{ userId: RIZZ_OFFICIAL_ID }}
        className="automod-notice__cta"
      >
        See the full note in Messages
      </Link>
    </article>
  );
}
