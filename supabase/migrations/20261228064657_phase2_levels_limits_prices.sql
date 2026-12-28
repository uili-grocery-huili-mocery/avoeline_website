-- Phase 2 (doc 30 §2.2, §3.2, §4.2, §4.3, §10): module levels, module limits, AI usage,
-- module prices. Additive and update-only. Limits follow PLAN_LIMITS_MODE (warn by default),
-- so nothing is blocked until the owner switches to enforce.

-- ── 1. Full-level modules (depend on their free level) ──────────────────────

insert into public.modules (key, name, description, audience, depends_on, category, tagline,
                            highlights, sort_order, show_on_site, is_active, coming_soon)
values
  ('sponsors_full', 'Sponsors (full)', 'No sponsor limit; sponsor report when it ships.',
   'organizer', array['sponsors_basic'], 'Partners and vendors', null, '{}', 41, false, true, false),
  ('expenses_full', 'Expenses (full)',
   'Automatic lines from tickets, competitions, sponsors and bookings; budget against actual; receipt files.',
   'organizer', array['expenses_basic'], 'Run the event', null, '{}', 51, false, true, false),
  ('certificates_full', 'Certificates (full)',
   'Your own design and design import, no Avoeline mark, up to the event''s sign-up limit.',
   'organizer', array['certificates'], 'Credentials', null, '{}', 61, false, true, false),
  ('vendor_store_full', 'Vendor Marketplace (full)', 'No limit on open quote requests.',
   'organizer', array['vendor_store'], 'Partners and vendors', null, '{}', 81, false, true, false),
  ('ai_planner_full', 'AI Planner (full)', '200 AI Planner messages a month (Campus: 1,000).',
   'organizer', array['ai_planner'], 'Insights and AI', null, '{}', 91, false, true, false)
on conflict (key) do nothing;

-- ── 2. Prices of the full levels (doc 30 §3.2; yearly = 10 × monthly; USD left empty) ──

update public.modules m
   set price_monthly_pkr = v.month, price_yearly_pkr = v.year, updated_at = now()
  from (values
    ('certificates_full', 1499, 14990),
    ('hackathon_ops', 2999, 29990),
    ('teams_advanced_roles', 999, 9990),
    ('sponsors_full', 999, 9990),
    ('expenses_full', 499, 4990),
    ('vendor_store_full', 499, 4990),
    ('ai_planner_full', 499, 4990),
    ('ushers_ops', 1499, 14990),   -- coming soon: not buyable, price not shown
    ('ai_designer', 799, 7990)     -- coming soon: not buyable, price not shown
  ) as v(key, month, year)
 where m.key = v.key;

-- Free levels are never sold on their own.
update public.modules
   set price_monthly_pkr = null, price_yearly_pkr = null,
       price_monthly_usd = null, price_yearly_usd = null, updated_at = now()
 where key in ('certificates', 'vendor_store', 'sponsors_basic', 'expenses_basic', 'ai_planner');

-- ── 3. Plans: Free gets the free levels; paid plans get every full level ──
-- Keys a plan already has are kept (doc 30 §3.1: keep, do not drop).

update public.subscription_plans p
   set included_modules = (
         select array_agg(distinct k order by k)
           from unnest(coalesce(p.included_modules, '{}') || v.add) as k),
       updated_at = now()
  from (values
    ('free', array['certificates', 'vendor_store', 'expenses_basic']),
    ('basic', array['certificates', 'vendor_store', 'expenses_basic']),
    ('pro', array['certificates', 'vendor_store', 'expenses_basic', 'teams_advanced_roles',
                  'sponsors_full', 'expenses_full', 'certificates_full', 'hackathon_ops',
                  'vendor_store_full', 'ai_planner_full']),
    ('enterprise', array['certificates', 'vendor_store', 'expenses_basic', 'teams_advanced_roles',
                         'sponsors_full', 'expenses_full', 'certificates_full', 'hackathon_ops',
                         'vendor_store_full', 'ai_planner_full'])
  ) as v(key, add)
 where p.key = v.key;

-- ── 4. Existing accounts keep what they had (doc 30 §10) ────────────────────
-- A purchase of the old paid key also gets its full level, with the same dates.
insert into public.tenant_modules (user_id, org_id, module_key, status, source, billing_period,
                                   currency, installed_by, installed_at, activated_at,
                                   current_period_end, grace_until, removed_at, notes, updated_at)
select t.user_id, t.org_id, v.full_key, t.status, t.source, t.billing_period, t.currency,
       t.installed_by, t.installed_at, t.activated_at, t.current_period_end, t.grace_until,
       t.removed_at, 'Phase 2: full level carried over from ' || t.module_key, now()
  from public.tenant_modules t
  join (values ('certificates', 'certificates_full'), ('vendor_store', 'vendor_store_full'))
       as v(old_key, full_key) on v.old_key = t.module_key
 where t.status in ('active', 'grace', 'pending_payment')
   and not exists (
     select 1 from public.tenant_modules x
      where x.module_key = v.full_key
        and x.user_id is not distinct from t.user_id
        and x.org_id is not distinct from t.org_id);

-- Owner grants and blocks on the old keys apply to the full level too (a block still blocks).
insert into public.feature_overrides (organizer_id, target_org_id, module_key, granted_by, reason,
                                      expires_at, created_at, denied)
select f.organizer_id, f.target_org_id, v.full_key, f.granted_by,
       coalesce(f.reason, '') || ' (Phase 2: copied from ' || f.module_key || ')',
       f.expires_at, now(), f.denied
  from public.feature_overrides f
  join (values ('certificates', 'certificates_full'), ('vendor_store', 'vendor_store_full'))
       as v(old_key, full_key) on v.old_key = f.module_key
 where not exists (
   select 1 from public.feature_overrides x
    where x.module_key = v.full_key
      and x.organizer_id is not distinct from f.organizer_id
      and x.target_org_id is not distinct from f.target_org_id
      and x.denied = f.denied);

