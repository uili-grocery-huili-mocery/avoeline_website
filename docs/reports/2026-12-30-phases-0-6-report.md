# Doc 30 delivery report: Phases 0–6 and features F1–F12

Date: 2026-12-30 · Phase 6: PR #29 · Source spec: `docs/30-plans-modules-and-features-change-file.md`

This report covers everything built for doc 30 (plans, modules and features) plus the related work from docs 27–29 (readable URLs, SEO), in the order it shipped. For each part it says what was built, what changed in the database, how it is kept safe, and what was found and fixed along the way. The last sections list the cross-cutting rules every change followed, the test evidence, and what is still open.

## 1. Status at a glance

| Part | What | PR | Production DB |
|---|---|---|---|
| Phase 0 | Public site tells the truth; plans and limits come from plan rows | #16 | Applied |
| Readable URLs | No database ids in addresses | #17 | Applied |
| SEO (docs 27–29) | Page titles, docs status | #18 | Applied |
| Phase 1 | The 11 public modules | #19 | Applied |
| Phase 2 | Module levels, limits, AI usage, module prices | #20 | Applied |
| Phase 3 | Event Pass and top-ups | #21 | Applied |
| Phase 4 | New price page, `/llms.txt`, §4.5 safety rules | #22 | Applied |
| F1 | Repeated payment-proof warning | #23 | Applied |
| F2 | Payment code and seat timer | #24 | Applied |
| F9 | Fair waitlist | #25 | Applied |
| F3 | Copy the whole event | #26 | Applied |
| F4 | Share cards and LinkedIn | #27 | No migration |
| UI | One sidebar for every account type; responsive on every layout | #28 | No migration |
| **Phase 6** | **F5, F6, F7, F8, F10, F11, F12** | **#29** | Applied |

All merged work is live at avoeline.aroxes.com (AWS Lightsail, deployed by CI from `main`).

## 2. Phases 0–4: plans, modules and prices

### Phase 0: the public site tells the truth (#16)
- Plan cards and the comparison table are generated from `plan_limits` and the email caps. The hard-coded Enterprise card, "Save 20%" and "Custom Quote" are gone. The yearly badge ("2 months free") is calculated, and the "From PKR x" label is a switch (`price_from`) in Admin → Plans.
- CMS text tokens (`{{price:pro}}`, `{{limit:free:registrations}}` …) are filled from plan rows in blocks, FAQs, SEO text and JSON-LD, so a price changed in Admin updates every page.
- The `/plans` hero, FAQ title and closing banner come from the "plans" CMS page.
- Free plan corrected to 2 events / 200 registrations / 3 seats. Invented CMS claims are hidden. Privacy v3 names AWS hosting.
- Gemini: one shared model constant; the API key goes in a header only. An unused service that put the key in the URL was deleted.
- `/pricing` now redirects (301) to `/plans`.

### Readable URLs (#17) and SEO (#18)
- `events.slug`, `hackathon_tracks.slug` and `users.url_handle` are backfilled and set once, so links never break.
- The proxy redirects id paths to readable ones and rewrites readable paths back to the id routes. Pages, server actions and ownership checks keep using ids.
- Tickets keep their long random token, which is what keeps them private.
- Page titles were fixed, and docs 27–29 were marked done, needs owner, or later.

### Phase 1: the 11 public modules (#19)
- One ordered list of 11 modules (`src/features/modules/displayCatalog.ts`) feeds the Modules page, the sign-up picker, the plan editor, the pricing table and the features page. A test fails if any organizer key is in neither the public list nor the hidden list.
- New `expenses_basic` key. A fallback keeps Expenses for everyone who already had it, so nobody lost access.
- Renames: Vendor Marketplace, Ushers, Hackathon & CTF.

