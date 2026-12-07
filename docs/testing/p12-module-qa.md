# P12 · Manual QA for the modular platform (P0–P11)

Run on **local** (`npm run build && npm run start`) or staging, never production. Emails only to Mailpit or the allowed test inboxes (CLAUDE.md → Testing and safety). Google sign-in uses the manually created session for avoeline@gmail.com.

Before you start: all migrations up to `20261207130000_attendee_import_batches.sql` applied; `npm run test:unit` green; `/api/cron/email-outbox` triggered every minute (or call it by hand with `CRON_SECRET` during the run).

Mark each line ✅ / ❌ and note the event or account used.

## 1. Sign-up and auth email (P0, P1)

- [ ] Sign up as **organizer** with Google → lands on the organizer setup wizard, role organizer (not attendee).
- [ ] Same for **vendor**. There is no attendee sign-up option on the sign-up page.
- [ ] Password sign-up → confirmation email arrives from `welcome@aroxes.com`, Reply-To info@aroxes.com, no password in the body.
- [ ] "Forgot password" → email from `no-reply@aroxes.com`, link works once.

## 2. Plan limits (P3)

Set `PLAN_LIMITS_MODE=enforce` locally, use a **free** organizer.
- [ ] Create events up to the plan cap; the next one is refused with an upgrade message (not a crash).
- [ ] Registrations beyond attendees/event → public page says registration is full for the plan; no row created.
- [ ] Import more rows than allowed → whole batch refused in the dry run with the limit shown.
- [ ] Switch to `warn` → the same actions succeed and a warning is logged.

## 3. Modules and billing (P4)

- [ ] `/organizer/{id}/modules`: cards show included / available / needs dependency; prices in PKR for a Pakistan account, USD otherwise.
- [ ] Install a paid module → upload a payment screenshot → it appears in Admin → Billing → Pending, labelled as a module.
- [ ] Admin approves → module shows Active; its tab or feature is now reachable. Reject → stays unavailable.
- [ ] Remove → status grace until term end, data kept; restore within grace is free.
- [ ] Installing a module whose dependency is missing is blocked with the dependency named.
- [ ] (S4) Club president → `/clubs/{id}/modules` → install a module for the club → after approval the president's club events get it even on a Free personal plan. Department admin → `/department/modules` → install → every club under the department gets it.
- [ ] (S4) Set a test install's `current_period_end` to 6 days ahead, run `/api/cron/module-renewals` with `CRON_SECRET` → one "renews on" email (Mailpit); run again → no second email. Repeat for 12 hours ahead ("ends tomorrow"), 2 days ago ("7 days to renew") and 9 days ago ("now read-only").
- [ ] (S4) Hackathon install 9 days past term end → event tabs still show with a yellow read-only banner; creating a task / reviewing a submission is refused; participant portal shows the banner and submissions/team changes are refused. 40 days past → tabs and portal gone.
- [ ] (S4) Staff member whose position has "Manage competitions… settings" sees the Hackathon card on Overview and can switch it.

- [ ] (S5) Free plan (`staff_seats` 2), enforce mode: add two staff people across two teams → third person refused with "Your plan allows 2 staff seats"; the same person on a second team and the organizer themself are not counted.
- [ ] (S5) Vendor on vendor_free (500 MB): upload a portfolio image → `vendor_profiles.storage_bytes_used` increases; with storage_mb lowered below usage, enforce mode refuses the next upload.

## 4. Onboarding (P5)

- [ ] Organizer setup goes Email → Profile → Events → Plan; picking "Hackathon" highlights the plan covering its modules.
- [ ] Event wizard Basic step shows "Recommended modules" for the chosen type, with "not installed" linking to Modules.
- [ ] (S5) `/admin/modules` → change the recommendations for "Hackathon" → the wizard and onboarding show the new list.

## 5. Storage and Drive backup (P6)

