/**
 * Phase D migration test (20261209120000_link_tables.sql) on PGlite — real Postgres in
 * WASM, no Docker needed. Builds a minimal copy of the tables the migration touches,
 * seeds pre-migration data, applies the migration twice (idempotency) and checks the
 * backfill and every trigger path.
 *
 *   npm i --no-save @electric-sql/pglite@0.2
 *   node supabase/tests/link_tables.pglite.mjs supabase/migrations/20261209120000_link_tables.sql
 */
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const migration = fs.readFileSync(process.argv[2], "utf8");
const db = new PGlite();
const q = async (sql, params) => (await db.query(sql, params)).rows;
let failures = 0;
const check = (label, cond, extra = "") => {
  console.info(`${cond ? "ok  " : "FAIL"} ${label}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
};

await db.exec(`
create table public.users (id uuid primary key default gen_random_uuid());
create table public.events (id uuid primary key default gen_random_uuid());
create table public.hackathon_tracks (id uuid primary key default gen_random_uuid(), event_id uuid references public.events(id));
create table public.registrations (id uuid primary key default gen_random_uuid(), event_id uuid references public.events(id), extra jsonb default '{}'::jsonb);
create table public.hackathon_teams (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references public.hackathon_tracks(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  extra jsonb default '{}'::jsonb,
  member_registration_ids text[] default '{}'
);
create table public.hackathon_team_members (
  id uuid primary key default gen_random_uuid(),
  hackathon_team_id uuid not null references public.hackathon_teams(id) on delete cascade,
  registration_id uuid references public.registrations(id),
  user_id uuid references public.users(id),
  name text, email text, is_owner boolean default false, skills text[] default '{}',
  status text default 'active' check (status in ('active','left')),
  joined_at timestamptz default now()
);
alter table public.hackathon_team_members enable row level security;
create table public.teams (id uuid primary key default gen_random_uuid());
create table public.team_members (id uuid primary key default gen_random_uuid(), team_id uuid references public.teams(id));
create table public.event_staff_assignments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  member_ids uuid[] not null default '{}',
  unique (event_id, team_id)
);
create table public.registration_groups (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  group_name text not null,
  lead_registration_id uuid references public.registrations(id) on delete set null
);
alter table public.registrations add column group_id uuid references public.registration_groups(id) on delete set null;
`);

// ── seed (pre-migration state) ──
const [ev] = await q(`insert into events default values returning id`);
const [tr] = await q(`insert into hackathon_tracks (event_id) values ($1) returning id`, [ev.id]);
const regs = [];
for (let i = 0; i < 6; i++)
  regs.push(
    (await q(`insert into registrations (event_id) values ($1) returning id`, [ev.id]))[0].id,
  );
// team A: array roster, extra.members marks reg1 owner
const [teamA] = await q(
  `insert into hackathon_teams (track_id, event_id, name, member_registration_ids, extra) values ($1,$2,'A',$3,$4) returning id`,
  [
    tr.id,
    ev.id,
    [regs[0], regs[1]],
    {
      members: [
        { registrationId: regs[1], name: "Bee", isOwner: true, skills: ["go"] },
        { registrationId: regs[0], name: "Ay" },
      ],
    },
  ],
);
// team B: roster only in extra.members (array empty), plus a deleted/unknown id
const [teamB] = await q(
  `insert into hackathon_teams (track_id, event_id, name, extra) values ($1,$2,'B',$3) returning id`,
  [
    tr.id,
    ev.id,
    {
      members: [
        { registrationId: regs[2] },
        { registrationId: "00000000-0000-0000-0000-000000000000" },
        { registrationId: "not-a-uuid" },
      ],
    },
  ],
);
// team C: extra.memberRegistrationIds wins over the column
const [teamC] = await q(
  `insert into hackathon_teams (track_id, event_id, name, member_registration_ids, extra) values ($1,$2,'C',$3,$4) returning id`,
  [tr.id, ev.id, [regs[5]], { memberRegistrationIds: [regs[3]] }],
);
// duplicate legacy rows in the existing table
await q(
  `insert into hackathon_team_members (hackathon_team_id, registration_id) values ($1,$2),($1,$2)`,
  [teamA.id, regs[0]],
);

const [staffTeam] = await q(`insert into teams default values returning id`);
const tm = [];
for (let i = 0; i < 3; i++)
  tm.push(
    (await q(`insert into team_members (team_id) values ($1) returning id`, [staffTeam.id]))[0].id,
  );
const [asg] = await q(
  `insert into event_staff_assignments (event_id, team_id, member_ids) values ($1,$2,$3) returning id`,
  [ev.id, staffTeam.id, [tm[0], tm[1]]],
);

const [grp] = await q(
  `insert into registration_groups (event_id, group_name, lead_registration_id) values ($1,'G',$2) returning id`,
  [ev.id, regs[3]],
);
await q(`update registrations set group_id = $1 where id = any($2)`, [grp.id, [regs[3], regs[4]]]);

// ── migration ──
await db.exec(migration);
console.info("migration applied");
// …twice (idempotent)
await db.exec(migration);
console.info("migration re-applied (idempotent)");

const members = async (team) =>
  (
    await q(
      `select registration_id, role, is_owner, name from hackathon_team_members where hackathon_team_id = $1 order by role desc, registration_id`,
      [team],
    )
  ).map(
    (r) => `${r.registration_id === null ? "null" : regs.indexOf(r.registration_id)}:${r.role}`,
  );

check(
  "team A backfilled from array; owner from extra.members",
  JSON.stringify((await members(teamA.id)).sort()) ===
    JSON.stringify(["0:participant", "1:team_lead"].sort()),
  JSON.stringify(await members(teamA.id)),
);
check(
  "duplicates removed",
  (
    await q(
      `select count(*)::int n from hackathon_team_members where hackathon_team_id=$1 and registration_id=$2`,
      [teamA.id, regs[0]],
    )
  )[0].n === 1,
);
check(
  "team B from extra.members; bad ids skipped; first is lead",
  JSON.stringify(await members(teamB.id)) === JSON.stringify(["2:team_lead"]),
  JSON.stringify(await members(teamB.id)),
);
check(
  "team C: extra.memberRegistrationIds wins",
  JSON.stringify(await members(teamC.id)) === JSON.stringify(["3:team_lead"]),
  JSON.stringify(await members(teamC.id)),
);
check(
  "skills/name copied",
  (
    await q(`select skills, name from hackathon_team_members where registration_id=$1`, [regs[1]])
  )[0].name === "Bee",
);

// trigger: roster change
await q(
  `update hackathon_teams set member_registration_ids = $1, extra = '{}'::jsonb where id = $2`,
  [[regs[0], regs[5]], teamA.id],
);
check(
  "trigger: member removed + added, first becomes lead",
  JSON.stringify((await members(teamA.id)).sort()) ===
    JSON.stringify(["0:team_lead", "5:participant"].sort()),
  JSON.stringify(await members(teamA.id)),
);
await q(`update hackathon_teams set member_registration_ids = '{}' where id = $1`, [teamA.id]);
check("trigger: empty roster clears registration rows", (await members(teamA.id)).length === 0);
// new team insert
const [teamD] = await q(
  `insert into hackathon_teams (track_id, event_id, name, member_registration_ids) values ($1,$2,'D',$3) returning id`,
  [tr.id, ev.id, [regs[4]]],
);
check(
  "trigger: insert creates link rows with track/event",
  (
    await q(
      `select count(*)::int n from hackathon_team_members where hackathon_team_id=$1 and track_id=$2 and event_id=$3`,
      [teamD.id, tr.id, ev.id],
    )
  )[0].n === 1,
);
await q(`delete from hackathon_teams where id = $1`, [teamD.id]);
check(
  "cascade: team delete removes link rows",
  (
    await q(`select count(*)::int n from hackathon_team_members where hackathon_team_id=$1`, [
      teamD.id,
    ])
  )[0].n === 0,
);

// staff
const staff = async () =>
  (
    await q(`select team_member_id from event_staff_assignment_members where assignment_id=$1`, [
      asg.id,
    ])
  )
    .map((r) => tm.indexOf(r.team_member_id))
    .sort();
check("staff backfilled", JSON.stringify(await staff()) === "[0,1]", JSON.stringify(await staff()));
await q(`update event_staff_assignments set member_ids = $1 where id = $2`, [[tm[2]], asg.id]);
check(
  "staff trigger: replace members",
  JSON.stringify(await staff()) === "[2]",
  JSON.stringify(await staff()),
);
await q(`update event_staff_assignments set member_ids = '{}' where id = $1`, [asg.id]);
check("staff trigger: empty = no rows (whole team)", (await staff()).length === 0);
await q(`delete from event_staff_assignments where event_id = $1`, [ev.id]);
const [asg2] = await q(
  `insert into event_staff_assignments (event_id, team_id, member_ids) values ($1,$2,$3) returning id`,
  [ev.id, staffTeam.id, [tm[1]]],
);
check(
  "staff: delete+insert (setEventStaffAssignments) re-links",
  (
    await q(`select count(*)::int n from event_staff_assignment_members where assignment_id=$1`, [
      asg2.id,
    ])
  )[0].n === 1,
);

// groups
const gm = async () =>
  (
    await q(
      `select registration_id, role from registration_group_members where group_id=$1 order by role`,
      [grp.id],
    )
  ).map((r) => `${regs.indexOf(r.registration_id)}:${r.role}`);
check(
  "groups backfilled with lead role",
  JSON.stringify(await gm()) === JSON.stringify(["3:lead", "4:member"]),
  JSON.stringify(await gm()),
);
await q(`update registrations set group_id = $1 where id = $2`, [grp.id, regs[2]]);
check("group trigger: attach adds member", (await gm()).includes("2:member"));
await q(`update registrations set group_id = null where id = $1`, [regs[4]]);
check("group trigger: detach removes", !(await gm()).some((x) => x.startsWith("4:")));
await q(`update registration_groups set lead_registration_id = $1 where id = $2`, [
  regs[2],
  grp.id,
]);
check(
  "group trigger: lead change re-roles",
  JSON.stringify(await gm()) === JSON.stringify(["2:lead", "3:member"]),
  JSON.stringify(await gm()),
);
const [g2] = await q(
  `insert into registration_groups (event_id, group_name, lead_registration_id) values ($1,'G2',$2) returning id`,
  [ev.id, regs[0]],
);
check(
  "group: new group lead linked before attach",
  (
    await q(
      `select role from registration_group_members where registration_id=$1 and group_id=$2`,
      [regs[0], g2.id],
    )
  )[0]?.role === "lead",
);

console.info(failures ? `${failures} FAILED` : "all checks passed");
process.exit(failures ? 1 : 0);
