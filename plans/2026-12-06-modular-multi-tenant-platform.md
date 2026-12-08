# Modular multi-tenant platform (installable paid modules)

Status: **draft — awaiting owner decisions (§13)** · Date: 2026-12-06 · Owner: Sheharyar Rana

## 1. Goal

Turn Avoeline from "one event product with plan-gated tabs" into a **core platform + installable modules**:

- Every tenant (organizer, vendor, department/club) gets the **Core** (account, events shell, attendees list, basic page).
- Everything else is a **module** the tenant installs from a Modules page, pays for, and can uninstall.
- Events get an **event type** (wedding, hackathon, concert, conference, corporate, awards, …) that only *recommends* modules — it never hard-wires features.
- Plans control **limits** (attendees, storage, emails, staff seats, events). Modules control **features**.

## 2. Current state (verified 2026-12-06)

| Area | Today | Gap |
| --- | --- | --- |
| Gating | `hasModuleAccess()` / `hasModuleAccessMany()` in `src/features/permissions/permissions.service.ts`; plan → `subscription_plans.included_modules`; `feature_overrides`; `org_module_access` for clubs | No per-tenant install, no per-module price, no limits beyond a 100 MB soft quota |
| Module keys | Fixed lists in `src/features/permissions/moduleKeys.ts` | Keys are tab-shaped (`sponsors_basic`, `hackathon_ops`), not product modules |
| Hackathon | `events.is_hackathon` flag | Should become "Hackathon module enabled on this event" |
| Import | `src/features/event_attendee/import/*` (Stage 8: template, undo, optional email) | No unique external ID contract, no team/competition import, no per-member QR mail-out |
| Files | Drive-first via `FileStore`, Supabase fallback 100 MB (`SupabaseStore.ts`) | Owner wants the reverse: Supabase tenant bucket first, Drive only on explicit backup |
| Email | Resend platform mail; organizer Gmail `gmail.send`; doc 18 send limits | Auth verification still sent by Supabase mailer; no plan-based email quota; no non-Gmail organizer domains |
| Live data | `LiveRefresh.tsx` (polling-style refresh) | No designed path for many simultaneous check-in devices |
| Signup | Fix for Google → attendee redirect is **in the uncommitted working tree** (plan 2026-12-05) | Needs live verification + attendee self-signup hidden |
| Payments | Manual JazzCash/Easypaisa with proof | Module add/remove needs proration + invoices |

## 3. Module catalog (v1)

Core is free and always on. Each row below is an installable module with its own key, price, and dependency list.

| Module key | Name | Depends on | Notes |
| --- | --- | --- | --- |
| `core` | Core (events shell, attendee list, public page, QR check-in basic) | — | Always installed |
| `registration` | Registration & Ticketing | core | Forms, tiers, offers, `getRegistrationState()`, import, QR tickets |
| `checkin` | Check-in & Ushers | registration | Multi-device scanning, checkpoints, live counts |
| `invites` | Invites & RSVP | core | Private/VIP/invite links, RSVP, plus-ones (weddings) |
| `certificates` | Certificates | registration | Template designer, import design, bulk issue, verification |
| `hackathon` | Hackathon | registration, teams | Competitions, phases/tasks, submissions, scoreboard, judges, CTF |
| `teams` | Teams | core | Team formation, team leads, team QR mail-out |
| `sponsors` | Sponsors | core | Sponsor list, tiers, public display, invoices |
| `agenda` | Agenda & Speakers | core | Day-wise agenda, speakers |
| `expenses` | Budget & Expenses | core | Income/expense ledger |
| `vendor_store` | Vendor Marketplace | core | Existing vendor store |
| `org_structure` | Departments & Clubs | core | Department → club hierarchy, delegated access |
| `ai_designer` | AI Designer | core | Gemini-backed design |
| `website_builder` | Website Builder | core | Custom event site |
| `email_domain` | Custom sending domain | core | See §8.3 |

Later candidates (mark **coming soon** on marketing, rule 11): `seating` (weddings/galas), `awards_voting` (nominations + voting), `networking`, `exhibitor_booths`, `streaming_links`.

### 3.1 Event types → recommended modules

| Event type | Recommended modules |
| --- | --- |
| Wedding | invites, checkin, (seating — soon) |
| Hackathon | registration, teams, hackathon, certificates, checkin |
| Concert | registration, checkin, sponsors |
| Conference | registration, agenda, sponsors, certificates, checkin |
| Corporate event | invites, agenda, checkin |
| Awards | invites, agenda, (awards_voting — soon) |
| Custom | none preselected |

Event creation shows the recommendations; uninstalled ones show "Install (Rs X/mo)" inline. `is_hackathon` is migrated to `event_modules` (§4) and kept as a generated/compat column until all readers move.

