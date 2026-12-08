-- A story can carry a 30-second music preview. Stored as jsonb
-- ({title, artist, artworkUrl, previewUrl, trackUrl}) so the row keeps one
-- shape across providers.
ALTER TABLE public.stories
  ADD COLUMN IF NOT EXISTS music jsonb;
