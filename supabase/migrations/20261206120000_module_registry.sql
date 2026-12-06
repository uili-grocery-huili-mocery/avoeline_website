-- P2 · Module registry (plans/2026-12-06-modular-multi-tenant-platform.md §4)
--
-- Additive only. Nothing is dropped, renamed, or revoked:
--   * modules          — catalog of installable modules (keys = existing ModuleKey values)
--   * tenant_modules   — modules a tenant (user or organization) installed/purchased
--   * event_modules    — per-event switch + settings for a module
--   * event_categories.recommended_modules — event types (formats) suggest modules
-- Access only ever widens: an active tenant_modules row grants a module in addition
-- to plan / overrides / club access. Existing grants are untouched.

-- ---------------------------------------------------------------------------
-- 1. modules (catalog)
-- ---------------------------------------------------------------------------
create table if not exists public.modules (
  key text primary key,
  name text not null,
  description text,
  audience text not null default 'organizer'
    check (audience in ('organizer', 'vendor', 'both')),
  -- Installing this module requires these to be installed/included too (enforced at install).
  depends_on text[] not null default '{}',
  -- Prices are set by the owner in admin (null = not sold separately yet).
  price_monthly_pkr numeric check (price_monthly_pkr is null or price_monthly_pkr >= 0),
  price_yearly_pkr numeric check (price_yearly_pkr is null or price_yearly_pkr >= 0),
  price_monthly_usd numeric check (price_monthly_usd is null or price_monthly_usd >= 0),
  price_yearly_usd numeric check (price_yearly_usd is null or price_yearly_usd >= 0),
  is_active boolean not null default true,
  coming_soon boolean not null default false,
  sort_order int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.modules (key, name, description, audience, depends_on, sort_order) values
  ('events_dashboard', 'Event Dashboard', 'Event overview, status, and quick actions.', 'organizer', '{}', 10),
  ('registrations', 'Registration & Ticketing', 'Registration forms, tiers, offers, import, and QR tickets.', 'organizer', '{}', 20),
  ('access_control', 'Invites & Access', 'Private, invite-only, VIP and hybrid access, whitelists, invite links.', 'organizer', '{}', 30),
  ('ushers_ops', 'Check-in & Ushers', 'Multi-device QR check-in, checkpoints, and on-ground staff.', 'organizer', '{registrations}', 40),
  ('teams_basic', 'Teams', 'Team formation and team leads.', 'organizer', '{}', 50),
  ('teams_advanced_roles', 'Advanced Team Roles', 'Custom positions and fine-grained staff permissions.', 'organizer', '{teams_basic}', 55),
  ('hackathon_ops', 'Hackathon', 'Competitions, phases and tasks, submissions, scoreboard, judges, CTF.', 'organizer', '{registrations,teams_basic}', 60),
  ('certificates', 'Certificates', 'Certificate designer, bulk issue, and public verification.', 'organizer', '{registrations}', 70),
  ('sponsors_basic', 'Sponsors', 'Sponsor list, tiers, and public display.', 'organizer', '{}', 80),
  ('sponsors_invoicing_templates', 'Sponsor Invoicing', 'Sponsor invoices and templates.', 'organizer', '{sponsors_basic}', 85),
  ('vendor_store', 'Vendor Marketplace', 'Find, quote, and book vendors for events.', 'organizer', '{}', 90),
  ('analytics_basic', 'Analytics', 'Registration and event analytics.', 'organizer', '{}', 100),
  ('ai_planner', 'AI Planner', 'AI-assisted event planning.', 'organizer', '{}', 110),
  ('ai_designer', 'AI Designer', 'AI-generated event designs.', 'organizer', '{}', 120),
  ('website_builder', 'Website Builder', 'Custom event website.', 'organizer', '{}', 130),
  ('api_access', 'API Access', 'Programmatic access to your events.', 'organizer', '{}', 140),
  ('vendor_dashboard', 'Vendor Dashboard', 'Vendor home.', 'vendor', '{}', 200),
  ('vendor_quotes', 'Quotes', 'Respond to quote requests.', 'vendor', '{}', 210),
  ('vendor_services', 'Services', 'Service catalog.', 'vendor', '{}', 220),
  ('vendor_bookings', 'Bookings', 'Booking management.', 'vendor', '{}', 230),
  ('vendor_portfolio', 'Portfolio Highlights', 'Portfolio images and videos.', 'vendor', '{}', 240),
  ('vendor_event_marketing', 'Event Marketing', 'Promote events you serve.', 'vendor', '{}', 250),
  ('vendor_analytics', 'Vendor Analytics', 'Vendor performance analytics.', 'vendor', '{}', 260)
on conflict (key) do nothing;

alter table public.modules enable row level security;

drop policy if exists modules_public_read on public.modules;
create policy modules_public_read on public.modules
  for select to anon, authenticated
  using (is_active);

drop policy if exists modules_admin_all on public.modules;
create policy modules_admin_all on public.modules
  for all to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- 2. tenant_modules (installed / purchased modules)
-- ---------------------------------------------------------------------------
create table if not exists public.tenant_modules (
  id uuid primary key default gen_random_uuid(),
  -- Tenant = a user account (organizer or vendor) OR an organization (department/club).
  user_id uuid references public.users(id) on delete cascade,
  org_id uuid references public.organizations(id) on delete cascade,
  module_key text not null references public.modules(key) on update cascade,
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'active', 'grace', 'removed')),
  source text not null default 'purchase'
    check (source in ('purchase', 'trial', 'admin')),
  billing_period text check (billing_period in ('month', 'year')),
  currency text check (currency in ('PKR', 'USD')),
  installed_by uuid references public.users(id) on delete set null,
  installed_at timestamptz not null default now(),
  activated_at timestamptz,
  current_period_end timestamptz,
  grace_until timestamptz,
  removed_at timestamptz,
  notes text,
  updated_at timestamptz not null default now(),
  constraint tenant_modules_one_tenant_chk check ((user_id is null) <> (org_id is null))
);

