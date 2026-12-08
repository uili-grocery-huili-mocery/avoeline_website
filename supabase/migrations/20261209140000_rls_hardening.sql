-- QA 2026-12-09 — database access audit (fresh-DB replay, RLS + grants + definer functions).
--
-- The app never talks to PostgREST from the browser: every table query runs on the server
-- with the service role (bypasses RLS); the session client is used for auth only. Anything
-- the anon / authenticated roles can reach through the public API with the anon key is
-- therefore exposure without a user, not a feature. This migration closes what the audit
-- found. Nothing here deletes data; it removes access paths the app does not use.
--
-- In production some of this may already be in place (e.g. RLS toggled in the dashboard);
-- every statement is idempotent.

-- 1. Tables with row level security OFF (readable/writable with the anon key under the
--    default Supabase grants): recruitment applicants (personal data), CTF flag submissions,
--    attendance, anomalies, phases, sandboxes, schedules, notification templates.
alter table if exists public.applicants enable row level security;
alter table if exists public.recruitment_forms enable row level security;
alter table if exists public.hackathon_flag_submissions enable row level security;
alter table if exists public.hackathon_attendance enable row level security;
alter table if exists public.hackathon_anomalies enable row level security;
alter table if exists public.hackathon_phases enable row level security;
alter table if exists public.hackathon_sandboxes enable row level security;
alter table if exists public.hackathon_schedules enable row level security;
alter table if exists public.notification_templates enable row level security;

-- 2. Direct inserts that bypass the server's rules.
--    registrations_insert_self (role public = anon too) let anyone create a registration
--    with any status / price / payment fields — the server must decide those (CLAUDE.md
--    rule 4). Registrations are created only by server actions (service role).
drop policy if exists registrations_insert_self on public.registrations;
--    Self-awarded badges.
drop policy if exists user_badges_insert_self on public.user_badges;
--    Any signed-in user could create meetups / announcements / notifications directly.
drop policy if exists badge_meetups_write on public.badge_meetups;
drop policy if exists org_announcements_write on public.org_announcements;
drop policy if exists notifications_insert_self on public.notifications;

-- 3. vendor_profiles was readable by anyone in full: commission_rate, total_revenue,
--    cancellation_rate, business_email, extra. Public vendor pages are rendered on the
--    server with the columns they need.
drop policy if exists vendor_profiles_read on public.vendor_profiles;

-- 4. SECURITY DEFINER functions from Phase D were executable by anon/authenticated via
--    /rpc (T7 closed this for older functions). Triggers still run them.
do $$
declare f text;
begin
  foreach f in array array[
    'public.sync_hackathon_team_members_for(uuid)',
    'public.trg_sync_hackathon_team_members()',
    'public.sync_event_staff_assignment_members_for(uuid)',
    'public.trg_sync_event_staff_assignment_members()',
    'public.trg_sync_registration_group_member()',
    'public.trg_sync_registration_group_lead()'
  ] loop
    if to_regprocedure(f) is not null then
      execute format('revoke all on function %s from public, anon, authenticated', f);
      execute format('grant execute on function %s to service_role', f);
    end if;
  end loop;
end $$;
