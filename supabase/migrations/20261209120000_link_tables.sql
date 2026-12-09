-- Phase D (docs/architecture/modules.md §3): relations between modules live in link tables.
--
-- Additive only. Three relations move out of arrays / JSON into link tables owned by the
-- module that creates the relation:
--
--   hackathon team ↔ registration    hackathon_team_members        (hackathon)
--   staff assignment ↔ team member   event_staff_assignment_members (teams)
--   registration group ↔ registration registration_group_members   (registration_groups)
--
-- Every link table is backfilled and then kept in step by triggers on the tables the app
-- writes today (hackathon_teams.member_registration_ids / extra, event_staff_assignments
-- .member_ids, registrations.group_id + registration_groups.lead_registration_id). The app
-- reads the relations from the link tables. The old arrays / JSON keys are NOT dropped here;
-- that is a separate, separately approved migration once writers use the link tables.
--
-- Server-only (service role) like the rest: RLS on, no new policies.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Hackathon team members (table exists since the first schema; unused until now)
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.hackathon_team_members
  add column if not exists role text,
  add column if not exists track_id uuid references public.hackathon_tracks(id) on delete cascade,
  add column if not exists event_id uuid references public.events(id) on delete cascade;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'hackathon_team_members_role_check'
  ) then
    alter table public.hackathon_team_members
      add constraint hackathon_team_members_role_check
      check (role is null or role in ('team_lead', 'participant'));
  end if;
end $$;

-- One row per (team, registration): drop duplicates first (keep the oldest).
delete from public.hackathon_team_members a
using public.hackathon_team_members b
where a.registration_id is not null
  and a.hackathon_team_id = b.hackathon_team_id
  and a.registration_id = b.registration_id
  and a.ctid > b.ctid;

create unique index if not exists hackathon_team_members_team_registration_key
  on public.hackathon_team_members (hackathon_team_id, registration_id);
create index if not exists hackathon_team_members_registration_idx
  on public.hackathon_team_members (registration_id) where registration_id is not null;
create index if not exists hackathon_team_members_event_idx
  on public.hackathon_team_members (event_id);

