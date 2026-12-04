-- ============================================================================
-- Fix: publishing a post that trips a feed rule failed with
--   insert or update on table "automod_queue" violates foreign key constraint
--   "automod_queue_post_id_fkey"
--
-- public.moderate_feed_post() is a BEFORE INSERT trigger, so it enqueues the
-- post before the post row exists and the immediate foreign key check fails,
-- rolling the whole insert back. The queue row is written in the same
-- transaction as the post, so the check only needs to happen at COMMIT.
--
-- Making the constraint DEFERRABLE INITIALLY DEFERRED keeps the referential
-- integrity and the publish-then-remove behaviour: the post commits, then the
-- sweep takes it down a few seconds later.
--
-- Safe to re-run.
-- ============================================================================

ALTER TABLE public.automod_queue
  DROP CONSTRAINT IF EXISTS automod_queue_post_id_fkey;

ALTER TABLE public.automod_queue
  ADD CONSTRAINT automod_queue_post_id_fkey
  FOREIGN KEY (post_id) REFERENCES public.posts(id) ON DELETE CASCADE
  DEFERRABLE INITIALLY DEFERRED;

NOTIFY pgrst, 'reload schema';
