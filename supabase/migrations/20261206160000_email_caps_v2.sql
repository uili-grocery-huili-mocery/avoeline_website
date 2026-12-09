-- P8 · Organizer email caps aligned with the plan draft (plans/2026-12-06-…md §11.1).
-- Data-only, additive (no schema change). Edit later in /admin/plans.
--
--   plan        monthly   daily   max per send
--   free           300     100        100
--   basic        3,000     500        500
--   pro         15,000   1,500      2,000
--   enterprise  50,000   1,500      5,000
--
-- Daily caps stay at or below Google's own limits (Gmail ~400/day, Workspace ~1,500/day);
-- the outbox spreads a large send over several days within them. A higher max per send
-- lets one compose cover a whole event (e.g. 1,000+ attendees) instead of several sends.

insert into public.plan_email_limits (plan_key, daily_cap, monthly_cap, max_per_send)
select v.plan_key, v.daily_cap, v.monthly_cap, v.max_per_send
from (values
  ('free',       100,  300,    100),
  ('basic',      500,  3000,   500),
  ('pro',        1500, 15000,  2000),
  ('enterprise', 1500, 50000,  5000)
) as v(plan_key, daily_cap, monthly_cap, max_per_send)
where exists (select 1 from public.subscription_plans p where p.key = v.plan_key)
on conflict (plan_key) do update
  set daily_cap = excluded.daily_cap,
      monthly_cap = excluded.monthly_cap,
      max_per_send = excluded.max_per_send;

-- Keep the admin form's columns in sync.
update public.subscription_plans sp
set email_daily_cap = pel.daily_cap,
    email_monthly_cap = pel.monthly_cap
from public.plan_email_limits pel
where pel.plan_key = sp.key
  and sp.key in ('free', 'basic', 'pro', 'enterprise');
