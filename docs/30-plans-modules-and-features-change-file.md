# 30: Plans, modules, pricing and stand-out features (change file for Claude Code)

Date: 27 Dec 2026. Code checked at commit `1f1061e` (21 Dec 2026). Repo: `avoeline_website`.

## 0. How to use this file

**Owner:** put this file in the repo as `docs/30-plans-modules-and-features-change-file.md`, next to docs 27, 28 and 29. Then paste this into Claude Code:

> Read CLAUDE.md, docs/AVOELINE_SYSTEM_GUIDE.md and docs/30-plans-modules-and-features-change-file.md fully. Docs 27, 28 and 29 supply the website copy, but doc 30 wins wherever they disagree. Start with Phase 0 only. First show me your plan and the files you will touch, then build it, run the checks in section 11, and stop. Do not apply migrations to production, change live prices, or start the next phase until I say so.

Repeat with "Phase 1 only", then 2, 3 and so on. One phase = one branch and one pull request.

**Claude Code, rules for this file:**

1. CLAUDE.md product rules stay in force. Do not bring back removed features: online mode, mentors, announcements to attendees, judging rubric, separate leaderboard, competitors tab, competition type dropdown, roster locks, submission deadline.
2. **Not in scope:** WhatsApp API or WhatsApp messages, Raast QR, card payments, custom domains, API keys. The existing "Share to WhatsApp" link stays.
3. **Public copy never runs ahead of the product.** A line in section 9 goes live only when its phase is deployed.
4. Prices and limits live in the database and are read from one place. Never type a price, cap or saving into a component.
5. Migrations only add or update. Never drop a table, column or key. Never delete customer data.
6. File paths below were right at `1f1061e`. If something has moved, find it and say so. Do not create a second version of something that exists.
7. If a fact here disagrees with the code, stop and report it.

## 1. What this file overrides

| Topic | Docs 27, 28, 29 say | Use this instead |
| --- | --- | --- |
| Monthly/annual switch | 27: does not exist | It exists in `PlansPricingCards.tsx`. Keep it. |
| Annual saving | Site shows "Save 20%" | "2 months free". The real saving is 16.7%. |
| Campus & Enterprise price | "Custom quote" | "From PKR 14,999 / month" (owner decision D1) |
| Free sign-ups | "Unlimited free registrations" | "Up to 200 registrations per event" (owner decision D2) |
| Plans | Free, Pro, Campus & Enterprise | Free, **Event Pass**, Pro, Campus & Enterprise |
| Certificates | Pro only | Free: 50 per event with an Avoeline mark. Full level is paid. |
| Vendor marketplace | Pro only | Free: 3 open quote requests. Full level is paid. |
| Hackathon and CTF | Pro only | Event Pass, Pro, Campus, or bought alone |
| Module list | 16 rows, unbuilt items shown as modules | 11 modules in section 2 |
| Website builder, API access | "Coming soon" rows | Remove from public tables and pages |
| Sponsor invoicing, advanced team roles | Separate modules | Levels inside Sponsors and Teams |
| Email limits | "1,500 per day" | "Up to 1,500 per day", with the Google note in section 9 |
| Hosting | 27 section 3.9 and 29 section 7: Vercel | AWS Lightsail (Sydney). Supabase is the database and storage. |
| CSV import | 28: CSV | CSV, Excel and Google Sheets. Confirm in the import code before publishing. |

Everything else in 27, 28 and 29 stands.

## 2. The 11 modules

The base is **Event Workspace**: event page, agenda, speakers, dashboard, basic analytics, files, email, Google connection, notifications, support. It is always on, never sold, and never counted as a module.

Each module has a **free level** and a **full level**. The free level uses the existing key. The full level is its own key that depends on the free one. This way `hasModuleAccess()`, `modules`, `tenant_modules`, checkout, renewals and read-only lapse keep working without a new permission system.

| # | Public name | Free-level key | Full-level key | Full level depends on |
| --- | --- | --- | --- | --- |
| 1 | Registration & Ticketing | `registrations` | none | |
| 2 | Invites & Access | `access_control` | none | |
| 3 | Teams | `teams_basic` | `teams_advanced_roles` (exists) | `teams_basic` |
| 4 | Sponsors | `sponsors_basic` | `sponsors_full` (new) | `sponsors_basic` |
| 5 | Expenses | `expenses_basic` (new) | `expenses_full` (new) | `expenses_basic` |
| 6 | Certificates | `certificates` (moves to Free) | `certificates_full` (new) | `certificates` |
| 7 | Hackathon & CTF | none | `hackathon_ops` (exists) | `registrations`, `teams_basic` |
| 8 | Vendor Marketplace | `vendor_store` (moves to Free) | `vendor_store_full` (new) | `vendor_store` |
| 9 | AI Planner | `ai_planner` | `ai_planner_full` (new) | `ai_planner` |
| 10 | Ushers (coming soon) | none | `ushers_ops` | `registrations`, `teams_basic` |
| 11 | AI Designer (coming soon) | none | `ai_designer` | |

