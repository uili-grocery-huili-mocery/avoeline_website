-- QA 2026-12-09 — client roles are read-only.
--
-- Every write in the app runs on the server with the service role; the cookie session
-- client is used only for supabase.auth.* (sign in/up/out, getUser). But any signed-in
-- user holds a JWT and could call the REST API directly. The audit found write policies
-- that turned that into privilege escalation and rule bypasses, among them:
--
--   users_self_update   user could set users.user_type = 'admin' (mapToUser treats 'admin'
--                       as platform admin — only 'platform_admin' was blocked) or
--                       account_status = 'active' while suspended
--   org_module_access   any club member could grant their club any module (plan bypass)
--   feature_overrides / custom_pricing_agreements  owner could DELETE an admin "deny"
--   events / bookings / budget_entries / org_requests / org_tenures / hackathon_config /
--   hackathon_tasks     direct writes skipping plan limits, publish checks, pricing,
--                       moderation and read-only lapses
--   hackathon_task_completions_own  condition compared a column with itself (always true):
--                       anyone on any team could read/write every team's completions
--
-- Fix at the root: anon and authenticated get no INSERT/UPDATE/DELETE on public tables
-- (now and for future tables), and every write-capable policy for those roles becomes a
-- read-only policy with the same condition. Reads are unchanged. No data is touched.

-- 1. Privileges
revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public from anon, authenticated;
revoke usage, update on all sequences in schema public from anon, authenticated;
alter default privileges in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;
alter default privileges in schema public
  revoke usage, update on sequences from anon, authenticated;

-- 2. Write-capable policies for client roles → read-only (same condition), or dropped
--    when the table already has a read policy for them.
do $$
declare
  p record;
  read_name text;
begin
  for p in
    select tablename, policyname, cmd, roles, qual
      from pg_policies
     where schemaname = 'public'
       and cmd in ('ALL', 'INSERT', 'UPDATE', 'DELETE')
       and roles && array['public', 'anon', 'authenticated']::name[]
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
    if p.cmd = 'ALL' and p.qual is not null then
      read_name := left(p.policyname, 55) || '_read';
      if not exists (
        select 1 from pg_policies
         where schemaname = 'public' and tablename = p.tablename and policyname = read_name
      ) then
        execute format(
          'create policy %I on public.%I for select to %s using (%s)',
          read_name,
          p.tablename,
          (select string_agg(quote_ident(r), ', ') from unnest(p.roles) r),
          p.qual
        );
      end if;
    end if;
  end loop;
end $$;

-- 3. hackathon_task_completions: the converted policy kept the always-true condition.
--    Replace it with the real one: a member of the completion's team (by user or by
--    registration), or a platform admin.
drop policy if exists hackathon_task_completions_own_read on public.hackathon_task_completions;
create policy hackathon_task_completions_member_read
  on public.hackathon_task_completions
  for select to authenticated
  using (
    public.is_platform_admin()
    or exists (
      select 1
        from public.hackathon_team_members m
        left join public.registrations r on r.id = m.registration_id
       where m.hackathon_team_id = hackathon_task_completions.hackathon_team_id
         and ((select auth.uid()) = m.user_id or (select auth.uid()) = r.user_id)
    )
  );
