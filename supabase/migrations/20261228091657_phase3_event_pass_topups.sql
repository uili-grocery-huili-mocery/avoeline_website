-- Phase 3 (doc 30 §5, §3.3): Event Pass and top-ups. Additive only.
-- The Event Pass is a one-time plan row (billing_kind 'one_time') that is never an
-- account's plan_type: it attaches to one event through public.event_passes.
-- It stays off the public pricing page (is_public false) until Phase 4 publishes the copy.

-- ── 1. One-time prices on plans ─────────────────────────────────────────────

alter table public.subscription_plans
  add column if not exists price_once numeric,
  add column if not exists billing_kind text not null default 'recurring';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'subscription_plans_billing_kind_check') then
    alter table public.subscription_plans
      add constraint subscription_plans_billing_kind_check
      check (billing_kind in ('free', 'recurring', 'one_time'));
  end if;
end;
$$;

update public.subscription_plans set billing_kind = 'free'
 where key in ('free', 'vendor_free') and billing_kind = 'recurring';

-- ── 2. The Event Pass plan row (limits and modules live in the usual tables) ──

insert into public.subscription_plans (key, name, description, tagline, audience, currency,
                                       price_monthly, price_yearly, price_once, billing_kind,
                                       is_active, is_public, is_recommended, sort_order,
                                       included_modules, highlight_features,
                                       email_daily_cap, email_monthly_cap)
select 'event_pass', 'Event Pass', 'Every full module for one event.',
       'For one big event or hackathon', 'organizer', 'PKR',
       null, null, 7999, 'one_time',
       true, false, false, 15,
       p.included_modules, array[]::text[],
       500, 5000
  from public.subscription_plans p
 where p.key = 'pro'
on conflict (key) do nothing;

-- Pass limits: 1,000 registrations on its event, 5 GB added, 10 staff seats.
-- max_active_events 1 = the pass covers its own event only.
insert into public.plan_limits (plan_key, max_active_events, max_attendees_per_event, storage_mb, staff_seats)
values ('event_pass', 1, 1000, 5120, 10)
on conflict (plan_key) do nothing;

insert into public.plan_email_limits (plan_key, daily_cap, monthly_cap, max_per_send)
values ('event_pass', 500, 5000, 1000)
on conflict (plan_key) do nothing;

-- AI Planner: 200 messages for the whole pass on that event (doc 30 §4.2).
insert into public.module_limits (module_key, plan_key, metric, period, limit_value)
values ('ai_planner_full', 'event_pass', 'messages', 'pass', 200)
on conflict do nothing;

-- ── 3. Event passes ─────────────────────────────────────────────────────────

create table if not exists public.event_passes (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.users(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'active', 'expired', 'cancelled', 'credited')),
  source text not null default 'purchase' check (source in ('purchase', 'admin', 'launch_offer')),
  price_paid_pkr numeric,
  payment_id uuid references public.payments(id) on delete set null,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists event_passes_one_live
  on public.event_passes (event_id) where status in ('pending_payment', 'active');
create index if not exists event_passes_organizer_idx on public.event_passes (organizer_id);
create index if not exists event_passes_payment_idx on public.event_passes (payment_id);

alter table public.event_passes enable row level security;
revoke all on public.event_passes from anon, authenticated;
grant select on public.event_passes to authenticated;
drop policy if exists event_passes_read_own on public.event_passes;
create policy event_passes_read_own on public.event_passes
  for select to authenticated using (organizer_id = (select auth.uid()));

-- ── 4. Top-ups (doc 30 §3.3) ────────────────────────────────────────────────

-- What can be bought (owner-editable prices; one row per kind).
create table if not exists public.topup_products (
  kind text primary key check (kind in ('registrations', 'storage')),
  name text not null,
  amount int not null check (amount > 0),         -- registrations, or MB
  price_pkr numeric not null check (price_pkr >= 0),
  period text not null check (period in ('once', 'month')),
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.topup_products enable row level security;
revoke all on public.topup_products from anon, authenticated;

insert into public.topup_products (kind, name, amount, price_pkr, period)
values ('registrations', '500 more registrations', 500, 1500, 'once'),
       ('storage', '10 GB more storage', 10240, 299, 'month')
on conflict (kind) do nothing;

create table if not exists public.event_topups (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.users(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade, -- registrations top-ups only
  kind text not null check (kind in ('registrations', 'storage')),
  amount int not null check (amount > 0),
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'active', 'expired', 'cancelled')),
  period text not null check (period in ('once', 'month')),
  price_paid_pkr numeric,
  payment_id uuid references public.payments(id) on delete set null,
  starts_at timestamptz,
  ends_at timestamptz,                          -- null = no end (once); storage: one month
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'registrations' or event_id is not null)
);
create index if not exists event_topups_organizer_idx on public.event_topups (organizer_id);
create index if not exists event_topups_event_idx on public.event_topups (event_id);
create index if not exists event_topups_payment_idx on public.event_topups (payment_id);

alter table public.event_topups enable row level security;
revoke all on public.event_topups from anon, authenticated;
grant select on public.event_topups to authenticated;
drop policy if exists event_topups_read_own on public.event_topups;
create policy event_topups_read_own on public.event_topups
  for select to authenticated using (organizer_id = (select auth.uid()));
