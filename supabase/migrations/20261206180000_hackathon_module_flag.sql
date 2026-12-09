-- P11 · Hackathon is a module switched on per event (event_modules.hackathon_ops),
-- not something guessed from the event title or format.
-- Additive: one read-only mirror column on events kept in sync by trigger, so every
-- existing `select *` reader gets the real flag without extra queries.

-- 1. Events that already have competitions are hackathons, whatever their format.
insert into public.event_modules (event_id, module_key, enabled)
select distinct t.event_id, 'hackathon_ops', true
from public.hackathon_tracks t
join public.events e on e.id = t.event_id
where t.event_id is not null
on conflict (event_id, module_key) do nothing;

-- 2. Mirror column (never written by the app; the trigger owns it).
alter table public.events
  add column if not exists hackathon_enabled boolean not null default false;

update public.events e
set hackathon_enabled = coalesce(m.enabled, false)
from public.event_modules m
where m.event_id = e.id
  and m.module_key = 'hackathon_ops'
  and e.hackathon_enabled is distinct from coalesce(m.enabled, false);

create or replace function public.sync_event_hackathon_flag()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.module_key = 'hackathon_ops' then
      update public.events set hackathon_enabled = false where id = old.event_id;
    end if;
    return old;
  end if;
  if new.module_key = 'hackathon_ops' then
    update public.events
    set hackathon_enabled = coalesce(new.enabled, false)
    where id = new.event_id
      and hackathon_enabled is distinct from coalesce(new.enabled, false);
  end if;
  return new;
end;
$$;

revoke all on function public.sync_event_hackathon_flag() from public, anon, authenticated;

drop trigger if exists event_modules_sync_hackathon on public.event_modules;
create trigger event_modules_sync_hackathon
  after insert or update or delete on public.event_modules
  for each row execute function public.sync_event_hackathon_flag();

create index if not exists events_hackathon_enabled_idx
  on public.events (organizer_id)
  where hackathon_enabled;