Not public modules:

- `events_dashboard`, `analytics_basic`: part of Event Workspace.
- `sponsors_invoicing_templates`: folds into `sponsors_full` when built. Keep the key, hide the row.
- `website_builder`, `api_access`: hide the rows. Keep the keys.
- Tiers and promo codes: inside module 1. The basic check-in desk is also inside module 1.
- Departments and clubs: a Campus plan feature.
- The seven `vendor_*` keys: vendor-side accounts. Leave them as they are and show them only on vendor pages.

### 2.1 Code changes

- `src/features/permissions/moduleKeys.ts`: add the six new keys; move `certificates` and `vendor_store` to `FREE_MODULE_KEYS`; add `expenses_basic` there; add the full keys to `PAID_MODULE_KEYS`; add labels.
- New client-safe file `src/features/modules/displayCatalog.ts`: one ordered list of the 11 modules with `slug`, `name`, `freeKey`, `fullKey`, `includes` and `comingSoon`. The Modules page, sign-up module picker, plan editor, pricing table, features page and sidebar read names and grouping from it. A test must fail if any organizer key is neither in the list nor in an explicit `HIDDEN_KEYS` list.
- Merge the two levels into **one card** on `/organizer/{id}/modules`: "You have: Free level" and "Upgrade to full: PKR x / month".
- `src/features/event_expenses/module.ts` is gated by `events_dashboard`. Change it to `expenses_basic`.
- Sidebar: "Vendor Store" becomes "Vendor Marketplace"; "Ushers / on-ground ops" becomes "Ushers".

**Do 2.1 and the limits in section 4 in the same release.** If `certificates` moves to Free before the 50 limit works, Free gets unlimited certificates.

### 2.2 What each level allows

| Module | Free level | Full level |
| --- | --- | --- |
| Registration & Ticketing | Everything, up to the plan's sign-up limit | |
| Invites & Access | Everything | |
| Teams | Teams, leads, join codes, plan's staff seats | Custom roles, recruitment forms |
| Sponsors | 3 sponsors per event; logos, tiers, benefits checklist | No limit; sponsor report (F5) once built |
| Expenses | Manual income and costs, totals, export | Automatic lines from tickets, competitions, sponsors and bookings; budget against actual; receipt files |
| Certificates | 50 per event, built-in designs, small "Made with Avoeline" mark | Up to the event's sign-up limit, own design, design import, no mark |
| Hackathon & CTF | Locked, with a preview | Everything |
| Vendor Marketplace | Browse, 3 open quote requests per organizer | No limit |
| AI Planner | 20 messages a month | 200 a month (Campus: 1,000) |

"3 sponsors" counts rows of type `sponsor` only. Collaborators and partners stay unlimited.

Existing data above a new limit stays visible and editable. Only adding more is stopped.

## 3. Plans and prices

### 3.1 Plan values

| Field | `free` | `event_pass` (new) | `pro` | `enterprise` |
| --- | --- | --- | --- | --- |
| Public name | Free | Event Pass | Pro | Campus & Enterprise |
| Price | 0 | 7,999 once | 4,999 / month; 49,999 / year | from 14,999 / month; 149,999 / year |
| `max_active_events` | 2 | 1 (its own event) | 10 | NULL |
| `max_attendees_per_event` | 200 | 1,000 | 2,000 | 10,000 |
| `storage_mb` | 500 | 5,120 added while active | 20,480 | 102,400 |
| `staff_seats` | 3 | 10 | 15 | 50 |
| Email per day | 100 | 500 | 1,500 | 1,500 per connected account |
| Email per month | 300 | 5,000 for the whole pass | 15,000 | 50,000 |
| Email per send | 100 | 1,000 | 2,000 | 5,000 |
| Club workspaces | 0 | 0 | 0 | 10, more by quote |

`included_modules`:

- `free`: `events_dashboard, analytics_basic, registrations, access_control, teams_basic, sponsors_basic, expenses_basic, certificates, vendor_store, ai_planner`
- `event_pass` and `pro`: the Free list plus `teams_advanced_roles, sponsors_full, expenses_full, certificates_full, hackathon_ops, vendor_store_full, ai_planner_full`
- `enterprise`: the same as `pro`
- Add `ushers_ops` and `ai_designer` to the three paid plans only when each one ships.

Before writing these, print the live `subscription_plans`, `plan_limits`, `plan_email_limits` and `modules` rows and show the owner the difference. **Live values were not readable when this file was written.** Keep any module already in `pro` or `enterprise` that this list omits, and ask.

Keep the unused `basic` plan inactive.

