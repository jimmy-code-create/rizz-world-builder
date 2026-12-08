-- Reel seen receipts in conversations
-- ---------------------------------------------------------------------------
-- A shared reel is only a preview until someone opens it. This table records
-- that moment, one row per (message, viewer), so the sender can see a quiet
-- "Seen" under the reel instead of guessing. It covers both DM messages and
-- group messages, which live in different tables, so the row carries the
-- message scope next to the id rather than a foreign key that can only point
-- at one of them.
--
-- Written client-side on open (an INSERT with viewer_id defaulted to auth.uid),
-- read by the two participants of a DM or the members of a group. No UPDATE or
-- DELETE policy: a view is a fact, and the app never rewrites it.

CREATE TABLE IF NOT EXISTS public.chat_reel_views (
  /** Which message table message_id belongs to. */
  scope text NOT NULL,
  /** direct_messages.id or group_messages.id, depending on scope. */
  message_id uuid NOT NULL,
  /** Who opened it. Defaults to the caller so a client can never spoof it. */
  viewer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chat_reel_views_scope_check CHECK (scope IN ('dm', 'group')),
  PRIMARY KEY (scope, message_id, viewer_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_reel_views_message
  ON public.chat_reel_views (scope, message_id);

ALTER TABLE public.chat_reel_views ENABLE ROW LEVEL SECURITY;
-- Realtime needs the full row to patch the sender's list without a refetch.
ALTER TABLE public.chat_reel_views REPLICA IDENTITY FULL;

REVOKE ALL ON public.chat_reel_views FROM anon;
GRANT SELECT, INSERT ON public.chat_reel_views TO authenticated;

/** The caller may see a view when they are in that conversation. */
CREATE OR REPLACE FUNCTION public.can_read_chat_message(_scope text, _message_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _scope = 'dm' THEN EXISTS (
      SELECT 1 FROM public.direct_messages m
      WHERE m.id = _message_id
        AND (m.sender_id = auth.uid() OR m.recipient_id = auth.uid())
    )
    WHEN _scope = 'group' THEN EXISTS (
      SELECT 1 FROM public.group_messages gm
      WHERE gm.id = _message_id
        AND public.is_group_member(gm.group_id, auth.uid())
    )
    ELSE false
  END
$$;

REVOKE ALL ON FUNCTION public.can_read_chat_message(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_chat_message(text, uuid) TO authenticated;

DROP POLICY IF EXISTS chat_reel_views_read ON public.chat_reel_views;
CREATE POLICY chat_reel_views_read ON public.chat_reel_views
  FOR SELECT TO authenticated
  USING (public.can_read_chat_message(scope, message_id));

DROP POLICY IF EXISTS chat_reel_views_insert_own ON public.chat_reel_views;
CREATE POLICY chat_reel_views_insert_own ON public.chat_reel_views
  FOR INSERT TO authenticated
  WITH CHECK (
    viewer_id = auth.uid()
    AND public.can_read_chat_message(scope, message_id)
  );

-- A reel opened in an open conversation updates the sender without a poll.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_reel_views;
  END IF;
END $$;
