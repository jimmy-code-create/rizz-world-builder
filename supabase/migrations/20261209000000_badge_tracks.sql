-- Badge tracks: five families with tier ladders, Discord style.
--
-- Each track measures one number. Passing a tier threshold awards that tier.
-- The slugs and thresholds mirror src/lib/badge-tracks.ts; both files must
-- change together.
--
-- New data this needs:
--   * profiles.purify_since — the day a subscription started. Existing
--     subscribers start counting at this deploy. Stripe should write it on
--     the first successful payment; until then the column is set here.
--   * arcade_plays — server copy of arcade sessions, so hours and variety can
--     be measured for the account and not just one browser. The client sends
--     each finished session through record_arcade_play().
--
-- sync_badge_tracks() only reads activity for auth.uid() and is idempotent.
-- Rerunning this file is safe: badges upsert by slug, the column and table
-- guard with IF NOT EXISTS.

-- ============ SUBSCRIPTION START ============
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS purify_since timestamptz;

COMMENT ON COLUMN public.profiles.purify_since IS
  'First day of the current Purify subscription. Set by billing; used by the Purify badge track.';

-- Existing subscribers start their tenure at deploy. New subscribers get the
-- first-payment timestamp from billing.
UPDATE public.profiles
SET purify_since = now()
WHERE purify_since IS NULL
  AND purify_until IS NOT NULL
  AND purify_until > now();