### Phase 2: levels, limits and prices (#20)
- Full-level keys added (`sponsors_full`, `expenses_full`, `certificates_full`, `vendor_store_full`, `ai_planner_full`). Certificates and Vendor Store got free levels.
- A `module_limits` table holds every module limit (Free: 50 certificates per event, 3 sponsors per event, 3 open quotes, 20 AI messages a month). All reads go through one helper and follow `PLAN_LIMITS_MODE` (warn by default).
- Certificates reserve quota atomically (`reserve_module_quota`), so parallel issues cannot pass the limit. AI Planner usage is counted atomically (`consume_ai_usage`).
- `getEffectiveLimits()` is the single place that computes limits.

### Phase 3: Event Pass and top-ups (#21)
- One-time Event Pass (PKR 7,999 from the plan row): Pro modules for one event, 1,000 registrations, 5 GB and 10 seats.
- Paid by bank transfer with a screenshot; the file type is checked from its bytes. The owner approves it.
- The pass ends at the later of 90 days and event end + 7 days (maximum 180), recalculated when dates move. It gives 30 days of read-only access after it ends.
- `hasEventModuleAccess()` combines the account plan with an active pass on that event. A block still wins. Every event tab, export and limit uses it.
- Buying a yearly plan within 30 days of a paid pass credits the pass price.

### Phase 4: the price page (#22)
- `/plans`: summary, Event Pass card, a per-module price table with a calculated saving against Pro, a compare table written in words, and an email note. Home uses the same plan cards.
- `{{mlimit:…}}` token. `/llms.txt` is built from the plan and module rows on each request.
- §4.5 safety rules: a full storage quota never blocks a payment proof; transactional email is exempt from plan caps; a live hackathon stays writable after a plan or pass lapses.

## 3. Phase 5: F1, F2, F9, F3, F4

| Feature | What the user gets | Safety and correctness |
|---|---|---|
| **F1** Repeated proof warning | An amber "Possible duplicate: also used by {name}, {event}" on the review list, plus an optional Transaction ID box. | A trigger copies the proof's sha256 from `stored_files` whatever code path saved it. Only the same organizer's registrations are compared. It warns and never rejects. |
| **F2** Payment code and seat timer | "Write this code in your transfer note: AVO-XXXXXX", plus a per-event "Hold unpaid seats for" setting (off, or 1–72 h). | `payment_due_at` is cleared by a trigger when any proof is saved. A cron every 5 minutes releases expired seats with conditional updates, so running it twice is safe. A proof arriving at the same moment wins. |
| **F9** Fair waitlist | The oldest waiting person gets the freed seat, with a "Keep my seat" deadline (6–72 h, default 24). Raising capacity fills seats in order. | `promote_next_waitlisted()` uses `FOR UPDATE SKIP LOCKED`, so a seat is never given twice. Service role only. |
| **F3** Copy the whole event | A Duplicate window with a new name, a new date and tick boxes for each part. | `copy_event()` is one database function, so a failure leaves nothing half made. It never copies registrations, payments, certificates, sold seats, access codes or scores. |
| **F4** Share cards and LinkedIn | Square and story pictures for tickets and speakers; "Add to LinkedIn profile" for certificates. | Pictures are drawn on request and never stored. The banner is fetched only from our own hosts, with no redirects. The first name appears only if the person opts in. |

Pre-existing bugs found and fixed in Phase 5:
- An `EventModel` built from a database row had `capacityCount` 0 and `waitlistEnabled`/`approvalRequired` always false. Public registration therefore never filled up, never used the waitlist and ignored "hold for approval".
- The old Duplicate copied the source slug into a unique column, so it had failed ever since readable URLs shipped. It also copied the access-code hash.
- A bare `DELETE` was refused by `pg_safeupdate` inside an API-called function. It now uses `TRUNCATE`.
- Waitlist promotion lived in a `"use server"` file. It moved to a service, and a failed notify email no longer reports the promotion as failed.

