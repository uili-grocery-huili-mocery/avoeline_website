# Readable URLs

Database ids are kept out of the address bar.

| Before | After |
| --- | --- |
| `/events/7ac7a54d-…` | `/events/codestorm-hackathon-2027` |
| `/events/{id}/tracks/{id}` | `/events/codestorm-hackathon-2027/tracks/ctf` |
| `/e/{id}` | redirects to `/events/{slug}` |
| `/organizer/{user id}/events/{event id}/attendees` | `/organizer/aroxes-events/events/codestorm-hackathon-2027/attendees` |
| `/vendor/{user id}/…`, `/attendee/{user id}/…` | `/vendor/{handle}/…`, `/attendee/{handle}/…` |

## How it works

- **Data** (migration `20261227093530_readable_urls.sql`): `events.slug`, `hackathon_tracks.slug`
  (unique per event) and `users.url_handle`. A slug is made from the event title, competition
  name, organization/business name or person's name (never the email), lower-case with hyphens,
  with `-2`, `-3`… on a clash. It is set once and does not change when something is renamed, so
  shared links keep working. New events and competitions get one from a trigger; missing ones are
  created on first use by `ensure_event_slug`, `ensure_track_slug`, `ensure_user_handle`
  (service role only).
- **Proxy** (`src/proxy.ts` + `src/lib/readableUrls.*`):
  - an id path (old links, emails, any link still built from an id) is **redirected** (307) to its
    readable form — page loads only (GET/HEAD);
  - a readable path is **rewritten** to the id route, so pages, server actions and every
    permission check keep working with ids. The ownership check runs on the rewritten ids, so a
    handle gives no more access than the id did.
  - Unknown slugs fall through and show the normal "Page not found".
- **Links we hand out** (canonical URLs, share buttons, guest/ticket emails, notifications) use
  `eventPath()` / `organizerPath()` from `src/lib/readableUrls.server.ts`, which avoids the
  redirect hop.

## What still uses an id, and why

- **Ticket links** (`/events/{slug}/ticket/{code}`): the last part is a long random code that
  only the attendee has. It is what keeps a ticket private, so it stays.
- **Public forms** (`/f/{token}`) already use a random token, not a database id.
- **Records without a name** inside a workspace (one booking, quote, support ticket, speaker
  edit page) still show their id after the readable workspace and event part.
- **Admin** pages (`/admin/...`) are owner-only and unchanged.
- Department and club areas are not covered yet.
