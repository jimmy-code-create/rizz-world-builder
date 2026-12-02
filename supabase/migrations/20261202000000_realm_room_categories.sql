-- ============================================================
-- Channel categories
-- Lets an owner/moderator group channels under their own headings
-- ("WELCOME", "GAMING", …) instead of only the built-in kinds.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.realm_room_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  realm_id uuid NOT NULL REFERENCES public.realms(id) ON DELETE CASCADE,
  name text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (realm_id, name)
);

ALTER TABLE public.realm_room_categories
  DROP CONSTRAINT IF EXISTS realm_room_categories_name_len;
ALTER TABLE public.realm_room_categories
  ADD CONSTRAINT realm_room_categories_name_len CHECK (char_length(name) BETWEEN 1 AND 40);

CREATE INDEX IF NOT EXISTS idx_realm_room_categories_realm
ON public.realm_room_categories (realm_id, position);

-- A channel with no category keeps sorting under its kind's built-in heading.
ALTER TABLE public.realm_rooms
  ADD COLUMN IF NOT EXISTS category_id uuid
  REFERENCES public.realm_room_categories(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_realm_rooms_category
ON public.realm_rooms (category_id, position);

ALTER TABLE public.realm_room_categories ENABLE ROW LEVEL SECURITY;

-- Members of the realm read; owners and mods write (same rule as realm_rooms).
DROP POLICY IF EXISTS "realm categories readable by members" ON public.realm_room_categories;
CREATE POLICY "realm categories readable by members"
ON public.realm_room_categories FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.realms r
    WHERE r.id = realm_room_categories.realm_id
      AND (r.is_public OR EXISTS (
        SELECT 1 FROM public.realm_members rm
        WHERE rm.realm_id = realm_room_categories.realm_id AND rm.user_id = auth.uid()
      ))
  )
);

DROP POLICY IF EXISTS "realm categories writable by mods" ON public.realm_room_categories;
CREATE POLICY "realm categories writable by mods"
ON public.realm_room_categories FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.realms r
    WHERE r.id = realm_room_categories.realm_id
      AND (
        r.owner_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.realm_members rm
          WHERE rm.realm_id = realm_room_categories.realm_id
            AND rm.user_id = auth.uid()
            AND rm.role IN ('owner','mod')
        )
      )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.realms r
    WHERE r.id = realm_room_categories.realm_id
      AND (
        r.owner_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.realm_members rm
          WHERE rm.realm_id = realm_room_categories.realm_id
            AND rm.user_id = auth.uid()
            AND rm.role IN ('owner','mod')
        )
      )
  )
);

-- Live for everyone in the realm, like realm_rooms.
DO $pub$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public' AND tablename = 'realm_room_categories'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.realm_room_categories;
  END IF;
END;
$pub$;
