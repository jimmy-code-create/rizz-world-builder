-- 2026-12-04 — merge the short-lived `mono` preset into `clean`
--
-- Theme presets are stored as plain text on public.profiles. This migration
-- keeps existing users on the same visual choice after the rename, and adds a
-- check so a typo can no longer leave someone with an unstyled app.
--
-- Run this in the Supabase SQL editor / migration pipeline. The app normalises
-- `mono` → `clean` in code as well, so a stale profile cannot flash during the
-- deploy window.

alter table public.profiles
  drop constraint if exists profiles_theme_preset_check;

update public.profiles
  set theme_preset = 'clean'
  where theme_preset = 'mono';

alter table public.profiles
  add constraint profiles_theme_preset_check
  check (theme_preset in ('nightclub', 'clean', 'midnight', 'sunset', 'cyber', 'pastel'));

alter table public.profiles
  drop constraint if exists profiles_theme_mode_check;

alter table public.profiles
  add constraint profiles_theme_mode_check
  check (theme_mode in ('dark', 'light', 'amoled', 'auto'));

alter table public.profiles
  drop constraint if exists profiles_ui_density_check;

alter table public.profiles
  add constraint profiles_ui_density_check
  check (ui_density in ('comfy', 'compact'));
