/**
 * Scheduled jobs — the one list (2026-12-09 QA: none of these had ever been scheduled;
 * there was no vercel.json and no worker). Used by scripts/cron/run.mjs (VPS / AWS
 * `worker` service, and local QA).
 *
 * Not scheduled on purpose:
 *   /api/cron/file-promote — moves tenant files to the organizer's Drive automatically,
 *   which CLAUDE.md rule 6 (2026-12-06) forbids: Drive only on explicit "Back up to my
 *   Drive". Owner decision pending to delete the route.
 */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const CRON_JOBS = [
  {
    name: "email-outbox",
    every: MINUTE,
    why: "drain queued organizer mail (certificates, batches)",
  },
  { name: "certificate-jobs", every: 5 * MINUTE, why: "throttled certificate archive/share jobs" },
  {
    name: "payment-holds",
    every: 5 * MINUTE,
    why: "F2/F9: release unpaid seats and unkept waitlist places, move the waitlist",
  },
  { name: "drive-backup", every: 5 * MINUTE, why: "advance organizer-started Drive backups" },
  { name: "sheet-syncs", every: HOUR, why: "refresh keep-in-sync Google Sheets" },
  { name: "feature-override-expiry", every: HOUR, why: "email tenants whose feature access ended" },
  {
    name: "plan-expiry",
    every: DAY,
    why: "plan reminders, read-only notice, move to Free after 30 days",
  },
  { name: "module-renewals", every: DAY, why: "module renewal reminders / read-only lapse" },
  { name: "connections-health", every: DAY, why: "connection health + reconnect notices" },
  { name: "linked-files", every: DAY, why: "re-verify Drive links" },
];
