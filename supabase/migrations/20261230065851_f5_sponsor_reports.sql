-- F5 (doc 30 §7): sponsor report. Additive only.
-- A private link per sponsor (token stored hashed), switchable off, expiring after 90
-- days, with the event photos the organizer chose. Server-only: no client role reads it.

create table if not exists public.sponsor_report_links (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  sponsor_id uuid not null references public.event_sponsors_partners(id) on delete cascade,
  token_hash text not null unique,
  photos text[] not null default '{}',
  enabled boolean not null default true,
  expires_at timestamptz not null default (now() + interval '90 days'),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_viewed_at timestamptz
);

create index if not exists sponsor_report_links_event_idx on public.sponsor_report_links (event_id);
create index if not exists sponsor_report_links_sponsor_idx on public.sponsor_report_links (sponsor_id);
create index if not exists sponsor_report_links_created_by_idx on public.sponsor_report_links (created_by);

alter table public.sponsor_report_links enable row level security;
revoke all on public.sponsor_report_links from anon, authenticated;
grant all on public.sponsor_report_links to service_role;
