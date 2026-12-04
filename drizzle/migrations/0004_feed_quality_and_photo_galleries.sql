ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS media_urls text[] NOT NULL DEFAULT '{}', ADD COLUMN IF NOT EXISTS moderation_status text NOT NULL DEFAULT 'approved', ADD COLUMN IF NOT EXISTS moderation_reason text;
CREATE TABLE public.system_identities (user_id uuid PRIMARY KEY REFERENCES public.profiles(id), kind text UNIQUE NOT NULL);
GRANT SELECT ON public.system_identities TO authenticated;
GRANT ALL ON public.system_identities TO service_role;
ALTER TABLE public.system_identities ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read official identities" ON public.system_identities FOR SELECT TO authenticated USING (true);
INSERT INTO public.system_identities(user_id,kind) SELECT id,'rizz_official' FROM public.profiles WHERE id='dacc9709-7123-4ce2-af4f-ea0101c9ffc7';
CREATE POLICY "Removed posts remain visible to owners" ON public.posts FOR SELECT TO authenticated USING (auth.uid()=author_id);
CREATE POLICY "Feed quality visibility" ON public.posts AS RESTRICTIVE FOR SELECT TO public USING (moderation_status='approved' OR auth.uid()=author_id);
CREATE OR REPLACE FUNCTION public.evaluate_feed_quality(_caption text, _media_type text, _media_url text, _quote uuid) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE clean text := btrim(coalesce(_caption,'')); words text[];
BEGIN
 IF _media_type='video' THEN RETURN NULL; END IF;
 IF _media_url IS NOT NULL OR _quote IS NOT NULL THEN RETURN NULL; END IF;
 IF clean='' THEN RETURN 'This post has no caption, photo, or quoted context. Add meaningful content before posting again.'; END IF;
 IF clean !~ '[[:alnum:]]' THEN RETURN 'This post contains only symbols or emoji, with no story, explanation, or photo. Add context to give readers something to engage with.'; END IF;
 IF lower(clean) ~ '^(hi|hey|hello|test|ok|lol|first|nice|yo|spam)[.!? ]*$' THEN RETURN 'This post is only a greeting, test, or one-word reaction. Share a story, observation, question, or photo instead.'; END IF;
 words := regexp_split_to_array(lower(clean),'\s+');
 IF cardinality(words)>=5 AND (SELECT count(DISTINCT w) FROM unnest(words) w)<=2 THEN RETURN 'This post repeats the same words without adding context. Replace the repetition with an original explanation or story.'; END IF;
 RETURN NULL;
END $$;
GRANT EXECUTE ON FUNCTION public.evaluate_feed_quality(text,text,text,uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.moderate_feed_post() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE reason text; official uuid; msg uuid; detail text;
BEGIN
 IF cardinality(NEW.media_urls)>6 THEN RAISE EXCEPTION 'You can attach up to six photos.'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(NEW.media_urls) u WHERE u IS NULL OR u !~ '^https://') THEN RAISE EXCEPTION 'Photo links must use HTTPS.'; END IF;
 IF cardinality(NEW.media_urls)>0 THEN
  IF NEW.media_type='video' THEN RAISE EXCEPTION 'A reel cannot contain a photo gallery.'; END IF;
  NEW.media_url:=NEW.media_urls[1]; NEW.media_type:='image';
 END IF;
 IF TG_OP='UPDATE' AND OLD.moderation_status='removed' THEN
  NEW.moderation_status:=OLD.moderation_status; NEW.moderation_reason:=OLD.moderation_reason; RETURN NEW;
 END IF;
 reason:=public.evaluate_feed_quality(NEW.caption,NEW.media_type,NEW.media_url,NEW.quote_post_id);
 IF NEW.media_type IS DISTINCT FROM 'video' AND EXISTS(SELECT 1 FROM public.posts p WHERE p.author_id=NEW.author_id AND p.id<>NEW.id AND p.created_at>now()-interval '24 hours' AND lower(btrim(coalesce(p.caption,'')))=lower(btrim(coalesce(NEW.caption,''))) AND p.media_url IS NOT DISTINCT FROM NEW.media_url AND p.media_urls=NEW.media_urls AND p.moderation_status='approved') THEN
  reason:='This repeats a post you already shared in the last 24 hours, with the same caption and media. Add new content instead of reposting the same thing.';
 END IF;
 NEW.moderation_reason:=reason; NEW.moderation_status:=CASE WHEN reason IS NULL THEN 'approved' ELSE 'removed' END;
 IF reason IS NOT NULL THEN
  SELECT user_id INTO official FROM public.system_identities WHERE kind='rizz_official';
  IF official IS NULL THEN RAISE EXCEPTION 'Official moderation alerts are unavailable. Please retry later.'; END IF;
  detail:='Your post was removed from the feed.'||E'\n\nReason: '||reason||E'\n\nYour caption: '||left(coalesce(NEW.caption,'(no caption)'),500)||E'\n\nYou can share a new post with original context, a useful question, a detailed story, or a relevant photo. This does not affect your reels. RIZZ Official never accepts replies.';
  INSERT INTO public.direct_messages(sender_id,recipient_id,body,card) VALUES(official,NEW.author_id,detail,jsonb_build_object('type','moderation','post_id',NEW.id,'reason',reason)) RETURNING id INTO msg;
  INSERT INTO public.notifications(user_id,actor_id,type,title,body,data) VALUES(NEW.author_id,official,'moderation','RIZZ Official · Post removed',reason,jsonb_build_object('url','/dm/'||official||'?message='||msg,'message_id',msg,'removed_post_id',NEW.id));
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER posts_quality_guard BEFORE INSERT OR UPDATE OF caption,media_url,media_urls,media_type,moderation_status,moderation_reason ON public.posts FOR EACH ROW EXECUTE FUNCTION public.moderate_feed_post();
CREATE OR REPLACE FUNCTION public.protect_official_dm() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND (EXISTS(SELECT 1 FROM public.system_identities WHERE user_id=NEW.sender_id) OR (TG_OP='INSERT' AND EXISTS(SELECT 1 FROM public.system_identities WHERE user_id=NEW.recipient_id))) THEN
  IF TG_OP='UPDATE' AND NEW.body IS NOT DISTINCT FROM OLD.body AND NEW.sender_id=OLD.sender_id AND NEW.recipient_id=OLD.recipient_id AND NEW.card IS NOT DISTINCT FROM OLD.card AND NEW.attachment_url IS NOT DISTINCT FROM OLD.attachment_url AND NEW.audio_url IS NOT DISTINCT FROM OLD.audio_url AND NEW.deleted_at IS NOT DISTINCT FROM OLD.deleted_at THEN RETURN NEW; END IF;
  IF pg_trigger_depth()>1 AND TG_OP='INSERT' THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'RIZZ Official is a read-only conversation.';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER official_dm_guard BEFORE INSERT OR UPDATE ON public.direct_messages FOR EACH ROW EXECUTE FUNCTION public.protect_official_dm();