### 3.2 Price of each module

Write to `modules.price_monthly_pkr` and `price_yearly_pkr` for the **full-level key**. Yearly is 10 times monthly.

| Key | Month | Year |
| --- | --- | --- |
| `certificates_full` | 1,499 | 14,990 |
| `hackathon_ops` | 2,999 | 29,990 |
| `teams_advanced_roles` | 999 | 9,990 |
| `sponsors_full` | 999 | 9,990 |
| `expenses_full` | 499 | 4,990 |
| `vendor_store_full` | 499 | 4,990 |
| `ai_planner_full` | 499 | 4,990 |
| `ushers_ops` (coming soon, not buyable) | 1,499 | 14,990 |
| `ai_designer` (coming soon, not buyable) | 799 | 7,990 |

The seven live ones total 7,993 a month and 79,930 a year. Leave dollar prices NULL. Do not show coming-soon prices in public.

**Modules are sold by month or year only.** The one-time choice is the Event Pass.

In checkout, compare the basket with Pro using `bestFitPlan` in `recommendations.logic.ts`. Show "Pro includes all of this and more for PKR 4,999" when the basket is PKR 4,000 or more a month.

### 3.3 Top-ups

| Top-up | Price | Effect |
| --- | --- | --- |
| 500 more registrations | PKR 1,500 once | Adds 500 to one event |
| 10 GB more storage | PKR 299 / month | Adds 10,240 MB while active |

## 4. Limits and usage

### 4.1 One place that works out the limits

Add `getEffectiveLimits(organizerId, eventId?)` in `src/features/plans/`:

```
attendees = max(plan limit, active pass limit for this event) + sign-up top-ups for this event
storage   = plan limit + 5,120 MB per active pass + storage top-ups
seats     = max(plan limit, 10 if any pass is active)
events    = plan limit; events with an active pass are not counted
NULL (no limit) always wins
```

`checkPlanLimit()`, `storageQuota.service.ts` and the usage screens must all use it. `getOrganizerPlanLimits()` reads only `plan_type` today.

If a database read fails, keep today's behaviour (allow and log). Do not block people because of our error.

### 4.2 Module limits (new table)

```sql
create table if not exists public.module_limits (
  id uuid primary key default gen_random_uuid(),
  module_key text not null references public.modules(key) on update cascade,
  plan_key text references public.subscription_plans(key) on update cascade, -- null = every plan
  metric text not null,        -- 'issued_per_event' | 'open_requests' | 'items_per_event' | 'messages'
  period text not null check (period in ('event', 'month', 'open', 'pass')),
  limit_value int check (limit_value is null or limit_value >= 0), -- null = no limit
  unique nulls not distinct (module_key, plan_key, metric, period)
);
```

Seed:

| module_key | plan_key | metric | period | limit |
| --- | --- | --- | --- | --- |
| `certificates` | null | issued_per_event | event | 50 |
| `sponsors_basic` | null | items_per_event | event | 3 |
| `vendor_store` | null | open_requests | open | 3 |
| `ai_planner` | null | messages | month | 20 |
| `ai_planner_full` | null | messages | month | 200 |
| `ai_planner_full` | event_pass | messages | pass | 200 |
| `ai_planner_full` | enterprise | messages | month | 1,000 |

- A full key replaces the free limit; the two are not added together.
- `certificates_full` has no row. Its limit is the event's sign-up limit.
- Enable RLS. Service role only.
- An organizer with a pass uses the pass's 200 messages on that event, then the monthly allowance.

### 4.3 AI usage counter (new table)

`ai_usage(organizer_id, event_id null, feature, period_start date, used int)`, unique across the first four columns with nulls not distinct. Increase it with one atomic SQL function that refuses when the limit is reached. Count only successful answers. Keep the 10-per-minute limit in `askPlanner.action.ts`. Show "14 of 20 messages left this month".

### 4.4 Turning limits on

`PLAN_LIMITS_MODE` defaults to `warn`, so limits are only logged. `staff_seats` is documented as "later phase"; check whether it is enforced and finish it.

1. Deploy with `warn`.
2. Run the "who is over their limit" query in `docs/plan-limits.md`. Show the owner.
3. The owner moves or exempts those accounts.
4. The owner sets `PLAN_LIMITS_MODE=enforce` on the server.

Certificate, quote, sponsor and AI limits follow the same mode.

### 4.5 Things a limit must never do

- Block an attendee's **payment proof** upload because storage is full.
- Block a ticket, confirmation, payment decision or waitlist email because of the **plan's** cap. Google's own limit still applies, so queue it.
- Break check-in, tickets or the scoreboard during a live event.
- Block an export of the customer's own data.
- Make an issued certificate fail verification.

At 80% show a notice. At 100% stop only the new item and show one clear button. When an attendee hits the sign-up limit, show "Registration is full or paused. Please contact the organizer." Do not mention plans to attendees.

