-- F9 (doc 30 §7): fair waitlist. Additive only.
-- When a seat opens (cancel, reject, F2 timeout, bigger capacity) the next person in
-- line gets a claim deadline set by the organizer (events.extra ->> 'waitlistClaimHours',
-- default 24). Someone who owes money claims by sending a proof before payment_due_at
-- (the F2 timer). A free attendee claims by pressing "Keep my seat"; if claim_due_at
-- passes first, the cron job cancels with reason claim_timeout and moves to the next.

alter table public.registrations
  add column if not exists claim_due_at timestamptz;

comment on column public.registrations.claim_due_at is
  'F9: promoted from the waitlist; the seat is released if not kept before this time. Null = nothing to claim.';

create index if not exists registrations_claim_due_idx
  on public.registrations (claim_due_at)
  where claim_due_at is not null;

-- Promote the oldest waitlisted person of one event, atomically. FOR UPDATE SKIP LOCKED
-- means two promotions running at the same moment never pick the same person, so one
-- freed seat is never given twice. The status follows waitlistPromotion.logic.ts:
-- owes money -> awaiting payment; else approval on -> pending; else confirmed. (The app
-- stores both awaiting payment and pending as pending_approval; see data/statusMaps.ts.)
create or replace function public.promote_next_waitlisted(
  p_event_id uuid,
  p_claim_hours integer default 24
)
returns table (
  id uuid,
  attendee_name text,
  attendee_email text,
  owes boolean,
  approval boolean,
  payment_due_at timestamptz,
  claim_due_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.registrations%rowtype;
  v_approval boolean;
  v_owes boolean;
  v_hours integer := greatest(1, least(coalesce(p_claim_hours, 24), 168));
  v_due timestamptz := now() + make_interval(hours => v_hours);
  v_now timestamptz := now();
begin
  select coalesce(e.requires_approval, false)
         or coalesce((e.extra -> 'access' ->> 'requiresApproval')::boolean, false)
    into v_approval
    from public.events e
   where e.id = p_event_id;
  if not found then
    return;
  end if;

  select r.* into v_row
    from public.registrations r
   where r.event_id = p_event_id
     and r.status = 'waitlisted'
   order by r.created_at, r.id
   for update skip locked
   limit 1;
  if not found then
    return;
  end if;

  v_owes := coalesce(v_row.final_price, 0) > 0
            and coalesce(v_row.payment_status, 'pending') not in ('paid', 'free');

  update public.registrations r
     set status = case when v_owes or v_approval then 'pending_approval' else 'registered' end,
         waitlist_position = null,
         -- Owes money: the claim is the payment proof (F2 timer). Groups pay together,
         -- so they get no individual timer.
         payment_due_at = case when v_owes and r.group_id is null then v_due else null end,
         -- Free and admitted straight away: the person must press "Keep my seat".
         claim_due_at = case when not v_owes and not v_approval then v_due else null end,
         status_history = coalesce(r.status_history, '[]'::jsonb) || jsonb_build_array(
           jsonb_build_object(
             'status', case when v_owes then 'awaiting_payment'
                            when v_approval then 'pending'
                            else 'confirmed' end,
             'timestamp', to_char(v_now at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
             'reason', 'waitlist_promoted')),
         extra = coalesce(r.extra, '{}'::jsonb) || jsonb_build_object('waitlistPosition', 0),
         updated_at = v_now
   where r.id = v_row.id;

  return query
    select r.id, r.attendee_name, r.attendee_email, v_owes, v_approval, r.payment_due_at, r.claim_due_at
      from public.registrations r
     where r.id = v_row.id;
end;
$$;

revoke all on function public.promote_next_waitlisted(uuid, integer) from public, anon, authenticated;
grant execute on function public.promote_next_waitlisted(uuid, integer) to service_role;
