-- ============================================================================
-- RIZZ HQ — one house identity, one-way broadcasts, stricter feed quality.
--
--  * official_updates is the outbox: every announcement is stored before it is
--    fanned out, so the same notice can be audited and re-sent.
--  * broadcast_official_update() writes one DM + one notification per account.
--    Only the service role may call it: nobody can impersonate the house.
--  * knocks are blocked at the table for system identities. RIZZ HQ has no door.
--  * evaluate_feed_quality() gains scam links, engagement bait, hashtag walls,
--    shouting, character spam and mention-only posts.
--
-- Safe to re-run.
-- ============================================================================

-- ------------------------------------------------------------- the outbox
CREATE TABLE IF NOT EXISTS public.official_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'update'
    CHECK (kind IN ('update', 'drop', 'safety', 'review', 'event')),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 4000),
  url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS official_updates_recent
  ON public.official_updates (created_at DESC);

ALTER TABLE public.official_updates ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.official_updates TO authenticated;
GRANT ALL ON public.official_updates TO service_role;
DROP POLICY IF EXISTS "Members read official updates" ON public.official_updates;
CREATE POLICY "Members read official updates"
  ON public.official_updates FOR SELECT TO authenticated USING (true);

-- ------------------------------------------------------------- the broadcast
/**
 * Sends one announcement to every account, as a DM from RIZZ HQ plus a
 * notification. Returns how many accounts received it.
 *
 * Wrapped in SECURITY DEFINER because it writes across every mailbox; the
 * execute grant is service_role only, and the DM guard never sees a client
 * session here (auth.uid() is null for the service role).
 */