## 5. Event Pass

`tenant_modules` has only month and year and no event link, so the pass needs its own table.

```sql
create table if not exists public.event_passes (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.users(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'active', 'expired', 'cancelled', 'credited')),
  source text not null default 'purchase' check (source in ('purchase', 'admin', 'launch_offer')),
  price_paid_pkr numeric,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists event_passes_one_live
  on public.event_passes (event_id) where status in ('pending_payment', 'active');
```

Also add `event_topups` (event_id or organizer_id, kind, amount, status, period, ends_at) for section 3.3. Turn on RLS on both: the organizer can read their own rows, and only the service role writes. Add both to `data/collections.ts`.

`subscription_plans` needs a one-time price: add `price_once numeric` and `billing_kind text default 'recurring'` with values `free`, `recurring`, `one_time`. An organizer's `plan_type` must **never** be `event_pass`. Block it in the plan admin and sign-up code.

**How it works**

- Buying: open the event, choose Event Pass, see bank details, upload the receipt. Reuse the `payments` flow used by modules, with `reference_type = 'event_pass'`. First check the allowed values for `purpose` and `reference_type`. It appears in `/admin/billing/pending`.
- On approval: `starts_at = now`. `ends_at` is the later of 90 days after the start and 7 days after the event ends, but never more than 180 days after the start.
- Refuse the purchase if the event ends more than 173 days from today. Show the first date it can be bought.
- If the event date moves, recalculate with the same rule. A pass never ends while its event is live.
- Access: `hasEventModuleAccess(organizerId, eventId, key)` returns true when the organizer has the module **or** the event has an active pass that includes it, and the module is on for that event.
- **Every event-level gate must pass the event id.** Find each `hasModuleAccess(` call for `certificates`, `hackathon_ops`, `vendor_store`, `teams_advanced_roles`, sponsors, expenses and `ai_planner`. If the page or action belongs to an event, use the event version. Known places: certificate template, issue, email, revoke and design-import actions; `hackathonWritable.ts`; `hackathonModule.action.ts`; the hackathon create page; `externalVendors.action.ts`; `bookings.service.ts`; the req-quote and vendor-marketplace pages; `askPlanner.action.ts`.
- Pages with no event (vendor marketplace, AI Planner) allow the full level when an event with an active pass is chosen.
- A denied feature stays denied: personal and organization blocks still win over a pass.
- When the pass ends: full features are read-only for 30 days (reuse `READ_ONLY_DAYS`), then the free level. Tickets, certificates and exports keep working.
- The pass cannot move to another event after the first registration.
- Upgrade credit: if yearly Pro is bought within 30 days of the pass starting, take off the price paid for one pass and mark it `credited`. The event keeps its access through Pro.
- Admin can grant a pass free with source `launch_offer`. No automatic coupon is needed for the first 20.

## 6. How modules sync

These work today. Protect them with tests:

| Trigger | Result | Where |
| --- | --- | --- |
| Ticket payment | Income line in Expenses | `event_ledger_lines` view, `auto_ticket` |
| Competition fee | Income line | `auto_competition` |
| Sponsor amount | Expected and received lines | `auto_sponsor_expected`, `auto_sponsor_received` |
| Vendor booking or own vendor | Cost line, replaced if a manual cost is linked | `auto_booking`, `auto_own_vendor`, `ledgerTotals.ts` |
| Check-in | "Checked-in" picker for certificates | `certificateClient.tsx` |
| Hackathon ranking | Winner picker for certificates | `recipientPresets.ts` |
| Organizer cancels or rejects a person | Next waitlisted person is moved up | `registrationDecision.action.ts` |

Change:

1. **Expenses, free level:** hide automatic lines from the list and total. Show "Rs X in ticket and sponsor income can be added automatically with full Expenses." Do not delete anything.
2. **Waitlist and payment:** `promoteWaitlistTransaction` sets the person to `confirmed` unless approval is on. It does not look at the ticket price. **Test this with a paid ticket.** A person who owes money must become "awaiting payment", never confirmed.
3. **AI Planner context (F12):** it sends only the user's text and a fixed prompt today. The home page says it knows the event. Build F12 or remove that claim in Phase 0.
4. If a module is off for an event, hide its tab and its links in other modules. Keep the data.

## 7. Stand-out features

Build in this order. Each one is a small pull request with tests. Use Avoeline's existing design kit.

### F1. Repeated payment-proof warning (Free)
- Every stored file already has a sha256 `checksum` in `stored_files`. On proof upload, look for the same checksum in `payment_proof` files of the **same organizer** on a different registration.
- Add an optional "Transaction ID" box to the proof form. `transactionId` is always set to null in `registration.service.ts` today. Store it trimmed and in one letter case. Look for repeats in the same way.
- Show an amber label in the review list: "Possible duplicate: also used by {name}, {event}". Link both. Never reject automatically.
- Members of one group registration may share one proof. Do not flag those.
- *Done when:* the same file on two registrations shows the label on both; one group does not; another organizer's data is never shown.

