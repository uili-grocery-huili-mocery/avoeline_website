# Self-serve account deletion (org + login)

**Status:** done  
**Date:** 2026-12-10

## Decision

Option 1: department/club delete removes the organization (department → child clubs), related events/data via existing purge RPCs, and linked Auth logins. Organizer/vendor delete removes that user (events, bookings, profiles, Auth).

## Shipped

- `deleteOwnAccountAction` (`safeAction` + rate limit) → `purgeOrgWithAuth` / `purgeUserWithAuth` → sign-out → `/auth/signin?ok=account_deleted`
- `DeleteAccountPanel` on organizer profile, vendor profile, `/department/settings`, club home (president)
- Best-effort storage wipe: `tenants/{userId}` + fallback bucket prefix
- Unit tests for confirm helpers / owner block
- Platform owners cannot self-delete

## Manual test note

Destructive — only on local/staging with disposable accounts. Do not run against production tenants casually.