-- ============ ARCADE PLAYS ============
CREATE TABLE IF NOT EXISTS public.arcade_plays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  game text NOT NULL,
  ms integer NOT NULL CHECK (ms > 0 AND ms <= 7200000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_arcade_plays_user
  ON public.arcade_plays (user_id, created_at DESC);

ALTER TABLE public.arcade_plays ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "arcade plays read own" ON public.arcade_plays;
CREATE POLICY "arcade plays read own"
  ON public.arcade_plays FOR SELECT
  USING (user_id = auth.uid());

-- Writes go through record_arcade_play(), so a row can never name another user.
REVOKE INSERT, UPDATE, DELETE ON public.arcade_plays FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.record_arcade_play(_game text, _ms integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF auth.uid() IS NULL OR _game IS NULL OR length(_game) = 0 THEN
    RETURN;
  END IF;
  -- Same rules as the device recorder: ignore sub-20s sits, cap one row at 2h.
  IF _ms IS NULL OR _ms < 20000 THEN
    RETURN;
  END IF;
  INSERT INTO public.arcade_plays (user_id, game, ms)
  VALUES (auth.uid(), left(_game, 60), least(_ms, 7200000));
END;
$function$;

REVOKE ALL ON FUNCTION public.record_arcade_play(text, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_arcade_play(text, integer) TO authenticated;

-- ============ TRACK BADGES ============
-- 40 rows: 9 Purify, 9 Game Time, 9 Variety, 6 Bounties, 7 Account Age.
-- earn_rule names the measure; earn_target is the threshold in its unit.
INSERT INTO public.badges
  (slug, name, description, icon, color, rarity, animated, glow_color, tier, earn_rule, earn_target)
VALUES
  ('purify-1', 'Starter',   'Hold an active Purify subscription.',                   ':cat_love:', '#8A94A6', 'common',    false, '#8A94A6', 1, 'track_purify',  0),
  ('purify-2', 'Bronze',    'Stay Pure for 1 month.',                                ':cat_love:', '#4ADE80', 'common',    false, '#4ADE80', 1, 'track_purify',  30),
  ('purify-3', 'Silver',    'Stay Pure for 3 months.',                               ':cat_love:', '#2EE6C5', 'rare',      false, '#2EE6C5', 2, 'track_purify',  90),
  ('purify-4', 'Gold',      'Stay Pure for 6 months.',                               ':cat_love:', '#39B7FF', 'rare',      false, '#39B7FF', 2, 'track_purify',  180),
  ('purify-5', 'Platinum',  'Stay Pure for 1 year.',                                 ':cat_love:', '#4F7CFF', 'epic',      false, '#4F7CFF', 3, 'track_purify',  365),
  ('purify-6', 'Diamond',   'Stay Pure for 2 years.',                                ':cat_love:', '#8B5CF6', 'epic',      false, '#8B5CF6', 3, 'track_purify',  730),
  ('purify-7', 'Emerald',   'Stay Pure for 3 years.',                                ':cat_love:', '#B47CFF', 'legendary', false, '#B47CFF', 4, 'track_purify',  1095),
  ('purify-8', 'Ruby',      'Stay Pure for 5 years.',                                ':cat_love:', '#FF5FA2', 'legendary', false, '#FF5FA2', 4, 'track_purify',  1825),
  ('purify-9', 'Opal',      'Stay Pure for 6 years.',                                ':cat_love:', '#FFB020', 'mythic',    false, '#FFB020', 5, 'track_purify',  2190),

  ('gametime-1', 'Casual',       'Play 1 hour in the RIZZ arcade.',                  ':cat_gg:',   '#8A94A6', 'common',    false, '#8A94A6', 1, 'track_gametime', 1),
  ('gametime-2', 'Recreational', 'Play 5 hours in the RIZZ arcade.',                 ':cat_gg:',   '#4ADE80', 'common',    false, '#4ADE80', 1, 'track_gametime', 5),
  ('gametime-3', 'Dedicated',    'Play 20 hours in the RIZZ arcade.',                ':cat_gg:',   '#2EE6C5', 'rare',      false, '#2EE6C5', 2, 'track_gametime', 20),
  ('gametime-4', 'Committed',    'Play 75 hours in the RIZZ arcade.',                ':cat_gg:',   '#39B7FF', 'rare',      false, '#39B7FF', 2, 'track_gametime', 75),
  ('gametime-5', 'Serious',      'Play 150 hours in the RIZZ arcade.',               ':cat_gg:',   '#4F7CFF', 'epic',      false, '#4F7CFF', 3, 'track_gametime', 150),
  ('gametime-6', 'Devoted',      'Play 300 hours in the RIZZ arcade.',               ':cat_gg:',   '#8B5CF6', 'epic',      false, '#8B5CF6', 3, 'track_gametime', 300),
  ('gametime-7', 'Seasoned',     'Play 500 hours in the RIZZ arcade.',               ':cat_gg:',   '#B47CFF', 'legendary', false, '#B47CFF', 4, 'track_gametime', 500),
  ('gametime-8', 'Ironclad',     'Play 1,000 hours in the RIZZ arcade.',             ':cat_gg:',   '#FF5FA2', 'legendary', false, '#FF5FA2', 4, 'track_gametime', 1000),
  ('gametime-9', 'Eternal',      'Play 5,000 hours in the RIZZ arcade.',             ':cat_gg:',   '#FFB020', 'mythic',    false, '#FFB020', 5, 'track_gametime', 5000),

  ('variety-1', 'Sampler',      'Play 2 different RIZZ games.',                      ':cat_music:', '#8A94A6', 'common',    false, '#8A94A6', 1, 'track_variety', 2),
  ('variety-2', 'Dabbler',      'Play 5 different RIZZ games.',                      ':cat_music:', '#4ADE80', 'common',    false, '#4ADE80', 1, 'track_variety', 5),
  ('variety-3', 'Enthusiast',   'Play 10 different RIZZ games.',                     ':cat_music:', '#2EE6C5', 'rare',      false, '#2EE6C5', 2, 'track_variety', 10),
  ('variety-4', 'Ranger',       'Play 15 different RIZZ games.',                     ':cat_music:', '#39B7FF', 'rare',      false, '#39B7FF', 2, 'track_variety', 15),
  ('variety-5', 'Explorer',     'Play 20 different RIZZ games.',                     ':cat_music:', '#4F7CFF', 'epic',      false, '#4F7CFF', 3, 'track_variety', 20),
  ('variety-6', 'Adventurer',   'Play 30 different RIZZ games.',                     ':cat_music:', '#8B5CF6', 'epic',      false, '#8B5CF6', 3, 'track_variety', 30),
  ('variety-7', 'Voyager',      'Play 40 different RIZZ games.',                     ':cat_music:', '#B47CFF', 'legendary', false, '#B47CFF', 4, 'track_variety', 40),
  ('variety-8', 'Polymath',     'Play 80 different RIZZ games.',                     ':cat_music:', '#FF5FA2', 'legendary', false, '#FF5FA2', 4, 'track_variety', 80),
  ('variety-9', 'Universalist', 'Play 100 different RIZZ games.',                    ':cat_music:', '#FFB020', 'mythic',    false, '#FFB020', 5, 'track_variety', 100),

  ('bounty-1', 'Rookie',   'Complete 1 RIZZ bounty.',                                 ':cat_cool:', '#8A94A6', 'common',    false, '#8A94A6', 1, 'track_bounty', 1),
  ('bounty-2', 'Hunter',   'Complete 10 RIZZ bounties.',                              ':cat_cool:', '#4ADE80', 'rare',      false, '#4ADE80', 2, 'track_bounty', 10),
  ('bounty-3', 'Veteran',  'Complete 25 RIZZ bounties.',                              ':cat_cool:', '#2EE6C5', 'epic',      false, '#2EE6C5', 3, 'track_bounty', 25),
  ('bounty-4', 'Elite',    'Complete 50 RIZZ bounties.',                              ':cat_cool:', '#39B7FF', 'epic',      false, '#39B7FF', 3, 'track_bounty', 50),
  ('bounty-5', 'Champion', 'Complete 100 RIZZ bounties.',                             ':cat_cool:', '#B47CFF', 'legendary', false, '#B47CFF', 4, 'track_bounty', 100),
  ('bounty-6', 'Legend',   'Complete 250 RIZZ bounties.',                             ':cat_cool:', '#FFB020', 'mythic',    false, '#FFB020', 5, 'track_bounty', 250),

  ('age-1', 'Seed',       'Be on RIZZ for 1 year.',                                   ':cat_gg:', '#8A94A6', 'common',    false, '#8A94A6', 1, 'track_age', 365),
  ('age-2', 'Sprout',     'Be on RIZZ for 2 years.',                                  ':cat_gg:', '#4ADE80', 'common',    false, '#4ADE80', 1, 'track_age', 730),
  ('age-3', 'Sapling',    'Be on RIZZ for 3 years.',                                  ':cat_gg:', '#2EE6C5', 'rare',      false, '#2EE6C5', 2, 'track_age', 1095),
  ('age-4', 'Bud',        'Be on RIZZ for 4 years.',                                  ':cat_gg:', '#39B7FF', 'rare',      false, '#39B7FF', 2, 'track_age', 1460),
  ('age-5', 'Blossom',    'Be on RIZZ for 5 years.',                                  ':cat_gg:', '#4F7CFF', 'epic',      false, '#4F7CFF', 3, 'track_age', 1825),
  ('age-6', 'Sequoia',    'Be on RIZZ for 7 years.',                                  ':cat_gg:', '#B47CFF', 'legendary', false, '#B47CFF', 4, 'track_age', 2555),
  ('age-7', 'Primordial', 'Be on RIZZ for 10 years.',                                 ':cat_gg:', '#FFB020', 'mythic',    false, '#FFB020', 5, 'track_age', 3650)
ON CONFLICT (slug) DO UPDATE SET
  name        = EXCLUDED.name,
  description = EXCLUDED.description,
  icon        = EXCLUDED.icon,
  color       = EXCLUDED.color,
  rarity      = EXCLUDED.rarity,
  glow_color  = EXCLUDED.glow_color,
  tier        = EXCLUDED.tier,
  earn_rule   = EXCLUDED.earn_rule,
  earn_target = EXCLUDED.earn_target;

-- ============ AWARDING ============
-- One pass over the five measurements. A tier is earned when the value reaches
-- its earn_target; every earned tier is inserted, so a member who jumps from
-- 0 to 20 hours gets Casual, Recreational and Dedicated in the same run.
CREATE OR REPLACE FUNCTION public.sync_badge_tracks()
RETURNS text[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_user    uuid := auth.uid();
  v_purify  integer;
  v_hours   integer;
  v_games   integer;
  v_bounty  integer;
  v_age     integer;
  v_new     text[] := '{}';
BEGIN
  IF v_user IS NULL THEN
    RETURN v_new;
  END IF;

  SELECT
    COALESCE(GREATEST(0, floor(extract(epoch FROM (now() - p.purify_since)) / 86400))::int, 0),
    COALESCE(GREATEST(0, floor(extract(epoch FROM (now() - p.created_at)) / 86400))::int, 0)
  INTO v_purify, v_age
  FROM public.profiles AS p
  WHERE p.id = v_user;

  SELECT COALESCE(floor(sum(ap.ms) / 3600000)::int, 0), COALESCE(count(DISTINCT ap.game), 0)
  INTO v_hours, v_games
  FROM public.arcade_plays AS ap
  WHERE ap.user_id = v_user AND ap.ms >= 20000;

  SELECT count(*)::int INTO v_bounty
  FROM public.drop_claims AS dc
  WHERE dc.user_id = v_user;

  WITH measured AS (
    SELECT 'track_purify'   AS rule, COALESCE(v_purify, 0) AS value
    UNION ALL SELECT 'track_gametime', COALESCE(v_hours, 0)
    UNION ALL SELECT 'track_variety',  COALESCE(v_games, 0)
    UNION ALL SELECT 'track_bounty',   COALESCE(v_bounty, 0)
    UNION ALL SELECT 'track_age',      COALESCE(v_age, 0)
  ), fresh AS (
    INSERT INTO public.user_badges (user_id, badge_id)
    SELECT v_user, b.id
    FROM public.badges AS b
    JOIN measured AS m ON m.rule = b.earn_rule
    WHERE b.earn_target IS NOT NULL
      AND m.value >= b.earn_target
      -- Purify tiers need an actual subscription; a non-subscriber has no
      -- start date, and 0 days must not unlock Starter.
      AND (b.earn_rule <> 'track_purify' OR v_purify IS NOT NULL)
    ON CONFLICT (user_id, badge_id) DO NOTHING
    RETURNING badge_id
  )
  SELECT COALESCE(array_agg(b.slug), '{}') INTO v_new
  FROM fresh
  JOIN public.badges AS b ON b.id = fresh.badge_id;

  RETURN v_new;
END;
$function$;

REVOKE ALL ON FUNCTION public.sync_badge_tracks() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.sync_badge_tracks() TO authenticated;
