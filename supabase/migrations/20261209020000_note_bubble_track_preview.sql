-- Notes upgrade: per-status bubble colour + a real playable preview URL for
-- the attached track, so tapping a music note plays the actual song snippet
-- without re-resolving by title. Both columns are nullable; older clients
-- read fine without them (the app falls back to the base column list).

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'user_statuses'
  ) then
    alter table public.user_statuses
      add column if not exists bubble_color text
        check (bubble_color is null or bubble_color ~ '^#[0-9a-fA-F]{6}$');
    alter table public.user_statuses
      add column if not exists track_preview_url text;
  end if;
end $$;
