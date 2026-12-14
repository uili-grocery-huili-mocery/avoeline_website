# Avoeline mobile — build plan

Work one phase at a time, on its own branch. A phase is done only when every acceptance
check passes and is reported honestly (what was verified on which device/OS).
Backend contract: `docs/API.md`. Rules: `CLAUDE.md`. Context: `docs/AVOELINE_PLATFORM.md`.

## Phase 0 — Inventory and plan (no code changes)

- Read the old app: list screens, routes, packages, Firebase services, assets, store
  identifiers (Android `applicationId`, iOS bundle id), signing setup, current versions.
- Write `docs/MIGRATION_NOTES.md`: what is kept (ids, signing, assets), what is removed,
  what is rebuilt, open questions for the owner.
- **Done when:** the owner has read MIGRATION_NOTES and answered the open questions.

## Phase 1 — Foundation

- Remove Firebase Auth/Firestore/Storage code and packages (keep ids and signing).
- Structure: `lib/core` (config, theme, api client, errors, router), `lib/features/<area>/{data,domain,ui}`.
- Config via `--dart-define`: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `API_BASE_URL`; a
  `debug-local` flavor pointing at the web repo's local stack.
- Theme tokens (PLATFORM §5), fonts, logo, light/dark, `ThemeData` from tokens only.
- `ApiClient` (dio): base URL, Bearer interceptor, refresh-once-on-401, envelope parsing
  (`{ok,data}` / `{ok,error:{code,message}}`) into typed `ApiException(code, message, status)`,
  429 handling, timeouts, no logging of headers/bodies in release.
- `GET /version` gate on launch.
- **Acceptance:** app builds and runs on Android + iOS; `flutter analyze`/tests green;
  unit tests for envelope parsing, error mapping, refresh-and-retry; force-update screen
  shows when `minAppVersion` is above the app version.

## Phase 2 — Auth

- Welcome, sign up, sign in, Google (native), "check your inbox", forgot password (web),
  sign out. Session restore on launch.
- **Acceptance:** new account → confirm email (use a CLAUDE.md test inbox) → signed in;
  wrong password message; Google sign-in on both platforms; token refresh after expiry;
  sign out clears everything.

## Phase 3 — Discover

- List with pagination (`nextOffset`), pull to refresh, search, filters (city, category,
  when, free/paid), Nearby (device → city, permission only on tap), featured badge.
- Event detail: banner, dates (human format, event timezone), venue/map link, organizer,
  tiers, agenda, speakers, `registration.message`, Register CTA only when `canRegister`.
- Gated events: code entry → reload with `?code=`. Hackathon/group → "Register on the website".
- **Acceptance:** works signed out and in; empty/error/offline states; no price math in the
  app; widget tests for card + detail states (open, gated, closed, full, waitlist, ended).

## Phase 4 — Register and pay

- Dynamic form from `formFields` (text, textarea, number, email, phone, url, date,
  dropdown, radio, checkbox, file), validation messages from the API, tier picker, promo
  field, terms checkbox (links to /terms and /privacy), community opt-in.
- File questions and payment screenshot: pick image/PDF → `POST /events/{id}/uploads` → `fileRef`.
- Submit → show result by `stage`; idempotent retry on timeout (`alreadyRegistered`).
- Later payment: from the ticket, upload screenshot → `POST /registrations/{id}/payment-proof`.
- **Acceptance (against the local backend):** free event → ticket ready; private event
  needs the code; full event → waitlist; paid → awaiting payment → proof sent; refusal
  codes show the API message; double-tap submit creates one registration.

## Phase 5 — Tickets, certificates, badges, profile

- Tickets list + detail (QR via `qr_flutter`, brightness up, `AVO` code, stage UI,
  add to calendar, open on web), pull to refresh.
- Certificates: list, share `verifyUrl`, open `downloadUrl`.
- Badges: direct read of `badge_tiers` + own `user_badges`.
- Profile: name/email, theme switch, sign out, delete account (type email to confirm → `DELETE /me` → sign out; organizers/vendors get the web link).
- **Acceptance:** QR only for `ticket_ready`/`checked_in`; checked-in ticket updates after
  a scan; certificate links open; badges render for zero and multiple earned.

## Phase 6 — Organizer check-in

- Check-in tab only when `GET /events` has `canCheckIn`. Event picker → scanner
  (`mobile_scanner`) → `POST /events/{id}/checkins` with the raw text → green/amber/red
  result with haptics + sound; header counts polled every 10 s; manual search.
- **Acceptance:** valid ticket → checked_in; second scan → already checked in; ticket of
  another event → refused; pending/cancelled → refused with message; attendee account
  doesn't see the tab; 30 scans in a row without the camera freezing.

## Phase 7 — Release

- App icons/splash from the logo, store screenshots, privacy labels / data safety,
  release notes ("new app; please sign up again"), obfuscated release builds, internal
  testing track (Play) / TestFlight.
- **Acceptance:** the owner installs both builds from the test tracks and runs the
  checklist: sign up, discover, register free + paid, ticket QR, scan at the door,
  certificate, dark mode.

## Backend items to request from the web repo (when reached)

- Push device registration + notifications.
- Competition/team and group registration API (if the app should support them).
- Event coordinates for true distance-based Nearby.
