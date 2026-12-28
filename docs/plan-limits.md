# Plan limits (P3)

Limits per plan live in `public.plan_limits` (one row per `subscription_plans.key`). Empty (NULL) = unlimited. Edit them in **/admin/plans** → a plan → *Limits*.

| Limit | Counts | Enforced at |
| --- | --- | --- |
| Active events | Events in `draft`/`published` whose `end_date` is today or later (or unset) | Create event, duplicate event |
| Attendees per event | Every registration that is not `cancelled`/`rejected` (team members count) | Public registration, attendee import (whole batch) |
| Storage (MB) | `organizer_profiles.storage_bytes_used` — public images + private files (tenant bucket) | Every upload: `fileStore.put` (proofs, submissions, exports, certificates) and public media |
| Staff seats | Staff/team members | Adding people to staff teams (teamEngine) |

Email caps are separate and already live: `subscription_plans.email_daily_cap` / `email_monthly_cap` and `plan_email_limits` (same admin form). P8 values (migration `20261206160000_email_caps_v2.sql`): free 300/month · 100/day · 100 per send; basic 3,000 · 500 · 500; pro 15,000 · 1,500 · 2,000; enterprise 50,000 · 1,500 · 5,000. Large sends are queued and spread over days within the daily cap and Google's own limit.

## Current values (Phase 0, 27 Dec 2026)

Free was changed to **2 active events, 200 registrations per event, 3 staff seats** (500 MB
unchanged) by migration `20261227093437_phase0_truthful_plans_and_site.sql` (doc 30, decision D2).
The public plan cards and the comparison table read these rows directly, so the website always
shows the enforced numbers.

## Module limits (Phase 2, doc 30 §2.2 and §4)

Each module has a free level and a full level (`src/features/modules/displayCatalog.ts`). Limits of
the free levels live in `public.module_limits` (edit the rows to change them; null = no limit; a
row with a plan_key beats the every-plan row; the full key replaces the free limit):

| Module | Free level | Full level |
| --- | --- | --- |
| Certificates | 50 issued per event, built-in designs, small "Made with Avoeline" mark on the PDF | own design and design import, no mark, up to the event's registration limit |
| Sponsors | 3 rows of type "sponsor" per event (collaborators and partners unlimited) | no limit |
| Vendor Marketplace | 3 open quote requests (requested or quoted) | no limit |
| AI Planner | 20 successful answers a month | 200 a month; Campus (enterprise) 1,000 |
| Expenses | manual lines only (automatic lines hidden, not deleted) | automatic lines from tickets, competitions, sponsors and bookings |

Code: `checkModuleQuota()` / `getModuleQuota()` in `src/features/plans/moduleLimits.service.ts`
(same PLAN_LIMITS_MODE as below). Certificates are reserved atomically
(`reserve_module_quota`), so two issues at the same moment cannot pass the limit in enforce
mode; AI answers are counted with `consume_ai_usage` (table `ai_usage`). Organizer screens show
the usage line (`QuotaNotice`), amber from 80%. Items already above a new limit stay; only adding
is checked. `getEffectiveLimits()` is the one place plan limits are worked out (Event Passes and
top-ups join it in Phase 3).

## Draft limits seeded (§11.1)

| Plan key | Active events | Attendees / event | Storage | Staff seats |
| --- | --- | --- | --- | --- |
| `free` | 1 | 100 | 500 MB | 2 |
| `basic` (new, **inactive** until priced) | 3 | 500 | 5 GB | 5 |
| `pro` | 10 | 2,000 | 20 GB | 15 |
| `enterprise` (Business) | unlimited | 10,000 | 100 GB | 50 |
| `vendor_free` | — | — | 500 MB | — |
| `vendor_pro` | — | — | 5 GB | — |

## Rollout mode — `PLAN_LIMITS_MODE`

- `warn` (default): over-limit actions still succeed; each one logs `[planLimits] over limit` with organizer, kind, limit, and count.
- `enforce`: over-limit actions are refused. Organizers see an upgrade message; attendees see "Registration is temporarily unavailable … contact the organizer" (no plan details).
- `off`: limits ignored.

Ship in `warn`, run the query below, sort out anyone over (move them to a bigger plan or a grant), then set `PLAN_LIMITS_MODE=enforce` and redeploy.

### Who is over their limit right now

```sql
with lim as (
  select op.user_id, coalesce(op.plan_type, 'free') as plan_key, pl.*
  from organizer_profiles op
  left join plan_limits pl on pl.plan_key = coalesce(op.plan_type, 'free')
),
ev as (
  select organizer_id, count(*) as active_events
  from events
  where status in ('draft', 'published') and (end_date is null or end_date >= current_date)
  group by organizer_id
),
att as (
  select e.organizer_id, e.id as event_id, e.title, count(r.id) as attendees
  from events e
  join registrations r on r.event_id = e.id and r.status not in ('cancelled', 'rejected')
  where e.status in ('draft', 'published') and (e.end_date is null or e.end_date >= current_date)
  group by e.organizer_id, e.id, e.title
)
select l.user_id, l.plan_key, 'events' as kind, ev.active_events as used, l.max_active_events as limit_value, null as event_title
from lim l join ev on ev.organizer_id = l.user_id
where l.max_active_events is not null and ev.active_events > l.max_active_events
union all
select l.user_id, l.plan_key, 'attendees', att.attendees, l.max_attendees_per_event, att.title
from lim l join att on att.organizer_id = l.user_id
where l.max_attendees_per_event is not null and att.attendees > l.max_attendees_per_event
order by kind, used desc;
```

## Code

- Pure rules: `src/features/plans/planLimits.logic.ts`
- Server entry point: `checkPlanLimit({ organizerId, kind, adding?, current?, eventId? })` in `src/features/plans/planLimits.service.ts`
