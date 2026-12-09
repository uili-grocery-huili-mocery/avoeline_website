# QA bugfix + parallel reads (2026-12-05)

## Goal

Close remaining full-QA gaps: serial await waterfalls on hot organizer routes, Google/signup role defaulting to attendee, and confirmed redirect/auth destination bugs.

## Shipped

1. **`hasModuleAccessMany`** — one profile/plan/overrides wave for N module keys; wired into event layout, organizer nav, staff tab; `hasModuleAccess` delegates to Many([key]).
2. **Event layout** — `getEventCore` + parallel grant / pathname / modules / hackathon.
3. **Attendees** — AUTH-B ACL-first; merge registration + related reads; merge user/proof/file signed URL wave.
4. **Signup / OAuth** — organizer|vendor only on self-serve; `?role=` + intent cookie; incomplete trigger-attendee upgrade in `/auth/callback`.
5. **Redirects** — `safeNextPath`, `resolvePostAuthDestination` (no `next` skip of onboarding); Google keeps `next`; promote → `/admin/signin`; setup wrong-role → landing; `requireRole` preserves `next`.

## Verify

- `npm run test:security:unit` — 40/40
- Targeted unit: `safeNextPath` + permissions — pass
- `tsc --noEmit` — pass

## Follow-ups

- Live J1–J11 smoke + load TTFB
- PERF-007 / 009 / 010 backlog
- AUTH-C / AUTH-F deferred