## 4. One sidebar and responsive layouts (#28)
- The SaaS owner and platform staff now use the same `DashboardNav` as organizer, vendor, club and department accounts: same sidebar, phone menu, profile box, theme toggle and sign-out. `AdminRail` was deleted.
- Tables get a minimum width and scroll inside their card on phones instead of squeezing words. Cards and metric tiles can shrink, so nothing pushes the page sideways. Four-across metric strips start at the `lg` breakpoint.
- Audit across every role at 375 / 768 / 1280 / 1920 px: no page scrolls sideways.

## 5. Phase 6: F5, F6, F7, F8, F10, F11, F12 (this PR)

### F5 Sponsor report
- **What:** on the Sponsors tab, "Create report link" for one sponsor gives a private 90-day link: `/sponsor-report/{token}` plus a PDF. It shows sign-ups, check-ins, link visits, delivered benefits and up to 6 photos the organizer picks from the event gallery.
- **Honesty rules:** page views and link visits appear only when actually recorded (more than 0). Only benefits marked delivered are claimed. Photos are filtered against the gallery when the link is created and again when it is viewed, so a photo removed from the gallery leaves old reports too.
- **Security:** the token is 24 random bytes, stored only as a sha256 hash and shown once. A new link turns off older ones for that sponsor, and links can be switched off. The page is `noindex`. Images go through `fetchOwnImage` (own hosts only, no redirects, png/jpeg, 3 MB, 4 s), which also closes the same SSRF route for the F4 banner. Creating a link needs the full Sponsors level.
- **DB:** `sponsor_report_links` (server-only).

### F6 Tracking links
- **What:** a "Tracking links" page per event. Each link is `?ref=code`, and the page shows clicks, sign-ups, paid sign-ups and conversion for each link.
- **Privacy:** no cookie and no cross-site tracking. A visit adds one to a counter, and a sign-up stores the code only if it is a real link for that event.
- **Plan:** Free gets `plan_limits.tracking_links_per_event` (3); paid plans and Event Pass events are unlimited. The limit is enforced in enforce mode and warned in warn mode.
- **DB:** `tracking_links` (code check `^[a-z0-9][a-z0-9-]{1,39}$`, unique per event), `registrations.ref_code`, and `track_link_click()` (service role only). Previews do not count.

### F7 Edit my details and pass on my ticket
- **What:** the organizer turns on self-service in Access settings: which form answers attendees may edit, whether tickets can be passed on, whether team places can move, and a lock date. On the ticket page the attendee edits allowed answers, or passes the ticket to someone else.
- **Rules:** name and email are never editable this way. To pass a ticket on, the attendee must type the email on the ticket. Checked-in, cancelled, rejected and waitlisted tickets cannot move, and neither can team places unless allowed.
- **How a transfer works:** `transfer_registration()` locks the row and creates a new registration (new id, new AVO code, new QR, answers and check-in cleared, `transferredFrom` set). It cancels the old one with reason "transferred", so the old QR and code stop working at the desk. Both people are emailed through the organizer's connected Gmail (product rule 1). Every edit and transfer is logged in `registration_changes`. Rate-limited.
- **DB:** `registration_changes`, `transfer_registration()` (service role only).

### F8 Guest list, badges and desk list
- **Guest list:** a printable A–Z HTML list with code, ticket type, payment and a tick box. All values are HTML-escaped.
- **Badges (paid):** a PDF in A6 (one per page) or 8 per A4 page, with name, organization, role, a tier colour from the theme tokens and the check-in QR. QRs are drawn on request, never stored. Non-Latin names fall back to the rasterizer. Gated by `paidForEvent` and rate-limited.
- **Desk list:** an offline copy of today's list for the check-in desk, kept on the device with an expiry and **cleared on sign-out** from every sidebar.

