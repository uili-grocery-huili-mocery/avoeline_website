# Full QA matrix — every page + API route

**Generated:** 2026-11-28
**Counts:** 181 pages · 22 route handlers

Columns: URL · file · auth · risk · coverage · smoke.
Smoke filled in Q4. Proxy matcher: `/organizer|/vendor|/attendee|/admin|/department|/clubs` + forced auth paths — see `src/proxy.ts`.

## Summary by bucket

| Bucket | Pages |
| --- | ---: |
| admin | 24 |
| attendee | 1 |
| auth | 10 |
| clubs | 10 |
| compete | 3 |
| department | 12 |
| event_tabs | 39 |
| marketing | 18 |
| organizer | 29 |
| public_event | 20 |
| vendor | 15 |
| api (route.ts) | 22 |

## marketing

| URL | File | Auth | Risk | Coverage | Smoke |
| --- | --- | --- | --- | --- | --- |
| `/` | `src/app/(marketing)/page.tsx` | public/page | volume | none | static-ok |
| `/about` | `src/app/(marketing)/about/page.tsx` | public/page | volume | none | static-ok |
| `/access-denied` | `src/app/access-denied/page.tsx` | public/page | volume | none | static-ok |
| `/contact` | `src/app/(marketing)/contact/page.tsx` | public/page | volume | none | static-ok |
| `/content-rights` | `src/app/(marketing)/content-rights/page.tsx` | public/page | volume | none | static-ok |
| `/dev/design-system` | `src/app/dev/design-system/page.tsx` | public/page | volume | none | static-ok |
| `/legal` | `src/app/(marketing)/legal/page.tsx` | public/page | volume | none | static-ok |
| `/network` | `src/app/network/page.tsx` | public/page | volume | none | static-ok |
| `/organizer-agreement` | `src/app/(marketing)/organizer-agreement/page.tsx` | public/page | volume | none | static-ok |
| `/partners` | `src/app/(marketing)/partners/page.tsx` | public/page | volume | none | static-ok |
| `/plans` | `src/app/(marketing)/plans/page.tsx` | public/page | volume | none | static-ok |
| `/privacy` | `src/app/(marketing)/privacy/page.tsx` | public/page | volume | none | static-ok |
| `/support` | `src/app/support/page.tsx` | public/page | volume | none | static-ok |
| `/support/{ticketId}` | `src/app/support/[ticketId]/page.tsx` | public/page | volume | none | static-ok |
| `/suspended` | `src/app/suspended/page.tsx` | public/page | volume | none | static-ok |
| `/terms` | `src/app/(marketing)/terms/page.tsx` | public/page | volume | none | static-ok |
| `/unsubscribe` | `src/app/(marketing)/unsubscribe/page.tsx` | public/page | volume | none | static-ok |
| `/unsubscribe/organizer` | `src/app/(marketing)/unsubscribe/organizer/page.tsx` | public/page | volume | none | static-ok |

## auth

| URL | File | Auth | Risk | Coverage | Smoke |
| --- | --- | --- | --- | --- | --- |
| `/admin/signin` | `src/app/admin/signin/page.tsx` | public/auth | authz | none | static-ok |
| `/auth/change-password` | `src/app/auth/change-password/page.tsx` | public/auth | authz | none | static-ok |
| `/auth/forgot-password` | `src/app/auth/forgot-password/page.tsx` | public/auth | authz | none | static-ok |
| `/auth/reset-password` | `src/app/auth/reset-password/page.tsx` | public/auth | authz | none | static-ok |
| `/auth/signin` | `src/app/auth/signin/page.tsx` | public/auth | authz | none | static-ok |
| `/auth/signup` | `src/app/auth/signup/page.tsx` | public/auth | authz | none | static-ok |
| `/auth/signup/awaiting-approval` | `src/app/auth/signup/awaiting-approval/page.tsx` | public/auth | authz | none | static-ok |
| `/auth/signup/choose-role` | `src/app/auth/signup/choose-role/page.tsx` | public/auth | authz | none | static-ok |
| `/auth/signup/organizerSetup` | `src/app/auth/signup/organizerSetup/page.tsx` | public/auth | authz | none | static-ok |
| `/auth/signup/vendorSetup` | `src/app/auth/signup/vendorSetup/page.tsx` | public/auth | authz | none | static-ok |

## organizer