create unique index if not exists tenant_modules_user_module_uq
  on public.tenant_modules (user_id, module_key) where user_id is not null;
create unique index if not exists tenant_modules_org_module_uq
  on public.tenant_modules (org_id, module_key) where org_id is not null;
create index if not exists tenant_modules_module_key_idx on public.tenant_modules (module_key);

alter table public.tenant_modules enable row level security;

-- Tenants may read their own installs; all writes go through server actions (service role).
drop policy if exists tenant_modules_owner_read on public.tenant_modules;
create policy tenant_modules_owner_read on public.tenant_modules
  for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- 3. event_modules (per-event switch + settings)
-- ---------------------------------------------------------------------------
create table if not exists public.event_modules (
  event_id uuid not null references public.events(id) on delete cascade,
  module_key text not null references public.modules(key) on update cascade,
  enabled boolean not null default true,
  settings jsonb not null default '{}'::jsonb,
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (event_id, module_key)
);
create index if not exists event_modules_module_key_idx on public.event_modules (module_key) where enabled;

alter table public.event_modules enable row level security;

drop policy if exists event_modules_organizer_read on public.event_modules;
create policy event_modules_organizer_read on public.event_modules
  for select to authenticated
  using (
    public.is_platform_admin()
    or exists (
      select 1 from public.events e
      where e.id = event_modules.event_id and e.organizer_id = auth.uid()
    )
  );

-- Backfill: events already running the hackathon format get the hackathon module row.
-- Matches format slug / event_type only — never the title.
insert into public.event_modules (event_id, module_key, enabled)
select e.id, 'hackathon_ops', true
from public.events e
where lower(coalesce(e.event_format_id, '')) like '%hackathon%'
   or lower(coalesce(e.event_type, '')) like '%hackathon%'
on conflict (event_id, module_key) do nothing;

-- ---------------------------------------------------------------------------
-- 4. Event types → recommended modules (reuses event formats taxonomy)
-- ---------------------------------------------------------------------------
alter table public.event_categories
  add column if not exists recommended_modules text[] not null default '{}';

insert into public.event_categories (id, category_type, name, description, active) values
  ('wedding', 'event_format', 'Wedding', 'Weddings, receptions, and family functions.', true),
  ('hackathon', 'event_format', 'Hackathon', 'Competitions with teams, tasks, submissions, and judging.', true),
  ('concert', 'event_format', 'Concert', 'Concerts, shows, and ticketed performances.', true),
  ('conference', 'event_format', 'Conference', 'Conferences, summits, and seminars.', true),
  ('corporate', 'event_format', 'Corporate Event', 'Company events, offsites, and launches.', true),
  ('awards', 'event_format', 'Awards', 'Award nights and recognition ceremonies.', true)
on conflict do nothing;

update public.event_categories set recommended_modules = v.mods
from (values
  ('wedding',    array['access_control','ushers_ops']::text[]),
  ('hackathon',  array['registrations','teams_basic','hackathon_ops','certificates','ushers_ops']::text[]),
  ('concert',    array['registrations','ushers_ops','sponsors_basic']::text[]),
  ('conference', array['registrations','sponsors_basic','certificates','ushers_ops']::text[]),
  ('corporate',  array['access_control','ushers_ops']::text[]),
  ('awards',     array['access_control','sponsors_basic']::text[])
) as v(slug, mods)
where event_categories.category_type = 'event_format'
  and (event_categories.id = v.slug or lower(event_categories.name) = v.slug
       or (v.slug = 'corporate' and lower(event_categories.name) = 'corporate event'))
  and event_categories.recommended_modules = '{}';
