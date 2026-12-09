# Avoeline mobile API · v1

For the Flutter app (attendees + organizer/staff scanning). Base URL: the web app origin, e.g. `https://avoeline.aroxes.com/api/v1`.

## Auth

1. Sign in with **Supabase Auth** in the app (`supabase_flutter`): email + password or Google. Use the same Supabase project URL and **anon** key as the web app (never the service-role key).
2. Send the session's access token on every call: `Authorization: Bearer <access_token>`.
3. Refresh the session with the Supabase SDK as usual; on `401` refresh once, then send the user to sign-in.

No cookies, no API keys. Permissions are the same as on the web: owners and staff whose position allows the Attendees tab can check people in.

## Responses

```json
{ "ok": true, "data": { … } }
{ "ok": false, "error": { "code": "FORBIDDEN", "message": "You can't open this event." } }
```

`message` is written for the end user. Codes: `UNAUTHORIZED` 401, `ACCOUNT_INACTIVE` 403, `FORBIDDEN` 403, `NOT_FOUND` 404, `INVALID` 422, `BAD_REQUEST` 400, `RATE_LIMITED` 429 (honour `Retry-After`), `SERVER_ERROR` 500.

## Endpoints

| Method | Path | Who | Returns |
| --- | --- | --- | --- |
| GET | `/version` | public | `{ api: "v1", minAppVersion }` — ask the user to update when the app is older |
| GET | `/me` | any | `{ userId, name, email, userType, role }` — `userType` `organizer`/`vendor`/`attendee` decides which tabs to show |
| GET | `/me/tickets` | any | `{ tickets: [{ registrationId, shortCode, status, tier, checkedIn, qrToken, event }] }` — render `qrToken` as a QR code; show `shortCode` under it |
| GET | `/events` | organizer / staff | `{ events: [{ …event, role: "owner"\|"staff", canCheckIn }] }` — events they run or staff; drafts/cancelled/archived left out; happening now first |
| GET | `/events/{eventId}` | owner / staff | `{ event, counts: { registered, checkedIn } }` — scanner header; poll every ~10 s while the scanner is open |
| GET | `/events/{eventId}/attendees?q=&offset=0&limit=50` | owner / staff | `{ items: [{ registrationId, name, email, shortCode, status, tier, checkedIn, checkedInAt }], nextOffset }` — manual lookup by name, email or AVO- code |
| POST | `/events/{eventId}/checkins` | owner / staff with check-in | body `{ "code": "<scanned QR text or AVO-XXXXXX>" }` → `{ status: "checked_in" \| "already_checked_in", registrationId, name, shortCode, method, checkedInAt }` |

`event` objects: `{ id, title, startDate, endDate, startTime, endTime, timezone, venue, city, bannerImage, lifecycle }` (`lifecycle`: `upcoming`, `ongoing`, `completed`, `published`).

### Check-in behaviour

- Scan → POST the raw QR text as `code`. A ticket QR is a signed token tied to one event: a ticket for another event returns `404 NOT_FOUND` ("That code is not for this event").
- Double scans and two gates scanning the same ticket are safe: exactly one gets `checked_in`, the rest get `already_checked_in` with the original time when known. Retrying after a timeout is safe.
- `422 INVALID`: cancelled, rejected or waitlisted registration — show the message, do not admit.
- Rate limit: 300 check-ins per minute per signed-in user.

## Not in v1 yet (planned with P9)

- Offline scanning: signed per-device attendee list + queued scans flushed in a batch (`checkin_scan_batch`).
- Live counters pushed over Supabase Realtime Broadcast instead of polling.
- Push notifications.
