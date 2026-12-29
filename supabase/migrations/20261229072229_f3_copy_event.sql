-- F3 (doc 30 §7): copy the whole event. Additive only (one new function).
-- One database function, so a failure leaves nothing half made: the whole copy is one
-- transaction. The organizer ticks what to bring along and picks a new start date;
-- every copied date moves by the same number of days.
--
-- Parts (p_parts): tickets, promos, form, agenda, speakers, sponsors, competitions,
-- staff, budget. The event row and its module settings are always copied.
--
-- Never copied: registrations, payments, payment proofs, issued certificates, promo use
-- counts, access codes, judge invites, flag solve records or scores, sponsor portal
-- invites and sponsor payments received. Files are shared by reference (images and
-- documents keep the same storage path); deleting an event does not delete its files,
-- so the copy keeps working if the original is deleted.

create or replace function public.copy_event(
  p_source_id uuid,
  p_actor_id uuid,
  p_title text,
  p_day_shift integer,
  p_parts text[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_src public.events%rowtype;
  v_new uuid := gen_random_uuid();
  v_shift interval := make_interval(days => coalesce(p_day_shift, 0));
  v_now timestamptz := now();
  v_has text[] := coalesce(p_parts, '{}');
  r record;
  v_id uuid;
begin
  select * into v_src from public.events where id = p_source_id;
  if not found then
    raise exception 'copy_event: source event % not found', p_source_id;
  end if;

  -- Old id -> new id for rows that other copied rows point at.
  create temp table if not exists _copy_map (kind text, old_id uuid, new_id uuid) on commit drop;
  -- truncate, not delete: pg_safeupdate refuses a DELETE without WHERE on API calls.
  truncate _copy_map;

  -- ── The event itself ────────────────────────────────────────────────────
  insert into public.events
  select (jsonb_populate_record(
            null::public.events,
            to_jsonb(v_src) || jsonb_build_object(
              'id', v_new,
              'title', left(coalesce(nullif(trim(p_title), ''), 'Copy of ' || v_src.title), 300),
              'status', 'draft',
              'slug', null,                 -- a fresh readable URL (events_assign_slug)
              'access_code', null,          -- access codes are never copied
              'access_code_hash', null,
              'access_code_enc', null,
              'published_at', null,
              'archived_at', null,
              'deleted_at', null,
              'registrations_count', 0,
              'check_ins_count', 0,
              'start_date', v_src.start_date + v_shift,
              'end_date', v_src.end_date + v_shift,
              'registration_open_date', v_src.registration_open_date + v_shift,
              'registration_close_date', v_src.registration_close_date + v_shift,
              'created_at', v_now,
              'updated_at', v_now
            )
          )).*;

  -- Module switches always come along (what copyEventModules did before).
  insert into public.event_modules (event_id, module_key, enabled, settings, updated_by, updated_at)
  select v_new, m.module_key, m.enabled, m.settings, p_actor_id, v_now
    from public.event_modules m
   where m.event_id = p_source_id
  on conflict do nothing;

  -- ── Competitions and tasks (first: other parts point at tracks) ─────────
  if 'competitions' = any(v_has) then
    for r in select * from public.hackathon_tracks where event_id = p_source_id loop
      v_id := gen_random_uuid();
      insert into _copy_map values ('track', r.id, v_id);
      insert into public.hackathon_tracks
      select (jsonb_populate_record(null::public.hackathon_tracks, to_jsonb(r) || jsonb_build_object(
        'id', v_id, 'event_id', v_new, 'status', 'open', 'current_round', 1,
        'ended_at', null, 'is_test', false,
        'submission_deadline_at', r.submission_deadline_at + v_shift,
        'roster_locks_at', r.roster_locks_at + v_shift,
        'discount_expires_at', r.discount_expires_at + v_shift,
        'opens_at', r.opens_at + v_shift,
        'closes_at', r.closes_at + v_shift,
        'registration_closes_at', r.registration_closes_at + v_shift,
        'created_at', v_now, 'updated_at', v_now))).*;
    end loop;

    insert into public.hackathon_phases
    select (jsonb_populate_record(null::public.hackathon_phases, to_jsonb(p) || jsonb_build_object(
      'id', gen_random_uuid(), 'event_id', v_new,
      'track_id', (select new_id from _copy_map where kind = 'track' and old_id = p.track_id),
      'starts_at', p.starts_at + v_shift, 'ends_at', p.ends_at + v_shift,
      'opens_at', p.opens_at + v_shift, 'closes_at', p.closes_at + v_shift))).*
      from public.hackathon_phases p
     where p.event_id = p_source_id;

    -- Challenge definitions only; solve records and scores stay with the original.
    insert into public.hackathon_ctf_challenges
    select (jsonb_populate_record(null::public.hackathon_ctf_challenges, to_jsonb(c) || jsonb_build_object(
      'id', gen_random_uuid(), 'event_id', v_new,
      'track_id', (select new_id from _copy_map where kind = 'track' and old_id = c.track_id),
      'created_at', v_now))).*
      from public.hackathon_ctf_challenges c
     where c.event_id = p_source_id;

    insert into public.hackathon_config
    select (jsonb_populate_record(null::public.hackathon_config, to_jsonb(c) || jsonb_build_object(
      'id', gen_random_uuid(), 'event_id', v_new,
      'track_id', (select new_id from _copy_map where kind = 'track' and old_id = c.track_id)))).*
      from public.hackathon_config c
     where c.event_id = p_source_id;

    insert into public.hackathon_settings
    select (jsonb_populate_record(null::public.hackathon_settings, to_jsonb(s) || jsonb_build_object(
      'event_id', v_new, 'updated_at', v_now))).*
      from public.hackathon_settings s
     where s.event_id = p_source_id
    on conflict do nothing;

    insert into public.hackathon_schedules
    select (jsonb_populate_record(null::public.hackathon_schedules, to_jsonb(s) || jsonb_build_object(
      'id', gen_random_uuid(), 'event_id', v_new,
      'schedule_date', s.schedule_date + v_shift))).*
      from public.hackathon_schedules s
     where s.event_id = p_source_id;
  end if;

  -- ── Tickets and tiers ───────────────────────────────────────────────────
  if 'tickets' = any(v_has) then
    insert into public.ticket_tiers
    select (jsonb_populate_record(null::public.ticket_tiers, to_jsonb(t) || jsonb_build_object(
      'id', gen_random_uuid(), 'event_id', v_new, 'seats_sold', 0,
      'available_until', t.available_until + v_shift,
      'available_from', t.available_from + v_shift,
      'created_at', v_now))).*
      from public.ticket_tiers t
     where t.event_id = p_source_id;

    insert into public.event_access_tiers
    select (jsonb_populate_record(null::public.event_access_tiers, to_jsonb(a) || jsonb_build_object(
      'id', gen_random_uuid(), 'event_id', v_new))).*
      from public.event_access_tiers a
     where a.event_id = p_source_id;
  end if;

  -- ── Promo codes (use counts start again at 0) ───────────────────────────
  if 'promos' = any(v_has) then
    insert into public.promo_codes
    select (jsonb_populate_record(null::public.promo_codes, to_jsonb(c) || jsonb_build_object(
      'id', gen_random_uuid(), 'event_id', v_new, 'usage_count', 0,
      'expires_at', c.expires_at + v_shift,
      'track_id', (select new_id from _copy_map where kind = 'track' and old_id = c.track_id)))).*
      from public.promo_codes c
     where c.event_id = p_source_id
       -- A competition-only code is copied only with its competition.
       and (c.track_id is null or exists (select 1 from _copy_map where kind = 'track' and old_id = c.track_id));
  end if;

  -- ── Form questions ──────────────────────────────────────────────────────
  if 'form' = any(v_has) then
    -- The copied event may already have system fields; keep the source's set instead.
    delete from public.event_form_fields where event_id = v_new;
    insert into public.event_form_fields
    select (jsonb_populate_record(null::public.event_form_fields, to_jsonb(f) || jsonb_build_object(
      'id', gen_random_uuid(), 'event_id', v_new, 'created_at', v_now, 'updated_at', v_now))).*
      from public.event_form_fields f
     where f.event_id = p_source_id
       and f.archived_at is null;
  end if;

  -- ── Speakers ────────────────────────────────────────────────────────────
  if 'speakers' = any(v_has) then
    insert into public.event_speakers
    select (jsonb_populate_record(null::public.event_speakers, to_jsonb(s) || jsonb_build_object(
      'id', gen_random_uuid(), 'event_id', v_new, 'created_at', v_now))).*
      from public.event_speakers s
     where s.event_id = p_source_id;
  end if;

  -- ── Agenda ──────────────────────────────────────────────────────────────
  if 'agenda' = any(v_has) then
    insert into public.event_agenda_items
    select (jsonb_populate_record(null::public.event_agenda_items, to_jsonb(a) || jsonb_build_object(
      'id', gen_random_uuid(), 'event_id', v_new,
      'linked_child_event_id', null,
      'track_id', (select new_id from _copy_map where kind = 'track' and old_id = a.track_id),
      'start_time', a.start_time + v_shift, 'end_time', a.end_time + v_shift,
      'session_date', a.session_date + v_shift))).*
      from public.event_agenda_items a
     where a.event_id = p_source_id;
  end if;

  -- ── Sponsors (no portal invites, no payments received) ──────────────────
  if 'sponsors' = any(v_has) then
    insert into public.event_sponsors_partners
    select (jsonb_populate_record(null::public.event_sponsors_partners, to_jsonb(s) || jsonb_build_object(
      'id', gen_random_uuid(), 'event_id', v_new,
      'track_id', (select new_id from _copy_map where kind = 'track' and old_id = s.track_id),
      'user_id', null, 'invited_email', null, 'invite_token', null,
      'invited_at', null, 'accepted_at', null,
      'payment_status', 'pending', 'amount_received', 0, 'received_on', null,
      'created_at', v_now, 'updated_at', v_now))).*
      from public.event_sponsors_partners s
     where s.event_id = p_source_id;
  end if;

  -- ── Staff teams ─────────────────────────────────────────────────────────
  if 'staff' = any(v_has) then
    for r in select * from public.event_staff_assignments where event_id = p_source_id loop
      v_id := gen_random_uuid();
      insert into public.event_staff_assignments (id, event_id, team_id, member_ids, lead_member_id)
      values (v_id, v_new, r.team_id, r.member_ids, r.lead_member_id);
      insert into public.event_staff_assignment_members (assignment_id, team_member_id, event_id, team_id, created_at)
      select v_id, m.team_member_id, v_new, m.team_id, v_now
        from public.event_staff_assignment_members m
       where m.assignment_id = r.id
      on conflict do nothing;
    end loop;
  end if;

  -- ── Budget lines (manual lines only, as planned, no receipts) ───────────
  if 'budget' = any(v_has) then
    insert into public.event_expenses
    select (jsonb_populate_record(null::public.event_expenses, to_jsonb(x) || jsonb_build_object(
      'id', gen_random_uuid(), 'event_id', v_new, 'status', 'planned',
      'paid_on', null, 'receipt_path', null, 'booking_id', null,
      'created_by', p_actor_id, 'created_at', v_now, 'updated_at', v_now))).*
      from public.event_expenses x
     where x.event_id = p_source_id
       and x.booking_id is null;
  end if;

  return v_new;
end;
$$;

revoke all on function public.copy_event(uuid, uuid, text, integer, text[]) from public, anon, authenticated;
grant execute on function public.copy_event(uuid, uuid, text, integer, text[]) to service_role;
