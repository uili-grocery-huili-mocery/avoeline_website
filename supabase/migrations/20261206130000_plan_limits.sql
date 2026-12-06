-- P3 · Plan limits (plans/2026-12-06-modular-multi-tenant-platform.md §4.2, §11.1)
--
-- Additive only. Limits live in their own table so a read failure (e.g. code
-- deployed before this migration) just means "no limit", never a broken plans page.
-- NULL limit = unlimited. Email caps already exist on subscription_plans
-- (email_daily_cap / email_monthly_cap) and plan_email_limits — not duplicated here.

create table if not exists public.plan_limits (
  plan_key text primary key references public.subscription_plans(key)
    on update cascade on delete cascade,
  -- Events in draft/published whose end date has not passed.
  max_active_events int check (max_active_events is null or max_active_events >= 0),
  -- People per event (every non-cancelled/rejected registration, incl. team members).
  max_attendees_per_event int check (max_attendees_per_event is null or max_attendees_per_event >= 0),
  -- Tenant storage quota in MB (enforced from P6).
  storage_mb int check (storage_mb is null or storage_mb >= 0),
  -- Staff / team seats (enforced in a later phase).
  staff_seats int check (staff_seats is null or staff_seats >= 0),
  updated_at timestamptz not null default now()
);

alter table public.plan_limits enable row level security;

drop policy if exists plan_limits_public_read on public.plan_limits;
create policy plan_limits_public_read on public.plan_limits
  for select to anon, authenticated
  using (true);

drop policy if exists plan_limits_admin_all on public.plan_limits;
create policy plan_limits_admin_all on public.plan_limits
  for all to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- Draft "Basic" tier from §11.1 — created INACTIVE (hidden on /plans) until the
-- owner sets its price and activates it in /admin/plans.
insert into public.subscription_plans
  (key, name, description, price_monthly, price_yearly, currency, is_active, sort_order, included_modules, audience)
select
  'basic', 'Basic', 'For growing organizers: more events, attendees, and check-in.',
  0, null, 'PKR', false, 5,
  (select coalesce(included_modules, '{}') from public.subscription_plans where key = 'free')
    || array['ushers_ops']::text[],
  'organizer'
where not exists (select 1 from public.subscription_plans where key = 'basic');

-- Draft limits (§11.1). Free / Basic / Pro / Business(=enterprise); vendors: storage only.
insert into public.plan_limits (plan_key, max_active_events, max_attendees_per_event, storage_mb, staff_seats)
select v.plan_key, v.ev, v.att, v.mb, v.seats
from (values
  ('free',        1,    100,    500,    2),
  ('basic',       3,    500,    5120,   5),
  ('pro',         10,   2000,   20480,  15),
  ('enterprise',  null::int, 10000, 102400, 50),
  ('vendor_free', null::int, null::int, 500,  null::int),
  ('vendor_pro',  null::int, null::int, 5120, null::int)
) as v(plan_key, ev, att, mb, seats)
where exists (select 1 from public.subscription_plans p where p.key = v.plan_key)
on conflict (plan_key) do nothing;
