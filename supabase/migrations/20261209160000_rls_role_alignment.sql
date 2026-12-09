-- QA 2026-12-09 — multi-role RLS test (temporary users for every role on a fresh replay).
--
-- 1. Anonymous reads failed outright. Policies for the `public` role (events,
--    event agenda/speakers, ticket tiers, registrations, users, reviews, organizations,
--    memberships) call public.is_platform_admin() / public.user_org_ids(), but anon lost
--    EXECUTE on them (20261012220000). Postgres evaluates every applicable policy, so the
--    whole query errored — even the "published public events" path. Both helpers only look
--    at auth.uid() and return false / nothing for anon, so anon may execute them.
grant execute on function public.is_platform_admin() to anon;
grant execute on function public.user_org_ids() to anon;

-- 2. A department administrator could not see its clubs' rows (events, org module access,
--    requests…) through org-scoped policies: user_org_ids() returned only direct
--    memberships. The tenant model is SaaS owner → departments → clubs, and the app
--    already treats a department admin as managing its clubs (managedOrgIds). Include the
--    clubs of every department the user administers.
create or replace function public.user_org_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select m.org_id
    from public.org_memberships m
   where m.user_id = (select auth.uid())
  union
  select c.id
    from public.org_memberships m
    join public.organizations c on c.parent_org_id = m.org_id
   where m.user_id = (select auth.uid())
     and m.role in ('department_admin', 'platform_admin');
$$;
revoke execute on function public.user_org_ids() from public;
grant execute on function public.user_org_ids() to anon, authenticated, service_role;