## 4. Data model (additive migrations only)

```
modules                (key PK, name, description, depends_on text[], price_monthly, price_yearly,
                        currency, is_active, audience: organizer|vendor|org, sort_order)
tenant_modules         (tenant_id, module_key, status: active|grace|removed, installed_at,
                        removed_at, grace_until, billing_item_id)   UNIQUE(tenant_id, module_key)
event_modules          (event_id, module_key, enabled, settings jsonb)  UNIQUE(event_id, module_key)
plan_limits            (plan_key, max_events_active, max_attendees_per_event, storage_bytes,
                        emails_per_month, emails_per_day, staff_seats, included_module_keys text[])
tenant_usage           (tenant_id, period_month, storage_bytes, emails_sent, attendees_peak, updated_at)
event_types            (key PK, label, recommended_modules text[], icon)
```

`tenant_id` = the paying account (organizer user, vendor user, or organization). A view `tenant_of(user)` resolves which tenant a user acts for, so department/club inheritance keeps working.

### 4.1 Access resolution (replaces plan-only check)

`hasModuleAccess(tenantId, key, eventId?)` becomes:

1. deny override → false
2. grant override → true
3. module included in plan OR `tenant_modules.status in (active, grace)` → continue, else false
4. all `depends_on` modules pass
5. if `eventId` given: `event_modules.enabled` for that event (auto-true when installed, organizer can switch off per event)

Same signature for callers; `hasModuleAccessMany` keeps the one-wave batching. Result cached per request (already `react.cache`) and per tenant in Redis for 60 s, invalidated on install/remove (§9).

### 4.2 Limits

`assertWithinLimit(tenantId, 'attendees' | 'storage' | 'emails' | 'events' | 'staff', delta)` — one server helper, called by registration, import, upload, email queue, event create, staff invite. Exceeding shows an upgrade prompt, never silent failure.

## 5. Shared data, not syncing

The owner's "sync attendees from registration into hackathon / certificates" is solved by **design, not by copy jobs**:

- One `registrations` row per person per event is the single source of identity (name, email, unique ID, QR token, short code).
- Hackathon tables (`competition_entries`, `team_members`, `submissions`, `scores`) store `registration_id` foreign keys only.
- Certificates recipients = a query over registrations (+ team/competition/score filters).
- Installing Hackathon later on an event that already has registrations: an **"Assign to competitions"** wizard maps existing registrants to competitions/teams (by form answer, import column, or manually). No duplication, so nothing drifts.
- Uninstalling a module never deletes registrations.

## 6. Import with unique identifiers and QR

### 6.1 Template contract (CSV/XLSX)

