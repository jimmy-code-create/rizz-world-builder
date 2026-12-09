-- ============ EFFECTS SHOP: MORE AVATAR DECORATIONS ============
-- Four Discord-style animated frames drawn in code (ChubbyDecoration):
--   fx-orbit-ring    — a tilted dashed orbit with two planets riding it.
--   fx-pixel-hearts  — pixel hearts bobbing around the rim.
--   fx-ember-flame   — flickering flame tongues hugging the bottom rim.
--   fx-astro-stars   — a crescent moon, twinkling stars and a dotted ring.
-- All original vector art on transparency, so the rights-review hold stays
-- off and no bitmap assets are needed. Purchase/equip still go through the
-- profile_effect RPCs; the browser never writes user_profile_effects.

INSERT INTO public.profile_effects
  (slug, name, description, type, rarity, unlock_rizz, paw_price, price_cents, rights_review, sort_order, preview_color)
VALUES
  ('fx-astro-stars', 'Astro Stars',
   'A crescent moon and twinkling paper stars circling your photo on a dotted ring.',
   'avatar_decoration', 'rare', 650, 650, 0, false, 80, '#f4f1e7'),
  ('fx-orbit-ring', 'Orbit Ring',
   'A tilted dashed orbit with two little planets riding around your avatar.',
   'avatar_decoration', 'epic', 950, 950, 0, false, 90, '#7dd3fc'),
  ('fx-pixel-hearts', 'Pixel Hearts',
   'Chunky pixel hearts bobbing around the rim, blushing at the corners.',
   'avatar_decoration', 'epic', 1100, 1100, 0, false, 100, '#ff5c7a'),
  ('fx-ember-flame', 'Ember Flame',
   'A ring of flickering flame tongues licking up around your photo.',
   'avatar_decoration', 'legendary', 1500, 1500, 149, false, 110, '#ff8a3d')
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
