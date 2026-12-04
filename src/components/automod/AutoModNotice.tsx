import { Link } from "@tanstack/react-router";
import { ArrowRight, ShieldAlert } from "lucide-react";
import { automodRuleInfo } from "@/lib/automod-rules";
import { RIZZ_OFFICIAL_ID } from "@/lib/post-quality";

/**
 * A removed post, the way Reddit shows an AutoModerator removal.
 *
 * The post was published first, then taken down by the queue a few seconds
 * later, so the owner still sees what they wrote with a clear stamp on it
 * instead of the post silently vanishing. The rule tag names the exact rule
 * that fired and the fix line says what to do next time.
 */
export function AutoModNotice({
  post,
}: {
  post: {
    caption?: string | null;
    moderation_reason?: string | null;
    moderation_rule?: string | null;
  };
}) {
  const rule = automodRuleInfo(post.moderation_rule);

  return (
    <article className="automod-notice">
      <div className="automod-notice__head">
        <span className="automod-notice__mark" aria-hidden="true">
          <ShieldAlert />
        </span>
        <span className="automod-notice__badge">AUTOMOD</span>
        {rule ? <span className="automod-notice__rule">{rule.label}</span> : null}
        <span className="automod-notice__by">removed this post</span>
      </div>
      <p className="automod-notice__reason">
        {post.moderation_reason ?? "This post broke the feed rules."}
      </p>
      {rule ? (
        <p className="automod-notice__fix">
          <span className="automod-notice__fix-label">Next time</span>
          {rule.fix}
        </p>
      ) : null}
      {post.caption ? (
        <blockquote className="automod-notice__caption">
          “{post.caption.slice(0, 160)}”
        </blockquote>
      ) : null}
      <Link
        to="/dm/$userId"
        params={{ userId: RIZZ_OFFICIAL_ID }}
        className="automod-notice__cta"
      >
        Open the review in RIZZ HQ
        <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
      </Link>
    </article>
  );
}