### F2. Payment code and seat timer (Free)
- Show the existing `short_code` as "Write this code in your transfer note: AVO-XXXX", with a copy button.
- Per-event setting "Hold unpaid seats for": off (default), 1, 6, 24, 48 or 72 hours. Show the deadline on the ticket page and in the email.
- When it ends **without** a proof: status becomes cancelled with reason `payment_timeout`, the seat opens and the waitlist moves. If a proof was uploaded, the timer stops.
- Run it from the existing cron worker. It must be safe to run twice.

### F3. Copy the whole event (Free)
- `duplicateEvent.action.ts` copies only the event row and `event_modules`.
- Add a window with tick boxes: tickets and tiers, promo codes, form questions, agenda, speakers, sponsors, competitions and tasks, staff teams, budget lines. Ask for the new date and move all dates by the same number of days.
- Never copy registrations, payments, proofs, certificates issued, promo use counts, access codes, judge invites, flags' solve records or scores.
- Copy inside one database function, so a failure leaves nothing half made. Files are copied as new records or shared safely; deleting the old event must not break the new one.

### F4. Share cards and LinkedIn (Free)
- Certificate page: "Add to LinkedIn profile" using LinkedIn's official add-to-profile link with certificate name, organizer, issue date, code and verification link. Check LinkedIn's current help page for the link format.
- After sign-up: "I'm attending" picture (1080 x 1080 and 1080 x 1920) with event name, date, banner and the person's first name only if they agree. Same style for speakers.
- Make pictures on request. Do not store them. A small Avoeline mark stays on all plans except Campus.

### F5. Sponsor report (Sponsors full)
- One-page PDF and private link per sponsor: sign-ups, checked-in people, page views and logo clicks if recorded, benefits delivered, event photos chosen by the organizer.
- No attendee names, emails or phone numbers. If a number was not recorded, leave the row out. Do not estimate.
- The private link can be switched off and expires after 90 days.

### F6. Tracking links (Free: 3 per event; paid: unlimited)
- `/events/{id}?ref={code}` saves the source on the registration. Show clicks, sign-ups and paid sign-ups for each link. No cross-site tracking. Follow the consent rules already in the website feature.

### F7. Edit my details and pass on my ticket (Free)
- Organizer sets which answers can change and a lock date. A transfer needs the new person's name and email. The old QR stops working at once and both people get an email. Record who changed what.
- Off by default for hackathon teams. Checked-in tickets cannot be passed on. No payment moves through Avoeline.

### F8. Guest list and badges
- Free: printable list, A to Z, with short code, tier, payment status and a tick box.
- Event Pass, Pro and Campus: badge PDF with name, role, organization, tier colour and QR; A6 and 8-on-A4. Use the PDF tools already in `certificates`, including non-Latin text.
- The desk page can also save a read-only list on the device for when the internet fails. Remove it when the event ends or the person signs out.

### F9. Fair waitlist (Free)
- When a seat opens for **any** reason (cancel, reject, F2 timeout, bigger capacity), the next person gets a claim deadline set by the organizer (default 24 hours). If they miss it, move to the next person.
- Lock the row so two people never get the same seat. Fix section 6 item 2 first.

### F10. Society handover pack (Event Pass, Pro, Campus)
- One button makes a ZIP: attendee list, money summary, sponsor contacts, vendors, team list, certificates list, agenda and a notes page. Owner of the workspace only. The link lasts 24 hours. Log each download.

### F11. Attendance report (Free)
- Sign-ups, checked-in, no-shows by ticket type, arrival times by hour. For events longer than one day, record one check-in per person per day. This needs a new `checkin_logs` table if none fits. Keep today's `checked_in` field working.

### F12. AI Planner that knows the event (inside the message limit)
- Let the organizer choose an event. Send a short summary made on the server after checking ownership: name, type, dates, venue, capacity, sign-up counts, tier names and prices, empty setup steps, team names, budget totals.
- **Never send** attendee names, emails, phones, proofs, flags or access codes.
- Treat event text as data inside the prompt, not as instructions. The planner gives advice only. It never changes the event.
- Say on the page that the text goes to Google's AI service. Use a paid API key, because Google can use free-tier content.

**Later, not in this file:** many-gate Ushers with scan-only helpers, AI Designer, sponsor invoices, vendor paid plans.

## 8. Security and service fixes (Phase 0)

