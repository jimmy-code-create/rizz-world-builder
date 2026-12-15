-- Profile view marks
-- One row per (viewer, profile, day). Counted when a signed-in person opens
-- another person's profile page. Owner and viewer can read; nobody updates/deletes.

CREATE TABLE IF NOT EXISTS public.profile_view_marks (
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  view_day date NOT NULL DEFAULT CURRENT_DATE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, viewer_id, view_day)
);

CREATE INDEX IF NOT EXISTS idx_profile_view_marks_profile_day
  ON public.profile_view_marks (profile_id, viewed_at);

ALTER TABLE public.profile_view_marks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.profile_view_marks FROM anon;
GRANT SELECT, INSERT ON public.profile_view_marks TO authenticated;

DROP POLICY IF EXISTS profile_view_marks_read ON public.profile_view_marks;
CREATE POLICY profile_view_marks_read ON public.profile_view_marks
  FOR SELECT TO authenticated
  USING (
    viewer_id = auth.uid()
    OR profile_id = auth.uid()
  );

DROP POLICY IF EXISTS profile_view_marks_insert_own ON public.profile_view_marks;
CREATE POLICY profile_view_marks_insert_own ON public.profile_view_marks
  FOR INSERT TO authenticated
  WITH CHECK (
    viewer_id = auth.uid()
    AND viewer_id <> profile_id
  );
