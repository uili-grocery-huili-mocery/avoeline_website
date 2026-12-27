-- Phase 1 (doc 30 §2, §10): the 11 public modules. Additive and update-only; no access
-- changes except the new Expenses key, which every organizer plan now includes.
-- (The app also keeps Expenses for anyone who has events_dashboard: FREE_LEVEL_FALLBACK.)

-- 1. Expenses free level.
insert into public.modules (key, name, description, audience, category, tagline, highlights,
                            sort_order, show_on_site, is_active, coming_soon)
values ('expenses_basic', 'Expenses', 'Income and costs for each event.', 'organizer',
        'Run the event', 'Track income and costs for each event.',
        array['Manual income and cost lines', 'Totals and export'],
        50, true, true, false)
on conflict (key) do nothing;

update public.subscription_plans
   set included_modules = array_append(coalesce(included_modules, '{}'), 'expenses_basic'),
       updated_at = now()
 where key in ('free', 'basic', 'pro', 'enterprise')
   and not ('expenses_basic' = any(coalesce(included_modules, '{}')));

-- 2. Public names and order of the 11 modules (owner can still rename in Admin → Modules).
update public.modules m
   set sort_order = v.sort, name = coalesce(v.name, m.name), updated_at = now()
  from (values
    ('registrations', 10, null),
    ('access_control', 20, null),
    ('teams_basic', 30, null),
    ('teams_advanced_roles', 35, null),
    ('sponsors_basic', 40, null),
    ('expenses_basic', 50, null),
    ('certificates', 60, null),
    ('hackathon_ops', 70, 'Hackathon & CTF'),
    ('vendor_store', 80, null),
    ('ai_planner', 90, null),
    ('ushers_ops', 100, 'Ushers'),
    ('ai_designer', 110, null)
  ) as v(key, sort, name)
 where m.key = v.key;

-- 3. Keys that are not public modules: the always-on Event Workspace and unsold rows.
--    Rows and keys stay (existing plans and data keep working); they leave public lists.
update public.modules
   set show_on_site = false,
       sort_order = 200 + sort_order % 100,
       updated_at = now()
 where key in ('events_dashboard', 'analytics_basic', 'sponsors_invoicing_templates',
               'website_builder', 'api_access')
   and show_on_site;
