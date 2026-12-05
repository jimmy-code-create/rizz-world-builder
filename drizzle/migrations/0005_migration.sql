ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS music jsonb;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS location text;
ALTER TABLE public.posts ADD CONSTRAINT posts_location_len CHECK (location IS NULL OR char_length(location) <= 80);
ALTER TABLE public.posts ADD CONSTRAINT posts_music_shape CHECK (
  music IS NULL OR (
    jsonb_typeof(music) = 'object'
    AND music ? 'title' AND music ? 'previewUrl'
    AND (music->>'previewUrl') LIKE 'https://%'
    AND char_length(music->>'title') <= 200
  )
);