| URL | File | Auth | Risk | Coverage | Smoke |
| --- | --- | --- | --- | --- | --- |
| `/organizer` | `src/app/organizer/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}` | `src/app/organizer/[organizer_id]/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/all-vendors` | `src/app/organizer/[organizer_id]/all-vendors/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/analytics` | `src/app/organizer/[organizer_id]/analytics/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/booking-details/{booking_id}` | `src/app/organizer/[organizer_id]/booking-details/[booking_id]/page.tsx` | proxy+page | money | none | static-ok |
| `/organizer/{organizer_id}/booking-details/{booking_id}/counter-offer` | `src/app/organizer/[organizer_id]/booking-details/[booking_id]/counter-offer/page.tsx` | proxy+page | money | none | static-ok |
| `/organizer/{organizer_id}/chatbot` | `src/app/organizer/[organizer_id]/chatbot/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/dashboard` | `src/app/organizer/[organizer_id]/dashboard/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/designer` | `src/app/organizer/[organizer_id]/designer/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/email` | `src/app/organizer/[organizer_id]/email/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events` | `src/app/organizer/[organizer_id]/events/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/create` | `src/app/organizer/[organizer_id]/events/create/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/forms` | `src/app/organizer/[organizer_id]/forms/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/forms/{formId}` | `src/app/organizer/[organizer_id]/forms/[formId]/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/forms/{formId}/responses` | `src/app/organizer/[organizer_id]/forms/[formId]/responses/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/hackathon` | `src/app/organizer/[organizer_id]/hackathon/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/hackathon/create` | `src/app/organizer/[organizer_id]/hackathon/create/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/library` | `src/app/organizer/[organizer_id]/library/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/notifications` | `src/app/organizer/[organizer_id]/notifications/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/profile` | `src/app/organizer/[organizer_id]/profile/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/quotes` | `src/app/organizer/[organizer_id]/quotes/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/settings/connections` | `src/app/organizer/[organizer_id]/settings/connections/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/settings/email-batches` | `src/app/organizer/[organizer_id]/settings/email-batches/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/teams` | `src/app/organizer/[organizer_id]/teams/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/ushers` | `src/app/organizer/[organizer_id]/ushers/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/vendor-marketplace` | `src/app/organizer/[organizer_id]/vendor-marketplace/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/view-vendor` | `src/app/organizer/[organizer_id]/view-vendor/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/view-vendor/{vendor_id}` | `src/app/organizer/[organizer_id]/view-vendor/[vendor_id]/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/view-vendor/{vendor_id}/req-quote` | `src/app/organizer/[organizer_id]/view-vendor/[vendor_id]/req-quote/page.tsx` | proxy+page | volume | none | static-ok |

## event_tabs