### F10 Handover pack
- **What:** the event owner makes a 24-hour download link. The ZIP holds `attendees.csv`, `money-summary.csv`, `sponsors.csv`, `vendors.csv`, `team.csv`, `certificates.csv`, `agenda.csv` and `notes.txt`.
- **Security:** owner only (team grants are not enough), paid only, rate-limited. The token is 32 random bytes stored as sha256. Every download is logged with the user and a hashed IP. CSV cells starting with `= + - @` are neutralised (formula injection), and files carry a BOM so Urdu opens correctly in Excel. The ZIP writer is a small in-repo implementation with no new dependency.
- **DB:** `handover_packs`, `handover_downloads` (server-only).

### F11 Attendance report
- **What:** sign-ups, check-ins and no-shows per ticket type, plus arrivals by hour and by day in the event's own timezone.
- **Multi-day events:** `checkin_logs` keeps one row per person per day. Scanning someone already checked in on a new day counts as that day's check-in; a second scan on the same day says "already checked in".
- **DB:** `checkin_logs` (unique per registration and day), backfilled from existing check-ins.

### F12 AI Planner knows your event
- **What:** a "Which event?" picker in the planner. The answer then uses a short summary of that event: dates, venue, capacity, sign-up counts, ticket prices, setup gaps, team names and budget totals.
- **Privacy and safety:** the summary is built from an allow-list, so attendee names, emails, phones and access codes can never be sent. Only the event owner can pick the event. The data sits inside an `<event_data>` fence with `<` escaped, and the model is told to treat it as data, never as instructions, so an event title cannot inject a prompt. The page states that the summary is sent to Google Gemini.

### Phase 6 cross-cutting
- `paidForEvent()` (account plan is paid, or an Event Pass is active on that event) gates badges, handover and the tracking-link limit, computed from plan rows, not plan names.
- Event header gained "Tracking links" and "Handover". The Attendees page gained a "Desk and reports" card.
- Five additive migrations. Every new table has RLS on and no client-role grants, and new functions are `security definer` with execute for `service_role` only.

## 6. Rules every change followed

**Architecture**
- Feature modules are imported only through their barrels (`index`/`server`/`ui`/`actions`); the boundary checker enforces this.
- Pure logic lives in `*.logic.ts`, unit-tested without a database; services do the I/O; actions do authentication, gating and rate limits.
- Prices, limits and plan copy live in the database (plan rows, `module_limits`, `plan_limits`, CMS). The code holds no prices.
- Multi-row changes that must be all-or-nothing are single database functions (`copy_event`, `promote_next_waitlisted`, `transfer_registration`, `reserve_module_quota`).

**Security**
- The server decides state (product rule 4): every action re-checks the actor (`assertEventActor`, owner checks) and plan access (`hasModuleAccess` / `hasEventModuleAccess` / `paidForEvent`).
- Private links use random tokens stored only as hashes, with expiry and an off switch.
- No outbound fetch of organizer-entered URLs except through `fetchOwnImage`.
- Organizer mail goes only through the organizer's Gmail; platform mail goes through Resend.
- QR codes and PDFs are rendered on demand, never stored.
- No new tables are readable by client roles; the DB tests check this for every role.
- No secrets in code, logs or prompts.

**UI/UX**
- Shared UI kit and theme tokens only (guards fail on hand-made page padding or hard-coded colours).
- Every new page was checked at 375 px and 1440 px with no sideways scroll.
- Empty states say what to do next; numbers that weren't recorded are hidden rather than shown as 0; plain-language copy.

**Performance**
- Counts and reports read only the needed columns in one round of parallel queries.
- Click counting is one atomic SQL call.
- Indexes were added for every new lookup (`(event_id, code)`, `(event_id, day)`, `ref_code`, token hashes).

## 7. Test evidence (Phase 6, run locally on 2026-12-30)