CREATE OR REPLACE FUNCTION public.broadcast_official_update(
  _kind text,
  _title text,
  _body text DEFAULT '',
  _url text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_kind text := lower(coalesce(_kind, 'update'));
  v_title text := btrim(coalesce(_title, ''));
  v_body text := btrim(coalesce(_body, ''));
  v_url text := nullif(btrim(coalesce(_url, '')), '');
  v_official uuid;
  v_update uuid;
  v_card jsonb;
  v_text text;
  v_count integer;
BEGIN
  IF v_kind NOT IN ('update', 'drop', 'safety', 'review', 'event') THEN
    RAISE EXCEPTION 'Unknown broadcast kind: %', v_kind;
  END IF;
  IF v_title = '' OR char_length(v_title) > 120 THEN
    RAISE EXCEPTION 'Broadcasts need a title of 1–120 characters';
  END IF;
  IF char_length(v_body) > 4000 THEN
    RAISE EXCEPTION 'Keep the broadcast body under 4000 characters';
  END IF;

  SELECT user_id INTO v_official
  FROM public.system_identities
  WHERE kind = 'rizz_official';

  IF v_official IS NULL THEN
    RAISE EXCEPTION 'RIZZ HQ identity is missing';
  END IF;

  INSERT INTO public.official_updates(kind, title, body, url, published_by)
  VALUES (v_kind, v_title, v_body, v_url, auth.uid())
  RETURNING id INTO v_update;

  v_card := jsonb_build_object(
    'type', 'official_update',
    'kind', v_kind,
    'title', v_title,
    'body', v_body,
    'url', v_url,
    'update_id', v_update
  );
  v_text := v_title
    || CASE WHEN v_body = '' THEN '' ELSE E'\n\n' || v_body END
    || CASE WHEN v_url IS NULL THEN '' ELSE E'\n\n' || v_url END;

  INSERT INTO public.direct_messages(sender_id, recipient_id, body, card)
  SELECT v_official, p.id, v_text, v_card
  FROM public.profiles AS p
  WHERE p.id <> v_official;

  GET DIAGNOSTICS v_count = ROW_COUNT;

  INSERT INTO public.notifications(user_id, actor_id, type, title, body, data)
  SELECT
    p.id,
    v_official,
    'official',
    'RIZZ HQ · ' || v_title,
    left(v_body, 200),
    jsonb_build_object(
      'url', '/dm/' || v_official,
      'source', 'official_update',
      'update_id', v_update,
      'kind', v_kind
    )
  FROM public.profiles AS p
  WHERE p.id <> v_official;

  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.broadcast_official_update(text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.broadcast_official_update(text, text, text, text)
  TO service_role;

-- ---------------------------------------------------------- knocks: no door
CREATE OR REPLACE FUNCTION public.block_system_identity_knocks()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM public.system_identities WHERE user_id = NEW.to_user) THEN
    RAISE EXCEPTION 'RIZZ HQ has no door — it only broadcasts.';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS knocks_system_guard ON public.knocks;
CREATE TRIGGER knocks_system_guard
  BEFORE INSERT ON public.knocks
  FOR EACH ROW EXECUTE FUNCTION public.block_system_identity_knocks();

-- ------------------------------------------------------- feed quality rules
CREATE OR REPLACE FUNCTION public.evaluate_feed_quality(
  _caption text,
  _media_type text,
  _media_url text,
  _quote uuid
) RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $function$
DECLARE
  clean text := btrim(coalesce(_caption, ''));
  words text[];
  letters text;
  caps text;
  links integer;
  tags integer;
BEGIN
  -- Reels and posts with media or quoted context carry their own substance.
  IF _media_type = 'video' THEN RETURN NULL; END IF;
  IF _media_url IS NOT NULL OR _quote IS NOT NULL THEN RETURN NULL; END IF;

  IF clean = '' THEN
    RETURN 'This post has no caption, photo, or quoted context. Add meaningful content before posting again.';
  END IF;

  IF clean !~ '[[:alnum:]]' THEN
    RETURN 'This post contains only symbols or emoji, with no story, explanation, or photo. Add context to give readers something to engage with.';
  END IF;

  -- Scam and invite links: a bare shortened/telegram/WhatsApp link is never a post.
  IF clean ~* 'https?://[^[:space:]]*(bit\.ly|tinyurl\.com|t\.co|is\.gd|linktr\.ee|wa\.me|t\.me|telegram\.me|discord\.gg)' THEN
    RETURN 'Shortened, invite, or contact links are removed from the feed. Share the destination in your profile instead, or post a photo with a real caption.';
  END IF;

  SELECT count(*) INTO links FROM regexp_matches(clean, 'https?://', 'gi');
  IF links >= 3 THEN
    RETURN 'This post is mostly links. Keep one link, and explain what it is and why it matters.';
  END IF;

  -- Engagement bait: asking for follows, likes or DMs instead of saying something.
  IF clean ~* '\m(follow for follow|f4f|l4l|like for like|sub4sub|dm me for promo|dm for promo|check my bio|comment done|first comment|drop a follow)\M' THEN
    RETURN 'This reads as engagement bait rather than a post. Say the thing, tell the story, or ask a real question instead of farming follows.';
  END IF;

  IF lower(clean) ~ '^(hi|hey|hello|test|ok|lol|first|nice|yo|spam|gm|gn)[.!? ]*$' THEN
    RETURN 'This post is only a greeting, test, or one-word reaction. Share a story, observation, question, or photo instead.';
  END IF;

  IF clean ~* '^([[:space:]]*@[[:alnum:]_]+[[:space:]]*)+$' THEN
    RETURN 'This post only tags people. Add what you actually want to say, or send it as a DM.';
  END IF;

  SELECT count(*) INTO tags FROM regexp_matches(clean, '(^|[[:space:]])#[[:alnum:]_]+', 'g');
  words := regexp_split_to_array(lower(clean), '\s+');
  IF tags >= 6 AND cardinality(words) < 15 THEN
    RETURN 'This is a wall of hashtags with little written content. Keep a couple of tags and write the post itself.';
  END IF;

  -- Shouting: lots of letters and almost all of them capitals.
  letters := regexp_replace(clean, '[^A-Za-z]', '', 'g');
  caps := regexp_replace(clean, '[^A-Z]', '', 'g');
  IF char_length(letters) >= 16
     AND char_length(caps)::numeric / char_length(letters) > 0.7 THEN
    RETURN 'This post is written in all caps. Rewrite it in normal case so people can actually read it.';
  END IF;

  -- Keyboard spam: the same character repeated over and over.
  IF clean ~ '(.)\1{6,}' THEN
    RETURN 'This post repeats the same character over and over. Replace it with a real sentence about what you meant.';
  END IF;

  IF cardinality(words) >= 5
     AND (SELECT count(DISTINCT w) FROM unnest(words) w) <= 2 THEN
    RETURN 'This post repeats the same words without adding context. Replace the repetition with an original explanation or story.';
  END IF;

  IF cardinality(words) <= 2 AND clean !~ '\?' THEN
    RETURN 'Two words is not enough context for the feed. Add what happened, what you think, or a photo.';
  END IF;

  RETURN NULL;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.evaluate_feed_quality(text, text, text, uuid)
  TO authenticated, service_role;

-- ------------------------------------------------------- the moderation notice
CREATE OR REPLACE FUNCTION public.moderate_feed_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  reason text;
  official uuid;
  msg uuid;
  detail text;
  fix text;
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

  -- A removed post stays removed: editing it cannot launder it back into the feed.
  IF TG_OP = 'UPDATE' AND OLD.moderation_status = 'removed' THEN
    NEW.moderation_status := OLD.moderation_status;
    NEW.moderation_reason := OLD.moderation_reason;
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

  NEW.moderation_reason := reason;
  NEW.moderation_status := CASE WHEN reason IS NULL THEN 'approved' ELSE 'removed' END;

  IF reason IS NOT NULL THEN
    SELECT user_id INTO official FROM public.system_identities WHERE kind = 'rizz_official';
    IF official IS NULL THEN
      RAISE EXCEPTION 'Official moderation alerts are unavailable. Please retry later.';
    END IF;

    fix := CASE
      WHEN reason ILIKE '%photo%' OR reason ILIKE '%media%' THEN 'Attach the photo you were describing, or write the story out.'
      WHEN reason ILIKE '%link%' THEN 'Keep one link and say what it is.'
      WHEN reason ILIKE '%hashtag%' THEN 'Write two lines of actual post and keep a couple of tags.'
      WHEN reason ILIKE '%caps%' THEN 'Write it again in normal case.'
      WHEN reason ILIKE '%bait%' OR reason ILIKE '%follow%' THEN 'Ask a real question or tell the story instead.'
      WHEN reason ILIKE '%repeat%' THEN 'Say it once, with new detail.'
      ELSE 'Add original context — a story, a question, a specific observation, or a photo.'
    END;

    detail := 'Your post was removed from the feed.'
      || E'\n\nWhy: ' || reason
      || E'\nHow to fix it: ' || fix
      || E'\n\nYour caption: ' || left(coalesce(NEW.caption, '(no caption)'), 500)
      || E'\n\nReels are not affected. RIZZ HQ is one-way: no replies, no calls, no knocks.';

    INSERT INTO public.direct_messages(sender_id, recipient_id, body, card)
    VALUES (
      official,
      NEW.author_id,
      detail,
      jsonb_build_object(
        'type', 'official_update',
        'kind', 'review',
        'title', 'Post removed',
        'body', reason || E'\n\n' || fix
          || E'\n\nYour caption: ' || left(coalesce(NEW.caption, '(no caption)'), 300),
        'url', '/dms'
      )
    )
    RETURNING id INTO msg;

    INSERT INTO public.notifications(user_id, actor_id, type, title, body, data)
    VALUES (
      NEW.author_id,
      official,
      'official',
      'RIZZ HQ · Post removed',
      reason,
      jsonb_build_object(
        'url', '/dm/' || official || '?message=' || msg,
        'message_id', msg,
        'removed_post_id', NEW.id,
        'source', 'moderation'
      )
    );
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS posts_quality_guard ON public.posts;
CREATE TRIGGER posts_quality_guard
  BEFORE INSERT OR UPDATE OF caption, media_url, media_urls, media_type, moderation_status, moderation_reason
  ON public.posts FOR EACH ROW EXECUTE FUNCTION public.moderate_feed_post();

NOTIFY pgrst, 'reload schema';
