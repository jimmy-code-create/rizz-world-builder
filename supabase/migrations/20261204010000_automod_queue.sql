-- ============================================================================
-- AutoMod, the Reddit way: publish first, remove a few seconds later.
--
--  * A post that trips the feed rules is still published (moderation_status
--    stays 'approved') and is queued instead of being rejected at write time.
--  * process_automod_queue() takes due posts down and sends exactly one notice
--    to the author: a REVIEW card from RIZZ HQ plus a notification. The notice
--    is keyed by post id, so re-runs and retries cannot double-send.
--  * pg_cron runs the sweep every minute when it is installed; the app also
--    nudges the RPC while it is open. Either way the queue drains itself.
--
-- Safe to re-run.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.automod_queue (
  post_id uuid PRIMARY KEY REFERENCES public.posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL,
  due_at timestamptz NOT NULL DEFAULT now() + interval '6 seconds',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS automod_queue_due ON public.automod_queue (due_at);

ALTER TABLE public.automod_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.automod_queue FROM anon, authenticated;
GRANT ALL ON public.automod_queue TO service_role;

-- --------------------------------------------------------------- the trigger
CREATE OR REPLACE FUNCTION public.moderate_feed_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  reason text;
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

  IF reason IS NULL THEN
    NEW.moderation_status := 'approved';
    NEW.moderation_reason := NULL;
    DELETE FROM public.automod_queue WHERE post_id = NEW.id;
    RETURN NEW;
  END IF;

  -- Publish now. The queue takes it down a few seconds later.
  NEW.moderation_status := 'approved';
  NEW.moderation_reason := reason;

  INSERT INTO public.automod_queue(post_id, author_id, reason, due_at)
  VALUES (NEW.id, NEW.author_id, reason, now() + interval '6 seconds')
  ON CONFLICT (post_id) DO UPDATE
    SET reason = EXCLUDED.reason,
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
    SELECT q.post_id, q.author_id, q.reason, p.caption
    FROM public.automod_queue q
    JOIN public.posts p ON p.id = q.post_id
    WHERE q.due_at <= now()
      AND p.moderation_status = 'approved'
    FOR UPDATE OF p
  LOOP
    UPDATE public.posts
    SET moderation_status = 'removed',
        moderation_reason = row.reason
    WHERE id = row.post_id;

    IF official IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.direct_messages
      WHERE recipient_id = row.author_id
        AND sender_id = official
        AND card->>'post_id' = row.post_id::text
    ) THEN
      fix := CASE
        WHEN row.reason ILIKE '%photo%' OR row.reason ILIKE '%media%' THEN 'Attach the photo you were describing, or write the story out.'
        WHEN row.reason ILIKE '%link%' THEN 'Keep one link and say what it is.'
        WHEN row.reason ILIKE '%hashtag%' THEN 'Write two lines of actual post and keep a couple of tags.'
        WHEN row.reason ILIKE '%caps%' THEN 'Write it again in normal case.'
        WHEN row.reason ILIKE '%bait%' OR row.reason ILIKE '%follow%' THEN 'Ask a real question or tell the story instead.'
        WHEN row.reason ILIKE '%repeat%' THEN 'Say it once, with new detail.'
        ELSE 'Add original context — a story, a question, a specific observation, or a photo.'
      END;

      detail := 'Your post was removed from the feed.'
        || E'\n\nWhy: ' || row.reason
        || E'\nHow to fix it: ' || fix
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
          'body', row.reason || E'\n\n' || fix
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
