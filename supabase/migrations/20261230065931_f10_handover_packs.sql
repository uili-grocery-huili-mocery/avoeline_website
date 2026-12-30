-- F10 (doc 30 §7): society handover pack. Additive only.
-- One button makes a ZIP; its download link (token stored hashed) lasts 24 hours and
-- every download is logged. Owner of the workspace only. Server-only tables.

create table if not exists public.handover_packs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  organizer_id uuid not null references public.users(id) on delete cascade,
  token_hash text not null unique,
  notes text not null default '',
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now()
);

create table if not exists public.handover_downloads (
  id uuid primary key default gen_random_uuid(),
  pack_id uuid not null references public.handover_packs(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  ip_hash text,
  downloaded_at timestamptz not null default now()
);

create index if not exists handover_packs_event_idx on public.handover_packs (event_id);
create index if not exists handover_packs_organizer_idx on public.handover_packs (organizer_id);
create index if not exists handover_downloads_pack_idx on public.handover_downloads (pack_id);
create index if not exists handover_downloads_user_idx on public.handover_downloads (user_id);

alter table public.handover_packs enable row level security;
alter table public.handover_downloads enable row level security;
revoke all on public.handover_packs from anon, authenticated;
revoke all on public.handover_downloads from anon, authenticated;
grant all on public.handover_packs to service_role;
grant all on public.handover_downloads to service_role;