-- Department/club module grants likewise.
insert into public.org_module_access (org_id, module_key, enabled, granted_by)
select a.org_id, v.full_key, a.enabled, a.granted_by
  from public.org_module_access a
  join (values ('certificates', 'certificates_full'), ('vendor_store', 'vendor_store_full'))
       as v(old_key, full_key) on v.old_key = a.module_key
on conflict (org_id, module_key) do nothing;

-- ── 5. Module limits (doc 30 §4.2) ──────────────────────────────────────────

create table if not exists public.module_limits (
  id uuid primary key default gen_random_uuid(),
  module_key text not null references public.modules(key) on update cascade,
  plan_key text references public.subscription_plans(key) on update cascade, -- null = every plan
  metric text not null,        -- 'issued_per_event' | 'open_requests' | 'items_per_event' | 'messages'
  period text not null check (period in ('event', 'month', 'open', 'pass')),
  limit_value int check (limit_value is null or limit_value >= 0), -- null = no limit
  unique nulls not distinct (module_key, plan_key, metric, period)
);

create index if not exists module_limits_plan_key_idx on public.module_limits (plan_key);
alter table public.module_limits enable row level security;
revoke all on public.module_limits from anon, authenticated;

insert into public.module_limits (module_key, plan_key, metric, period, limit_value)
values
  ('certificates', null, 'issued_per_event', 'event', 50),
  ('sponsors_basic', null, 'items_per_event', 'event', 3),
  ('vendor_store', null, 'open_requests', 'open', 3),
  ('ai_planner', null, 'messages', 'month', 20),
  ('ai_planner_full', null, 'messages', 'month', 200),
  -- The Event Pass row (plan_key 'event_pass', period 'pass', 200) is added in Phase 3 with the plan.
  ('ai_planner_full', 'enterprise', 'messages', 'month', 1000)
on conflict do nothing;

-- ── 6. Usage counters (doc 30 §4.3) ─────────────────────────────────────────

create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.users(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  feature text not null,
  period_start date not null,
  used int not null default 0 check (used >= 0),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (organizer_id, event_id, feature, period_start)
);

create index if not exists ai_usage_event_id_idx on public.ai_usage (event_id);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
drop policy if exists ai_usage_read_own on public.ai_usage;
create policy ai_usage_read_own on public.ai_usage
  for select to authenticated using (organizer_id = (select auth.uid()));
grant select on public.ai_usage to authenticated;

/**
 * Add one successful AI answer to the counter, atomically. Returns the new count, or
 * null when the limit is already reached (nothing is added). p_limit null = no limit.
 */
create or replace function public.consume_ai_usage(
  p_organizer uuid, p_event uuid, p_feature text, p_period date, p_limit int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_used int;
begin
  insert into public.ai_usage (organizer_id, event_id, feature, period_start, used)
  values (p_organizer, p_event, p_feature, p_period, 0)
  on conflict (organizer_id, event_id, feature, period_start) do nothing;

  update public.ai_usage
     set used = used + 1, updated_at = now()
   where organizer_id = p_organizer
     and event_id is not distinct from p_event
     and feature = p_feature
     and period_start = p_period
     and (p_limit is null or used < p_limit)
  returning used into v_used;
  return v_used;
end;
$$;

-- Generic quota counter for "N per event" style limits (certificates issued), so two
-- requests at the same moment cannot both pass the limit.
create table if not exists public.module_usage (
  scope_key text primary key,
  used int not null default 0 check (used >= 0),
  updated_at timestamptz not null default now()
);

alter table public.module_usage enable row level security;
revoke all on public.module_usage from anon, authenticated;

/**
 * Reserve up to p_amount units under p_limit for p_scope. p_seed is the count that
 * already exists; the counter never drops below it. Returns how many units were granted:
 * p_amount, fewer when the limit is reached, 0 when full. p_limit null = no limit.
 */
create or replace function public.reserve_module_quota(
  p_scope text, p_seed int, p_limit int, p_amount int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_used int;
  v_grant int;
begin
  if p_amount <= 0 then return 0; end if;
  insert into public.module_usage (scope_key, used)
  values (p_scope, greatest(coalesce(p_seed, 0), 0))
  on conflict (scope_key) do nothing;

  select used into v_used from public.module_usage where scope_key = p_scope for update;
  -- Never below what really exists (issues made in warn mode do not move the counter).
  v_used := greatest(v_used, coalesce(p_seed, 0));
  v_grant := case when p_limit is null then p_amount
                  else least(p_amount, greatest(p_limit - v_used, 0)) end;
  if v_grant > 0 then
    update public.module_usage
       set used = v_used + v_grant, updated_at = now()
     where scope_key = p_scope;
  end if;
  return v_grant;
end;
$$;

revoke all on function public.consume_ai_usage(uuid, uuid, text, date, int) from public, anon, authenticated;
revoke all on function public.reserve_module_quota(text, int, int, int) from public, anon, authenticated;
grant execute on function public.consume_ai_usage(uuid, uuid, text, date, int) to service_role;
grant execute on function public.reserve_module_quota(text, int, int, int) to service_role;

/** Give back reserved units that were not used (e.g. registrations skipped as already issued). */
create or replace function public.release_module_quota(p_scope text, p_amount int)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.module_usage
     set used = greatest(used - greatest(p_amount, 0), 0), updated_at = now()
   where scope_key = p_scope;
$$;

revoke all on function public.release_module_quota(text, int) from public, anon, authenticated;
grant execute on function public.release_module_quota(text, int) to service_role;