-- Roster rule = mapToTeam() in src/features/hackathon/hackathon.service.ts:
--   extra.memberRegistrationIds (when an array) → else member_registration_ids → and when
--   that is empty, the registrationIds in extra.members. Owner = extra.members[].isOwner,
--   else the first id.
create or replace function public.sync_hackathon_team_members_for(p_team_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  t record;
  members jsonb;
  ids text[];
begin
  select id, track_id, event_id, member_registration_ids, extra
    into t
    from hackathon_teams
   where id = p_team_id;
  if not found then
    return;
  end if;

  members := case when jsonb_typeof(t.extra -> 'members') = 'array' then t.extra -> 'members' else '[]'::jsonb end;

  if jsonb_typeof(t.extra -> 'memberRegistrationIds') = 'array' then
    select coalesce(array_agg(v order by o), '{}') into ids
      from jsonb_array_elements_text(t.extra -> 'memberRegistrationIds') with ordinality as x(v, o);
  else
    ids := coalesce(t.member_registration_ids, '{}');
  end if;

  if cardinality(ids) = 0 then
    select coalesce(array_agg(m ->> 'registrationId' order by o), '{}') into ids
      from jsonb_array_elements(members) with ordinality as x(m, o)
     where coalesce(m ->> 'registrationId', '') <> '';
  end if;

  -- Only real registrations (the FK would reject anything else).
  with roster as (
    select r.id as registration_id, min(x.o) as pos
      from unnest(ids) with ordinality as x(v, o)
      join registrations r
        on x.v ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       and r.id = x.v::uuid
     group by r.id
  ),
  info as (
    select ro.registration_id,
           ro.pos,
           (select m from jsonb_array_elements(members) m
             where m ->> 'registrationId' = ro.registration_id::text limit 1) as m
      from roster ro
  ),
  has_owner as (
    select bool_or(coalesce((m ->> 'isOwner')::boolean, false)) as any_owner from info
  )
  insert into hackathon_team_members
    (hackathon_team_id, registration_id, track_id, event_id, name, email, skills, is_owner, role, status)
  select p_team_id,
         i.registration_id,
         t.track_id,
         t.event_id,
         nullif(i.m ->> 'name', ''),
         nullif(i.m ->> 'email', ''),
         coalesce(
           (select array_agg(s) from jsonb_array_elements_text(
              case when jsonb_typeof(i.m -> 'skills') = 'array' then i.m -> 'skills' else '[]'::jsonb end) s),
           '{}'),
         case when h.any_owner then coalesce((i.m ->> 'isOwner')::boolean, false) else i.pos = 1 end,
         case when (case when h.any_owner then coalesce((i.m ->> 'isOwner')::boolean, false) else i.pos = 1 end)
              then 'team_lead' else 'participant' end,
         'active'
    from info i cross join has_owner h
  on conflict (hackathon_team_id, registration_id) do update
     set track_id = excluded.track_id,
         event_id = excluded.event_id,
         name = coalesce(excluded.name, hackathon_team_members.name),
         email = coalesce(excluded.email, hackathon_team_members.email),
         skills = excluded.skills,
         is_owner = excluded.is_owner,
         role = excluded.role,
         status = 'active';

  -- Registration-based rows no longer on the roster leave the team.
  delete from hackathon_team_members m
   where m.hackathon_team_id = p_team_id
     and m.registration_id is not null
     and not exists (
       select 1 from unnest(ids) v
        where v ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          and v::uuid = m.registration_id
     );
end;
$$;

create or replace function public.trg_sync_hackathon_team_members()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.sync_hackathon_team_members_for(new.id);
  return new;
end;
$$;

drop trigger if exists hackathon_teams_sync_members on public.hackathon_teams;
create trigger hackathon_teams_sync_members
  after insert or update of member_registration_ids, extra, track_id, event_id
  on public.hackathon_teams
  for each row execute function public.trg_sync_hackathon_team_members();

-- Backfill every existing team.
do $$
declare r record;
begin
  for r in select id from public.hackathon_teams loop
    perform public.sync_hackathon_team_members_for(r.id);
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Staff assignment members (no rows for an assignment = the whole team)
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.event_staff_assignment_members (
  assignment_id uuid not null references public.event_staff_assignments(id) on delete cascade,
  team_member_id uuid not null references public.team_members(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (assignment_id, team_member_id)
);

create index if not exists event_staff_assignment_members_event_idx
  on public.event_staff_assignment_members (event_id);
create index if not exists event_staff_assignment_members_member_idx
  on public.event_staff_assignment_members (team_member_id);

alter table public.event_staff_assignment_members enable row level security;

create or replace function public.sync_event_staff_assignment_members_for(p_assignment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a record;
begin
  select id, event_id, team_id, member_ids into a
    from event_staff_assignments where id = p_assignment_id;
  if not found then
    return;
  end if;

  insert into event_staff_assignment_members (assignment_id, team_member_id, event_id, team_id)
  select a.id, tm.id, a.event_id, a.team_id
    from unnest(coalesce(a.member_ids, '{}')) as v(member_id)
    join team_members tm on tm.id = v.member_id
  on conflict (assignment_id, team_member_id) do nothing;

  delete from event_staff_assignment_members m
   where m.assignment_id = a.id
     and not (m.team_member_id = any (coalesce(a.member_ids, '{}')));
end;
$$;

create or replace function public.trg_sync_event_staff_assignment_members()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.sync_event_staff_assignment_members_for(new.id);
  return new;
end;
$$;

drop trigger if exists event_staff_assignments_sync_members on public.event_staff_assignments;
create trigger event_staff_assignments_sync_members
  after insert or update of member_ids, event_id, team_id
  on public.event_staff_assignments
  for each row execute function public.trg_sync_event_staff_assignment_members();

do $$
declare r record;
begin
  for r in select id from public.event_staff_assignments loop
    perform public.sync_event_staff_assignment_members_for(r.id);
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Registration group members (role: lead = registration_groups.lead_registration_id)
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.registration_group_members (
  registration_id uuid primary key references public.registrations(id) on delete cascade,
  group_id uuid not null references public.registration_groups(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  role text not null default 'member' check (role in ('lead', 'member')),
  created_at timestamptz not null default now()
);

create index if not exists registration_group_members_group_idx
  on public.registration_group_members (group_id);
create index if not exists registration_group_members_event_idx
  on public.registration_group_members (event_id);

alter table public.registration_group_members enable row level security;

create or replace function public.trg_sync_registration_group_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.group_id is null then
    delete from registration_group_members where registration_id = new.id;
  else
    insert into registration_group_members (registration_id, group_id, event_id, role)
    select new.id, g.id, g.event_id,
           case when g.lead_registration_id = new.id then 'lead' else 'member' end
      from registration_groups g
     where g.id = new.group_id
    on conflict (registration_id) do update
       set group_id = excluded.group_id,
           event_id = excluded.event_id,
           role = excluded.role;
  end if;
  return new;
end;
$$;

drop trigger if exists registrations_sync_group_member on public.registrations;
create trigger registrations_sync_group_member
  after insert or update of group_id
  on public.registrations
  for each row execute function public.trg_sync_registration_group_member();

create or replace function public.trg_sync_registration_group_lead()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update registration_group_members
     set role = case when registration_id = new.lead_registration_id then 'lead' else 'member' end
   where group_id = new.id;
  -- The lead may not carry group_id yet (lead registration is created first).
  if new.lead_registration_id is not null then
    insert into registration_group_members (registration_id, group_id, event_id, role)
    values (new.lead_registration_id, new.id, new.event_id, 'lead')
    on conflict (registration_id) do update
       set group_id = excluded.group_id, event_id = excluded.event_id, role = 'lead';
  end if;
  return new;
end;
$$;

drop trigger if exists registration_groups_sync_lead on public.registration_groups;
create trigger registration_groups_sync_lead
  after insert or update of lead_registration_id
  on public.registration_groups
  for each row execute function public.trg_sync_registration_group_lead();

-- Backfill: members by group_id, then leads.
insert into public.registration_group_members (registration_id, group_id, event_id, role)
select r.id, g.id, g.event_id,
       case when g.lead_registration_id = r.id then 'lead' else 'member' end
  from public.registrations r
  join public.registration_groups g on g.id = r.group_id
on conflict (registration_id) do nothing;

insert into public.registration_group_members (registration_id, group_id, event_id, role)
select g.lead_registration_id, g.id, g.event_id, 'lead'
  from public.registration_groups g
  join public.registrations r on r.id = g.lead_registration_id
on conflict (registration_id) do update set role = 'lead';
