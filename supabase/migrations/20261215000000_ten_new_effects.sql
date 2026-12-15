-- ============ EFFECTS SHOP: TEN NEW EFFECTS, OLD SET WIPED ============
-- The old catalogue (14 drawn effects plus retired slugs) is wiped and
-- replaced with exactly ten Discord-style effects, all drawn in code as
-- transparent SVG (no bitmaps, no clips, nothing to rights-review):
--
--   Avatar decorations (frame around the photo):
--     fx-crt-static     — scanline terminal ring with RGB glitch arcs.
--     fx-ember-crown    — flickering flame tongues and rising embers.
--     fx-aura-ring      — one clean glowing gradient ring (lime→cyan).
--     fx-neon-grid      — segmented tech ring with brackets and a scan arc.
--     fx-lunar-eclipse  — dark eclipse disc, corona rays, crescent moon.
--     fx-storm-violet   — charged violet ring with lightning arcs.
--     fx-golden-hour    — gold filigree band with crown points and gems.
--     fx-yeah-dude      — cream ring, lime sparkles, beating heart.
--
--   Profile effects (scene over the banner):
--     fx-crt-room       — retro CRT monitors with scanlines and lamp glow.
--     fx-aurora-night   — aurora ribbons, twinkling stars, rising motes.
--
-- Deleting the old rows cascades user_profile_effects, so nobody keeps an
-- old cosmetic equipped. The shop UI additionally hides any catalogue row
-- with no art in code (hasEffectArt), so the ten above are the only ones
-- members can ever see or buy. Idempotent: safe to re-run.

DELETE FROM public.profile_effects;

INSERT INTO public.profile_effects
  (slug, name, description, type, rarity, unlock_rizz, paw_price, price_cents, rights_review, sort_order, preview_color)
VALUES
  ('fx-crt-static', 'CRT Static',
   'A scanline terminal ring with RGB glitch arcs and TV test-card bars bouncing on the rim.',
   'avatar_decoration', 'rare', 550, 550, 0, false, 10, '#39d353'),
  ('fx-aura-ring', 'Aura Ring',
   'One clean glowing ring fading lime to cyan, with a comet arc sweeping around your photo.',
   'avatar_decoration', 'rare', 650, 650, 0, false, 20, '#c9ff3d'),
  ('fx-neon-grid', 'Neon Grid',
   'A segmented tech ring with corner brackets, circuit nodes and a scanning arc.',
   'avatar_decoration', 'epic', 1100, 1100, 0, false, 30, '#22d3ee'),
  ('fx-lunar-eclipse', 'Lunar Eclipse',
   'A dark eclipse disc with corona rays, a crescent moon and orbiting star specks.',
   'avatar_decoration', 'epic', 1200, 1200, 0, false, 40, '#e2e8f0'),
  ('fx-storm-violet', 'Storm Violet',
   'A charged violet ring crackling with lightning arcs and a bolt gem on top.',
   'avatar_decoration', 'legendary', 1500, 1500, 149, false, 50, '#8b5cf6'),
  ('fx-ember-crown', 'Ember Crown',
   'Flickering flame tongues hugging the rim with embers rising — a crown of fire.',
   'avatar_decoration', 'legendary', 1600, 1600, 149, false, 60, '#ff8a3d'),
  ('fx-golden-hour', 'Golden Hour',
   'A gold filigree band with crown points, faceted gems and royal glints.',
   'avatar_decoration', 'legendary', 1800, 1800, 199, false, 70, '#f5b301'),
  ('fx-yeah-dude', 'Yeah Dude',
   'A cream ring with lime sparkles, a heartbeat pulse line and a beating heart gem.',
   'avatar_decoration', 'mythic', 1900, 1900, 199, false, 80, '#ff5c7a'),
  ('fx-crt-room', 'CRT Room',
   'Retro CRT monitors stacked in the dark with scanlines, green glow and warm lamp light.',
   'profile_effect', 'epic', 1300, 1300, 99, false, 90, '#39d353'),
  ('fx-aurora-night', 'Aurora Night',
   'Lime-to-violet aurora ribbons drifting over your banner with stars and rising motes.',
   'profile_effect', 'legendary', 1700, 1700, 149, false, 100, '#22d3ee')
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  type = EXCLUDED.type,
  rarity = EXCLUDED.rarity,
  unlock_rizz = EXCLUDED.unlock_rizz,
  paw_price = EXCLUDED.paw_price,
  price_cents = EXCLUDED.price_cents,
  rights_review = EXCLUDED.rights_review,
  sort_order = EXCLUDED.sort_order,
  preview_color = EXCLUDED.preview_color;

NOTIFY pgrst, 'reload schema';
