-- F11 (doc 30 §7): attendance report. Additive only.
-- One check-in per person per day (multi-day events). registrations.checked_in keeps
-- working as before; this table adds the per-day record and arrival times.

create table if not exists public.checkin_logs (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.registrations(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  day date not null,
  checked_in_at timestamptz not null default now(),
  method text,
  checked_in_by uuid references public.users(id) on delete set null,
  unique (registration_id, day)
);

create index if not exists checkin_logs_event_day_idx on public.checkin_logs (event_id, day);
create index if not exists checkin_logs_by_idx on public.checkin_logs (checked_in_by);

alter table public.checkin_logs enable row level security;
revoke all on public.checkin_logs from anon, authenticated;
grant all on public.checkin_logs to service_role;

-- Backfill existing check-ins (day in Pakistan time, the platform default).
insert into public.checkin_logs (registration_id, event_id, day, checked_in_at, method, checked_in_by)
select r.id, r.event_id, (r.check_in_time at time zone 'Asia/Karachi')::date, r.check_in_time,
       r.check_in_method, r.checked_in_by
  from public.registrations r
 where r.checked_in = true and r.check_in_time is not null
on conflict (registration_id, day) do nothing;
