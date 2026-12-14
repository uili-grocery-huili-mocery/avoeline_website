# Avoeline mobile API · v1

For the Flutter app (attendees + organizer/staff scanning). Base URL: the web app origin,
`https://avoeline.aroxes.com/api/v1`. Source: `src/app/api/v1/**`, wrappers in
`src/features/mobileApi/v1.ts`. End-to-end test: `npm run test:api:mobile:local`
(`tests/api/mobile-v1.local.mjs`, local stack only).

## Auth

1. Sign in with **Supabase Auth** in the app (`supabase_flutter`): email + password or Google. Use the same Supabase project URL and **anon** key as the web app (never the service-role key).
2. Send the session's access token: `Authorization: Bearer <access_token>`. Required on every endpoint except `/version` and `/public/*`, where it is optional (send it when signed in).
3. Refresh the session with the Supabase SDK as usual; on `401` refresh once, then send the user to sign-in. A sent-but-invalid token is a `401` even on `/public/*`.

No cookies, no API keys. Permissions are the same as on the web.

## Responses

```json
{ "ok": true, "data": { … } }
{ "ok": false, "error": { "code": "FORBIDDEN", "message": "You can't open this event." } }
```

`message` is written for the end user — show it as is. Codes: `BAD_REQUEST` 400, `UNAUTHORIZED` 401, `ACCOUNT_INACTIVE` 403, `FORBIDDEN` 403, `EMAIL_UNCONFIRMED` 403, `NOT_FOUND` 404, `TOO_LARGE` 413, `INVALID` 422, `WEB_ONLY` 422, registration refusals 422 (below), `RATE_LIMITED` 429 (wait; honour `Retry-After` when present), `SERVER_ERROR` 500, `UPLOAD_FAILED` 502.

## Endpoints

### Public (signed in or not)

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/version` | `{ api: "v1", minAppVersion }` — below it, show a blocking "update the app" screen |
| GET | `/public/events?q=&city=&category=&when=&price=&offset=0&limit=20` | `{ events: [EventCard], facets: { cities, categories }, total, nextOffset }`. Same list as the website: published, public, non-demo, active events; featured first, then soonest. `when` = `upcoming` (default) \| `weekend` \| `month` \| `all`; `price` = `all` \| `free` \| `paid`; `limit` ≤ 50 |
| GET | `/public/events/{eventId}?code=&invite=` | `{ access: "open", preview, event: EventDetail }` or `{ access: "gated", reason, eventId, title }` (private / invite-only: ask for the code and call again with `?code=`, or `?invite=<token>` from an invite link). Unknown → 404 |

`EventCard`: `{ id, title, shortDescription, category, eventType, format, startDate, startTime, city, venueName, imageUrl, priceLabel, isPaid, featured, availableSeats, capacityTotal, webUrl }`.

`EventDetail` is the website's allowlisted public event view (never contains access codes, guest lists, meeting passwords or private promo codes): `id, title, shortDescription, description, bannerImage, galleryImages, timezone, schedule, location, categoryLabel, seats { total, taken, left }, isFree, currency, pricingTiers, discounts, publicPromos, formFields, agenda, speakers, organizerChip, sponsors, isHackathon, competitions, groupRegistration, paymentInstructions, organizerConnectionsReady, registration { state, opensAt, closesAt, message, ctaLabel, canRegister }, webUrl`. Show `registration.message`; show a Register button only when `registration.canRegister` is true. Hackathons / competitions and group registration are web-only for now — open `webUrl`.

"Nearby": resolve the device location to a city on the device and pass `city=` (choose from `facets.cities`). Events have no coordinates yet.

### Attendee (signed in)

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/me` | `{ userId, name, email, userType, role }` |
| GET | `/me/tickets` | `{ tickets: [Ticket] }` |
| POST | `/events/{eventId}/uploads` | multipart/form-data, part `file` (image or PDF ≤ 5 MB) → `{ fileRef: "file:<id>" }`. The file is tied to this account and event |
| POST | `/events/{eventId}/registrations` | body below → `Registration` |
| POST | `/registrations/{registrationId}/payment-proof` | `{ "fileRef": "file:<id>" }` → `{ registrationId, stage, paymentProofSent: true }` (own registration, only while `stage = awaiting_payment`) |
| GET | `/me/certificates` | `{ certificates: [{ id, verificationCode, certificateNumber, status, recipientName, eventId, eventTitle, role, award, issuedAt, verifyUrl, downloadUrl }] }` — `verifyUrl` to share, `downloadUrl` = PDF rendered on demand |
| DELETE | `/me` | body `{ "confirm": "<account email>" }` → `{ deleted: true }`, then sign out locally. Attendee accounts only (organizer/vendor → `403 WEB_ONLY`, delete on the website). Past registrations, certificates and payments stay with the organizers' events, detached from the account; the profile and login are deleted. Wrong/missing email → `400 CONFIRM`. Limit 3 per 10 min |

