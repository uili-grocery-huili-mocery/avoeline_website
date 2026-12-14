# Avoeline — Complete System Guide

**Who this is for:** the owner of Avoeline, and anyone joining the project who needs to
understand the whole system: what it does, what it is built with, why each tool is there,
how the parts talk to each other, and how to run, test, deploy and operate it.

**Version:** 14 December 2026. Repository: `uili-grocery-huili-mocery/avoeline_website`.
Live site: https://avoeline.aroxes.com.

How to read it: Part A explains the product and the big picture. Part B is the technology
(frameworks, libraries, tools, infrastructure). Part C is the inside of the application
(modules, permissions, business flows). Part D is security, performance, pagination and
rate limits. Part E is how to work with it day to day. A glossary is at the end.

---

# Part A — The product and the big picture

## 1. What Avoeline is

Avoeline is an event management SaaS (software as a service) built by **Aroxes**. One
platform lets many organizations run their events independently ("multi-tenant").

| Who | What they do in Avoeline |
| --- | --- |
| **SaaS owner / platform admin** (Aroxes) | Runs the platform: approves organizers and payments, manages plans and modules, moderates events, edits the public website (CMS), handles support. Area: `/admin`. |
| **Departments** | A university department (or similar) that owns several clubs; manages announcements, club requests and budgets. |
| **Clubs** | Student societies under a department; run their own events. |
| **Organizers** | Companies, societies or individuals who create and run events: registration, tickets, check-in, certificates, sponsors, vendors, teams, emails, analytics. Area: `/organizer/{id}`. |
| **Staff / team members** | People an organizer invites to help on specific events (e.g. check-in desk, judges). Their access comes from positions and grants. |
| **Vendors** | Service providers (catering, AV, decor…) listed in a marketplace; receive booking requests and send quotes. Area: `/vendor/{id}`. |
| **Attendees** | Members of the public who discover events, register, pay, get a QR ticket, check in and receive certificates. Area: public pages and `/attendee`. Also served by the mobile app. |

**Events and hackathons are the same thing in the database** — a hackathon is an event
with the hackathon module switched on (`isHackathon` / `hackathon_enabled`), which adds
competitions (tracks), teams, tasks, submissions, judging and per-competition
scoreboards.

### Product rules that shape the whole design

These eleven rules come from `CLAUDE.md` and are enforced in code and reviews:

1. **Email origin.** Platform mail (account, billing, system) goes through **Resend** from
   `notifications@`, `events@`, `billing@`, `welcome@`, `no-reply@aroxes.com`, with
   Reply-To `info@aroxes.com`. Mail an organizer sends to their attendees goes **only
   through the organizer's own connected Gmail** (`gmail.send`). No SMTP.
2. **Never email passwords** or secrets.
3. **Registration data belongs to the organizer.** The platform only gets opt-in marketing
   consent. No hidden exports.
4. **The server decides** prices, offers, capacity, gating and registration state.
   `getRegistrationState()` is the single source of truth. One offer per registration.
5. **QR codes and certificate PDFs are rendered on demand, never stored.** Certificates are
   JSON templates with small embedded assets.
6. **Files** live in the tenant's own Supabase storage area (`tenants/{tenant_id}/…`),
   counted against the plan's storage quota. Nothing goes to Google Drive unless the
   organizer connects Google and presses "Back up to my Drive".
7. **Google scopes** are limited to `openid email profile`, `gmail.send`,
   `calendar.events`, `drive.file`, with PKCE + one-time state; refresh tokens are
   encrypted (AES-256-GCM).
8. **Plan gating** always goes through `hasModuleAccess()`.
9. **Removed features — never reintroduce:** online mode, mentors, announcements (to
   attendees), judging rubric, separate leaderboard, competitors tab, competition type
   dropdown, roster locks / submission deadline on add-competition.
10. **Short codes** `AVO-XXXXXX` for humans; a long signed token for tickets. CTF flags are
    stored hashed.
11. **Marketing claims** must match what is shipped; unbuilt items say "coming soon".

## 2. System design at a glance

```
                         ┌──────────────────────────────────────────────┐
  Browser / Mobile app   │  Hostinger DNS: avoeline.aroxes.com → 54.79.182.53
          │              └──────────────────────────────────────────────┘
          ▼ HTTPS (443)
 ┌──────────────────── AWS Lightsail server "avoeline-web" (Sydney) ────────────────────┐
 │  Docker Compose                                                                       │
 │   ┌─────────┐   HTTP    ┌──────────────────────────────┐        ┌──────────────────┐  │
 │   │  Caddy  │ ────────► │  app: Next.js (next start)   │ ◄───── │ cron worker      │  │
 │   │  HTTPS, │           │  pages, server actions,      │  Bearer│ (9 scheduled jobs│  │
 │   │  certs  │           │  /api routes, /api/v1 mobile │ CRON_  │  → /api/cron/*)  │  │
 │   └─────────┘           └──────────────┬───────────────┘ SECRET └──────────────────┘  │
 └────────────────────────────────────────┼──────────────────────────────────────────────┘
                                          │ HTTPS (service role on the server only)
          ┌───────────────────────────────┼──────────────────────────────────────┐
          ▼                               ▼                                      ▼
 ┌────────────────────┐   ┌───────────────────────────────┐   ┌───────────────────────────┐
 │ Supabase (Sydney)  │   │ Resend (platform email)       │   │ Google APIs (organizer's  │
 │ Postgres (139      │   │ from …@aroxes.com             │   │ own account): Gmail send, │
 │ tables, RLS),      │   │ Auth email hook → our route   │   │ Calendar, Drive, Sheets   │
 │ Auth, Storage      │   └───────────────────────────────┘   └───────────────────────────┘
 └────────────────────┘     + Gemini (AI planner / feedback), Cloudflare Turnstile (bot check)
```

**How a typical request flows**

1. A visitor opens `https://avoeline.aroxes.com/events/…`. DNS at Hostinger points the name
   to the AWS server's static IP.
