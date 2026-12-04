-- ============================================================================
-- AutoMod: named rule tags.
--
-- "It broke the feed rules" is a shrug. Every removal now carries one stable
-- rule code, so the removed post, the RIZZ HQ review card and the notification
-- can name the rule ("Link dump", "All caps") and show that rule's fix.
--
--   posts.moderation_rule    — the code shown on the removed post
--   automod_queue.rule       — the same code, carried until the sweep runs
--   feed_rule_code(reason)   — the one place a reason string becomes a code
--
-- Also re-asserts the deferrable queue foreign key from
-- 20261204020000_automod_queue_deferrable_fk.sql, so this file is safe to run
-- on its own: the queue row is written in the same transaction as the post.
--
-- Safe to re-run.
-- ============================================================================

ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS moderation_rule text;

ALTER TABLE public.automod_queue
  ADD COLUMN IF NOT EXISTS rule text;

ALTER TABLE public.automod_queue
  DROP CONSTRAINT IF EXISTS automod_queue_post_id_fkey;

ALTER TABLE public.automod_queue
  ADD CONSTRAINT automod_queue_post_id_fkey
  FOREIGN KEY (post_id) REFERENCES public.posts(id) ON DELETE CASCADE
  DEFERRABLE INITIALLY DEFERRED;

-- ------------------------------------------------------------- reason → code
CREATE OR REPLACE FUNCTION public.feed_rule_code(_reason text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $function$
  SELECT CASE
    WHEN _reason IS NULL OR btrim(_reason) = '' THEN NULL
    WHEN _reason ILIKE '%no caption, photo, or quoted context%' THEN 'no_content'
    WHEN _reason ILIKE '%only symbols or emoji%' THEN 'symbols_only'
    WHEN _reason ILIKE '%Shortened, invite, or contact links%' THEN 'scam_link'
    WHEN _reason ILIKE '%mostly links%' THEN 'too_many_links'
    WHEN _reason ILIKE '%engagement bait%' THEN 'engagement_bait'
    WHEN _reason ILIKE '%only a greeting%' THEN 'low_effort'
    WHEN _reason ILIKE '%only tags people%' THEN 'mentions_only'
    WHEN _reason ILIKE '%wall of hashtags%' THEN 'hashtag_wall'
    WHEN _reason ILIKE '%written in all caps%' THEN 'shouting'
    WHEN _reason ILIKE '%repeats the same character%' THEN 'char_spam'
    WHEN _reason ILIKE '%repeats the same words%' THEN 'word_repeat'
    WHEN _reason ILIKE '%Two words is not enough%' THEN 'too_short'
    WHEN _reason ILIKE '%repeats a post you already shared%' THEN 'duplicate'
    ELSE NULL
  END;
$function$;

REVOKE ALL ON FUNCTION public.feed_rule_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.feed_rule_code(text) TO authenticated, service_role;

-- --------------------------------------------------------------- the trigger
CREATE OR REPLACE FUNCTION public.moderate_feed_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  reason text;
  rule text;
BEGIN
  IF cardinality(NEW.media_urls) > 6 THEN
    RAISE EXCEPTION 'You can attach up to six photos.';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(NEW.media_urls) u WHERE u IS NULL OR u !~ '^https://') THEN
    RAISE EXCEPTION 'Photo links must use HTTPS.';
  END IF;
  IF cardinality(NEW.media_urls) > 0 THEN
    IF NEW.media_type = 'video' THEN
      RAISE EXCEPTION 'A reel cannot contain a photo gallery.';
    END IF;
    NEW.media_url := NEW.media_urls[1];
    NEW.media_type := 'image';
  END IF;

  -- Removal is final: an edit cannot launder a removed post back in.
  IF TG_OP = 'UPDATE' AND OLD.moderation_status = 'removed' THEN
    NEW.moderation_status := OLD.moderation_status;
    NEW.moderation_reason := OLD.moderation_reason;
    NEW.moderation_rule := OLD.moderation_rule;
    RETURN NEW;
  END IF;

  -- The sweep owns this transition; do not re-queue or re-notify it.
  IF TG_OP = 'UPDATE' AND NEW.moderation_status = 'removed' THEN
    RETURN NEW;
  END IF;

  reason := public.evaluate_feed_quality(NEW.caption, NEW.media_type, NEW.media_url, NEW.quote_post_id);

  IF NEW.media_type IS DISTINCT FROM 'video' AND EXISTS (
    SELECT 1 FROM public.posts p
    WHERE p.author_id = NEW.author_id
      AND p.id <> NEW.id
      AND p.created_at > now() - interval '24 hours'
      AND lower(btrim(coalesce(p.caption, ''))) = lower(btrim(coalesce(NEW.caption, '')))
      AND p.media_url IS NOT DISTINCT FROM NEW.media_url
      AND p.media_urls = NEW.media_urls
      AND p.moderation_status = 'approved'
  ) THEN
    reason := 'This repeats a post you already shared in the last 24 hours, with the same caption and media. Add new content instead of reposting the same thing.';
  END IF;

  rule := public.feed_rule_code(reason);

  IF reason IS NULL THEN
    NEW.moderation_status := 'approved';
    NEW.moderation_reason := NULL;
    NEW.moderation_rule := NULL;
    DELETE FROM public.automod_queue WHERE post_id = NEW.id;
    RETURN NEW;
  END IF;

  -- Publish now. The queue takes it down a few seconds later.
  NEW.moderation_status := 'approved';
  NEW.moderation_reason := reason;
  NEW.moderation_rule := rule;

  INSERT INTO public.automod_queue(post_id, author_id, reason, rule, due_at)
  VALUES (NEW.id, NEW.author_id, reason, rule, now() + interval '6 seconds')
  ON CONFLICT (post_id) DO UPDATE
    SET reason = EXCLUDED.reason,
        rule = EXCLUDED.rule,
        due_at = LEAST(public.automod_queue.due_at, EXCLUDED.due_at);

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS posts_quality_guard ON public.posts;
CREATE TRIGGER posts_quality_guard
  BEFORE INSERT OR UPDATE OF caption, media_url, media_urls, media_type, moderation_status, moderation_reason
  ON public.posts FOR EACH ROW EXECUTE FUNCTION public.moderate_feed_post();