Required: `full_name`, `email`. Optional: `external_id` (organizer's unique ID — roll no., ticket no.), `phone`, `ticket_tier`, `notes`, any custom columns → stored as answers.

Hackathon template adds: `competition`, `team_name`, `team_role` (`lead`|`member`), `team_external_id`.

Rules:
- Uniqueness per event on `external_id` if given, else lower(email). Re-import = upsert (update, no duplicates), with a dry-run preview showing *new / updated / invalid* rows before commit (extends Stage 8 undo).
- Each registration gets a long ticket token (QR) + `AVO-XXXXXX` short code (rule 10). QR rendered on demand (rule 5).
- Team rows group by `team_external_id` or `(competition, team_name)`; first `lead` becomes team lead.
- Import respects `max_attendees_per_event` limit.

### 6.2 Output

- List view: participant-wise and team-wise, filters by competition/tier/check-in status.
- Email actions: "Send QR to each attendee", "Send team QR pack to team lead" (one email containing all members' QR codes), both via the email queue (§8).

## 7. Storage: tenant bucket first, Drive on demand

**This replaces product rule 6** (Drive-first). Needs owner sign-off (§13).

- One private Supabase bucket, objects under `tenants/{tenant_id}/events/{event_id}/{kind}/…`. Public images stay in the public bucket, also tenant-prefixed and compressed.
- Quota per plan (`plan_limits.storage_bytes`). Usage tracked in `tenant_usage.storage_bytes`, updated by a trigger on `storage.objects` insert/delete (exact, no scans). Uploads go through signed upload URLs issued only after `assertWithinLimit('storage', size)`.
- **Drive backup**: nothing goes to the organizer's Drive until they connect Google and press *Back up to my Drive* (per event or whole tenant). A background job copies to `Avoeline/{Event name}/{Attendees|Payments|Submissions|Certificates|Exports}/…`, records a manifest, and can be re-run incrementally.
- **Event deletion**: deletes the event's storage prefix and rows in a background job, after a 7-day undo window. Certificate verification records survive (§10.3).
- Drive Picker / "API developer key is invalid" becomes non-blocking (only needed for backup).

## 8. Email

### 8.1 Platform mail and auth verification from aroxes.com

- Auth emails (verify, magic link, reset) move off Supabase's default mailer. **Recommended:** Supabase *Send Email Hook* → our route → Resend with branded templates from `welcome@aroxes.com` / `notifications@aroxes.com`. Alternative with zero code: set Supabase Auth custom SMTP to Resend's SMTP. (This is platform mail, so it does not break rule 1's "no SMTP" for organizer mail.)
- **Spam is a DNS problem, not an alias problem.** Hostinger aliases are fine for *receiving* (info@, support@) but sending must go through Resend with aroxes.com verified: SPF include for Resend, DKIM CNAMEs, DMARC `p=none` → `quarantine` after 2 clean weeks, and a dedicated subdomain like `mail.aroxes.com` for bulk. Aliases needed: `welcome@`, `notifications@`, `events@`, `billing@`, `no-reply@`, with Reply-To `info@`.

### 8.2 Organizer bulk email limits

- All organizer mail goes through a **queue** (`email_jobs`), never sent inline.
- Per-tenant caps = min(plan `emails_per_day`, provider cap: Gmail ~400/day, Workspace ~1,500/day, 30/min), keeping 20% reserve for time-sensitive mail (doc 18).
- For 1,000+ recipients the composer shows: *"Will send 400 today, 400 tomorrow, 200 on Dec 9"*, with a progress bar and pause/cancel.
- Plan `emails_per_month` meters total organizer sends; overage blocks with an upgrade prompt.

### 8.3 Organizer custom domains (non-Gmail)

| Organizer mailbox | Method |
| --- | --- |
| Google Workspace on own domain (e.g. `events@acme.com`) | Already works — same Gmail `gmail.send` OAuth |
| Microsoft 365 / Outlook | Add Microsoft Graph OAuth with `Mail.Send` (new connector) |
| Any other (Hostinger, Zoho, cPanel) | `email_domain` module: organizer adds 3 DNS records, we verify the domain in Resend and send *as* their address. Higher limits than Gmail, no password stored |

SMTP with stored passwords stays unsupported.

## 9. Live data, check-ins, and the VPS

Target: many scanners and organizer phones at once, few DB writes, live counts.

- **Check-in write path:** one RPC `checkin_scan(token, checkpoint_id, device_id, scanned_at)`; `UNIQUE(registration_id, checkpoint_id)` makes double scans idempotent (returns "already checked in at 10:42 by Gate 2"). One write per scan, no read-modify-write races.
- **Offline-tolerant scanner:** the scanner caches the event's token→name list (signed, per device), validates locally, and queues scans; it flushes in batches (`checkin_scan_batch`) when online.
- **Live counts without polling the DB:** counters kept in Redis (`INCR` on successful scan) and pushed via Supabase Realtime *Broadcast* (not Postgres Changes) to dashboards; Postgres stays the truth, Redis rebuilt from it on restart.
- **Scoreboard:** recompute on score/review events only, store snapshot, broadcast diff; replaces `LiveRefresh` polling.
- **Hostinger KVM 4 VPS (decided 2026-12-06): host the whole app.** One `docker compose` stack:
  - `web` — Next.js `output: "standalone"` build, 2 replicas behind the proxy for zero-downtime deploys.
  - `proxy` — Caddy (automatic HTTPS for avoeline/aroxes domains + organizer custom event domains later).
  - `redis` — cache, rate limits, live counters, queue backend (append-only persistence on).
  - `worker` — email queue, Drive backup, import, storage cleanup, scoreboard recompute, scheduled jobs (replaces Vercel cron).
  - Supabase stays managed (DB, Auth, Storage, Realtime) — not self-hosted.
  - Deploy: GitHub Actions builds the image → pushes to GHCR → SSH `docker compose pull && up -d` with health check and automatic rollback.
  - Ops: UFW (80/443/SSH only), SSH keys only, fail2ban, unattended security upgrades, nightly VPS snapshot, uptime monitor + log shipping, secrets in a root-only `.env` (never in the image or repo).
  - Next.js specifics to re-check on this Next version (`node_modules/next/dist/docs/`): image optimization (`sharp`) on self-host, ISR/cache handler (use Redis cache handler so replicas share cache), middleware, and env at runtime vs build.

## 10. Certificates

### 10.1 Template JSON (stored in Supabase)

Existing JSON template format (`src/features/certificates/layout.types.ts`) stays the single format. Add `version` and a `background` asset reference.

### 10.2 Import organizer's design

1. Organizer uploads a PNG/JPG/PDF of their design (first page rasterized, compressed).
2. Optional *Detect fields*: Gemini vision proposes placeholder boxes where it finds text like "Name", "Date", "{{name}}" — organizer confirms.
3. Organizer drags fields (name, event, competition, rank, date, QR/verify code) in the existing designer → saved as template JSON for that event.
4. PDFs rendered on demand (rule 5).

### 10.3 Verification that survives deletion

- On issue, store a tiny immutable row in `certificate_verifications`: `code` (AVO-…), `recipient_name`, `event_title`, `issuer_name`, `issued_at`, `template_snapshot_hash`, `payload_hash` (SHA-256 of canonical JSON), `signature` (HMAC with a server key). ~300 bytes each.
- Public `/verify/{code}` reads only this row → "Valid — issued to X for Y on Z by W". Works after the event, its files, and its storage are deleted.
- Optional: keep a compressed `render_payload` (template JSON + data, a few KB, no images) so a verified certificate can still be re-downloaded; background images are dropped after deletion and a plain verified layout is used.

## 11. Signup, onboarding, plans, pricing flow

- **Self-serve signup = Organizer or Vendor only.** Attendee signup hidden from UI; attendees get accounts implicitly on registration (magic link). Existing attendee portal stays.
- Google signup keeps chosen role through OAuth (`?role=` + intent cookie — in working tree, plan 2026-12-05) and always routes organizer/vendor to their setup wizard until the profile is complete. **Verify live before building on it.**
- Onboarding wizard: role → profile (personal + org details) → event types you run → recommended modules → plan → payment (manual proof for now) → dashboard.
- **Modules page:** catalog cards, installed state, price, dependencies ("Hackathon needs Teams — install both for Rs X"), install / remove buttons.
- **Install:** creates `tenant_modules` row (status `pending_payment` until proof approved, or `active` immediately on trial), prorated line item for the rest of the cycle.
- **Remove:** status `grace` for 30 days (read-only, data kept, no new charges next cycle), then `removed`; data purged per §7 after an export prompt. Re-install within grace restores everything.
- **Plan upgrade/downgrade:** limits change at once on upgrade; downgrade blocked if current usage exceeds the new limits (shows what to reduce).

### 11.1 Draft plan limits (numbers for the owner to set)

| | Free | Basic | Pro | Business |
| --- | --- | --- | --- | --- |
| Active events | 1 | 3 | 10 | Unlimited |
| Attendees / event | 100 | 500 | 2,000 | 10,000 |
| Storage | 500 MB | 5 GB | 20 GB | 100 GB |
| Organizer emails / month | 300 | 3,000 | 15,000 | 50,000 |
| Staff seats | 2 | 5 | 15 | 50 |
| Included modules | registration | registration, checkin, invites | + teams, agenda, sponsors | + certificates |
| Add-on modules | paid each | paid each | paid each | discounted |

Per-module monthly prices: owner to set in `modules.price_monthly` (admin UI, not code).

## 12. Delivery phases (each a separate plan file + PR)

| # | Phase | Ships |
| --- | --- | --- |
| P0 | Verify & commit current branch | **Code done 2026-12-06** — attendee self-signup already hidden (organizer/vendor only); Google role fix extended to completed-attendee accounts; 2026-12-05 work committed. Owner live check pending |
| P1 | Auth email from aroxes.com | **Code done 2026-12-06** — `/api/auth/email-hook` (Standard Webhooks verify) → Resend; `welcome@` signup/invite, `no-reply@` reset/magic link/email change/codes; no archive Bcc on auth mail; setup + DNS checklist in `docs/email-platform-setup.md`. Owner: enable hook in Supabase + set secret |
| P2 | Module registry | **Code done 2026-12-06, migration awaiting owner apply** — `supabase/migrations/20261206120000_module_registry.sql`: `modules` (catalog seeded with the 23 existing ModuleKeys — no renames), `tenant_modules`, `event_modules` (hackathon backfill by format/type, never title), `event_categories.recommended_modules` (event types = existing formats + wedding/hackathon/concert/conference/corporate/awards). Resolver: active/grace install widens access after overrides/club, before plan; deny still wins. Dependencies stored, enforced at install (P4) so nothing is revoked. `hasEventModuleAccess`, event create + duplicate write `event_modules`. Switching `isHackathon()` readers to `event_modules` deferred to P11 |
| P3 | Plans & limits | **Code done 2026-12-06, migration awaiting owner apply** — `20261206130000_plan_limits.sql`: `plan_limits` table (separate so a failed read never breaks /plans) + draft §11.1 numbers, new inactive `basic` plan. `checkPlanLimit` enforced on event create/duplicate, public registration (`plan_limit` refusal), attendee import (whole batch). `PLAN_LIMITS_MODE` warn (default) / enforce / off. Admin plan editor edits limits. Email caps reuse existing `email_*_cap`. Storage enforcement → P6, staff seats → later, `tenant_usage` → P6/P8. See `docs/plan-limits.md` |
| P4 | Modules page + billing | **Code done 2026-12-06 (no migration)** — `/organizer/[id]/modules`, `/vendor/[id]/modules`: cards (included/active/grace/pending/available/needs dependency/not on sale/coming soon), monthly/yearly toggle, PKR or USD by `users.country`. Install → manual payment screenshot → `payments` (subscription, reference_type `module`, reference = tenant_modules row) → existing Admin → Billing pending approve/reject (module branch never touches onboarding). Each purchase is its own term (no proration needed); renew extends from term end; access stops 7 days after term end. Remove → grace until term end, data kept; restore within grace is free. Dependencies enforced at install. `/admin/modules` sets prices/active/coming soon/deps. Not yet: renewal reminder emails, org (club) installs, read-only mode during grace |
| P5 | Onboarding + event types | **Code done 2026-12-06, migration awaiting owner apply** — `20261206140000_organizer_event_types.sql` (`organizer_profiles.event_types`). Organizer setup: Email → Profile → **Events** (multi-select event types, skippable) → Plan, where the plan covering most recommended modules is highlighted (ties → cheaper; replaces the hard-coded "pro" highlight). Event wizard Basic step shows "Recommended modules for this event type" (on / not installed + link to Modules). Event types are admin-managed formats (`recommended_modules`); editing recommendations in /admin/categories not yet built |
| P6 | Storage rework | **Code done 2026-12-06, migration awaiting owner apply** — `20261206150000_tenant_storage.sql`: private `tenant-files` bucket, `organizer_profiles.storage_bytes_used` + atomic `add_storage_usage()` (backfilled), `drive_backups`. `fileStore.put` writes only to `tenants/{org}/events/{event}/{kind}/…` (no expiry, no Drive); delete gives space back; one quota (plan_limits.storage_mb) for media + files, warn/enforce mode. Drive gates removed from registration, publish, emails — Gmail-only (`assertOrganizerGmail`), which also fixes registration emails silently skipped when Drive was missing. Auto-promotion to Drive off; certificate Drive archive opt-in. Files tab: storage bar + "Back up to my Drive" (first batch inline, `/api/cron/drive-backup` continues, incremental). Drive-health banners replaced by a ≥90% storage warning. Not yet: public images (media bucket) in backups, event-deletion cleanup (events are archived, never hard-deleted), vendor storage |
| P7 | Import v2 | **Code done 2026-12-06 (no migration)** — Unique ID column + upsert (re-import updates, QR kept), dry-run shows New/Update/errors and Competition · Team; hackathon columns (competition, team name/role/ID) create real hackathon teams with lead; template with How-to-fill sheet; paid events importable after "already paid" confirmation; team QR pack email to leads or one per attendee. Not yet: undo does not remove created teams or revert updates; existing teams are never modified by import; >500 rows needs batches |
| P8 | Email queue v2 | **Code done 2026-12-06, migration awaiting owner apply** — most of the queue already existed (doc 18: outbox, caps, 20% reserve, multi-day schedule, dedupe, suppressions). P8: `20261206160000_email_caps_v2.sql` caps per §11.1 (free 300/mo · 100/day · 100 per send; basic 3k · 500 · 500; pro 15k · 1.5k · 2k; enterprise 50k · 1.5k · 5k). `queueTicketEmails` routes import emails, team packs (bulk lane `import_ticket`, rendered as the ticket email via `renderKind`) and bulk approvals (time-sensitive lane) through the outbox instead of inline sends; admin form keeps saved max-per-send |
| P8b | Microsoft 365 + custom domains | Decided 2026-12-06: later. Microsoft Graph `Mail.Send` connector once the owner registers an Entra app; organizer custom domains via a **separate** Resend account (protects aroxes.com reputation; check its domain limits) |
| P9a | VPS hosting cutover | Docker stack, Caddy, CI deploy + rollback, Redis cache handler, staging on same VPS (separate compose project), DNS cutover from Vercel |
| P9 | Live infra on VPS | Redis + workers, check-in RPC/batch, offline scanner, broadcast counters, scoreboard snapshots |
| P10 | Certificates v2 | **Code done 2026-12-06, migration awaiting owner apply** — `20261206170000_certificate_verifications.sql` (immutable, no FK, backfilled). AVO- code per certificate (`{{verifyCode}}`), sealed record (payload SHA-256 + HMAC with `CERTIFICATE_SIGNING_SECRET`, template hash, image-free render payload); `/verify` works by long or AVO- code and after event deletion (plain PDF from the record); revocation synced. Real QR + images + background in PDF. Editor: upload own design (PNG/JPG/WebP → compressed, quota) + optional Gemini field detection confirmed by organizer. Not yet: PDF design upload (export PNG), revoke button in UI, custom fonts in PDF, non-Latin names in PDF (standard fonts) |
| P11 | Hackathon as module | **Code done 2026-12-06, migration awaiting owner apply** — `20261206180000_hackathon_module_flag.sql`: backfills `event_modules.hackathon_ops` for events that have competitions; `events.hackathon_enabled` mirror kept in sync by trigger. `eventIsHackathon` = event_modules row → mirror → legacy (format/type/competitions; title matching removed). Overview card turns Hackathon on/off per event (needs the module; off hides tabs/portal, keeps data). Attendees → "Assign to competitions": pick people or route by a registration answer, optional one-person teams. Participant portal already keys on registrations (teams store registration ids). Not yet: hackathon tabs not plan-gated for events already on; only the owner can toggle |
| P12 | QA + load | **Code done 2026-12-06 (no migration)** — `npm run test:unit` green end to end for the first time (561 tests): C6 boundary fixed via `connections/server/googleFacade.ts`, `server-only` stub + placeholder env for unit runs. Check-in write extracted to `checkInWrite.ts` (action + harness share it); `npm run test:load:checkin` burst harness (20 scanners × 5/s, double scans, exactly-once verdict, local Supabase only — refuses prod/cloud). Doc 25 matrix extended per module (`docs/testing/test-matrix.md`) + manual click-through `docs/testing/p12-module-qa.md`. Not yet: harness run (needs local stack), k6 HTTP check-in after P9, staging runs, Unicode/Urdu PDF fonts |

P0–P2 are prerequisites; P3–P11 can then run largely in parallel by area.

### 12.1 Order decided 2026-12-07

Stabilize first → mobile API + Flutter app (separate private repo) → deploy (P9a/P9 on AWS, $100 credits, free plan ends 2027-06-06; launch EC2 only when ready).

| # | Stabilization item | Source |
| --- | --- | --- |
| S1 ✅ | Re-verify the 7 known bugs in `docs/PROJECT_CONTEXT.md` §4 (attendee list shows organizer, "Closed" before open, public upload errors, Drive Picker key, live scoreboard, double title, capacity/staff duplicates) and fix any still present | PROJECT_CONTEXT §4 |
| S2 | Owner runs `docs/testing/p12-module-qa.md`; fix every ❌ | P12 |
| S3 ✅ | Non-Latin (Urdu) names in certificate PDFs — done 2026-12-07: text the standard fonts cannot encode is shaped by sharp/Pango with bundled Noto Sans + Noto Naskh Arabic (`assets/fonts`, OFL) and embedded as a 288-dpi image; without the rasterizer it folds to safe characters instead of throwing | P10 gap |
| S4 ✅ | Module follow-ups — done 2026-12-07 (no migration): daily `/api/cron/module-renewals` emails (7 days, 1 day, term ended, now read-only; once per stage via platform_alerts); club (`/clubs/[id]/modules`) and department (`/department/modules`) installs on `tenant_modules.org_id`, department installs reach its clubs; read-only for 30 days after a module lapses (`getModuleAccessLevel` full/read/none, `assertEventViewer` for reads) — applied to Hackathon: tabs, pages and portal visible with a banner, every organizer and participant write refused; hackathon tabs and portal now follow plan access; staff with hackathon:manage can switch Hackathon on/off. Not yet: read-only for other modules (certificates, vendors show the locked panel), ticket-page task view has no banner (writes still refused) | P4/P11 gaps |
| S5 ✅ | Done 2026-12-07 — migration `20261207120000_vendor_storage.sql` awaiting owner apply. `/admin/modules` → "Recommended modules per event type" (checkboxes per active format → `event_categories.recommended_modules`). Staff seats (`plan_limits.staff_seats`) enforced on every way into an organizer's event-staff teams (new team lead, add members, join by code, hire applicant, onboard without account): distinct people across all staff teams, organizer never counts, same PLAN_LIMITS_MODE warn/enforce. Vendor storage: `vendor_profiles.storage_bytes_used` (backfilled from the media bucket), `add_storage_usage` meters vendors too, uploads checked against the vendor plan's `storage_mb` instead of the organizer Free limit. Not yet: vendor storage bar in the vendor UI; seat usage shown on the Teams page | P3/P5/P6 gaps |
| S6 ✅ | Done 2026-12-07 — migration `20261207130000_attendee_import_batches.sql` awaiting owner apply. Each import writes an `attendee_import_batches` row (created registrations, created teams, before-snapshot of every updated registration). Undo deletes the import's teams (keeps teams with submissions/completions), cancels created registrations, restores updated registrations untouched since (updated_at check), records `undone_at` + summary; imports made before the migration still undo via the old extra marker. Files up to 5,000 rows: whole-file preview, then team-safe chunks of ≤500 committed into one batch (`chunkImportTable`), only preview-accepted rows sent | P7 gap |
| S7 ✅ | Done 2026-12-07 (no migration): ESLint errors 270 → 0 in 81 files; CI lint step is now blocking. Raw DB/JSON rows typed with the one sanctioned loose type `src/lib/dbRow.ts` (`DbRow`/`DbValue`), callbacks left to inference so pages pick up `BookingData` etc.; `catch (err)` + `instanceof Error`. setState-in-effect → `src/lib/useKeyChange.ts` (adjust state during render) or derived values; one documented exception (hackathon task search → scroll). Also fixed on the way: vendor counter-offer action now re-reads the booking and checks the caller is its vendor. 162 warnings remain (unused vars, `<img>`), not blocking | `npm run lint` |
| S8 (pass 1 ✅) | Flow polish, pass 1 done 2026-12-07 (code walk, no migration): dashboard "Getting started" checklist from real data (Gmail → first event → publish → first sign-up → check-in → certificates; replaces the connections card that called shipped Drive/Calendar "soon"); drafts can finally be published from the event page (Publish button + same legal acceptance as the wizard — before, a draft could never go live); publish page says "Draft saved" for drafts, "Unlimited" capacity, no share link for drafts, Gmail warning that says when sign-ups are refused (paid / uploads / teams) vs just not emailed, access check added; Overview shows one next step (publish / share / check in / certificates). Pass 2 after S2 findings: registration → email → check-in on a real staging run | owner |

### 12.1b Website gaps (decided 2026-12-07: website first, then Flutter, then AWS)

| # | Item | Status |
| --- | --- | --- |
| S9 | Leftover "not yet" items: certificate **Revoke** button (also flips the sealed /verify record); vendor storage bar (Services always, dashboard ≥90%); **Staff seats** tile on Teams; read-only after a lapse for **Certificates** and **Vendor Store** (shared `ReadOnlyModuleBanner`, pages via `assertEventViewer`, tabs stay, writes refused); read-only banner on the ticket-page task view; Drive backup also copies the event's public images (banner, gallery, speakers, sponsor/partner logos, competition images) — migration `20261207140000_drive_backup_media.sql` | ✅ coded 2026-12-07, migration awaiting owner apply |
| S10 (pass 1 ✅) | Lint warnings 162 → 0 (unused imports/code removed; `console` allowed only in scripts/tests/e2e; `_` prefix = intentionally unused; invalid `aria-disabled` on a form removed; remaining `<img>` documented — blob previews, signed links, any-host organizer URLs); browser-tab titles on every organizer page ("Attendees · <event> ", "Dashboard · Avoeline" — before, all 69 pages read the same) | ✅ 2026-12-07 |
| S11 (code part ✅) | Browser-tab titles for vendor (template), department, club and admin pages (43 more); loading skeletons for every remaining organizer/vendor/club route (Forms, Modules, Connections, Email batches, Library, booking details, vendor profile, Ushers, Designer, AI chat, Email); table overflow audit (all wide tables already scroll on phones). Visual part (spacing, empty states, phone widths) still needs a running app on local or staging | code ✅ 2026-12-07; visual waiting on an environment |

### 12.1c Module isolation + UI kit/theme (decided 2026-12-07)

Standard: `docs/architecture/modules.md`. Keep `src/features/<module>` paths; modules talk through public APIs; cross-module relations are backend link tables.

| # | Item | Status |
| --- | --- | --- |
| A | Standard doc; `module.ts` manifest + generated `index.ts`/`server.ts`/`ui.ts` for all 41 folders (`npm run modules:generate`, catalog in `scripts/modules/module-catalog.mjs`); `npm run check:modules` in `test:unit`/CI with baseline (1,490 known violations: 595 module→module, 895 app/lib/services→module internals) — new ones fail | ✅ 2026-12-07 |
| B | Manifest-driven shell: event tabs (`eventTabs`), Overview module cards (`overviewCards`: recent registrations, speakers, certificate, hackathon switch — each card now lives in its module), organizer sidebar (`organizerNav`); registry `src/app/_shell/moduleRegistry.generated.ts`; pure builder `src/lib/moduleShell.ts` tested against the old hard-coded lists. Dashboard widgets need nothing (all dashboard-owned). Baseline 1,490 → 1,487 | ✅ 2026-12-08 |
| C | Boundary violations 1,483 → 44: `npm run modules:fix-imports` rewrote ~470 files to public files; generator classifies transitively, keeps exports, new `actions.ts` (server actions callable from client), `server/` folders server-only, `files` index split; CI adds client-graph check (no server code reachable from `use client`) and cycle-hazard check (barrels made one 122-file cycle; no load-time use inside it); legacy certificate facades in src/services removed | ✅ 2026-12-08 |
| C2 | Last 44 (client code using other modules' components/logic — barrels would grow the browser bundle): add `"sideEffects"` to package.json, verify with a local `next build`, rewrite, then `--strict`; move `src/services/{event,registeration,user}` into modules | after Docker |
| D | Migration `20261209120000_link_tables.sql`: `hackathon_team_members` (+role/track/event, unique), `event_staff_assignment_members`, `registration_group_members`; backfill + sync triggers from today's arrays/JSON; reads moved (teamsForRegistration, import rosters, staff assignments incl. public preview + mobile API via teams module, group members incl. event stats via groups module). Tested on PGlite (19 checks, idempotent) | ✅ 2026-12-09 (migration to apply) |
| D2 | 1) Owner runs read-only `supabase/tests/verify_link_tables.sql` after applying D and shares the output; 2) registration model reads hackathon/group role from link tables (affects seat counting, so only on verified data); 3) writers → link tables; 4) drop arrays/JSON + triggers (separate approval) | waiting on verification |
| E | `COMING_SOON_MODULE_KEYS` (Ushers, AI Designer, Sponsor Invoicing, Website Builder, API Access, vendor Event Marketing, vendor Analytics): Coming soon on Modules page / plans comparison / plan editor / profile, not recommended, no sidebar item, pages show ComingSoonModulePanel; migration `20261208120000_phase_e_coming_soon.sql` syncs `modules.coming_soon` + Vendor Pro wording. Gates: Access + Sponsors tabs `gated` → server-side via generated `EVENT_TAB_GATES` (ownership.ts), sponsors actions + invite links + pages check; AI Planner = new `ai_planner` module, page gated, action now requires sign-in + module + rate limit (was unauthenticated, spent the platform Gemini key); prompt no longer claims virtual events. Generator: curated tails kept; service-importing files classed server (`can` etc. left index.ts) | ✅ 2026-12-08 (migration to apply) |
| U | One theme source `src/styles/theme.tokens.json` (palettes + product + marketing, light/dark, contrast rules) → generated `theme.css`; `npm run theme:apply -- DESIGN.md \| #hex` re-hues the brand and checks contrast; `theme:check` in CI (fixed: dark marketing buttons were 3.77:1). One UI kit: `src/components/ui` merged into `src/shared_components/ui` (52 files); new `Heading`/`Eyebrow`/`Muted`/`PageShell`; 149 headings, 8 labels, 18 page wrappers converted; `check:ui-kit` baseline (462 hand-written copies) in CI. Guide `docs/architecture/theme.md` | ✅ 2026-12-08 |
| U2 | Burn the UI-kit baseline down (240 card boxes, 138 label variants, 78 headings, 6 wrappers) — after the Docker visual review so each batch is looked at | planned |

