-- Reel view marks
-- ---------------------------------------------------------------------------
-- One row per (viewer, reel, day): someone opened the reel in the Reels feed
-- that day. Authors and the viewer can read their rows; nobody updates or
-- deletes a view. This is what the analytics page graphs as "reel views".
--
-- Written client-side when a reel becomes the active slide (an INSERT/upsert
-- with viewer_id defaulted to auth.uid()). dup day marks collide on the
-- primary key and are ignored, so a view counts once per person per day.

CREATE TABLE IF NOT EXISTS public.reel_view_marks (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  view_day date NOT NULL DEFAULT CURRENT_DATE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, viewer_id, view_day)
);

CREATE INDEX IF NOT EXISTS idx_reel_view_marks_post_day
  ON public.reel_view_marks (post_id, viewed_at);

ALTER TABLE public.reel_view_marks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.reel_view_marks FROM anon;
GRANT SELECT, INSERT ON public.reel_view_marks TO authenticated;

/** The viewer may read their own marks; the reel's author may read marks on it. */
DROP POLICY IF EXISTS reel_view_marks_read ON public.reel_view_marks;
CREATE POLICY reel_view_marks_read ON public.reel_view_marks
  FOR SELECT TO authenticated
  USING (
    viewer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_id AND p.author_id = auth.uid()
    )
  );

/** A person can only mark views as themselves, on reels that are approved. */
DROP POLICY IF EXISTS reel_view_marks_insert_own ON public.reel_view_marks;
CREATE POLICY reel_view_marks_insert_own ON public.reel_view_marks
  FOR INSERT TO authenticated
  WITH CHECK (
    viewer_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_id AND p.moderation_status = 'approved'
    )
  );
