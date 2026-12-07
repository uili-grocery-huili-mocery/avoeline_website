# Avoeline — Project Context (handoff)

Owner: Sheharyar Rana (UMT CS graduate, event organizer, CTO at Largify Solutions, founder of Aroxes). Avoeline is an event/hackathon management SaaS by Aroxes; sister product Distroline. Built in Cursor with ready-made prompts; these docs are the source of truth.

## 1. History in brief
1. Specs and Word docs for the modular platform (SaaS owner, department, club, organizer, networking/badges, hackathon, ushers, vendor store).
2. Started on Firebase; schemas redone and migrated to **Supabase** (no data migrated).
3. Events and hackathons merged into one entity with an `isHackathon` flag.
4. Repeated screenshot-driven UI fix rounds (overview, attendees, staff, access, sponsors, competitions, phases/tasks, teams, scoreboard).
5. Email architecture: Resend for platform mail; organizer mail via their connected Google account.
6. Connections module (Google OAuth), send limits and scheduling.
7. Offers, certificates, public page redesign, Drive-first storage.
8. Marketing site, brand bible, audit, testing and load program, theme rollout.

## 2. Key decisions
- **Email:** platform → Resend (notifications@/events@/billing@aroxes.com, Reply-To info@aroxes.com). Organizer-initiated → Gmail `gmail.send` of the organizer. SMTP unsupported. Gmail free ~400/day, Workspace ~1,500/day, 30/min; keep 20% reserve for time-sensitive mail; scheduled batches. Resend free: 3,000/month, 100/day.
- **Google scopes:** `openid email profile`, `gmail.send`, `calendar.events`, `drive.file` only. Testing mode limits (100 users, 7-day refresh tokens); `gmail.send` and `calendar.events` are sensitive scopes needing verification.
- **Storage:** public images in Supabase; private files in the organizer's Drive via `FileStore` with Supabase fallback; QR and certificate PDFs rendered on demand.
- **Offers:** one per registration, public/private, eligibility by code or email domain, scope event/competition/tier.
- **Registration state:** `getRegistrationState()` is the single source.
- **Privacy:** registration data belongs to the organizer; only opt-in consent for platform marketing; no hidden attendee export.
- **Collaborators** are non-paying organizations, not dashboard-access roles.
- **Attendee import** supports free and paid events (doc 26 overrides doc 23).
- **Removed features:** online mode, mentors, announcements, judging rubric, leaderboard tab, competitors tab, competition-type dropdown, roster lock/submission deadline fields.

## 3. Event module overhaul (latest request, doc 22)
- Overview: dates, hackathon ticket variables per competition price, map link at creation, hide "seats left" when unlimited.
- Attendees: exports (team-wise, participant-wise), Google Sheets link/sync, Drive-based uploads, per-participant QR, team-lead email with all members' QR codes, check-in details, working compose checkboxes.
- Team tab syncs from the global team; recruitment and access management live in the right-bar team tab.
- Access tab: full flow for public/private/invite/hybrid/VIP, whitelist, invite links, tiers and promos shown on public page, compose option.
- Agenda by day with timed items; Speakers OK; Sponsors shown as list with details on public page; Expenses with real income/expense calculations.
- Competitions: judge invites by email with accepted-invite tracking; removals listed in section 2; competition details and per-competition registration close on the public page.
- Phases & tasks per competition with link/file submission; Submissions list with timestamps; Scoreboard with team, points movement, phases/tasks completed.
- Certificates go to organizer Drive and email with Drive or website download link.
- Files tab flow to be explained; fix "API developer key is invalid" on Drive connect (Picker needs a valid browser API key and app ID in the Google Cloud project).

## 4. Known bugs (from screenshots), re-checked in S1 (2026-12-07)
- ✅ Attendee list shows organizer account instead of registrant: assign panel, leftover teams, certificate recipients and certificate emails now use the registration snapshot first (`registrantIdentity`).
- ✅ "Closed" shown before registration opens: already fixed; every surface goes through `getRegistrationState`, which returns `not_open` before any closed check (covered in publicEvent.logic tests).
- ✅ "Event not found" / "Invalid input" on public uploads; "That upload folder is not allowed": already fixed; `/api/uploads/proof` uses the shared registration gate (a non-existent `schedule` column select was the cause) and plain-language errors; the folder message no longer exists.
- ⚙️ Drive Picker "The API developer key is invalid": configuration, not code. Set `GOOGLE_PICKER_API_KEY` / `GOOGLE_PICKER_APP_ID`, enable the Picker API and allow the site's referrers on the key (docs/connections-picker-setup.md).
- ✅ Live scoreboard not working: the organizer scoreboard was hidden behind the participant "Live scoreboard" switch (off by default). Organizers now always see it; the switch only controls the participant tab.
- ✅ Double title: the thumbnail also printed the title next to a separate title on the department events table, department club page, tenures and the moderation modal; the attendee header label no longer repeats "My events".
- ✅ Capacity: Overview, public page and My Events now share one occupancy rule (`occupancyCount`, `eventAllowsGroups`).
- ✅ Duplicate Staff rows: the same person as an account row and an email invite is shown once (`dedupeTeamMembers`); join-by-code claims the invite row; removal clears both; staff save de-duplicates team ids.
- ✅ Hint usage: reveals are saved with a compare-and-set (no lost writes) and record when and by whom; accepted file/link submissions now take the hint penalty too (reviewer-set points still win).

## 5. Document index (in /docs or repo root as placed)
- 00–08: index, SaaS owner, department, club president, organizer gating, networking/badges, hackathon participant/organizer config, build flow.
- Avoeline_Supabase_Complete_Schema, Firebase_to_Supabase_Prompt, Cursor_Build_Sequence.
- 10 / 11: unified events + hackathon spec (11 is source of truth; Part 6 = open bugs).
- ENGINEERING_RULES.md — security, DB, performance, code standards, Definition of Done.
- 12 update batch prompts · 13 schema optimization · 14 Aroxes brand prompts.
- 15 email setup · 16 email v2 (platform-only + organizer connect) · 17 connections · 18 send limits and scheduling.
- 19 marketing website · 20 brand and content bible · 21 full audit.
- 22 event module overhaul · 23 fixes (wizard, public page, attendees, emails, connections) · 24 certificates, access, offers, public page.
- 25 testing and load program · 26 theme rollout, scoreboard, attendee import.
- aroxes-word-templates: letterhead, proposal, MoU.

## 6. Suggested priorities
1. Fix known bugs in section 4 (Drive key, upload folder error, attendee identity, registration state).
2. Docs 22 → 23 → 24 → 26 in order.
3. Doc 25 testing/load after features stabilize.
4. Google verification submission and marketing site launch.

## 7. Pending outside the repo
- Store Avoeline info in the Plurality "Avoeline" bucket (not yet done).
- Optional: content-GPT instructions, image prompt templates, WhatsApp Business greeting/away messages.