Register body (unknown keys are rejected with 400 — the client never sends prices or statuses):

```json
{
  "answers": { "name": "Ayesha Khan", "phone": "0300…", "<fieldKey>": "value" },
  "ticketTierId": "<uuid, optional>",
  "tier": "<optional, when the event allows choosing>",
  "promoCode": "<optional>",
  "accessCode": "<private events>",
  "inviteToken": "<invite links>",
  "paymentProof": "file:<id> (optional; paid events can also send it later)",
  "acceptTerms": true,
  "communityOptIn": false
}
```

- `answers` keys are `formFields[].key` from the event detail. The registration is **always for the account's own confirmed email** (`answers.email` is ignored); `name` defaults to the account name. File questions take a `file:<id>` from `/uploads`.
- Unconfirmed email → `403 EMAIL_UNCONFIRMED`. Competitions/teams → `422 WEB_ONLY`.
- Refusals (422, `code` = upper-cased reason): `EVENT_CLOSED`, `EVENT_FULL`, `PLAN_LIMIT`, `NEEDS_CODE`, `BAD_CODE`, `NEEDS_INVITE`, `INVITE_EXPIRED`, `INVITE_USED`, `NOT_WHITELISTED`, `TIER_LOCKED`, `TIER_UNAVAILABLE`; `EVENT_NOT_FOUND` is 404. Field validation → `422 INVALID` with the field's label in the message.
- Retry-safe: if this account is already registered, the existing registration comes back with `alreadyRegistered: true`.
- Price, promo or badge discount (one offer), capacity, waitlist and approval are decided by the server.

`Registration`: `{ registrationId, shortCode, status, paymentStatus, stage, amountDue, currency, waitlistPosition, paymentInstructions, paymentProofSent, alreadyRegistered }`.

`Ticket`: `{ registrationId, shortCode, status, paymentStatus, stage, tier, checkedIn, amountDue, paymentProofSent, qrToken, event }`.

| `stage` | Meaning | Show |
| --- | --- | --- |
| `ticket_ready` | Confirmed | QR from `qrToken` + `shortCode` |
| `checked_in` | Admitted | QR dimmed, "Checked in" |
| `awaiting_payment` | Money owed (`amountDue`, `paymentInstructions`) | Upload / "proof sent, waiting for the organizer" when `paymentProofSent` |
| `awaiting_approval` | Organizer reviews registrations | "Waiting for approval" |
| `waitlisted` | No seat yet | "On the waitlist" (+ `waitlistPosition`) |
| `cancelled` | Cancelled / rejected | Greyed out |

`qrToken` is only present for `ticket_ready` and `checked_in` (null otherwise). Render it in the app; never save it as an image. Raw values: `status` ∈ `confirmed | pending | checked_in | waitlisted | cancelled`, `paymentStatus` ∈ `free | pending | completed | failed` — prefer `stage`.

### Organizer / staff (check-in)

| Method | Path | Who | Returns |
| --- | --- | --- | --- |
| GET | `/events` | organizer / staff | `{ events: [{ …event, role: "owner"\|"staff", canCheckIn }] }` — drafts/cancelled/archived left out; happening now first |
| GET | `/events/{eventId}` | owner / staff | `{ event, counts: { registered, checkedIn } }` — scanner header; poll every ~10 s while the scanner is open |
| GET | `/events/{eventId}/attendees?q=&offset=0&limit=50` | owner / staff | `{ items: [{ registrationId, name, email, shortCode, status, tier, checkedIn, checkedInAt }], nextOffset }` |
| POST | `/events/{eventId}/checkins` | owner / staff with check-in | body `{ "code": "<scanned QR text or AVO-XXXXXX>" }` → `{ status: "checked_in" \| "already_checked_in", registrationId, name, shortCode, method, checkedInAt }` |

Scanner `event`: `{ id, title, startDate, endDate, startTime, endTime, timezone, venue, city, bannerImage, lifecycle }`.

Check-in: POST the raw QR text. A ticket for another event → `404`. Double scans and two gates are safe (one `checked_in`, the rest `already_checked_in`); retries after a timeout are safe. `422 INVALID` = not admissible (cancelled, pending, waitlisted) — show the message, don't admit.

## Limits (per signed-in user, per minute)

Check-ins 300 · registrations 10 · account deletion 3 per 10 min · uploads 15 (+40 per IP) · payment proofs 10 · public lists/detail 120 (per user, or per IP when signed out).

## Direct Supabase reads (allowed)

The app may read these directly with the anon key + user session (RLS-protected,
read-only): `event_categories`, `badge_tiers`, `user_badges` (own rows). Everything else
goes through this API. Client roles can't write any table, and can read only the
display columns of `events` (migration `20261214120000_events_no_client_reads.sql`).

## Not in v1 yet

- Offline scanning (signed per-device list + queued scans).
- Live counters over Supabase Realtime instead of polling; push notifications.
- Competition/team and group registration in the app.
