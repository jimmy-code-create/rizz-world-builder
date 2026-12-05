-- ============================================================================
-- Connected posts / threads.
--
-- A post can continue an earlier one without quoting it. The follow-up stores
-- the chain's root in `posts.thread_id`; every part of the chain then reads in
-- order on its own page and in the feed.
--
--   root post     thread_id IS NULL
--   follow-up     thread_id = the root post's id
--
-- The guard flattens a follow-up of a follow-up back to its root and refuses
-- to connect a post into someone else's chain. The foreign key is deferrable
-- so a chain can be written in one transaction.
--
-- Safe to re-run.
-- ============================================================================

ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS thread_id uuid;

ALTER TABLE public.posts
  DROP CONSTRAINT IF EXISTS posts_thread_id_fkey;

ALTER TABLE public.posts
  ADD CONSTRAINT posts_thread_id_fkey
  FOREIGN KEY (thread_id) REFERENCES public.posts(id) ON DELETE SET NULL
  DEFERRABLE INITIALLY DEFERRED;

CREATE INDEX IF NOT EXISTS posts_thread_id_idx
  ON public.posts (thread_id)
  WHERE thread_id IS NOT NULL;

-- ------------------------------------------------------------- the guard
CREATE OR REPLACE FUNCTION public.connect_post_to_thread()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  root uuid;
BEGIN
  IF NEW.thread_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- An unrelated edit must not re-run the chain checks.
  IF TG_OP = 'UPDATE' AND OLD.thread_id IS NOT DISTINCT FROM NEW.thread_id THEN
    RETURN NEW;
  END IF;

  IF NEW.thread_id = NEW.id THEN
    RAISE EXCEPTION 'A post cannot connect to itself.';
  END IF;

  SELECT COALESCE(p.thread_id, p.id)
    INTO root
    FROM public.posts p
   WHERE p.id = NEW.thread_id;

  IF root IS NULL THEN
    RAISE EXCEPTION 'The post you are connecting to no longer exists.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.posts p
     WHERE p.id = root AND p.author_id = NEW.author_id
  ) THEN
    RAISE EXCEPTION 'You can only connect posts in your own thread.';
  END IF;

  -- Connecting to a follow-up joins that chain at its root.
  NEW.thread_id := root;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.connect_post_to_thread() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.connect_post_to_thread() TO authenticated, service_role;

DROP TRIGGER IF EXISTS posts_connect_guard ON public.posts;
CREATE TRIGGER posts_connect_guard
  BEFORE INSERT OR UPDATE OF thread_id
  ON public.posts FOR EACH ROW EXECUTE FUNCTION public.connect_post_to_thread();

NOTIFY pgrst, 'reload schema';