- [ ] Upload a payment proof / submission → stored under `tenants/{organizer}/events/{event}/…` in the `tenant-files` bucket; Files tab storage bar increases.
- [ ] Delete a file → storage bar decreases.
- [ ] With quota nearly full (lower the plan's storage_mb), the 90% banner appears; in enforce mode an upload over quota is refused.
- [ ] Connect Google → "Back up to my Drive" → `Avoeline/{Event}/…` folders appear in Drive; a second run copies only new files.
- [ ] Registration and its confirmation email work with **Gmail connected but Drive not**.

## 6. Import v2 (P7)

Use the downloaded template.
- [ ] Rows with Unique ID import as new; re-import the same file with a changed phone → dry run shows "Update", QR and short code unchanged after commit.
- [ ] Duplicate Unique ID inside the file → that row refused with a reason.
- [ ] Hackathon event: rows with competition + team name/role → real teams created with the lead; team too large → refused.
- [ ] Paid event: import blocked until "already paid" is ticked.
- [ ] "Email team QR packs" → each lead gets one email with every member's QR (Mailpit).
- [ ] (S6) Import a file that creates 3 people, updates 2 (changed phone) and makes 1 team → Undo → the 3 are cancelled, the 2 have their old phone back, the team is gone. Edit one updated person by hand before undoing → that person is left alone and the message says so. A team that already has a submission is kept.
- [ ] (S6) Import 1,200 rows (template) → "Importing part 1 of 3…" → all 1,200 in, one batch; a team listed at rows 499–502 lands whole; Undo cancels all 1,200.

## 7. Email queue (P8)

- [ ] Import 150 people on a **free** plan (100/day) and send tickets → panel says some go today, the rest are scheduled; outbox shows tomorrow's sends.
- [ ] A live registration during that time still gets its confirmation immediately (reserve lane not used by the import).
- [ ] Bulk-approve 50 pending → 50 confirmation emails queued once; approving again does not resend within 24 h.
- [ ] `/admin/plans` → edit a plan, save without touching "Max recipients per send" → value kept.

## 8. Certificates (P10)

Set `CERTIFICATE_SIGNING_SECRET` locally.
- [ ] Editor → "Use your own design" → upload a 3508×2480 PNG → page becomes A4 landscape, design shows on the canvas.
- [ ] "Detect fields (AI)" (needs `GEMINI_API_KEY`) → suggestions listed; untick one; added fields land on the right spots.
- [ ] PDF upload is refused with "export the first page as PNG".
- [ ] Publish, issue to 3 attendees → each certificate PDF shows the design, a **scannable** QR (phone camera opens /verify), and the AVO- code if `{{verifyCode}}` is placed.
- [ ] `/verify/AVO-XXXXXX` and `/verify/{long code}` both say genuine, show issuer and "Signed by Avoeline and unchanged".
- [ ] Delete the event → `/verify/…` still says genuine with "the event has since been removed"; Download gives a plain PDF (no images).
- [ ] In SQL, change `recipient_name` on a verification row → refused by the trigger.
- [ ] A non-Latin name (Urdu, e.g. "محمد علی خان") and a Latin-extended one ("Łukasz Đorđe") download as PDFs with the letters joined and in the right order (S3).

## 9. Hackathon module (P11)

- [ ] Existing hackathon events (with competitions) still show Competitions/Tasks/Submissions/Scoreboard tabs.
- [ ] An event titled "… Hackathon" that is a normal conference with no competitions now shows **no** hackathon tabs.
- [ ] Overview → Hackathon card → Turn on (plan with hackathon_ops) → tabs appear. Without the module → "Get the Hackathon module" link instead.
- [ ] Add two competitions → Attendees → "Assign to competitions": by answer (map each answer) → people get the competition; ticket/QR unchanged.
- [ ] Tick "competes alone" → one-person teams created; those people disappear from "People with no team".
- [ ] Turn off → tabs and compete portal gone; turn on again → competitions, teams, scores are all still there.
- [ ] Organizer events list "Hackathons" filter follows the switch.

## 10. Check-in burst (load, local only)

- [ ] Seed a local event with ≥300 confirmed registrations, then:
  `APP_ENV=local CHECKIN_BURST_RESET=1 EVENT_ID=… npm run test:load:checkin`
  → `ok: true`, `wins` = distinct tickets, `errors` 0, p95 under 2 s. Report saved to `reports/load/checkin-burst.json`.
- [ ] Re-run with `SCANNERS=40 SCANS_PER_SECOND=10` and record where p95 crosses 2 s.

## Sign-off

Record failures in `docs/testing/full-qa-gaps.md`; the release gate in `release-readiness.md` stays NO-GO until §1–§9 pass on staging.