| Check | Result |
|---|---|
| `npm run typecheck` | Clean |
| `npm run lint` (whole repo) | 0 problems |
| `npm run test:unit` (845 tests plus UI-kit, colour, module-boundary, client-graph and theme guards) | 845/845 pass, all guards ok |
| `npm run test:db` (PGlite: migrations replay, RLS matrix, new functions) | 33/33 pass |
| New DB tests | New tables are server-only for anon, organizer and admin; `track_link_click` counts only real links; `transfer_registration` makes a fresh ticket and refuses checked-in, cancelled and rejected tickets as well as client roles; one check-in per person per day |
| Service run against local data (26 checks) | All pass, including: old QR refused after transfer, handover token stored only as hash, planner summary contains no attendee email or phone, report photos limited to the gallery |
| `next build` | Pass; all 8 new routes built |
| Browser check (7 pages × 375 px and 1440 px) | 200, no sideways scroll; badges return a PDF and the guest list returns HTML; signed out, the private routes redirect or 404 |
| Playwright public (`site-truth`) | 12/12 |
| Playwright signed-in (`chromium-auth`) | 18/18 |
| Plan-gating harness | 12/12 |

Test rows created during checks were deleted afterwards.

## 8. Open items and known limits

1. **Phase 6 migrations applied to production on 2026-12-30** (`20261230065851`–`20261230065931`); verified: RLS on, no client-role grants, functions service_role only, Free tracking-link limit 3. Production had no existing check-ins to backfill.
2. ~~Account plan lapse~~ **Fixed (follow-up PR).** Approving a plan payment now records the end date (one month or one year; an early renewal adds to the current end date). After the end date, access and limits are Free's and the ended plan's modules are read-only for 30 days; then the daily job moves the account to Free (safe to run twice; a renewal approved at the same moment wins). Organizers renew from **Plan and billing** (`/organizer/{id}/plan`) without their account being locked, and a rejected renewal leaves the account as it was. Reminder 5 days before, a read-only email when it ends, and a plan-changed email at the move to Free. Accounts with no end date (all current production accounts) are not affected until their next approved payment. Vendor plans follow the same rule (follow-up PR): a Vendor Pro payment sets an end date. After it, the vendor gets Vendor Free's limits (published services and portfolio stay visible), and 30 days later the account moves to Vendor Free. Vendors renew from their own Plan and billing page. This also fixed a bug that predated the work: `plan_changes.organizer_id` was NOT NULL, so every vendor plan change was refused and never logged.
3. ~~`isEventFree` vs priced tiers~~ **Fixed (follow-up PR).** `events.is_free` and `pricing.isFree` are now set by the database from the prices, using the same rule registration charges by: if the event has ticket tiers, it is paid when any tier on sale costs more than 0; otherwise the base price and `pricing` tiers decide. Triggers on `events` and `ticket_tiers` keep it right whichever code path writes, and a wrong value cannot be written by hand. "Free" on the edit form now sets the General ticket to 0, and it is refused (naming the tiers) while other priced tiers are on sale. Before, it left them charging while every check said free, so attendees owed money no one asked for. `isPaidEvent` trusts the derived flag, and the payment-proof field is resynced from it after tier changes.
4. ~~Page views are not recorded~~ **Fixed (follow-up PR).** The public event page counts a view once per visitor per 30 minutes, after the page is sent. Bots, link prefetches and the organizer's own previews are left out, and only published events count. There is no cookie and nothing is stored about the visitor (the dedupe key is a hash held only in memory). Organizers see the total on the Tracking links page, and sponsor reports show it once it is above 0.
5. **LinkedIn prefill.** LinkedIn no longer fills the "Add certification" form from a link, so each field is shown with a copy button.
6. **F12 needs a paid Gemini key.** On Google's free tier, prompts may be used for training. The planner should run on a paid key before event summaries are sent in production.
7. **Attendee sidebar.** Attendee pages still use the public header, not the shared sidebar.
8. **Nightly k6 job.** The k6 install step in the nightly workflow fails. Load tests run locally, not in CI.
9. **Transfer email link in background jobs.** The transfer email builds the ticket link from the request. That is fine for the attendee-triggered transfer, but a future organizer-initiated or scripted transfer would need an explicit site URL.
