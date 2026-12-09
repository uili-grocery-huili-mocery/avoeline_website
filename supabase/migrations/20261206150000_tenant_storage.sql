-- P6 · Tenant storage first, Drive only on explicit backup
-- (plans/2026-12-06-modular-multi-tenant-platform.md §7; CLAUDE.md rule 6)
--
-- Additive only:
--   * private bucket `tenant-files` — objects under tenants/{organizer}/events/{event}/{kind}/…
--   * organizer_profiles.storage_bytes_used — one counter for public media + private files
--   * add_storage_usage(user, delta) — atomic increment (no read-modify-write race)
--   * drive_backups — "Back up to my Drive" jobs
-- Existing Drive files and file-fallback objects are untouched and keep working.

-- 1. Private tenant bucket (50 MB per object; server uploads only — no client policies).
insert into storage.buckets (id, name, public, file_size_limit)
values ('tenant-files', 'tenant-files', false, 52428800)
on conflict (id) do nothing;

-- 2. Unified usage counter, backfilled from today's usage.
alter table public.organizer_profiles
  add column if not exists storage_bytes_used bigint not null default 0;

update public.organizer_profiles op
set storage_bytes_used =
  coalesce(op.media_bytes_used, 0)
  + coalesce((
      select sum(sf.size)
      from public.stored_files sf
      where sf.organizer_id = op.user_id and sf.provider = 'supabase'
    ), 0)
where op.storage_bytes_used = 0;

create or replace function public.add_storage_usage(p_user uuid, p_delta bigint)
returns bigint
language sql
security definer
set search_path = public
as $$
  update public.organizer_profiles
  set storage_bytes_used = greatest(0, storage_bytes_used + p_delta)
  where user_id = p_user
  returning storage_bytes_used;
$$;

revoke all on function public.add_storage_usage(uuid, bigint) from public, anon, authenticated;
grant execute on function public.add_storage_usage(uuid, bigint) to service_role;

-- 3. Drive backup jobs.
create table if not exists public.drive_backups (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.users(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'done', 'failed')),
  files_total int not null default 0,
  files_done int not null default 0,
  files_failed int not null default 0,
  last_error text,
  requested_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists drive_backups_status_idx on public.drive_backups (status, created_at);
create index if not exists drive_backups_event_idx on public.drive_backups (event_id, created_at desc);

alter table public.drive_backups enable row level security;

drop policy if exists drive_backups_owner_read on public.drive_backups;
create policy drive_backups_owner_read on public.drive_backups
  for select to authenticated
  using (organizer_id = auth.uid() or public.is_platform_admin());

-- Files not yet copied to Drive (extra.driveBackup unset) per event.
create index if not exists stored_files_event_provider_idx
  on public.stored_files (event_id, provider);
