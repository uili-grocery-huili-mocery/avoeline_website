-- F6 (doc 30 §7): tracking links. Additive only.
-- /events/{id}?ref={code} counts a click on the link (no cookie, no personal data) and the
-- code is saved on the registration made from that page. Free: 3 links per event
-- (plan_limits.tracking_links_per_event); Event Pass, Pro and Campus: unlimited.

create table if not exists public.tracking_links (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  label text not null default '',
  clicks integer not null default 0 check (clicks >= 0),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (event_id, code)
);

create index if not exists tracking_links_created_by_idx on public.tracking_links (created_by);

alter table public.tracking_links enable row level security;
revoke all on public.tracking_links from anon, authenticated;
grant all on public.tracking_links to service_role;

alter table public.registrations
  add column if not exists ref_code text;

create index if not exists registrations_event_ref_idx
  on public.registrations (event_id, ref_code)
  where ref_code is not null;

-- One atomic click count; unknown codes are ignored.
create or replace function public.track_link_click(p_event_id uuid, p_code text)
returns boolean
language sql
security definer
set search_path = public
as $$
  with hit as (
    update public.tracking_links
       set clicks = clicks + 1
     where event_id = p_event_id and code = lower(p_code)
    returning 1
  )
  select exists (select 1 from hit);
$$;

revoke all on function public.track_link_click(uuid, text) from public, anon, authenticated;
grant execute on function public.track_link_click(uuid, text) to service_role;

-- Per-plan limit, editable with the other plan limits: Free 3 links per event; empty =
-- unlimited (Event Pass, Pro, Campus). An active Event Pass on the event also lifts it.
alter table public.plan_limits
  add column if not exists tracking_links_per_event integer
  check (tracking_links_per_event is null or tracking_links_per_event >= 0);

update public.plan_limits set tracking_links_per_event = 3
 where plan_key = 'free' and tracking_links_per_event is null;
