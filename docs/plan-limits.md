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

## Event Pass and top-ups (Phase 3, doc 30 §5 and §3.3)

- **Event Pass**: the `event_pass` plan row (one-time, `billing_kind = one_time`, price in
  `price_once`, PKR 7,999; modules = its `included_modules`; limits in `plan_limits`: 1,000
  registrations, 5 GB added, 10 staff seats). It is never an account's `plan_type` (sign-up, plan
  admin and tenant edits refuse it). It stays off the public pricing page until Phase 4.
- Bought on the event (**Event Pass** button in the event header → `/organizer/…/events/…/pass`):
  bank transfer + screenshot → `payments.reference_type = event_pass` → Admin → Billing → Pending.
  On approval it starts now and ends on the later of 90 days and 7 days after the event, at most
  180 days (so it can be bought only when the event ends within 173 days; the page says from
  when). If the event's dates move, the end is recalculated; it never ends while the event is live.
- Access: `hasEventModuleAccess(organizer, event, key)` / `getEventModuleAccessLevel` — the
  organizer's own access, or an active pass on that event. A pass never helps another event; a
  personal or organization block still wins; after it ends, full features are read-only for 30
  days. Event tabs, certificates, hackathon writes, own vendors, staff roles and exports use it.
- Limits (`getEffectiveLimits`): registrations = max(plan, pass) + top-ups on that event;
  storage = plan + 5 GB per active pass + storage top-ups; seats = max(plan, 10 with a pass);
  events with an active pass do not count toward active events.
- Yearly plan within 30 days of a paid pass starting: the pass price is taken off at checkout and
  the pass is marked `credited` when the plan payment is approved.
- Owner grant: Admin → Billing → Pending → **Grant an Event Pass** (launch offer / support).
- **Top-ups** (`topup_products`, owner-editable): 500 registrations (PKR 1,500 once, one event) and
  10 GB storage (PKR 299 a month), bought on the same page, approved in the same queue.
- Not yet: pass email caps (500 a day / 5,000 in total) are stored in `plan_email_limits` but
  sending still follows the account plan; the AI Planner treats an active pass as the full
  level (200 a month) until it can choose an event (feature F12).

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
