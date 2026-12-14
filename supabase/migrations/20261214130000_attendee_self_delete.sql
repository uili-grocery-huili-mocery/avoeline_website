-- 2026-12-14 — Attendee self-deletion that keeps organizers' records.
--
-- Owner decision: when an attendee deletes their account (mobile app, store
-- requirement), the events they attended must keep their records. admin_purge_user
-- deletes registrations, certificates, payments and hackathon rows of the user, so this
-- function first detaches those rows from the account (user_id / payer_id → null; the
-- attendee name and email stay on the registration, as the organizer's data), then runs
-- the normal purge for everything that is the user's own (profile, reviews,
-- notifications, support tickets, staff memberships).
--
-- One transaction: either everything happens or nothing does. Server-only (service
-- role); the API calls it, then deletes the auth user.

create or replace function public.attendee_self_delete(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if target is null then
    raise exception 'target required';
  end if;

  update registrations set user_id = null, updated_at = now() where user_id = target;
  update certificates set user_id = null where user_id = target;
  update payments set payer_id = null where payer_id = target;
  update hackathon_team_members set user_id = null where user_id = target;
  update hackathon_attendance set user_id = null where user_id = target;
  update hackathon_flag_submissions set user_id = null where user_id = target;

  perform public.admin_purge_user(target);
end;
$$;

revoke all on function public.attendee_self_delete(uuid) from public, anon, authenticated;
grant execute on function public.attendee_self_delete(uuid) to service_role;
