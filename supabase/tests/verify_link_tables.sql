-- Phase D verification — READ ONLY (selects only). Run in the Supabase SQL editor after
-- applying 20261209120000_link_tables.sql. Every row in the result is a mismatch between a
-- link table and the field it mirrors; an empty result for a check means it is consistent.
-- Paste the output back so D2 (registration model reads roles from the link tables) can
-- be switched on with known data.

-- 1. Summary counts
select 'hackathon_team_members (registration rows)' as what, count(*) as n
  from public.hackathon_team_members where registration_id is not null
union all
select 'hackathon teams with a non-empty roster', count(*)
  from public.hackathon_teams where cardinality(coalesce(member_registration_ids, '{}')) > 0
union all
select 'event_staff_assignment_members', count(*) from public.event_staff_assignment_members
union all
select 'registration_group_members', count(*) from public.registration_group_members
union all
select 'registrations with group_id', count(*) from public.registrations where group_id is not null;

-- 2. Team roster array vs link table (ids in the array but not linked, and the reverse).
--    Expected (not a bug): teams whose extra.memberRegistrationIds differs from the column —
--    the app (mapToTeam) and the link table both follow extra.memberRegistrationIds there.
select 'array-not-linked' as issue, t.id as team_id, v as registration_id
  from public.hackathon_teams t, unnest(coalesce(t.member_registration_ids, '{}')) v
 where v ~* '^[0-9a-f-]{36}$'
   and exists (select 1 from public.registrations r where r.id = v::uuid)
   and not exists (
     select 1 from public.hackathon_team_members m
      where m.hackathon_team_id = t.id and m.registration_id = v::uuid)
union all
select 'linked-not-in-array', m.hackathon_team_id, m.registration_id::text
  from public.hackathon_team_members m
  join public.hackathon_teams t on t.id = m.hackathon_team_id
 where m.registration_id is not null
   and cardinality(coalesce(t.member_registration_ids, '{}')) > 0
   and not (m.registration_id::text = any (t.member_registration_ids))
limit 200;

-- 3. registrations.extra.hackathonTeamId / hackathonRole vs link table
--    (D2 will read the role from the link table; differences here are what would change)
select r.id as registration_id,
       r.extra ->> 'hackathonTeamId' as extra_team,
       r.extra ->> 'hackathonRole' as extra_role,
       string_agg(m.hackathon_team_id::text || ':' || coalesce(m.role, '?'), ', ') as linked
  from public.registrations r
  left join public.hackathon_team_members m on m.registration_id = r.id
 where coalesce(r.extra ->> 'hackathonTeamId', '') <> ''
    or m.registration_id is not null
 group by r.id, r.extra
having not bool_or(m.hackathon_team_id::text = r.extra ->> 'hackathonTeamId')
    or bool_or(m.registration_id is null)
    or not bool_or(coalesce(m.role, '') = coalesce(r.extra ->> 'hackathonRole', m.role, ''))
    or count(m.hackathon_team_id) > 1
limit 200;

-- 4. Staff assignment array vs link table
select a.id as assignment_id, a.member_ids,
       array_agg(l.team_member_id) filter (where l.team_member_id is not null) as linked
  from public.event_staff_assignments a
  left join public.event_staff_assignment_members l on l.assignment_id = a.id
 group by a.id, a.member_ids
having coalesce(array_length(a.member_ids, 1), 0)
       <> count(l.team_member_id)
limit 200;

-- 5. registrations.group_id / extra.groupRole vs link table
select r.id as registration_id, r.group_id, r.extra ->> 'groupRole' as extra_role,
       gm.group_id as linked_group, gm.role as linked_role
  from public.registrations r
  full join public.registration_group_members gm on gm.registration_id = r.id
 where (r.group_id is not null or gm.registration_id is not null)
   and (r.group_id is distinct from gm.group_id
        or coalesce(r.extra ->> 'groupRole', gm.role) is distinct from gm.role)
limit 200;