-- ---------------------------------------------------------------- the sweep
CREATE OR REPLACE FUNCTION public.process_automod_queue()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  row record;
  official uuid;
  msg uuid;
  detail text;
  fix text;
  handled integer := 0;
BEGIN
  SELECT user_id INTO official FROM public.system_identities WHERE kind = 'rizz_official';

  FOR row IN
    SELECT q.post_id, q.author_id, q.reason, q.rule, p.caption
    FROM public.automod_queue q
    JOIN public.posts p ON p.id = q.post_id
    WHERE q.due_at <= now()
      AND p.moderation_status = 'approved'
    FOR UPDATE OF p
  LOOP
    UPDATE public.posts
    SET moderation_status = 'removed',
        moderation_reason = row.reason,
        moderation_rule = coalesce(row.rule, public.feed_rule_code(row.reason))
    WHERE id = row.post_id;

    IF official IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.direct_messages
      WHERE recipient_id = row.author_id
        AND sender_id = official
        AND card->>'post_id' = row.post_id::text
    ) THEN
      fix := CASE coalesce(row.rule, public.feed_rule_code(row.reason))
        WHEN 'no_content' THEN 'Add what you want to say, or attach a photo.'
        WHEN 'symbols_only' THEN 'Write the story in words — emoji alone give people nothing to reply to.'
        WHEN 'scam_link' THEN 'Drop the shortened or invite link and say what you are sharing.'
        WHEN 'too_many_links' THEN 'Keep one link, and say what it is and why it matters.'
        WHEN 'engagement_bait' THEN 'Ask a real question or tell the story instead of farming follows.'
        WHEN 'low_effort' THEN 'Write a sentence with something in it — a thought, a moment, a question.'
        WHEN 'mentions_only' THEN 'Say what you want to say, or send it as a DM.'
        WHEN 'hashtag_wall' THEN 'Keep a couple of tags and write the post itself.'
        WHEN 'shouting' THEN 'Write it again in normal case so people can read it.'
        WHEN 'char_spam' THEN 'Replace the repeated characters with the sentence you meant to write.'
        WHEN 'word_repeat' THEN 'Say it once, with an actual detail.'
        WHEN 'too_short' THEN 'Add what happened, what you think, or a photo.'
        WHEN 'duplicate' THEN 'Post something new — a different photo, angle or thought.'
        ELSE 'Add original context — a story, a question, a specific observation, or a photo.'
      END;

      detail := 'Your post was taken out of the feed.'
        || E'\n\nWhy: ' || row.reason
        || E'\nFix: ' || fix
        || E'\n\nYour caption: ' || left(coalesce(row.caption, '(no caption)'), 500)
        || E'\n\nReels are not affected. RIZZ HQ is one-way: no replies, no calls, no knocks.';

      INSERT INTO public.direct_messages(sender_id, recipient_id, body, card)
      VALUES (
        official,
        row.author_id,
        detail,
        jsonb_build_object(
          'type', 'official_update',
          'kind', 'review',
          'title', 'Post removed',
          'rule', coalesce(row.rule, public.feed_rule_code(row.reason)),
          'body', 'Why: ' || row.reason
            || E'\n\nFix: ' || fix
            || E'\n\nYour caption: ' || left(coalesce(row.caption, '(no caption)'), 300),
          'url', '/dms',
          'post_id', row.post_id
        )
      )
      RETURNING id INTO msg;

      INSERT INTO public.notifications(user_id, actor_id, type, title, body, data)
      VALUES (
        row.author_id,
        official,
        'official',
        'RIZZ HQ · Post removed',
        row.reason,
        jsonb_build_object(
          'url', '/dm/' || official || '?message=' || msg,
          'message_id', msg,
          'removed_post_id', row.post_id,
          'rule', coalesce(row.rule, public.feed_rule_code(row.reason)),
          'source', 'moderation'
        )
      );
    END IF;

    handled := handled + 1;
  END LOOP;

  DELETE FROM public.automod_queue q
  USING public.posts p
  WHERE q.post_id = p.id AND p.moderation_status = 'removed';

  RETURN handled;
END;
$function$;

REVOKE ALL ON FUNCTION public.process_automod_queue() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_automod_queue() TO authenticated, service_role;

-- ---------------------------------------------------------------- backfill
UPDATE public.posts
SET moderation_rule = public.feed_rule_code(moderation_reason)
WHERE moderation_status = 'removed'
  AND moderation_rule IS NULL
  AND moderation_reason IS NOT NULL;

UPDATE public.automod_queue
SET rule = public.feed_rule_code(reason)
WHERE rule IS NULL;

-- The sweep is idempotent and only touches due rows, so the browser may nudge
-- it. pg_cron does the same work even when nobody has the app open.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    BEGIN
      PERFORM cron.schedule(
        'rizz-automod-sweep',
        '* * * * *',
        'select public.process_automod_queue();'
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
