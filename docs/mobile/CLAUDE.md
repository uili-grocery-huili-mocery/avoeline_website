# Avoeline mobile (Flutter) — project memory

Avoeline is an event management SaaS by Aroxes (founder: Sheharyar Rana). This repo is
the iOS + Android app: attendees discover events, register, pay (manual proof), keep
tickets, certificates and badges; organizers and their staff get a check-in scanner.
Everything else (creating events, dashboards, vendors, admin) is web-only.

Read before any work, in this order:
1. `docs/AVOELINE_PLATFORM.md` — product, architecture, rules, theme, flows.
2. `docs/API.md` — the backend contract (copied from the web repo; the web repo wins).
3. `docs/BUILD_PLAN.md` — the phases, current phase and acceptance criteria.

## Stack
Flutter stable, Dart null safety · `supabase_flutter` (auth + the few direct reads in
API.md) · `dio` for `https://avoeline.aroxes.com/api/v1` · `flutter_riverpod` + `go_router`
· `qr_flutter`, `mobile_scanner`, `image_picker`, `google_fonts`, `google_sign_in`,
`url_launcher`, `flutter_secure_storage` (only via supabase_flutter's storage).
Backend: web repo `uili-grocery-huili-mocery/avoeline_website` (Next.js + Supabase).

## Non-negotiable rules
- **Server decides.** All writes and all business data go through `/api/v1` with
  `Authorization: Bearer <access_token>`. Never compute prices, discounts, seats,
  registration state or permissions in the app; show what the API returns. Never write to
  Supabase tables directly (the database refuses client writes anyway).
- **Secrets.** Only the Supabase URL + anon key ship in the app (via `--dart-define`).
  Never a service-role key, never another secret. Never print, log or commit secrets or
  tokens. `.env`, `*.jks`, `key.properties`, `GoogleService-Info.plist` with keys stay out of git.
- **Passwords** are never stored, shown, logged or emailed. Reset happens on the website.
- **QR codes and certificates** are rendered on demand from API data, never saved as files.
- **Registration data belongs to the organizer.** No analytics/crash payloads containing
  names, emails, phone numbers, answers or tokens. No hidden exports.
- **Theme** only from `lib/core/theme/` tokens (mirrors the web `theme.tokens.json`); no
  literal colours in widgets. Light + dark.
- **Dates** like `14 Dec 2026`, `10:00 AM`, in the event's timezone.
- **Removed features — never add:** online/virtual events, mentors, announcements,
  judging rubric, global leaderboard, competitors tab.
- **Claims match reality:** store text and UI only describe shipped features; anything
  else says "coming soon".
- **Missing endpoint?** Stop and write it up for the web repo (see PLATFORM §11). Don't
  work around the API from the app.

## How to work
- One phase of `docs/BUILD_PLAN.md` at a time; small, reviewable commits.
- Before saying "done": `flutter analyze` (no issues), `dart format --set-exit-if-changed .`,
  `flutter test` all green, and the phase's acceptance checks run on a real device or
  emulator (Android and iOS where possible). Say exactly what was and wasn't verified.
- Commit only when the owner asks. Branch per phase; never force-push `main`.
- Ask before deleting files you didn't create, changing store identifiers (bundle id,
  package name), signing setup, or anything billable.

## Testing and safety
- Real test inboxes only: sheharyarrana2003@gmail.com, eventflow355@gmail.com,
  muhammadsheharyarshahzadrana@gmail.com (Google: avoeline@gmail.com). Use these for
  production sign-ups; never invent real-looking addresses that could belong to someone.
- No load or security testing against production (`avoeline.aroxes.com`). For backend
  tests use the web repo's local stack (`npm run dev:local`) and point the app at it.
- Payment proof tests use obviously fake screenshots.