### 12.2 Mobile API (after stabilization)

| # | Item | Status |
| --- | --- | --- |
| M1 | `/api/v1` foundation + scanner and ticket endpoints (`docs/mobile-api-v1.md`): Supabase access token as Bearer (`bearerActor.ts`, request-scoped, so every existing owner/staff check applies unchanged); `/version`, `/me`, `/me/tickets` (signed QR token, rendered by the app), `/events`, `/events/{id}` (+counts), `/events/{id}/attendees`, `POST /events/{id}/checkins` (shared `lookupAndCheckIn` with the web lookup bar — atomic, double-scan safe) | ✅ 2026-12-07, no migration |
| M2 | Align with the Flutter app (separate private repo — needs access): field names, sign-in flow, ticket screen; organizer scanner screens | waiting on repo access |
| M3 | Offline scanner batch + Realtime counters (with P9) | planned |

## 13. Owner decisions

Decided 2026-12-06:
- **Storage:** Supabase tenant bucket first, Drive only on explicit backup — CLAUDE.md rule 6 updated.
- **Payments:** manual JazzCash/Easypaisa proof for modules and plans; module activates on admin approval (or immediately on trial). Online gateway later.
- **Hosting:** whole app on the Hostinger KVM 4 VPS (§9); Supabase stays managed. Adds phase **P9a** below.
- **Currency:** PKR and USD — `modules` and `plan_limits` prices carry both `price_pkr` and `price_usd`; currency chosen by billing country (PK → PKR, else USD), never by client input.

Still open:
1. Plan limit numbers (§11.1 draft) and per-module prices in PKR and USD.
2. Removal grace period (30 days proposed) and event-deletion undo window (7 days proposed).
3. ~~Sender addresses~~ — decided: welcome@, notifications@, events@, billing@, no-reply@ (aroxes.com verified in Resend).
