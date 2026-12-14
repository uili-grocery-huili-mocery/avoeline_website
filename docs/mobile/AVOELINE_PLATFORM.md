# Avoeline platform guide for the mobile app

**For:** the developer or Claude Code agent working in the Flutter repo. It is the only
context they have about the web platform, so it is self-contained. The backend contract
is `docs/API.md` (a copy of the web repo's `docs/mobile-api-v1.md`).

**Source of truth:** the web repo `uili-grocery-huili-mocery/avoeline_website`. When this
file and the web repo disagree, the web repo wins; update this file.

Last updated: 14 Dec 2026.

---

## 1. Product and scope

Avoeline (by Aroxes) runs events end to end: organizers publish events and hackathons
(same entity, `isHackathon`), people register, pay, get a QR ticket, are checked in at the
door and receive certificates. The website is live at https://avoeline.aroxes.com.

The current store app is an **old Flutter app on Firebase with an old schema**. The new
app replaces it on the same store listings.

### In the app

| Area | Features |
| --- | --- |
| Account | Email + password sign-up/in, Google sign-in, profile, light/dark theme, sign out. Same accounts as the website. |
| Discover | Event list (featured first, then soonest), text search, filters (city, category, date window, free/paid), "Nearby" (device city), event detail. |
| Register | Event form (fields from the API), tier, promo code, access code (private events), invite links, waitlist, terms consent. |
| Pay | Manual: organizer's payment instructions + upload a screenshot (at registration or later). No card gateway exists. |
| Tickets | QR + `AVO-XXXXXX` code, stages (ready, awaiting payment/approval, waitlisted, checked in, cancelled), add to calendar, open on web. |
| Certificates | List, open/share verify link, download PDF. |
| Badges | Current tier and next tier (Explorer → Connector → Networker → Ambassador). |
| Check-in (organizers/staff) | Events they run or staff, QR scanner, manual search by name/email/code, live counts. |

### Not in the app (web only)

Creating/editing events, organizer dashboards, attendee management beyond check-in,
vendors, departments/clubs, SaaS admin, plans and billing, email campaigns, hackathon
competitions/teams (register on the web), judging. Organizers/vendors who sign in still
see their own tickets, plus the scanner if they run events, and a "Manage on the web" link.

### Removed features — never build

Online/virtual events, mentors, announcements, judging rubric, separate/global
leaderboard, competitors tab. The old app may have some; drop them.

---

## 2. Architecture: API first, a few direct reads

```
Flutter app
 ├─ Auth ──────────────► Supabase Auth (project yeeamedashfyurzoguqs, Sydney)
 │                        supabase_flutter, URL + anon key → access/refresh tokens
 │
 ├─ Business data ─────► https://avoeline.aroxes.com/api/v1/*   (docs/API.md)
 │   Authorization: Bearer <access_token>     Next.js on AWS Lightsail; decides price,
 │                                            capacity, access, state, permissions
 │
 ├─ Direct reads ──────► Supabase (RLS, read-only): event_categories, badge_tiers,
 │                        user_badges (own rows). Nothing else.
 │
 └─ Web pages ─────────► webUrl of an event, verify/download links of certificates,
                          /auth/forgot-password, /privacy, /terms
```

Why not read everything from Supabase directly: registration, pricing, discounts,
capacity, access codes, QR signing, uploads and emails are server logic shared with the
website (one implementation, no drift, fixes ship without an app update), and some of it
needs secrets that can never be inside an app. The database enforces this: client roles
can't write any table and can only read the display columns of `events`.

| Setting | Value |
| --- | --- |
| Supabase URL | `https://yeeamedashfyurzoguqs.supabase.co` |
| Supabase anon key | Supabase dashboard → Project Settings → API (public; pass with `--dart-define`) |
| API base | `https://avoeline.aroxes.com/api/v1` |
| Website | `https://avoeline.aroxes.com` |
| Logo (transparent PNG, black strokes) | `https://avoeline.aroxes.com/brand/avoeline-mark.png` |

Local backend for development: in the web repo run `npm run db:local:start`,
`npm run db:local:reset`, `npm run seed:local`, `npm run dev:local` → API at
`http://<your-LAN-IP>:3000/api/v1`, Supabase at `http://<LAN-IP>:54321` (local keys from
`npm run db:local:status`). Demo logins: `attendee1@avoeline.demo`,
`org.enterprise@avoeline.demo` etc. (password in the web repo `docs/TESTING.md`).

---

## 3. Authentication

- **Email + password:** `signUp` (sends a confirmation email from aroxes.com) and
  `signInWithPassword`. Until the email is confirmed the API refuses registration
  (`403 EMAIL_UNCONFIRMED`) — show "check your inbox" with a resend button.
- **Google:** native `google_sign_in`, then
  `supabase.auth.signInWithIdToken(provider: OAuthProvider.google, idToken, accessToken)`.
  Owner setup: create an **iOS** and an **Android** OAuth client (package name + SHA-1 of
  debug and release keys) in the same Google Cloud project as the web client
  `346057387026-…`, and add both client IDs in Supabase → Authentication → Providers →
  Google → Client IDs.
- **Forgot password:** open `https://avoeline.aroxes.com/auth/forgot-password` in the
  browser; the email link works on any device; then sign in in the app.
- **Tokens:** `supabase_flutter` refreshes them. A `dio` interceptor adds
  `Authorization: Bearer <session.accessToken>`; on `401` refresh once and retry, else sign out.
- `GET /me` → `userType`. Show the **Check-in** tab only when `GET /events` returns an
  event with `canCheckIn: true`.
- **Account deletion** (store requirement): Profile → Delete account → user types their
  email → `DELETE /me` → sign out. Attendee accounts only; organizers/vendors are sent to
  the website. Their past registrations and certificates stay with the organizers' events.

---

## 4. Data the app shows

See `docs/API.md` for every field. Key concepts:

**Ticket `stage`** (use this, not raw statuses):

| stage | UI |
| --- | --- |
| `ticket_ready` | QR from `qrToken` + `shortCode`, brightness up while shown |
| `checked_in` | QR dimmed, "Checked in" |
| `awaiting_payment` | `amountDue` + `paymentInstructions` + "Upload payment screenshot"; once `paymentProofSent`: "Proof sent — waiting for the organizer" |
| `awaiting_approval` | "Waiting for the organizer to approve" |
| `waitlisted` | "On the waitlist" (+ position) |
| `cancelled` | Greyed out |

`qrToken` is null unless the ticket can be admitted. Render with `qr_flutter`; never save it.

**Event registration state** (`event.registration`): show `message`; show the CTA
(`ctaLabel`) only when `canRegister` is true. States: `unpublished`, `not_open`, `open`,
`closing_soon`, `closed`, `full`, `waitlist`, `event_ended`, `preview`.

**Private events:** `GET /public/events/{id}` returns `access: "gated"` with `reason`
(`needs_code`, `bad_code`, `needs_invite`, …) → show a code field, call again with
`?code=`, and pass the same `accessCode` when registering. Invite links carry a token →
`?invite=` and `inviteToken`.

**Short code:** `AVO-XXXXXX` for humans (manual check-in, support). The QR carries a
separate signed token tied to one event.

**Payments:** manual only. Paid registration → `stage: awaiting_payment` → the user pays
outside the app (bank/wallet per `paymentInstructions`) → uploads a screenshot
(`POST /events/{id}/uploads` then `paymentProof` or `POST /registrations/{id}/payment-proof`)
→ the organizer approves on the web → ticket becomes `ticket_ready`. Physical-event
tickets don't need Apple/Google in-app purchase. Don't show card payment.

**Badges:** read `badge_tiers` (ordered by `sort_order`: explorer, connector, networker,
ambassador; `requirement_description`) and the user's `user_badges`. A badge discount is
applied by the server at registration; don't compute prices.

**Certificates:** list from `/me/certificates`; `verifyUrl` to share, `downloadUrl` for
the PDF (rendered on demand). Revoked ones show as revoked.

**Dates:** `14 Dec 2026` · `10:00 AM`, in `event.timezone`. Never numeric dates.

---

## 5. Theme

Mirror these into `lib/core/theme/tokens.dart` and build `ThemeData` (light + dark) from
them. Values from the web repo `src/styles/theme.tokens.json` (`marketing` set — the
public site look).

| Token (web name) | Light | Dark |
| --- | --- | --- |
| Primary / button (`mkt-btn`) | `#2563EB` | `#3B82F6` |
| Primary pressed (`mkt-btn-hover`) | `#1D4ED8` | `#60A5FA` |
| Accent deep (`mkt-accent-deep`) | `#1D4ED8` | `#93C5FD` |
| Background (`mkt-canvas`) | `#F6F8FC` | `#0B1120` |
| Surface / cards (`mkt-surface`) | `#FFFFFF` | `#131C31` |
| Text (`mkt-text`) | `#0F172A` | `#F8FAFC` |
| Text secondary (`mkt-muted`) | `#475569` | `#94A3B8` |
| Border (`mkt-line`) | `#E2E8F0` | `#1E293B` |
| Button text (`mkt-btn-fg`) | `#FFFFFF` | `#FFFFFF` |

Fonts: **Bricolage Grotesque** (headings), **Inter** (body), **JetBrains Mono** (codes).
Radius: cards 16, buttons/inputs 12. Logo mark is black on transparent — invert on dark.
Success/warning/error colours: use Material 3 defaults derived from the primary seed until
the web adds status tokens.

---

## 6. Replacing the old Firebase app

1. Inventory first (don't delete yet): screens, routes, packages, Firebase services
   (Auth, Firestore, Storage, FCM, Analytics, Crashlytics), assets, store identifiers
   (`applicationId`, bundle id), signing configs, version code/number.
2. **Keep** the bundle id / application id and signing keys so the release updates the
   existing listings. Bump the version above the store's current one.
3. Remove Firebase Auth/Firestore/Storage and the old models. FCM may stay only for push
   later; Crashlytics only without personal data.
4. No data migration: old users sign up again (same email works). Say so in release notes.
5. Old screens that map to §1 are rebuilt on the new API; everything else is removed.

---

## 7. Screens and flows

```
Launch → GET /version (force update?) → session? ─no─► Welcome → Sign in / Sign up (+ Google)
                                         │yes
                                         ▼
          Bottom tabs: Discover · Tickets · Certificates · Profile   [+ Check-in if canCheckIn]

Discover → list (search, filters, Nearby=device city) → Event detail
   → gated? enter code → detail
   → Register (form from formFields, tier, promo, terms)
       → free & no approval → ticket_ready
       → paid → awaiting_payment → upload screenshot → "proof sent"
       → approval / waitlist → matching stage
   → competitions/groups → "Register on the website" (webUrl)

Tickets → ticket (QR + code; pull to refresh; add to calendar; open on web)
Certificates → view / share verify link / download PDF
Profile → name, email, badges, theme, sign out, delete account (DELETE /me, see §3)
Check-in → my events → scanner (camera; haptic + sound per result; counts every 10 s)
                     → manual search (name / email / AVO code)
```

Location for "Nearby": ask only when the user taps it; resolve to a city on the device;
never send coordinates; never track in the background.

---

## 8. Quality bar

- `flutter analyze` clean, formatted, unit tests for API parsing/state, widget tests for
  key screens, an integration test for sign-in → discover → register (local backend).
- Both platforms: permissions text (camera, photos, location), dark mode, small screens,
  large text, screen-reader labels, offline/error states with retry.
- Store: privacy policy `https://avoeline.aroxes.com/privacy`, terms `/terms`, data-safety
  / privacy labels matching what the app actually collects, in-app account deletion (`DELETE /me`).

---

## 9. Security checklist for the app

- Tokens only in `supabase_flutter`'s secure storage; never in logs, analytics or crash reports.
- Certificate pinning not required; HTTPS only (no cleartext except the local dev host in debug builds).
- Validate deep links/QR text as opaque strings; never execute or open arbitrary URLs from a QR.
- Uploads: only images/PDF chosen by the user; strip nothing client-side (the server
  re-encodes and strips EXIF); show the server's message on errors.
- Release builds: obfuscation on (`--obfuscate --split-debug-info`), no debug banners,
  no test endpoints.

---

## 10. Gaps the app must handle (not built on the backend yet)

| Gap | App behaviour now | Backend plan |
| --- | --- | --- |
| Hackathon competitions, group registration | Open `webUrl` | Later API version |
| Event coordinates (true distance) | Nearby = same city | Additive migration + geocoding |
| Push notifications | None | `POST /me/devices` + FCM |
| Offline scanning | Online only, clear error | Signed per-device lists |
| Realtime counters | Poll every 10 s | Supabase Realtime |

---

## 11. Working across the two repos

1. Need an endpoint or field? Write a short spec (method, path, input, output, rules,
   errors) and hand it to the web repo. It is built there with tests and added to
   `docs/mobile-api-v1.md`; merging deploys it to avoeline.aroxes.com (~20 min).
2. Copy the updated `docs/mobile-api-v1.md` over `docs/API.md` here, then build the app side.
3. Breaking changes get a new path or `/v2`; the old one stays until old app versions are
   gone; `MOBILE_MIN_APP_VERSION` on the server forces updates.
