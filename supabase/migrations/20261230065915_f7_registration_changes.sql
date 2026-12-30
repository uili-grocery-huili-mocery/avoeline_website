-- F7 (doc 30 §7): edit my details and pass on my ticket. Additive only.
-- Who changed what: every attendee edit and every transfer is recorded here.
-- The organizer's settings live in events.extra.selfService (no schema change).

create table if not exists public.registration_changes (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid references public.registrations(id) on delete set null,
  event_id uuid not null references public.events(id) on delete cascade,
  actor_user_id uuid references public.users(id) on delete set null,
  actor_kind text not null check (actor_kind in ('attendee', 'organizer')),
  kind text not null check (kind in ('edit', 'transfer')),
  changes jsonb not null default '{}'::jsonb,
  new_registration_id uuid references public.registrations(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists registration_changes_event_idx on public.registration_changes (event_id, created_at desc);
create index if not exists registration_changes_reg_idx on public.registration_changes (registration_id);
create index if not exists registration_changes_new_reg_idx on public.registration_changes (new_registration_id);
create index if not exists registration_changes_actor_idx on public.registration_changes (actor_user_id);

alter table public.registration_changes enable row level security;
revoke all on public.registration_changes from anon, authenticated;
grant all on public.registration_changes to service_role;

-- Pass on a ticket, atomically. The old registration is locked; checked-in, cancelled,
-- rejected-style or waitlisted tickets cannot move. A new registration (new id, new short
-- code, so a new QR) is made for the new person with the old one's ticket and payment, and
-- the old one is cancelled with reason "transferred" — its QR and short code stop working
-- at once (check-in refuses cancelled tickets). Personal answers are not copied, and access
-- codes never are. No payment moves through Avoeline.
create or replace function public.transfer_registration(
  p_registration_id uuid,
  p_new_name text,
  p_new_email text,
  p_new_short_code text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old public.registrations%rowtype;
  v_new uuid := gen_random_uuid();
  v_now timestamptz := now();
  v_stamp text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_extra jsonb;
begin
  select * into v_old from public.registrations where id = p_registration_id for update;
  if not found then
    raise exception 'transfer_registration: not found' using errcode = 'P0002';
  end if;
  if v_old.checked_in or v_old.status in ('cancelled', 'rejected', 'waitlisted', 'checked_in') then
    raise exception 'transfer_registration: not transferable' using errcode = 'P0001';
  end if;

  v_extra := (coalesce(v_old.extra, '{}'::jsonb)
                - 'hackathonAccessCode' - 'hackathon_access_code' - 'hackathonAccessCodeHash'
                - 'communications' - 'statusHistory')
             || jsonb_build_object(
                  'registrationId', v_new,
                  'shortCode', p_new_short_code,
                  'attendee', jsonb_build_object('name', p_new_name, 'email', lower(p_new_email), 'phone', ''),
                  'customResponses', '{}'::jsonb,
                  'checkIn', jsonb_build_object('checkedIn', false, 'checkInTime', null,
                                                'checkInMethod', null, 'checkedInBy', null, 'deviceId', null),
                  'certificate', jsonb_build_object('type', 'digital', 'issued', false, 'certificateId', null,
                                                    'issueDate', null, 'downloadUrl', null, 'sharedOnLinkedIn', false),
                  'transferredFrom', v_old.id);

  insert into public.registrations
  select (jsonb_populate_record(null::public.registrations, to_jsonb(v_old) || jsonb_build_object(
    'id', v_new,
    'user_id', null,
    'attendee_name', p_new_name,
    'attendee_email', lower(p_new_email),
    'attendee_phone', null,
    'custom_responses', '{}'::jsonb,
    'short_code', p_new_short_code,
    'qr_code_data', '',
    'qr_code_image_url', null,
    'hackathon_access_code_hash', null,
    'checked_in', false, 'check_in_time', null, 'check_in_method', null, 'checked_in_by', null,
    'certificate_issued', false, 'certificate_id', null,
    'feedback_submitted', false, 'rating', null, 'review_id', null,
    'communications', '[]'::jsonb,
    'status_history', jsonb_build_array(jsonb_build_object('status', v_old.status, 'timestamp', v_stamp,
                                                           'reason', 'transferred_in')),
    'claim_due_at', null,
    'extra', v_extra,
    'created_at', v_now,
    'updated_at', v_now))).*;

  update public.registrations
     set status = 'cancelled',
         cancelled_at = v_now,
         payment_due_at = null,
         claim_due_at = null,
         -- The proof now belongs to the new ticket (and must not look like a duplicate).
         payment_proof_path = null,
         transaction_ref = null,
         status_history = coalesce(status_history, '[]'::jsonb) || jsonb_build_array(
           jsonb_build_object('status', 'cancelled', 'timestamp', v_stamp, 'reason', 'transferred')),
         extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object('cancelReason', 'transferred', 'transferredTo', v_new),
         updated_at = v_now
   where id = v_old.id;

  return v_new;
end;
$$;

revoke all on function public.transfer_registration(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.transfer_registration(uuid, text, text, text) to service_role;
