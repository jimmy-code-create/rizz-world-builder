-- ============ EFFECTS SHOP: FIVE DETAILED AVATAR DECORATIONS ============
-- Detailed Discord-style animated frames drawn in code (ChubbyDecoration),
-- layered SVG art with gradients, glow and particle motion:
--   fx-deep-ocean    — gradient wave ring, rising bubbles, pearls, starfish.
--   fx-sakura-bloom  — counter-rotating petal rings, drifting loose petals.
--   fx-neon-cyber    — glowing segmented tech ring with a scanning arc.
--   fx-royal-gold    — gold filigree ring, crown points and faceted gems.
--   fx-galaxy-nebula — nebula gradient ring, twinkling starfield, planet.
-- All original vector art on transparency; purchase/equip unchanged.

INSERT INTO public.profile_effects
  (slug, name, description, type, rarity, unlock_rizz, paw_price, price_cents, rights_review, sort_order, preview_color)
VALUES
  ('fx-deep-ocean', 'Deep Ocean',
   'A gradient wave ring with rising bubbles, pearls and a starfish riding the rim.',
   'avatar_decoration', 'rare', 700, 700, 0, false, 120, '#0ea5b7'),
  ('fx-sakura-bloom', 'Sakura Bloom',
   'Counter-rotating petal rings with loose petals drifting off into the breeze.',
   'avatar_decoration', 'epic', 1000, 1000, 0, false, 130, '#f9a8d4'),
  ('fx-neon-cyber', 'Neon Cyber',
   'A glowing segmented tech ring with a scanning arc sweeping around your photo.',
   'avatar_decoration', 'epic', 1200, 1200, 0, false, 140, '#22d3ee'),
  ('fx-galaxy-nebula', 'Galaxy Nebula',
   'A nebula-gradient ring with a twinkling starfield, a ringed planet and shooting stars.',
   'avatar_decoration', 'legendary', 1600, 1600, 149, false, 150, '#8b5cf6'),
  ('fx-royal-gold', 'Royal Gold',
   'A gold filigree ring with crown points, faceted gems and royal glints.',
   'avatar_decoration', 'legendary', 1800, 1800, 199, false, 160, '#f5b301')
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
