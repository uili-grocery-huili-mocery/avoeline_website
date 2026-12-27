-- Readable URLs: no database ids in the address bar.
--   events.slug              /events/codestorm-hackathon-2027
--   hackathon_tracks.slug    /events/codestorm-hackathon-2027/tracks/ctf
--   users.url_handle         /organizer/aroxes-events/…, /vendor/…, /attendee/…
-- Additive only. Old id links keep working: the proxy resolves ids and redirects to the
-- readable form. Slugs are set once and never change on rename, so shared links stay valid.

-- ── Helpers ─────────────────────────────────────────────────────────────────

create or replace function public.url_slug_base(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(
    trim(both '-' from left(
      trim(both '-' from regexp_replace(lower(coalesce(p_text, '')), '[^a-z0-9]+', '-', 'g')),
      60)),
    '');
$$;

-- Words used by static routes next to the dynamic segment, and anything shaped like an id.
create or replace function public.url_slug_reserved(p_slug text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_slug is null
      or p_slug ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or p_slug in ('create', 'new', 'edit', 'settings', 'dashboard', 'admin', 'api', 'events',
                    'hackathon', 'tracks', 'ticket', 'compete', 'enter', 'mentors',
                    'staff-apply', 'leaderboard', 'tasks', 'team', 'page', 'index');
$$;

-- ── Columns ─────────────────────────────────────────────────────────────────

alter table public.events add column if not exists slug text;
create unique index if not exists events_slug_key on public.events (slug);

alter table public.hackathon_tracks add column if not exists slug text;
create unique index if not exists hackathon_tracks_event_slug_key
  on public.hackathon_tracks (event_id, slug);

alter table public.users add column if not exists url_handle text;
create unique index if not exists users_url_handle_key on public.users (url_handle);

comment on column public.events.slug is 'Readable public URL segment; set once, unique.';
comment on column public.hackathon_tracks.slug is 'Readable URL segment, unique within its event.';
comment on column public.users.url_handle is 'Readable workspace URL segment (organizer/vendor/attendee).';

-- ── Ensure functions (service role only; idempotent) ────────────────────────

create or replace function public.ensure_event_slug(p_event_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
  v_base text;
  v_try text;
  n int := 1;
begin
  select slug, coalesce(public.url_slug_base(title), 'event')
    into v_slug, v_base
    from public.events where id = p_event_id
    for update;
  if not found then return null; end if;
  if v_slug is not null then return v_slug; end if;
  v_try := v_base;
  while public.url_slug_reserved(v_try)
        or exists (select 1 from public.events where slug = v_try) loop
    n := n + 1;
    v_try := v_base || '-' || n;
  end loop;
  update public.events set slug = v_try where id = p_event_id;
  return v_try;
end;
$$;

create or replace function public.ensure_track_slug(p_track_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
  v_base text;
  v_event uuid;
  v_try text;
  n int := 1;
begin
  select slug, coalesce(public.url_slug_base(name), 'competition'), event_id
    into v_slug, v_base, v_event
    from public.hackathon_tracks where id = p_track_id
    for update;
  if not found then return null; end if;
  if v_slug is not null then return v_slug; end if;
  v_try := v_base;
  while public.url_slug_reserved(v_try)
        or exists (select 1 from public.hackathon_tracks where event_id = v_event and slug = v_try) loop
    n := n + 1;
    v_try := v_base || '-' || n;
  end loop;
  update public.hackathon_tracks set slug = v_try where id = p_track_id;
  return v_try;
end;
$$;

-- Handle from the workspace name (organization / business), else the person's name.
-- Never from the email address, so a handle does not reveal it.
create or replace function public.ensure_user_handle(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_handle text;
  v_base text;
  v_try text;
  n int := 1;
begin
  select u.url_handle,
         coalesce(
           public.url_slug_base((select op.org_name from public.organizer_profiles op where op.user_id = u.id limit 1)),
           public.url_slug_base((select vp.business_name from public.vendor_profiles vp where vp.user_id = u.id limit 1)),
           public.url_slug_base(u.full_name),
           'member')
    into v_handle, v_base
    from public.users u where u.id = p_user_id
    for update;
  if not found then return null; end if;
  if v_handle is not null then return v_handle; end if;
  v_try := v_base;
  while public.url_slug_reserved(v_try)
        or exists (select 1 from public.users where url_handle = v_try) loop
    n := n + 1;
    v_try := v_base || '-' || n;
  end loop;
  update public.users set url_handle = v_try where id = p_user_id;
  return v_try;
end;
$$;

-- New rows get a slug as soon as they exist.
create or replace function public.events_assign_slug()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.slug is null then perform public.ensure_event_slug(new.id); end if;
  return null;
end;
$$;

drop trigger if exists events_assign_slug on public.events;
create trigger events_assign_slug
  after insert on public.events
  for each row execute function public.events_assign_slug();

create or replace function public.hackathon_tracks_assign_slug()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.slug is null then perform public.ensure_track_slug(new.id); end if;
  return null;
end;
$$;

drop trigger if exists hackathon_tracks_assign_slug on public.hackathon_tracks;
create trigger hackathon_tracks_assign_slug
  after insert on public.hackathon_tracks
  for each row execute function public.hackathon_tracks_assign_slug();

-- Only the server (service role) calls these.
revoke all on function public.ensure_event_slug(uuid) from public, anon, authenticated;
revoke all on function public.ensure_track_slug(uuid) from public, anon, authenticated;
revoke all on function public.ensure_user_handle(uuid) from public, anon, authenticated;
revoke all on function public.events_assign_slug() from public, anon, authenticated;
revoke all on function public.hackathon_tracks_assign_slug() from public, anon, authenticated;
grant execute on function public.ensure_event_slug(uuid) to service_role;
grant execute on function public.ensure_track_slug(uuid) to service_role;
grant execute on function public.ensure_user_handle(uuid) to service_role;

-- ── Backfill existing rows (oldest first keeps the plain slug for the original) ──

do $$
declare r record;
begin
  for r in select id from public.events where slug is null order by created_at, id loop
    perform public.ensure_event_slug(r.id);
  end loop;
  for r in select id from public.hackathon_tracks where slug is null order by created_at, id loop
    perform public.ensure_track_slug(r.id);
  end loop;
  for r in select id from public.users
            where url_handle is null and user_type in ('organizer', 'vendor', 'attendee')
            order by created_at, id loop
    perform public.ensure_user_handle(r.id);
  end loop;
end;
$$;