2. **Caddy** terminates HTTPS (it obtains and renews the Let's Encrypt certificate itself)
   and forwards the request to the **Next.js app** container.
3. For protected areas (`/organizer`, `/admin`, `/vendor`, `/attendee`, `/department`,
   `/clubs`) the **proxy** (`src/proxy.ts`, Next.js middleware) checks the Supabase session
   cookie, the user's type, onboarding and suspension status, and redirects if needed.
4. The page is a **React Server Component**: it runs on the server, reads data from
   Supabase with the **service-role client** (`supabaseAdmin`), checks permissions
   (`can()`, `hasModuleAccess()`), and returns HTML. Nothing secret reaches the browser.
5. Forms call **server actions** (functions that run on the server). They validate input
   with **zod**, re-check permissions, apply rate limits, write to the database, send email
   and return a result.
6. Background work (sending queued emails, certificate jobs, reminders) runs on a schedule
   in the **cron worker** container, which calls protected `/api/cron/*` routes.
7. The **mobile app** uses the same backend through `/api/v1/*` with a Bearer token.

**Design principles**

- **Server-first.** Business logic and data access live on the server. The browser gets
  rendered pages and small interactive components.
- **One implementation per rule.** Website and mobile app call the same services
  (registration, check-in, certificates), so a rule exists once.
- **Modules.** Every capability is a module with a public API and its own tables (Part C).
- **Defense in depth.** Middleware + per-action authorization + database Row Level
  Security + column privileges + rate limits + validation (Part D).
- **Additive migrations.** Database changes are versioned SQL files, reviewed, never
  destructive without explicit approval.

---

# Part B — Technology

## 3. Core stack

| Layer | Technology | Version | Why it was chosen | Where it is used |
| --- | --- | --- | --- | --- |
| Language | **TypeScript** | 5 | Types catch mistakes before runtime; shared types between server and UI | All of `src/`, `data/`, tests |
| Web framework | **Next.js** (App Router) | 16.4.5 | One framework for pages, server rendering, server actions and API routes; React Server Components keep secrets on the server | `src/app/**` |
| UI library | **React** | 19.2.4 | Component model, Server Components, `useTransition`/actions | All UI |
| Styling | **Tailwind CSS** | 4 | Utility classes, consistent spacing; colours come from theme tokens | Components, `globals.css`, `src/styles/theme.css` |
| Database | **PostgreSQL** via **Supabase** | Supabase Cloud, Sydney (`ap-southeast-2`) | Managed Postgres with Row Level Security, auth, storage, backups | `supabase/migrations/*` (139 tables) |
| Authentication | **Supabase Auth** | — | Email/password, Google sign-in, sessions/JWTs; works for web and mobile | `src/features/auth`, `src/proxy.ts`, `/auth/*` pages |
| File storage | **Supabase Storage** | — | Buckets with policies; tenant folders; signed URLs | `src/features/files`, `media` bucket |
| Validation | **zod** | 4.6 | One schema validates input on every boundary and gives types | Actions, API routes, env (`src/env.ts`) |
| Runtime | **Node.js** | 22 (CI/Docker), ≥ 20.9 required | Runs Next.js and scripts | Docker image, CI |
| Hosting | **AWS Lightsail** | `small_3_2` (2 GB RAM, 2 vCPU) | Simple, fixed-price VPS in the same region as the database | Instance `avoeline-web`, static IP 54.79.182.53 |
| Containers | **Docker + Docker Compose** | Docker 29 | Same image locally, in CI and in production; easy rollback | `Dockerfile`, `deploy/docker-compose.prod.yml`, `docker-compose.yml` |
| Reverse proxy | **Caddy** 2 | — | Automatic HTTPS certificates, HTTP→HTTPS redirect, compression | `deploy/Caddyfile` |
| CI/CD | **GitHub Actions** + **GHCR** | — | Tests on every PR; image built and deployed after CI passes on `main` | `.github/workflows/*` |
| Platform email | **Resend** | 6.32 | Reliable transactional email from the aroxes.com domain | `src/lib/email/resend.ts` |
| Organizer email & files | **Google APIs** (Gmail, Calendar, Drive, Sheets, Picker) | — | Organizers send mail from their own account; optional Drive backup and Sheets sync | `src/features/connections` |
| AI | **Google Gemini** | — | AI Planner chat and feedback analysis | `src/features/ai_planner`, `src/features/analytics/geminiFeedback.ts` |
| Bot protection | **Cloudflare Turnstile** | — | Invisible "are you human" check on public forms | Contact and partner application forms |
| DNS | **Hostinger** | — | Domain `aroxes.com`; `avoeline` A record → server | Hostinger hPanel |

## 4. Runtime libraries (what ships in the app)

| Package | What it does | Where / why |
| --- | --- | --- |
| `next`, `react`, `react-dom` | Framework and UI | Everywhere |
| `@supabase/supabase-js` | Supabase client (database, auth, storage) | `data/supabase.ts` (service-role client), mobile bearer checks |
| `@supabase/ssr` | Supabase sessions in cookies for server rendering | `createSupabaseServer()`, `src/proxy.ts`, `/auth/callback` |
| `zod` | Input/env validation | Actions, routes, `src/env.ts` |
| `resend` | Sends platform email | `src/lib/email/resend.ts` |
| `@react-email/components`, `@react-email/render`, `react-email` | Email templates written as React components, rendered to HTML + text | `emails/*.tsx`, `emails/attendee/*` |
| `nodemailer` | SMTP client used only to deliver to **Mailpit** in local testing (never to real users) | `src/features/connections/providers/google/email.ts`, `src/lib/email/emailTestGuard.ts` |
| `qrcode` | Generates QR images on demand | Tickets, attendee emails, certificates |
| `pdf-lib` | Builds certificate PDFs on demand | `src/features/certificates/renderCertificate.ts` |
| `sharp` | Fast image processing: re-encode uploads, strip EXIF/GPS metadata, sniff real file type, certificate assets, brand icons | `src/features/files/validateUpload.ts`, certificates, `scripts/brand/*` |
| `konva`, `react-konva` | Canvas drawing library | Certificate design editor (drag/drop layout) |
| `exceljs` | Reads/writes Excel files | Attendee import, exports to `.xlsx` |
| `recharts` | Charts | Organizer analytics, dashboard trend charts |
| `react-markdown` | Renders Markdown safely | Legal pages (terms, privacy), AI planner replies |
| `lucide-react`, `react-icons` | Icon sets | UI |
| `server-only` | Build error if server code is imported into browser code | Every server-only module (`import "server-only"`) |
| `dotenv` | Loads `.env` files in command-line scripts | `scripts/*.mjs` (seeds, bucket setup, cleanup) |
| `@next/bundle-analyzer` | Visualises JavaScript bundle size (`npm run analyze`) | `next.config.ts` |
| `@vercel/speed-insights` | Web-vitals reporting from the Vercel era; inert on AWS | `src/app/layout.tsx` — candidate for removal after Vercel is retired |

## 5. Development and quality tools

| Tool | Purpose | How it is used |
| --- | --- | --- |
| **TypeScript compiler** (`tsc`) | Type checking without building | `npm run typecheck` (CI gate) |
| **ESLint** 9 (`eslint-config-next`, core-web-vitals, typescript rules, `eslint-config-prettier`) | Finds bugs and bad patterns: unused vars, React hook rules, Next.js rules, banned imports (old Firestore façade), `no-console` | `npm run lint`, CI gate; config `eslint.config.mjs` |
| **Prettier** 3 | Automatic formatting (one style) | `npm run format`; runs on every commit via lint-staged; config `.prettierrc.json` |
| **Husky** + **lint-staged** | Git hook: before each commit, formats and lints only the files being committed | `.husky/pre-commit` → `npx lint-staged` (`lint-staged.config.mjs`) |
| **knip** | Finds unused files, exports and dependencies | `npm run knip` (CI checks unused dependencies) |
| **Node test runner** (`node --test`) + **tsx** | Fast unit tests for pure logic (≈720 tests) | `npm run test:unit` (CI gate) |
| **PGlite** (`@electric-sql/pglite`) | Real Postgres compiled to WebAssembly — runs every migration and RLS test in seconds without Docker | `npm run test:db` → `supabase/tests/db.test.mjs` (CI gate) |
| **Vitest** + coverage | Component/integration tests and coverage reports | `npm run test:coverage` |
| **Stryker** | Mutation testing — changes code on purpose to check the tests notice | `npm run test:mutation` |
| **MSW** (Mock Service Worker) | Fakes Google APIs in tests | `src/test/google/msw/*` |
| **Playwright** | Browser end-to-end tests (smoke, journeys, visual, double-tap, crawler) | `npm run test:e2e`, `test:e2e:smoke` (CI on `main`), `e2e/**` |
| **axe-core** (`@axe-core/playwright`) | Accessibility checks inside Playwright | `test:e2e:t8:a11y` |
| **Lighthouse** + chrome-launcher | Performance/SEO/accessibility scores of marketing pages | `npm run report:marketing` |
| **k6** | Load tests (public event pages, directory, check-in burst) | `tests/load/*`, `npm run test:load:*` (local/staging only) |
| **OWASP ZAP** | Automated web security scanner (baseline/active) | `npm run test:security:zap` (nightly workflow, Docker) |
| **Postman / Newman** | API collection + negative tests (bad ids, no auth, injection) | `tests/postman/*`, `npm run test:ci:postman` (CI), `test:security:postman` |
| **npm audit, osv-scanner, gitleaks** | Vulnerable dependencies and leaked secrets | `npm run test:security:deps` (nightly) |
| **Custom guard scripts** | Project-specific rules: hard-coded colours, module boundaries, client→server import graph, import cycles, UI-kit usage, unit-test list, Google import boundary | `scripts/check-*.mjs`, `scripts/modules/*`, `scripts/ui/*` — all run inside `npm run test:unit` |
| **Supabase CLI** | Local Supabase in Docker, migrations push, SQL queries | `npm run db:local:*`, `npx supabase db push --remote` |
| **Mailpit** | Local inbox that catches every test email | `docker compose up -d mailpit`, UI http://127.0.0.1:54324 (local stack) |
| **AWS CLI** + Agent Toolkit | Manage Lightsail, budgets, alarms | Profile `avoeline`, region `ap-southeast-2` |
| **GitHub CLI** (`gh`) | PRs, checks, workflow runs | Day-to-day |

## 6. Infrastructure and operations

### 6.1 Production server

| Item | Value |
| --- | --- |
| Provider | AWS Lightsail, Sydney (`ap-southeast-2a`) |
| Instance | `avoeline-web`, plan `small_3_2` (2 GB RAM, 2 vCPU, 60 GB SSD), Ubuntu 24.04 |
| Static IP | `avoeline-web-ip` = 54.79.182.53 |
| Firewall (Lightsail + ufw) | 22 and 2222 (SSH), 80, 443 (TCP/UDP) |
| Backups | Automatic daily snapshots |
| Alarms | `avoeline-web-status-check` (health check failed) and `avoeline-web-high-cpu` (≥ 90% for 15 min) → email aroxes.group@gmail.com |
| Budget | `avoeline-monthly-10usd` ($10/month, alerts at 80% actual / 100% forecast) |
| App folder | `/opt/avoeline` → `docker-compose.yml`, `Caddyfile`, `.env` (chmod 600), `.image` |
| Swap | 2 GB (protects the 2 GB machine during restarts/builds) |
| Updates | Ubuntu unattended security upgrades |

### 6.2 Containers (`deploy/docker-compose.prod.yml`)

| Container | Image | Job | Limits |
| --- | --- | --- | --- |
| `app` | `ghcr.io/…/avoeline_website:<commit>` | `next start` on port 3000 (bound to localhost only), health check on `/api/health` | 1400 MB RAM |
| `cron` | same image | `node scripts/cron/run.mjs` — calls `/api/cron/*` with `Authorization: Bearer CRON_SECRET` | 128 MB |
| `caddy` | `caddy:2` | HTTPS for `avoeline.aroxes.com`, proxies to `app:3000`, HSTS, gzip/zstd | 128 MB |

### 6.3 Scheduled jobs (`scripts/cron/jobs.mjs`)

| Job | Every | Why |
| --- | --- | --- |
| `email-outbox` | 1 min | Sends queued organizer emails through each organizer's Gmail |
| `certificate-jobs` | 5 min | Throttled certificate archive/share jobs |
| `drive-backup` | 5 min | Advances organizer-started "Back up to my Drive" runs |
| `sheet-syncs` | 1 h | Refreshes keep-in-sync Google Sheets |
| `feature-override-expiry` | 1 h | Emails tenants whose temporary feature access ended |
| `plan-expiry` | 1 day | Plan expiry reminders |
| `module-renewals` | 1 day | Module renewal reminders / read-only lapse |
| `connections-health` | 1 day | Checks Google connections, sends reconnect notices |
| `linked-files` | 1 day | Re-verifies Drive links |

`/api/cron/file-promote` exists but is deliberately **not** scheduled (it would move files to
Drive automatically, which the files policy forbids).

### 6.4 Build and deploy pipeline

```
Pull request ──► CI (build job): typecheck → lint → unit tests (+ guard scripts) → DB tests (PGlite)
                 → status-constraint test → knip (unused deps) → next build → Postman/Newman API tests
                 + Marketing RLS smoke
Merge to main ──► CI again + E2E smoke (Playwright) ──► success ──► Deploy (AWS Lightsail):
                 1) build Docker image, push to GHCR (tag = commit SHA + latest)
                 2) copy compose file + Caddyfile to the server (SSH)
                 3) write .image, docker compose pull + up -d, wait for /api/health
                 4) warm public pages
Rollback: GitHub → Actions → "Deploy (AWS Lightsail)" → Run workflow → image_tag = older commit SHA
```

Other workflows: **Nightly security + k6 smoke** (`nightly-local.yml`: security unit, deps
audit, ZAP) and **Production read-only smoke** (`prod-smoke.yml`: read-only API checks once a
day; it targets the `PRODUCTION_SMOKE_URL` secret and falls back to the old Vercel URL — see §20).

### 6.5 Environment variables (names only — values live in `/opt/avoeline/.env`, never in git)

| Group | Variables |
| --- | --- |
| Site | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SITE_URL`, `SITE_DOMAIN`, `APP_ENV` |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_AUTH_EMAIL_HOOK_SECRET` |
| Owners | `PLATFORM_ADMIN_EMAILS`, `SAAS_OWNER_EMAILS` |
| Email | `RESEND_API_KEY`, `RESEND_REPLY_TO`, `RESEND_FROM_*`, `PLATFORM_EMAIL_DAILY_CAP`, `PLATFORM_EMAIL_ESSENTIAL_RESERVE`, `EMAIL_TRANSPORT` |
| Google | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`, `GOOGLE_PICKER_API_KEY`, `GOOGLE_PICKER_APP_ID`, `CONNECTIONS_GOOGLE_ENABLED` |
| Secrets for signing/encryption | `CONNECTIONS_ENCRYPTION_KEY` (Google tokens), `CERTIFICATE_SIGNING_SECRET`, `REGISTRATION_QR_SECRET` (ticket QR), `HACKATHON_COMPETE_SECRET`, `CRON_SECRET` |
| Bot check / AI | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL` |
| Mobile | `MOBILE_MIN_APP_VERSION` |

All server variables are validated at start-up by zod (`src/env.ts`); public ones
(`NEXT_PUBLIC_*`) are also baked into the browser bundle at build time from GitHub
repository variables.

---

# Part C — Inside the application

## 7. Repository layout

| Folder | What is inside |
| --- | --- |
| `src/app/` | Next.js routes. `(marketing)` public site, `events` public event pages, `auth` sign-in/up/reset, `organizer/[organizer_id]` organizer workspace, `admin` SaaS admin, `vendor`, `attendee`, `department`, `clubs`, `judge`, `teams`, `verify`/`certificate` public certificate pages, `api/*` route handlers (incl. `api/v1` mobile, `api/cron`), `_shell` module-driven layout pieces |
| `src/features/` | **42 modules** (Part C §8). Each has `module.ts`, `index.ts`, `server.ts`, `actions.ts`, `ui.ts` and private files |
| `src/lib/` | Shared helpers: `rateLimit`, `safeAction`, `idempotency`, `pagedSelect`, `keyset`, `registrationState`, `eventState`, `datetime`, `money`, `appUrl`, `logger`, `sanitizeHtml`, `moduleShell`, `email/*` (Resend, lanes, test guard) |
| `src/shared_components/` | UI kit (`ui/`: Button, Card, DataTable, Modal, Toast, PageShell, StatusBadge…), site chrome, auth screens |
| `src/services/` | Older services (events, registrations, users, analytics) being moved into modules |
| `src/styles/` | `theme.tokens.json` (the only colour source) → generated `theme.css` |
| `data/` | Database access: `supabase.ts` (clients), `collections.ts` (table names), `statusMaps.ts`, `adminAuth.ts`, `pg.ts` |
| `emails/` | React Email templates (platform and attendee) |
| `supabase/` | `migrations/` (every schema change), `tests/` (PGlite DB tests), `config.toml` |
| `scripts/` | Seeds, cron runner, theme builder, module generator, guard checks, brand assets, local-stack wrapper |
| `tests/` | Security, load (k6), Postman, plan gating, mobile API e2e |
| `e2e/` | Playwright browser tests |
| `deploy/` | Production compose, Caddyfile, server setup script, env template |
| `docs/` | Specs, architecture, runbooks, this guide |

## 8. The module system

### 8.1 Rules

Every capability is a **module** in `src/features/<name>/` (standard decided 7 Dec 2026,
`docs/architecture/modules.md`):

- `module.ts` — manifest: label, kind, **plan gates**, family, tables it owns, tabs/cards/nav
  items it adds.
- `index.ts` — public types and pure logic (safe for browser and server).
- `server.ts` — public server-only services. `actions.ts` — public server actions.
  `ui.ts` — public components.
- Other code may import a module **only** through those public files. CI enforces this
  (`check-module-boundaries`), plus two more checks: no browser code may reach server-only
  code (`check-client-graph`), and no import cycle may use a value at load time
  (`check-cycle-hazards`).
- **Product modules** are sellable capabilities, gated by plan module keys.
  **Platform modules** are shared infrastructure.
- A module **owns** its tables; relations between modules are link tables owned by the
  module that creates the relation.
- The event console tabs, Overview cards and organizer sidebar are generated from
  manifests (`npm run modules:generate`), so adding a module does not touch the shell.

### 8.2 All modules

| Module (folder) | Kind | Plan gate | Owns (main tables) | What it does |
| --- | --- | --- | --- | --- |
| Events (`events`) | product | `events_dashboard` | `events`, `event_access_tiers`, `event_modules` | Create/edit/publish events, event wizard, public event page DTO, browse directory, ownership checks |
| Agenda (`agendas`) | product | `events_dashboard` | `event_agenda_items`, `event_agenda_speakers` | Schedule/sessions with overlap checks |
| Speakers (`event_speakers`) | product | `events_dashboard` | `event_speakers` | Speaker profiles |
| Expenses (`event_expenses`) | product | `events_dashboard` | `event_expenses` | Event budget ledger |
| Registration (`registration`) | product | `registrations` | `registrations`, `event_form_fields` | Public registration, form builder, registration state, short codes, QR tokens, app registration |
| Tickets & promos (`ticketing`) | product | `registrations` | `ticket_tiers`, `promo_codes` | Tiers with sale windows, promo codes, redemption |
| Custom forms (`custom_forms`) | product | `registrations` | `custom_forms`, `custom_form_responses` | Extra forms (feedback, applications) |
| Group registration (`registration_groups`) | product | `registrations` | `registration_groups` | Register a group with one payment |
| Attendees & check-in (`event_attendee`) | product | `registrations` | `event_email_templates`, `attendee_import_batches` | Attendee list, details drawer, import (CSV/Excel/Sheets), check-in desk, attendee emails |
| Invites & access (`access`) | product | `access_control` | `event_invites` | Private/invite-only/hybrid/tiered events, access codes, guest lists, invite links |
| Certificates (`certificates`) | product | `certificates` | templates, certificates, verifications | Designer (canvas), issue/revoke, PDFs on demand, public verify page, email |
| Hackathon (`hackathon`) | product | `hackathon_ops` | tracks, teams, members, tasks, submissions, flags, scores | Competitions, teams, join codes, CTF flags (hashed), judging, per-competition scoreboards |
| Teams (`teams`) | product | `teams_basic`, `teams_advanced_roles` | teams, positions, staff assignments | Organizer staff, positions with permissions, event staff assignment |
| Sponsors & partners (`organizations`) | product | `sponsors_basic` | `event_sponsors_partners`, `partner_types` | Sponsor/partner credits on events |
| Vendor marketplace (`event_vendors`) | product | `vendor_store` | — | Browse vendors, request services |
| Vendor bookings (`bookings`) | product | `vendor_store`, `vendor_bookings` | `bookings` | Booking requests, counter-offers, status |
| Vendor quotes (`vendor_quotes`) | product | `vendor_quotes` | `quotation_templates` | Quote templates for vendors |
| Own vendors (`event_external_vendors`) | product | `vendor_store` | `event_external_vendors` | Organizer's own vendor contacts |
| Analytics (`analytics`) | product | `analytics_basic` | `reviews`, `feedback_analyses` | Charts, exports, Gemini feedback analysis |
| AI Planner (`ai_planner`) | product | `ai_planner` | — | Chat assistant (Gemini), rate-limited |
| Networking (`networking`) | product | — | — | Badges and profile card |
| Auth & users (`auth`) | platform | — | `users`, `attendee_profiles`, `org_memberships` | Sign-in/up, sessions, Google sign-in, email hook, password reset, account deletion, bearer tokens for mobile |
| Permissions (`permissions`) | platform | — | `access_grants` | `can()`, `hasModuleAccess()`, grants, module keys, coming-soon list |
| Plans (`plans`) | platform | — | — | Plan limits (events, attendees, storage, staff) |
| SaaS (`saas`) | platform | — | tenants, plans, overrides | Tenant board, create tenants, plans editor, feature overrides, custom pricing |
| Modules registry (`modules`) | platform | — | `modules`, `tenant_modules` | Module catalog, install/renew, recommendations |
| Billing (`billing`) | platform | — | `platform_billing_settings` | Plan purchase (manual payment proof), approvals |
| Payments (`payments`) | platform | — | `payments` | Payment records for registrations and plans |
| Onboarding (`onboarding`) | platform | — | — | Organizer/vendor setup, plan choice, awaiting approval |
| Admin (`admin`) | platform | — | admin areas, moderation | SaaS admin areas with view/manage grants, event moderation, purge |
| Departments (`department`) | platform | — | `org_announcements`, `org_module_access` | Department dashboard, club creation, announcements to clubs |
| Clubs (`clubs`) | platform | — | `club_roster`, `org_requests`, `budget_entries` | Club roster, requests, budgets, tenures |
| Connections (`connections`) | platform | — | connections, outbox, sheet syncs | Google OAuth (PKCE), encrypted tokens, Gmail outbox, Calendar, Drive, Sheets, quotas, health |
| Files (`files`) | platform | — | `stored_files`, `drive_backups` | Tenant storage, upload validation, quotas, Drive backup |
| Media (`media`) | platform | — | — | Public images (compressed) |
| Platform email (`email`) | platform | — | `email_log` | Resend sending, lanes, daily cap, logs |
| Notifications (`notifications`) | platform | — | `notifications` | In-app notification bell |
| Taxonomy (`taxonomy`) | platform | — | categories, checklists | Event categories, formats, category field sets |
| Website (`website`) | platform | — | site pages, blocks, FAQs, legal | Marketing site CMS, legal documents (versioned, immutable), consent, contact, SEO, link previews |
| Exports (`exports`) | platform | — | — | Excel/CSV writers |
| Dashboard (`dashboard`) | platform | — | — | Organizer dashboard, "needs attention", getting started |
| Mobile API v1 (`mobileApi`) | platform | — | — | `/api/v1` wrappers and services for the Flutter app |

**Coming-soon modules** (sold on paper, not built — shown as "Coming soon", cannot be
bought): Ushers / on-ground ops, AI Designer, Sponsor invoicing, Website Builder, API
access, vendor Event Marketing, vendor Analytics.

## 9. Tenants, roles and permissions

### 9.1 Who can do what — four layers

```
Request ─► 1. Session      (proxy.ts + AuthService: signed in? suspended? onboarding done?)
        ─► 2. Ownership    (is this my event / my organization? assertEventActor/Viewer)
        ─► 3. Plan         (hasModuleAccess(org, moduleKey): is the module in the plan,
                            installed, not expired; feature overrides; read-only lapse)
        ─► 4. Permission   (can(user, permission, scope): admin areas, staff positions,
                            access_grants; owners short-circuit for their own scope)
        ─► Database        (RLS + column privileges as the last line of defense)
```

- **`can(user, permission, scope)`** (`src/features/permissions/can.ts`) is the single
  permission check. It understands admin permissions (`admin:{area}:view|manage`), website
  CMS capabilities, module keys (delegated to `hasModuleAccess`) and dashboard keys
  (from `access_grants` and team positions).
- **`hasModuleAccess()`** is the only way plan gating is decided. Module keys include
  `events_dashboard`, `registrations`, `access_control`, `certificates`, `hackathon_ops`,
  `teams_basic`, `teams_advanced_roles`, `sponsors_basic`, `vendor_store`,
  `analytics_basic`, `ai_planner` and vendor keys.
- **Feature overrides** let the SaaS owner grant or deny a module to one tenant for a
  period; expiry is processed hourly by cron.
- **SaaS owners / platform admins** are recognised by `users.user_type = 'platform_admin'`
  / `is_owner`, and bootstrapped by the email lists `PLATFORM_ADMIN_EMAILS` and
  `SAAS_OWNER_EMAILS`. Admin staff get per-area view/manage grants.

### 9.2 Plan limits (`docs/plan-limits.md`)

| Plan | Active events | Attendees / event | Storage | Staff seats |
| --- | --- | --- | --- | --- |
| `free` | 1 | 100 | 500 MB | 2 |
| `basic` (inactive until priced) | 3 | 500 | 5 GB | 5 |
| `pro` | 10 | 2,000 | 20 GB | 15 |
| `enterprise` (Business) | unlimited | 10,000 | 100 GB | 50 |
| `vendor_free` / `vendor_pro` | — | — | 500 MB / 5 GB | — |

Enforced at: create/duplicate event (active events), public registration and attendee
import (attendees per event, whole batch), every upload (storage), staff later.

## 10. Key business flows

### 10.1 Sign-up and onboarding

1. Visitor signs up (email + password or Google). Supabase sends the confirmation email
   through our **Send Email hook** (`/api/auth/email-hook`) → Resend from `welcome@`.
2. After confirming, the user chooses a role. **Organizer/vendor** go through setup
   (profile, plan). A **paid plan** requires a payment screenshot; status becomes
   `awaiting_payment` and the SaaS owners get a "approve payment" email. The proxy keeps
   them on the awaiting-approval page until approved.
3. **SaaS owner creates a tenant** (Admin → Tenants → New): "Invite" mode emails a
   one-time set-password link; "Temp password" mode shows the password once on screen
   (never emailed) and forces a change at first sign-in.

### 10.2 Event lifecycle

`draft` → (publish checks: required fields, legal pages, plan limits, moderation) →
`published` → `ongoing` → `completed` → `archived` (or `cancelled`). The lifecycle is
computed from status + dates (`src/lib/eventState.ts`). Visibility / access type:
`public`, `hybrid` (code unlocks extra tiers), `tiered`, `private` (code), `invite_only`.

### 10.3 Registration (the most important flow)

```
Event page (server builds an allowlisted DTO — no codes, guest lists or private promos)
  │  registration state from getRegistrationState(): unpublished | not_open | open |
  │  closing_soon (≤48 h) | closed | full | waitlist | event_ended | preview
  ▼
Submit (web form action or POST /api/v1/events/{id}/registrations)
  1. rate limit (per IP on web, per account in the app)  2. terms accepted
  3. access check: code / invite token / guest list (resolveEventAccess)
  4. form validation (zod schema built from the event's fields), uploads verified
  5. duplicate email? → already registered     6. plan limit (attendees per event)
  7. tier + price: tier price → ONE offer: promo code OR badge discount
  8. capacity: full → waitlist (if enabled)
  9. status: waitlisted → awaiting payment → pending approval → confirmed
 10. write registration + payment record; short code AVO-XXXXXX
 11. confirmation email (organizer's Gmail outbox), legal consent record, sheet refresh
```

Paid events use **manual payment**: the organizer writes payment instructions; the attendee
pays outside the platform, uploads a screenshot (validated, re-encoded, stored in the
organizer's tenant storage), and the organizer approves it in "Needs attention".

### 10.4 Tickets, QR and check-in

- The ticket's QR holds a **signed token** (HMAC with `REGISTRATION_QR_SECRET`) tied to one
  registration and event. It is generated on demand, never stored as an image.
- The check-in desk (web or app scanner) sends the scanned text or `AVO-` code. The server
  verifies the token/code, the event, and the registration status, then marks
  `checked_in` **atomically**: two gates scanning the same ticket get one `checked_in` and
  one `already_checked_in`.

### 10.5 Certificates

Templates are JSON layouts designed on a canvas (Konva). Issuing creates a certificate row
with a number and a verification code (`AVO-…`). The PDF is drawn on demand with pdf-lib;
`/verify/{code}` shows a minimal public verification page; revoking marks it revoked.

### 10.6 Hackathons

Tracks (competitions) with team sizes and fees; teams with join codes; tasks with
submissions; CTF flags stored as HMAC hashes and compared in constant time; judges invited
by link; per-competition scoreboards refreshed by polling (no websockets yet).

### 10.7 Email

| Kind | Sender | Path |
| --- | --- | --- |
| Platform (account, billing, system, auth) | Resend, `…@aroxes.com` lanes: `welcome@`, `notifications@`, `events@`, `billing@`, `no-reply@` | `sendPlatformEmail` with daily cap and essential reserve; logged in `email_log` |
| Supabase Auth emails (confirm, reset) | Same, via the Send Email hook → `/api/auth/email-hook` | Signed webhook (`SUPABASE_AUTH_EMAIL_HOOK_SECRET`) |
| Organizer → attendees (confirmations, bulk, invites) | Organizer's own Gmail (`gmail.send`) | Queued in the outbox, sent every minute by cron, per-account quotas |
| Local testing | Mailpit | No real inbox is ever reached except the allow-listed test addresses |

### 10.8 Files

Uploads are checked on the server: size cap, real type sniffed from bytes (not the file
name), executables blocked, images re-encoded and EXIF/GPS stripped, random object names.
They go to `tenants/{tenant}/…` in Supabase Storage and count toward the plan quota.
Public images go to the `media` bucket (compressed). Private files are served through
`/api/files/{id}` after an access check. "Back up to my Drive" copies an organized folder
tree only when the organizer asks.

### 10.9 Public website (CMS)

Pages are made of blocks edited in Admin → Website (draft → publish, restore), plus FAQs,
partners, testimonials, stats and settings. Legal documents are versioned and immutable
once published. The public pages are cached and revalidated when content changes. Link
previews (Open Graph) use a default brand image or the event banner.

### 10.10 Account deletion

- **Organizers/vendors/departments/clubs** delete on the website (Settings → Delete
  account, type email or exact name): tenant data and storage are purged.
- **Attendees** (app or web): profile, reviews, notifications and login are deleted;
  their past registrations, certificates, payments and hackathon records **stay with the
  organizers**, detached from the account (`attendee_self_delete`).
- Platform owner accounts cannot self-delete.

### 10.11 Mobile app backend

The Flutter app signs in with Supabase Auth and calls `/api/v1` with a Bearer token:
discovery, event detail, registration, uploads, payment proof, tickets, certificates,
account deletion, and the organizer scanner. Contract: `docs/mobile-api-v1.md`. Handoff for
the Flutter repo: `docs/mobile/`.

---

# Part D — Security, performance, pagination and rate limits

## 11. Security

### 11.1 Engineering rules (summary of `docs/ENGINEERING_RULES.md`)

| Rule | Meaning |
| --- | --- |
| S1 Secrets | Only the Supabase URL and anon key are public. Everything else is server-only, never logged |
| S2 Authorization everywhere | Every action/route: session → ownership → plan → `can()`. Never trust client ids, roles, prices, statuses |
| S3 RLS everywhere | Row Level Security on every table, deny by default; private buckets for proofs and submissions |
| S4 Validation | zod at every boundary; updates use column allowlists |
| S5 Uploads | Server size caps, MIME sniffing, sanitized names, random keys, `nosniff` |
| S6 Rate limiting | One `rateLimit()` function on all sensitive entry points |
| S7 Tokens and codes | ≥128-bit random invite tokens; access codes hashed, lockout on failures |
| S8 CTF flags | HMAC-SHA256 with secret + salt, constant-time compare, throttled |
| S9 No impersonation | Admins see read-only detail pages; no "log in as" |
| S10 Audit log | Privileged actions record who, what, target, reason, time |
| S11 Passwords | Never emailed; single-use links; forced reset for admin-created accounts |
| S12 Public pages | Unguessable ticket URLs; verify pages show minimal data |
| S13 Injection/XSS | Escape HTML in emails, sanitize rich text, parameterized queries |
| S14 Headers/cookies | CSP, HSTS, nosniff, Referrer-Policy, frame-ancestors none; httpOnly secure cookies |
| S15 URL safety | Same-origin redirects only (`safeNextPath`), embed allowlists |
| S16–S19 | Dependency audit, generic error messages, MFA for owners, secret leak scanning |

### 11.2 Security mechanisms in the code

| Mechanism | Where |
| --- | --- |
| Middleware/proxy gate on private areas | `src/proxy.ts` (matcher: organizer, vendor, attendee, admin, department, clubs, change-password, awaiting-approval) |
| Server-only boundary | `import "server-only"` + `check-client-graph` CI script |
| Service-role key only on the server | `data/supabase.ts`; clients have **no write privilege** on any table (migration `20261209150000_client_roles_read_only`) and can read only display columns of `events` (`20261214120000_events_no_client_reads`) |
| Row Level Security | Every public table (`tables_without_rls = 0`), tested with PGlite role matrix |
| Security headers | `next.config.ts` (CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy) + Caddy HSTS |
| Signed tokens | Ticket QR (`REGISTRATION_QR_SECRET`), certificates (`CERTIFICATE_SIGNING_SECRET`), hackathon compete session (`HACKATHON_COMPETE_SECRET`), cron (`CRON_SECRET`), auth email hook signature |
| Encryption at rest | Google refresh tokens AES-256-GCM (`CONNECTIONS_ENCRYPTION_KEY`) |
| OAuth safety | PKCE + one-time state, minimal scopes |
| Idempotency | `client_request_id` claims (UNIQUE scope+key) make double-submits safe; registration retries return the existing record |
| Open-redirect protection | `safeNextPath`, `requestOrigin()` builds redirects from the configured site URL |
| Bot protection | Turnstile on public contact/partner forms; honeypot field on registration |
| Test-mail guard | Non-allowlisted addresses go to Mailpit in tests (`emailTestGuard`) |
| Production test refusal | Seed/cleanup/load/security scripts refuse cloud URLs unless explicitly allowed |

### 11.3 Security testing

`npm run test:security` orchestrates: payload corpus unit tests (injection/XSS strings),
dependency audit (npm audit, osv-scanner, gitleaks), transport checks (headers/CSP),
authorization matrix (unauthenticated API calls, tenant isolation), OWASP ZAP scans and
Newman negative tests. Plus: PGlite RLS role-matrix tests, plan-gating tests
(`npm run test:plan-gating`), the mobile API end-to-end suite (41 checks including forged
tokens, cross-user access and spoofed files). Load/security tests run only on local or
staging — never production.

## 12. Rate limiting

**How it works.** `rateLimit(key, limit, windowSec)` in `src/lib/rateLimit.ts` counts
attempts per key in a fixed time window and returns `retryAfterSec` when the limit is
reached. The store is **in memory** in the app process — correct for one server; when the
app runs on several servers it will be swapped for Redis without changing call sites.
Keys combine the action with the actor: user id, email, IP (first `X-Forwarded-For`, which
Caddy sets to the real client) or event/team id.

**Main limits** (limit per window):

| Area | Key | Limit |
| --- | --- | --- |
| Sign-in (public / admin) | `login:public:…`, `login:admin:…` | 8 / min |
| Forgot password | `forgot:{email}` | 5 / 5 min |
| Google OAuth start | `oauth:google:…` | 20 / min |
| Public registration (web) | `register:{event}:{ip}` | 8 / min |
| App registration | `app-register:{user}` | 10 / min |
| Promo preview | `promo-preview:…` | 30 / min |
| Access code / unlock | `access-unlock:…`, public gate | 20 / min |
| Registration upload (web / app) | `uploads-proof:{event}:{ip}` / `v1:uploads:{user}` | 15 / min (+40/min per IP in the app) |
| Check-in lookup / app scans | `checkin-lookup:…` / `v1:checkins:{user}` | 60 / min / 300 / min |
| Hackathon compete / CTF flag | `compete:…`, `flag:{team}:…` | 8 / min, 12 / min |
| Invite / judge links | `invite-open:…`, `judge-open:…` | 30 / min |
| Certificates | issue 10/min, verify 40/min, view 40/min, download 30/min, email 5 per 2 min | |
| Bulk / attendee emails | `bulk-attendee-email:…`, `guest-email-batch:…` | 5 / min |
| Department announcements, community send | | 5 / hour |
| AI Planner | `ai-planner:{user}` | 10 / min |
| Public applications (`/apply`) | `apply:…` | 5 / hour |
| Account deletion (web / app) | `delete-own:…` / `app-delete:…` | 3 / 10 min |
| Mobile API defaults | `v1:{route}:{user or ip}` | 120 / min (public lists 120, tickets 60, events 60) |
| Google connection tests | `connections:test*` | 5 / 5 min |
| Module install | `modules:install:…` | 10 / 10 min |

Responses: actions return a plain-language error ("Too many attempts. Try again in 42s.");
the mobile API returns `429 RATE_LIMITED` with `Retry-After` from the wrapper.

## 13. Pagination and large data

| Technique | Where | Why |
| --- | --- | --- |
| **`selectAllPages()`** (`src/lib/pagedSelect.ts`) | Any read that must see every row: attendee lists, stats, exports, admin lists | Supabase returns at most 1,000 rows per request; this loops `range()` pages so nothing is silently cut off (an event once showed 999 of 1,003 registrations) |
| **Keyset (cursor) pagination** (`src/lib/keyset.ts`) | Growing lists (attendees, submissions, audit, announcements); default 25, max 50 | Fast and stable at any depth (no `OFFSET` scans); cursor = last row's timestamp + id, base64url-encoded |
| **Offset paging** | Mobile API: `/public/events` (≤50), `/events/{id}/attendees` (≤100) with `nextOffset` | Simple for small, bounded lists |
| **DataTable / ClientDataTable** | Admin and organizer tables (`src/shared_components/ui`) | Consistent server-side search/filter/paging UI |
| **Bounded concurrency** (`src/lib/concurrency.ts`, `DB_PARALLEL`) | Batch reads/writes | Avoids flooding the database |
| **Caching** | Public event page DTO cached 30 s (`PUBLIC_EVENT_TTL`), React `cache()` per request, CMS pages revalidated on publish | A load test showed uncached public pages collapsed at ~12 req/s on 2 vCPU |
| **Counts** | `count: "exact", head: true` only where correctness matters (capacity, check-in counts) | Cheap counting without reading rows |

## 14. Data layer

- **Clients:** `supabaseAdmin` (service role, server only — all reads/writes of the app),
  `createSupabaseServer()` (cookie session — used only for `supabase.auth.*`), Bearer
  verification for the mobile API.
- **Schema:** 139 tables, all with RLS. Changes only through `supabase/migrations/*.sql`
  (additive, reviewed); production is updated with `npx supabase db push --remote`.
  Database types: `npm run types:db` → `src/lib/database.types.ts`.
- **Status mapping:** `data/statusMaps.ts` maps app labels to database values (e.g. app
  `confirmed` ↔ DB `registered`; awaiting payment is stored as `pending_approval` with
  `payment_status = pending`).
- **Transactions:** multi-step writes that must be all-or-nothing are Postgres functions
  (e.g. promo redemption, purges, attendee self-delete).
- **Money:** `numeric`; **time:** `timestamptz` (UTC), shown in the event's timezone as
  "14 Dec 2026, 10:00 AM".

## 15. UI and theme

- **One colour source:** `src/styles/theme.tokens.json` → `npm run theme:build` generates
  `theme.css` (light and dark). `npm run theme:apply -- DESIGN.md` re-themes the product.
  A CI script fails on hard-coded colours.
- **One UI kit:** `src/shared_components/ui` (Button, Card, DataTable, Modal, Toast,
  PageShell, PageHeader, StatusBadge, MetricTile, EmptyState, Skeleton…). A CI script
  (`check-ui-kit`) keeps a baseline of non-kit UI so it only shrinks.
- **Fonts:** Bricolage Grotesque (headings), Inter (body), JetBrains Mono (codes).
- **Brand assets:** favicon, app icons and link-preview image are generated from the logo by
  `node scripts/brand/build-brand-assets.mjs`.

---

# Part E — Working with the system

## 16. Running it locally

| Step | Command |
| --- | --- |
| Install | `npm ci` |
| Start Docker Desktop, then local Supabase | `npm run db:local:start` |
| Build the local database from all migrations | `npm run db:local:reset` |
| Seed owners + demo tenants/events | `npm run seed:local` (demo password in `docs/TESTING.md`) |
| Run the app against the local stack | `npm run dev:local` → http://127.0.0.1:3000 |
| Local tools | Studio http://127.0.0.1:54323 · Mailpit http://127.0.0.1:54324 |
| Stop | `npm run db:local:stop` |

`.env.local` is never used for Supabase values by `dev:local`; scripts refuse to run
against a cloud database unless explicitly told to.

## 17. Everyday commands

| Goal | Command |
| --- | --- |
| Type check / lint / format | `npm run typecheck` · `npm run lint` · `npm run format` |
| All unit tests + guard scripts | `npm run test:unit` |
| Database tests (migrations, RLS) | `npm run test:db` |
| Browser tests | `npm run test:e2e` (smoke: `test:e2e:smoke`) |
| Mobile API end-to-end (local) | `npm run test:api:mobile:local` |
| Security suite (local/staging) | `npm run test:security` |
| Load tests (local) | `npm run test:load:reads`, `test:load:checkin:local` |
| Module checks / regenerate manifests | `npm run check:modules` · `npm run modules:generate` |
| Theme | `npm run theme:build` / `theme:check` / `theme:apply -- DESIGN.md` |
| Bundle size | `npm run analyze` |
| Cron once (manual) | `npm run cron:once` |

## 18. Change workflow

1. Branch from `main`; read the relevant spec in `docs/`.
2. Small change + tests. Before "done": typecheck, lint, unit, DB tests.
3. Commit (pre-commit hook formats and lints staged files), push, open a PR.
4. CI must pass. Merge to `main` → CI + E2E smoke → automatic deploy (~20 min).
5. Database migrations: additive SQL file in `supabase/migrations`, tested on PGlite and
   the local stack, then applied to production with `npx supabase db push --remote`
   (dry-run first) — owner approval required for anything destructive.
6. Roll back by redeploying an older image tag from the Deploy workflow.

## 19. Operating production

| Task | How |
| --- | --- |
| Is it up? | https://avoeline.aroxes.com/api/health → `{"ok":true}`; Lightsail console → `avoeline-web` → Metrics |
| Alerts | Email from AWS alarms (status check, CPU) and the monthly budget |
| Logs | SSH (port 2222) → `cd /opt/avoeline && docker compose logs -f app` (or `cron`, `caddy`) |
| Restart | `docker compose restart app` |
| Change a secret | Edit `/opt/avoeline/.env`, then `docker compose up -d` |
| Backups | Daily Lightsail snapshots of the server. Database backups depend on the Supabase plan (daily backups on Pro; check Supabase → Database → Backups) |
| Big event | Snapshot → create a 4 GB instance from it → move the static IP |
| Turn off auto-deploy | GitHub variable `DEPLOY_ENABLED=false` |
| Domain/DNS | Hostinger hPanel → aroxes.com → `avoeline` A record → 54.79.182.53 |
| HTTPS certificate | Automatic (Caddy, Let's Encrypt, renews by itself) |

## 20. Known gaps and follow-ups (as of 14 Dec 2026)

Fixed on 14 Dec: `next.config.ts` allowed optimized images only from the old Seoul Supabase
host; it now reads the host from `NEXT_PUBLIC_SUPABASE_URL`.

| Gap | Impact | Suggested fix |
| --- | --- | --- |
| Production smoke workflow falls back to the old Vercel URL | The daily smoke does not test AWS | Set GitHub secret `PRODUCTION_SMOKE_URL=https://avoeline.aroxes.com` |
| Event access codes stored in plain text (`events.access_code`) | Rule S7 asks for hashing; since 14 Dec clients can no longer read the column, so risk is server-side only | Hash at rest like hackathon codes (`access_code_hash`) |
| Rate limiter is in memory | Fine on one server; limits reset on restart and wouldn't be shared across servers | Redis when scaling out |
| No realtime (polling for scoreboards / scanner counts) | Slight delay, more requests | Supabase Realtime |
| `@vercel/speed-insights` still loaded | Leftover from Vercel, no data on AWS | Remove after Vercel is retired |
| Old Seoul Supabase project and Vercel project still exist | Cost/confusion | Pause, then delete after a stable week on AWS |
| Legacy services in `src/services` and 44 known module-boundary exceptions | Architecture debt (tracked baseline in CI) | Module plan phases C2/D2 |

## 21. Glossary

| Term | Meaning |
| --- | --- |
| **SaaS / multi-tenant** | One platform serving many separate organizations (tenants) |
| **App Router / Server Component** | Next.js routing where pages render on the server by default |
| **Server action** | A function the browser can call that runs only on the server |
| **Route handler** | An API endpoint file (`route.ts`) under `src/app/api` |
| **Proxy (middleware)** | Code that runs before a page to check the session and redirect |
| **RLS** | Row Level Security — database rules deciding which rows a role may see |
| **Service role** | The all-powerful database key, used only on the server |
| **Anon key** | The public database key; limited by RLS and privileges |
| **Migration** | A versioned SQL file that changes the database schema |
| **PGlite** | Postgres running inside Node for fast tests |
| **Module gate** | Plan module key checked by `hasModuleAccess()` |
| **Feature override** | Owner-granted temporary access to (or denial of) a module for one tenant |
| **DTO** | "Data transfer object" — the allowlisted shape sent to the browser/app |
| **Idempotency** | Repeating a request has the same effect as doing it once |
| **Keyset pagination** | Paging by "after this row" instead of page numbers |
| **Rate limit** | Maximum attempts per time window for one user/IP/action |
| **CSP / HSTS** | Browser security headers: allowed content sources / always use HTTPS |
| **HMAC** | A signature made with a secret key, used for QR tokens and flags |
| **PKCE** | A safer OAuth sign-in flow for Google connections |
| **Short code** | `AVO-XXXXXX`, a human-friendly registration or certificate code |
| **Outbox** | Queue of emails waiting to be sent by the cron worker |
| **GHCR** | GitHub Container Registry, where Docker images are stored |
| **Caddy** | Web server in front of the app that handles HTTPS |
| **Lightsail** | AWS's simple virtual private server product |

---

**Related documents:** `CLAUDE.md` (rules), `docs/PROJECT_CONTEXT.md` (history),
`docs/ENGINEERING_RULES.md`, `docs/architecture/modules.md`, `docs/architecture/theme.md`,
`docs/24-registration-state.md`, `docs/plan-limits.md`, `docs/16-platform-email.md`,
`docs/17-connections-system.md`, `docs/deploy/aws-lightsail.md`, `docs/local-stack.md`,
`docs/TESTING.md`, `docs/mobile-api-v1.md`, `docs/mobile/`.