1. **Old AI model.** `gemini-2.0-flash` is the default in `designImport.action.ts`, `geminiFeedback.ts` and `.env.example`. Google shut it down on 1 June 2026 ([list](https://ai.google.dev/gemini-api/docs/deprecations)). Use `gemini-3.5-flash-lite`, or Google's current stable Flash-Lite if that has changed. Keep the model name in one shared constant. Check `GEMINI_MODEL` and `AI_URL` on the server.
2. **AI key in the web address.** `askPlanner.action.ts` puts the key in the URL and the header. Send it in the header only (`x-goog-api-key`). Ask the owner to replace the key afterwards.
3. The repository is public. Ask the owner if that is intended. Scan the history for secrets before anything else and report only file names and line numbers, never the values.
4. `docs/google-verification.md`: confirm whether the Google app is verified for `gmail.send`. Until it is, new connections are capped at 100 people.

## 9. Website copy to use

Use this in place of the matching text in docs 27, 28 and 29. Lines marked **[P2]**, **[P3]** or **[F…]** go live only after that phase or feature is deployed.

### 9.1 Facts table (replaces the plan rows in doc 28's Config)

| Item | Value |
| --- | --- |
| Free | PKR 0. 2 active events, 200 registrations per event, 500 MB, 3 staff seats, 100 emails a day and 300 a month |
| Event Pass **[P3]** | PKR 7,999 once. One event, 90 days, 1,000 registrations, 5 GB, 10 staff seats, 500 emails a day and 5,000 in total |
| Pro | PKR 4,999 a month or PKR 49,999 a year. 10 active events, 2,000 registrations per event, 20 GB, 15 staff seats, up to 1,500 emails a day and 15,000 a month |
| Campus & Enterprise | From PKR 14,999 a month or PKR 149,999 a year. Unlimited events, 10,000 registrations per event, 100 GB, 50 staff seats, up to 1,500 emails a day per connected account and 50,000 a month, 10 club workspaces |
| Ticket fee | None |
| Tax | Prices exclude applicable taxes |
| Coming soon | Ushers with many gates, AI Designer |

### 9.2 Plans page `/plans`

**Title:** Pricing: Free, Event Pass, Pro and Campus in PKR | Avoeline
**Meta:** Start free with 200 registrations per event. Event Pass PKR 7,999 once, Pro PKR 4,999 a month, Campus from PKR 14,999. No ticket fee.
**H1:** Simple prices in rupees. No cut from your tickets.
**Sub:** Start free. Pay once for a big event, or monthly if you run events often. Prices exclude applicable taxes.

**Summary:** Avoeline has four plans: Free (PKR 0), Event Pass (PKR 7,999 for one event), Pro (PKR 4,999 a month) and Campus & Enterprise (from PKR 14,999 a month). Every plan includes registration, ticket tiers, promo codes, payment proof review, QR tickets and check-in. Avoeline takes no fee from tickets.

Until Phase 3 is live, use the same text without Event Pass and say "three plans".

**Free: PKR 0.** For workshops and first events.
- 2 active events, 200 registrations each
- Tickets, tiers, promo codes and payment proof review
- QR tickets and check-in
- Invites, access codes and guest list
- Teams, up to 3 sponsors and a simple expense list
- 50 certificates per event, with a small Avoeline mark **[P2]**
- 3 open vendor quote requests **[P2]**
- 20 AI Planner messages a month **[P2]**

[Start free]

**Event Pass: PKR 7,999 once. [P3]** For one big event or hackathon.
- Everything in Free, plus every full module for one event
- 1,000 registrations
- Hackathon and CTF tools
- Your own certificate design for everyone
- 90 days, and at least 7 days after your event ends (180 days maximum)

[Choose Event Pass]

**Pro: PKR 4,999 a month.** For societies and teams with regular events. *(Most popular: show this label only when it is true. Until then use "Best for regular events".)*
- Every live module, full level
- 10 active events, 2,000 registrations each
- 20 GB storage and 15 staff seats
- Up to 1,500 emails a day
- Pay yearly: PKR 49,999, which is 2 months free

[Choose Pro]

**Campus & Enterprise: from PKR 14,999 a month.** For departments with many clubs.
- Everything in Pro
- One department and up to 10 club workspaces
- Unlimited events, 10,000 registrations each
- 100 GB storage and 50 staff seats
- Help with setup and a named contact
- Bank transfer or purchase order

[Talk to us]

Remove "Campus SSO" unless it works today.

**Yearly badge:** calculate it. `months free = round((12 × monthly − yearly) / monthly)`. Show "2 months free". Hide it if the result is below 1. Remove the fixed "Save 20%" at `PlansPricingCards.tsx:86`.

**Campus price:** `PlansPricingCards.tsx:97-105` forces "Custom Quote" for `enterprise` and `campus`. Remove that rule. Use `formatPlanPrice` with a "From" label when a new `price_from boolean` column is true. A null price still shows "Custom quote". Home must use the same function.

**H2: Or pick only the modules you need [P2]**
"Stay on Free and add a module. Cancel any time." Show a table from the database: module, what Free gives, what full adds, price a month. Then: "Need three or more? Pro is usually the better price." Show the exact saving only by calculation.

**H2: Compare plans.** Rows: the 11 modules in section 2, then active events, registrations, storage, staff seats, emails, ticket fee. Cells show words such as "50 per event" or "Up to 3", not only ticks. Coming-soon modules show "Soon" in all paid columns.

**Email note under the table:** "Emails are sent from your own Google account, so Google's limits apply too. Avoeline sends up to about 400 a day from a personal Gmail account and up to 1,500 a day from a paid Google Workspace account. Large sends are spread over several days."

**FAQ (page and schema)**

- **What does Avoeline cost?** Free is PKR 0. Event Pass is PKR 7,999 for one event. Pro is PKR 4,999 a month or PKR 49,999 a year. Campus & Enterprise starts at PKR 14,999 a month. Prices exclude applicable taxes.
- **Do you take a fee from tickets?** No. Attendees pay you directly.
- **Should I buy an Event Pass or Pro?** Event Pass suits one big event with sign-ups over two or three months. Pro suits regular events. If your whole event fits inside one month, one month of Pro costs less.
- **Can I buy only one module?** Yes. Stay on Free and add a module by the month or year. **[P2]**
- **Can I give certificates on Free?** Yes, up to 50 per event with a small Avoeline mark. **[P2]**
- **Are hackathon tools on Free?** No. They come with Event Pass, Pro and Campus, or as a module.
- **How do I pay?** By bank transfer. Upload your receipt and we switch the plan on after checking it.
- **What happens if I stop paying?** Your account returns to Free. Your data stays. Paid features can be viewed for 30 days, and issued certificates can still be verified.
- **What if my plan ends during an event?** Your live event keeps working until it is over.
- **What happens when storage is full?** New organizer uploads stop until you free space or upgrade. Attendees can still send payment proofs.
- **Do attendees need a plan?** No.

Do not publish the storage, live-event and lapse answers until section 4.5 and section 5 are tested.

### 9.3 Other pages

| Page | Replace with |
| --- | --- |
| Home, trust line and proof strip | "Free for events up to 200 registrations. No card needed. No ticket fee." |
| Home, cost FAQ | The first plans FAQ above |
| Home, hackathon FAQ | "Included in Event Pass, Pro and Campus, or added as a module." |
| Home, plan cards | Same component and data as `/plans`. Delete "Prices and feature highlights come from the Plans tab in the owner dashboard." |
| `/plans`, leaked admin text | Delete "Managed in the owner Website FAQ tab", "included_modules" and "live catalog" |
| `/features`, intro | "Avoeline has 11 modules on one free event workspace. Nine are live. Ushers and AI Designer are coming soon." |
| `/features`, body | One block per module in the section 2 order, with its free and full level. Advanced roles go inside Teams, check-in and tiers inside Registration, analytics inside the workspace. Add Expenses. Remove website builder and API. |
| `/features`, "What does Pro add?" | "Higher limits and the full level of every live module: hackathon tools, your own certificate design, custom team roles, unlimited sponsors, automatic expenses and unlimited vendor quotes." |
| Hackathon page, plan FAQ | "Hackathon tools come with Event Pass, Pro and Campus, or as a module at PKR 2,999 a month." |
| University page, "Free to start" | "Free covers events up to 200 people, with 50 certificates. Use an Event Pass for a big event. Campus covers one department and up to 10 clubs." |
| Certificates page, "Certificates are a Pro feature" | H2: "Start with 50 free certificates per event". Body: "Free includes 50 certificates per event with a small Avoeline mark. The full module removes the mark and lets you use your own design." |
| Vendor page, "Is it free for vendors?" | "Yes, listing your services is free today. Organizers can send 3 open quote requests on Free and unlimited requests with the full module." |
| Support, certificates | "Every plan can issue certificates. Free includes 50 per event." |
| Support, email limits | Use the facts table and the email note |
| Support, not available | "Ushers with many gates and AI Designer are coming soon. Card payments, automatic Raast confirmation and WhatsApp messages are not available." |
| Guides, certificates line | "Included on every plan. Free covers 50 per event." |
| Privacy and terms, hosting | "Hosting: Amazon Web Services (Lightsail, Sydney). Database and file storage: Supabase (Sydney)." |
| Terms, plans | Add the Event Pass dates, the 30-day read-only period and the "not included" list. **A lawyer should check it.** |
| `/llms.txt` | "Plans: Free, Event Pass (PKR 7,999 per event), Pro (PKR 4,999/month), Campus & Enterprise (from PKR 14,999/month)" |

Before Phase 2, the certificate, vendor and module lines must keep saying what is true that day.

### 9.4 Structured data (replaces the offers in doc 27 section 2.4)

Build it from the database, not by hand:

```json
[
  {"@type":"Offer","name":"Free","price":"0","priceCurrency":"PKR"},
  {"@type":"Offer","name":"Event Pass","price":"7999","priceCurrency":"PKR"},
  {"@type":"Offer","name":"Pro","price":"4999","priceCurrency":"PKR",
   "priceSpecification":{"@type":"UnitPriceSpecification","price":"4999","priceCurrency":"PKR","billingDuration":"P1M"}},
  {"@type":"Offer","name":"Campus & Enterprise","priceCurrency":"PKR",
   "priceSpecification":{"@type":"UnitPriceSpecification","minPrice":"14999","priceCurrency":"PKR","billingDuration":"P1M"}}
]
```

Leave Event Pass out until Phase 3. `/pricing` returned "Page not found" on 27 Dec 2026. Redirect it to `/plans` (301).

After changing plans, clear the `SITE_PLANS` and `SITE_ALL` cache tags.

## 10. Order of work

| Phase | What | Finished when |
| --- | --- | --- |
| **0. Tell the truth** | Section 8. Fix "Save 20%", the two Campus prices, "Unlimited registrations", leaked admin text, `/pricing`, Vercel text. Set the Free plan to 200 registrations, 2 events, 3 seats. Fix the AI Planner claim. Test the waitlist and payment case. | Home and `/plans` show the same facts, and all are true today |
| **1. Module list** | `displayCatalog.ts`, 11 names, hidden keys, Expenses key. No free or paid access changes yet, except the new Expenses key given to every plan. | No screen shows more than 11 organizer modules |
| **2. Levels, limits, module prices** | Full keys, `module_limits`, `ai_usage`, effective limits, prices, checkout, usage bars. Deploy in `warn`. | Free, one module and Pro each pass the tests below |
| **3. Event Pass and top-ups** | Section 5 | A free organizer can buy, use and finish a pass |
| **4. New price page** | All of section 9 | Each line matches the product |
| **5. First features** | F1, F2, F9, F3, F4 | Each feature's checks pass |
| **6. More features** | F5, F6, F12, F7, F8, F11, F10 | Same |

F1 to F4 do not depend on the Event Pass. The owner may ask for them first.

**Existing accounts:** when Phase 2 ships, every active `pro` and `enterprise` customer gets the full keys through `included_modules`. For anyone who bought `certificates` or `vendor_store` alone, add an install of the matching full key with the same end date. Check for `feature_overrides` on the old keys and copy grants and blocks to the full keys. An old block must still block.

## 11. Checks for every phase

Run `npm run typecheck`, `npm run lint` and `npm run test:unit`. Add `npm run test:db` and `npm run types:db` when there is a migration, and `npm run test:plan-gating` from Phase 2. After a failure, re-run only what failed while fixing. New test files must be added to the `test:unit` list in `package.json`, because `check-unit-test-list.mjs` checks it.

Tests that must exist by the end of Phase 3:

1. Free: certificate 50 works and 51 is stopped in `enforce`. Two requests at the same moment cannot pass the limit.
2. Free + `certificates_full`: no mark, own design, up to 200 people. Hackathon stays locked.
3. Free: the fourth sponsor and fourth open quote are stopped. An event that already has five sponsors keeps them.
4. Pro: every live module works. Buying a module already in Pro is refused.
5. Pass on event A gives nothing extra to event B.
6. Pass of 90 days with an event on day 120 ends on day 127. For an event ending on day 200, purchase is refused with the date from which it can be bought.
7. A plan that ends during a live event does not break tickets, check-in or the scoreboard.
8. Storage full: payment proof works; organizer upload is stopped.
9. Email cap reached: a ticket email is still queued; a bulk invite is stopped.
10. A blocked module stays blocked even with a pass or Pro.
11. Ended pass or plan: old certificates verify, and exports work.
12. Every price on Home, `/plans`, the Modules page, checkout and JSON-LD comes from the same rows.
13. One organizer can never read another's passes, usage, proofs or duplicate warnings.

Also check `/`, `/plans`, `/features` and the Modules page at 375 px and 1280 px wide, in light and dark.

## 12. Stop and ask the owner

- **D1.** Show "From PKR 14,999" for Campus? Default: yes.
- **D2.** Free limit of 200 registrations? Default: yes.
- **D3.** Which tax applies, and are prices shown with or without it? Default text: "exclude applicable taxes". An accountant decides.
- **D4.** Do campus@ and enterprise@ mailboxes work? Until confirmed, use info@aroxes.com.
- Before: applying any production migration, changing live prices, setting `enforce`, changing a real customer's plan, replacing keys, or changing who can see the repository.
- If live data shows a paying customer would lose something, stop.