| URL | File | Auth | Risk | Coverage | Smoke |
| --- | --- | --- | --- | --- | --- |
| `/organizer/{organizer_id}/events/{eventId}` | `src/app/organizer/[organizer_id]/events/[eventId]/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/access` | `src/app/organizer/[organizer_id]/events/[eventId]/access/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/agenda` | `src/app/organizer/[organizer_id]/events/[eventId]/agenda/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/agenda/create-agenda` | `src/app/organizer/[organizer_id]/events/[eventId]/agenda/create-agenda/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/attendees` | `src/app/organizer/[organizer_id]/events/[eventId]/attendees/page.tsx` | proxy+page | PII | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/certificates` | `src/app/organizer/[organizer_id]/events/[eventId]/certificates/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/certificates/making-template` | `src/app/organizer/[organizer_id]/events/[eventId]/certificates/making-template/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/competitions` | `src/app/organizer/[organizer_id]/events/[eventId]/competitions/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/competitions/{trackId}` | `src/app/organizer/[organizer_id]/events/[eventId]/competitions/[trackId]/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/edit` | `src/app/organizer/[organizer_id]/events/[eventId]/edit/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/expenses` | `src/app/organizer/[organizer_id]/events/[eventId]/expenses/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/exports` | `src/app/organizer/[organizer_id]/events/[eventId]/exports/page.tsx` | proxy+page | PII | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/files` | `src/app/organizer/[organizer_id]/events/[eventId]/files/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/hackathon` | `src/app/organizer/[organizer_id]/events/[eventId]/hackathon/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/hackathon/{trackId}` | `src/app/organizer/[organizer_id]/events/[eventId]/hackathon/[trackId]/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/pub-succ` | `src/app/organizer/[organizer_id]/events/[eventId]/pub-succ/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/scoreboard` | `src/app/organizer/[organizer_id]/events/[eventId]/scoreboard/page.tsx` | proxy+page | authz | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/settings` | `src/app/organizer/[organizer_id]/events/[eventId]/settings/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/speakers` | `src/app/organizer/[organizer_id]/events/[eventId]/speakers/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/speakers/create-speaker` | `src/app/organizer/[organizer_id]/events/[eventId]/speakers/create-speaker/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/sponsors` | `src/app/organizer/[organizer_id]/events/[eventId]/sponsors/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/staff` | `src/app/organizer/[organizer_id]/events/[eventId]/staff/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/submissions` | `src/app/organizer/[organizer_id]/events/[eventId]/submissions/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/tasks` | `src/app/organizer/[organizer_id]/events/[eventId]/tasks/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/teams` | `src/app/organizer/[organizer_id]/events/[eventId]/teams/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/tickets` | `src/app/organizer/[organizer_id]/events/[eventId]/tickets/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/events/{eventId}/vendors` | `src/app/organizer/[organizer_id]/events/[eventId]/vendors/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/hackathon/{eventId}` | `src/app/organizer/[organizer_id]/hackathon/[eventId]/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/hackathon/{eventId}/access` | `src/app/organizer/[organizer_id]/hackathon/[eventId]/access/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/hackathon/{eventId}/attendees` | `src/app/organizer/[organizer_id]/hackathon/[eventId]/attendees/page.tsx` | proxy+page | PII | none | static-ok |
| `/organizer/{organizer_id}/hackathon/{eventId}/certificates` | `src/app/organizer/[organizer_id]/hackathon/[eventId]/certificates/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/hackathon/{eventId}/competitions` | `src/app/organizer/[organizer_id]/hackathon/[eventId]/competitions/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/hackathon/{eventId}/competitions/{trackId}` | `src/app/organizer/[organizer_id]/hackathon/[eventId]/competitions/[trackId]/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/hackathon/{eventId}/scoreboard` | `src/app/organizer/[organizer_id]/hackathon/[eventId]/scoreboard/page.tsx` | proxy+page | authz | none | static-ok |
| `/organizer/{organizer_id}/hackathon/{eventId}/settings` | `src/app/organizer/[organizer_id]/hackathon/[eventId]/settings/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/hackathon/{eventId}/submissions` | `src/app/organizer/[organizer_id]/hackathon/[eventId]/submissions/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/hackathon/{eventId}/tasks` | `src/app/organizer/[organizer_id]/hackathon/[eventId]/tasks/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/hackathon/{eventId}/teams` | `src/app/organizer/[organizer_id]/hackathon/[eventId]/teams/page.tsx` | proxy+page | volume | none | static-ok |
| `/organizer/{organizer_id}/hackathon/{eventId}/tickets` | `src/app/organizer/[organizer_id]/hackathon/[eventId]/tickets/page.tsx` | proxy+page | volume | none | static-ok |

## public_event

| URL | File | Auth | Risk | Coverage | Smoke |
| --- | --- | --- | --- | --- | --- |
| `/apply/{token}` | `src/app/apply/[token]/page.tsx` | public/page | volume | none | static-ok |
| `/certificate/{code}` | `src/app/certificate/[code]/page.tsx` | public/page | volume | none | static-ok |
| `/collaborate/{token}` | `src/app/collaborate/[token]/page.tsx` | public/page | volume | none | static-ok |
| `/e/{eventId}` | `src/app/e/[eventId]/page.tsx` | public/page | volume | none | static-ok |
| `/events` | `src/app/events/page.tsx` | public/page | volume | none | static-ok |
| `/events/{eventId}` | `src/app/events/[eventId]/page.tsx` | public/page | volume | none | static-ok |
| `/events/{eventId}/mentors` | `src/app/events/[eventId]/mentors/page.tsx` | public/page | volume | none | static-ok |
| `/events/{eventId}/staff-apply/{formId}` | `src/app/events/[eventId]/staff-apply/[formId]/page.tsx` | public/page | volume | none | static-ok |
| `/events/{eventId}/ticket/{registrationId}` | `src/app/events/[eventId]/ticket/[registrationId]/page.tsx` | public/page | volume | none | static-ok |
| `/events/{eventId}/ticket/{registrationId}/team` | `src/app/events/[eventId]/ticket/[registrationId]/team/page.tsx` | public/page | volume | none | static-ok |
| `/events/{eventId}/ticket/{registrationId}/tracks/{trackId}/tasks` | `src/app/events/[eventId]/ticket/[registrationId]/tracks/[trackId]/tasks/page.tsx` | public/page | volume | none | static-ok |
| `/events/{eventId}/tracks` | `src/app/events/[eventId]/tracks/page.tsx` | public/page | volume | none | static-ok |
| `/events/{eventId}/tracks/{trackId}` | `src/app/events/[eventId]/tracks/[trackId]/page.tsx` | public/page | volume | none | static-ok |
| `/events/{eventId}/tracks/{trackId}/leaderboard` | `src/app/events/[eventId]/tracks/[trackId]/leaderboard/page.tsx` | public/page | volume | none | static-ok |
| `/events/{eventId}/tracks/{trackId}/tasks` | `src/app/events/[eventId]/tracks/[trackId]/tasks/page.tsx` | public/page | volume | none | static-ok |
| `/f/{token}` | `src/app/f/[token]/page.tsx` | public/page | volume | none | static-ok |
| `/teams` | `src/app/teams/page.tsx` | public/page | volume | none | static-ok |
| `/teams/join` | `src/app/teams/join/page.tsx` | public/page | volume | none | static-ok |
| `/verify` | `src/app/verify/page.tsx` | public/page | volume | none | static-ok |
| `/verify/{code}` | `src/app/verify/[code]/page.tsx` | public/page | volume | none | static-ok |

## compete

| URL | File | Auth | Risk | Coverage | Smoke |
| --- | --- | --- | --- | --- | --- |
| `/events/{eventId}/compete` | `src/app/events/[eventId]/compete/page.tsx` | public/page | authz | none | static-ok |
| `/events/{eventId}/enter` | `src/app/events/[eventId]/enter/page.tsx` | public/page | authz | none | static-ok |
| `/judge/{token}` | `src/app/judge/[token]/page.tsx` | public/page | authz | none | static-ok |

## vendor

| URL | File | Auth | Risk | Coverage | Smoke |
| --- | --- | --- | --- | --- | --- |
| `/vendor/{vendor_id}` | `src/app/vendor/[vendor_id]/page.tsx` | proxy+page | volume | none | static-ok |
| `/vendor/{vendor_id}/bookings` | `src/app/vendor/[vendor_id]/bookings/page.tsx` | proxy+page | money | none | static-ok |
| `/vendor/{vendor_id}/bookings/{booking_id}` | `src/app/vendor/[vendor_id]/bookings/[booking_id]/page.tsx` | proxy+page | money | none | static-ok |
| `/vendor/{vendor_id}/bookings/{booking_id}/counter-offer` | `src/app/vendor/[vendor_id]/bookings/[booking_id]/counter-offer/page.tsx` | proxy+page | money | none | static-ok |
| `/vendor/{vendor_id}/dashboard` | `src/app/vendor/[vendor_id]/dashboard/page.tsx` | proxy+page | volume | none | static-ok |
| `/vendor/{vendor_id}/notifications` | `src/app/vendor/[vendor_id]/notifications/page.tsx` | proxy+page | volume | none | static-ok |
| `/vendor/{vendor_id}/profile` | `src/app/vendor/[vendor_id]/profile/page.tsx` | proxy+page | volume | none | static-ok |
| `/vendor/{vendor_id}/quotes` | `src/app/vendor/[vendor_id]/quotes/page.tsx` | proxy+page | volume | none | static-ok |
| `/vendor/{vendor_id}/quotes/{quote_detail_id}` | `src/app/vendor/[vendor_id]/quotes/[quote_detail_id]/page.tsx` | proxy+page | volume | none | static-ok |
| `/vendor/{vendor_id}/quotes/prep-quote/{prep_quote_id}` | `src/app/vendor/[vendor_id]/quotes/prep-quote/[prep_quote_id]/page.tsx` | proxy+page | volume | none | static-ok |
| `/vendor/{vendor_id}/quotes/templates` | `src/app/vendor/[vendor_id]/quotes/templates/page.tsx` | proxy+page | volume | none | static-ok |
| `/vendor/{vendor_id}/services` | `src/app/vendor/[vendor_id]/services/page.tsx` | proxy+page | volume | none | static-ok |
| `/vendor/{vendor_id}/services/{service_id}/edit` | `src/app/vendor/[vendor_id]/services/[service_id]/edit/page.tsx` | proxy+page | volume | none | static-ok |
| `/vendor/{vendor_id}/services/add-service` | `src/app/vendor/[vendor_id]/services/add-service/page.tsx` | proxy+page | volume | none | static-ok |
| `/vendor/{vendor_id}/settings/connections` | `src/app/vendor/[vendor_id]/settings/connections/page.tsx` | proxy+page | volume | none | static-ok |

## attendee

| URL | File | Auth | Risk | Coverage | Smoke |
| --- | --- | --- | --- | --- | --- |
| `/attendee/{attendee_id}/dashboard` | `src/app/attendee/[attendee_id]/dashboard/page.tsx` | proxy+page | volume | none | static-ok |

## admin

| URL | File | Auth | Risk | Coverage | Smoke |
| --- | --- | --- | --- | --- | --- |
| `/admin` | `src/app/admin/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/admins` | `src/app/admin/admins/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/audit` | `src/app/admin/audit/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/billing/pending` | `src/app/admin/billing/pending/page.tsx` | proxy+page | money | none | static-ok |
| `/admin/categories` | `src/app/admin/categories/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/category-requests` | `src/app/admin/category-requests/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/clubs/{id}` | `src/app/admin/clubs/[id]/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/departments` | `src/app/admin/departments/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/departments/{id}` | `src/app/admin/departments/[id]/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/events` | `src/app/admin/events/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/organizers` | `src/app/admin/organizers/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/organizers/{organizerId}` | `src/app/admin/organizers/[organizerId]/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/orgs` | `src/app/admin/orgs/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/orgs/{orgId}` | `src/app/admin/orgs/[orgId]/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/plans` | `src/app/admin/plans/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/settings/billing` | `src/app/admin/settings/billing/page.tsx` | proxy+page | money | none | static-ok |
| `/admin/support` | `src/app/admin/support/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/support/{ticketId}` | `src/app/admin/support/[ticketId]/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/support/registrations` | `src/app/admin/support/registrations/page.tsx` | proxy+page | PII | none | static-ok |
| `/admin/tenants` | `src/app/admin/tenants/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/tenants/new` | `src/app/admin/tenants/new/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/vendors` | `src/app/admin/vendors/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/vendors/{vendorId}` | `src/app/admin/vendors/[vendorId]/page.tsx` | proxy+page | authz | none | static-ok |
| `/admin/website` | `src/app/admin/website/page.tsx` | proxy+page | authz | none | static-ok |

## department

| URL | File | Auth | Risk | Coverage | Smoke |
| --- | --- | --- | --- | --- | --- |
| `/department` | `src/app/department/page.tsx` | proxy+page | volume | none | static-ok |
| `/department/analytics` | `src/app/department/analytics/page.tsx` | proxy+page | volume | none | static-ok |
| `/department/announcements` | `src/app/department/announcements/page.tsx` | proxy+page | volume | none | static-ok |
| `/department/announcements/{id}` | `src/app/department/announcements/[id]/page.tsx` | proxy+page | volume | none | static-ok |
| `/department/clubs` | `src/app/department/clubs/page.tsx` | proxy+page | volume | none | static-ok |
| `/department/clubs/{clubId}` | `src/app/department/clubs/[clubId]/page.tsx` | proxy+page | volume | none | static-ok |
| `/department/clubs/{clubId}/settings/connections` | `src/app/department/clubs/[clubId]/settings/connections/page.tsx` | proxy+page | volume | none | static-ok |
| `/department/events` | `src/app/department/events/page.tsx` | proxy+page | volume | none | static-ok |
| `/department/marketplace` | `src/app/department/marketplace/page.tsx` | proxy+page | volume | none | static-ok |
| `/department/requests` | `src/app/department/requests/page.tsx` | proxy+page | volume | none | static-ok |
| `/department/settings/connections` | `src/app/department/settings/connections/page.tsx` | proxy+page | volume | none | static-ok |
| `/department/tenures` | `src/app/department/tenures/page.tsx` | proxy+page | volume | none | static-ok |

## clubs

| URL | File | Auth | Risk | Coverage | Smoke |
| --- | --- | --- | --- | --- | --- |
| `/clubs/{clubId}` | `src/app/clubs/[clubId]/page.tsx` | proxy+page | volume | none | static-ok |
| `/clubs/{clubId}/analytics` | `src/app/clubs/[clubId]/analytics/page.tsx` | proxy+page | volume | none | static-ok |
| `/clubs/{clubId}/designer` | `src/app/clubs/[clubId]/designer/page.tsx` | proxy+page | volume | none | static-ok |
| `/clubs/{clubId}/events` | `src/app/clubs/[clubId]/events/page.tsx` | proxy+page | volume | none | static-ok |
| `/clubs/{clubId}/hackathon` | `src/app/clubs/[clubId]/hackathon/page.tsx` | proxy+page | volume | none | static-ok |
| `/clubs/{clubId}/hackathon/create` | `src/app/clubs/[clubId]/hackathon/create/page.tsx` | proxy+page | volume | none | static-ok |
| `/clubs/{clubId}/marketplace` | `src/app/clubs/[clubId]/marketplace/page.tsx` | proxy+page | volume | none | static-ok |
| `/clubs/{clubId}/requests` | `src/app/clubs/[clubId]/requests/page.tsx` | proxy+page | volume | none | static-ok |
| `/clubs/{clubId}/teams` | `src/app/clubs/[clubId]/teams/page.tsx` | proxy+page | volume | none | static-ok |
| `/clubs/{clubId}/ushers` | `src/app/clubs/[clubId]/ushers/page.tsx` | proxy+page | volume | none | static-ok |

## API / route handlers

| URL | File | Auth | Risk | Coverage | Smoke |
| --- | --- | --- | --- | --- | --- |
| `/api/admin/picker-diagnostics` | `src/app/api/admin/picker-diagnostics/route.ts` | session | authz | partial | static-ok |
| `/api/certificates/{id}` | `src/app/api/certificates/[id]/route.ts` | public-token | authz | partial | static-ok |
| `/api/connections/{provider}/callback` | `src/app/api/connections/[provider]/callback/route.ts` | session | authz | partial | static-ok |
| `/api/connections/{provider}/start` | `src/app/api/connections/[provider]/start/route.ts` | session | authz | partial | static-ok |
| `/api/connections/google/picker-token` | `src/app/api/connections/google/picker-token/route.ts` | session | authz | partial | static-ok |
| `/api/cron/certificate-jobs` | `src/app/api/cron/certificate-jobs/route.ts` | CRON_SECRET | authz | partial | static-ok |
| `/api/cron/connections-health` | `src/app/api/cron/connections-health/route.ts` | CRON_SECRET | authz | partial | static-ok |
| `/api/cron/email-outbox` | `src/app/api/cron/email-outbox/route.ts` | CRON_SECRET | authz | partial | static-ok |
| `/api/cron/feature-override-expiry` | `src/app/api/cron/feature-override-expiry/route.ts` | CRON_SECRET | authz | partial | static-ok |
| `/api/cron/file-promote` | `src/app/api/cron/file-promote/route.ts` | CRON_SECRET | authz | partial | static-ok |
| `/api/cron/linked-files` | `src/app/api/cron/linked-files/route.ts` | CRON_SECRET | authz | partial | static-ok |
| `/api/cron/plan-expiry` | `src/app/api/cron/plan-expiry/route.ts` | CRON_SECRET | authz | partial | static-ok |
| `/api/cron/sheet-syncs` | `src/app/api/cron/sheet-syncs/route.ts` | CRON_SECRET | authz | partial | static-ok |
| `/api/email/google/callback` | `src/app/api/email/google/callback/route.ts` | session | authz | partial | static-ok |
| `/api/events/{eventId}/calendar.ics` | `src/app/api/events/[eventId]/calendar.ics/route.ts` | public-token | authz | partial | static-ok |
| `/api/files/{id}` | `src/app/api/files/[id]/route.ts` | authorizeStoredFile | authz | partial | static-ok |
| `/api/qr/{token}` | `src/app/api/qr/[token]/route.ts` | public-token | authz | partial | static-ok |
| `/api/uploads/complete` | `src/app/api/uploads/complete/route.ts` | session | authz | partial | static-ok |
| `/api/uploads/proof` | `src/app/api/uploads/proof/route.ts` | registration-gate | authz | partial | static-ok |
| `/api/uploads/session` | `src/app/api/uploads/session/route.ts` | session | authz | partial | static-ok |
| `/auth/callback` | `src/app/auth/callback/route.ts` | public/auth | authz | partial | static-ok |
| `/certificate/{code}/download` | `src/app/certificate/[code]/download/route.ts` | session | authz | partial | static-ok |

## Smoke notes

- static-ok: file exists + inventory complete (Q4 static pass). Live browser smoke still pending for gated roles.
- AUTH-A tabs (overview/certs/speakers/vendors): code-proven `assertEventActor` → notFound.

## Inventory sign-off

- Page count matches glob: **181** (expected 181).
- Route count matches glob: **22** (expected 22).
- Reconciled with explore pre-inventory + `completeContext.md` App routes.
- **Q0 complete** — proceed to Q0b / Q1 without blocking on human re-review (program execution mode).
