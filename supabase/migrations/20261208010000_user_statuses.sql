-- Status: one line, optional place, optional track, optional GIF, one per user.
-- Reads respect expiry, visibility, and blocks; writes are owner-only. Nothing
-- here changes the presence/custom-status columns, so older clients keep working.

create table if not exists public.user_statuses (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 80),
  location text,
  track_title text,
  track_artist text,
  track_artwork_url text,
  track_live boolean not null default false,
  gif_url text,
  live boolean not null default false,
  visibility text not null default 'everyone'
    check (visibility in ('everyone', 'followers', 'close_friends', 'nobody')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.user_statuses to authenticated;
grant all on public.user_statuses to service_role;

alter table public.user_statuses enable row level security;

drop policy if exists "user_statuses_select_visible" on public.user_statuses;
create policy "user_statuses_select_visible" on public.user_statuses
  for select to authenticated
  using (
    user_id = auth.uid()
    or (
      (expires_at is null or expires_at > now())
      and not public.is_blocked_pair(auth.uid(), user_id)
      and (
        visibility = 'everyone'
        or (
          visibility = 'followers'
          and exists (
            select 1 from public.follows f
            where f.follower_id = auth.uid() and f.following_id = user_statuses.user_id
          )
        )
        or (
          visibility = 'close_friends'
          and exists (
            select 1 from public.close_friends cf
            where cf.owner_id = user_statuses.user_id and cf.friend_id = auth.uid()
          )
        )
      )
    )
  );

drop policy if exists "user_statuses_insert_own" on public.user_statuses;
create policy "user_statuses_insert_own" on public.user_statuses
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "user_statuses_update_own" on public.user_statuses;
create policy "user_statuses_update_own" on public.user_statuses
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "user_statuses_delete_own" on public.user_statuses;
create policy "user_statuses_delete_own" on public.user_statuses
  for delete to authenticated
  using (user_id = auth.uid());

create index if not exists user_statuses_expiry_idx on public.user_statuses (expires_at)
  where expires_at is not null;
