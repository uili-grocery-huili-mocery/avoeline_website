/**
 * Pure helpers for the P2 module registry (client-safe, no DB).
 * plans/2026-12-06-modular-multi-tenant-platform.md §4
 */

export type TenantModuleStatus = "pending_payment" | "active" | "grace" | "removed";

export type TenantModuleRow = {
  module_key: string;
  status: string | null;
  grace_until?: string | null;
  /** End of the paid term (null for admin grants / open-ended). */
  current_period_end?: string | null;
};

/** Days an active purchase keeps working after its term ends (renewal window). */
export const RENEWAL_LEEWAY_DAYS = 7;

/**
 * Module keys that currently grant access from `tenant_modules` rows.
 * `active` counts until current_period_end + RENEWAL_LEEWAY_DAYS (open-ended if null);
 * `grace` counts until `grace_until` (open-ended if null);
 * `pending_payment` and `removed` never count.
 */
export function activeInstalledKeys(rows: readonly TenantModuleRow[], nowIso: string): Set<string> {
  const now = Date.parse(nowIso);
  const out = new Set<string>();
  for (const row of rows) {
    const status = String(row.status || "");
    if (status === "active") {
      const end = row.current_period_end ? Date.parse(row.current_period_end) : NaN;
      const leewayMs = RENEWAL_LEEWAY_DAYS * 24 * 60 * 60 * 1000;
      if (!row.current_period_end || !Number.isFinite(end) || end + leewayMs > now) {
        out.add(String(row.module_key));
      }
    } else if (status === "grace") {
      const until = row.grace_until ? Date.parse(row.grace_until) : NaN;
      if (!row.grace_until || (Number.isFinite(until) && until > now)) {
        out.add(String(row.module_key));
      }
    }
  }
  return out;
}

/** Days a lapsed module stays readable (data visible, changes blocked) — plan §7 "read-only grace". */
export const READ_ONLY_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export type ModuleAccessLevel = "full" | "read" | "none";

/** When access from this row stops (ms since epoch); null = open-ended; NaN = never granted. */
function accessEndMs(row: TenantModuleRow): number | null {
  const status = String(row.status || "");
  if (status === "active") {
    if (!row.current_period_end) return null;
    const end = Date.parse(row.current_period_end);
    return Number.isFinite(end) ? end + RENEWAL_LEEWAY_DAYS * DAY_MS : null;
  }
  if (status === "grace") {
    if (!row.grace_until) return null;
    const until = Date.parse(row.grace_until);
    return Number.isFinite(until) ? until : null;
  }
  return NaN;
}

/**
 * Module keys whose install has lapsed within the last READ_ONLY_DAYS: the
 * tenant can still open and read that module's data, but not change it.
 */
export function readOnlyInstalledKeys(
  rows: readonly TenantModuleRow[],
  nowIso: string,
): Set<string> {
  const now = Date.parse(nowIso);
  const full = activeInstalledKeys(rows, nowIso);
  const out = new Set<string>();
  for (const row of rows) {
    const key = String(row.module_key);
    if (full.has(key)) continue;
    const end = accessEndMs(row);
    if (end == null || Number.isNaN(end)) continue;
    if (now >= end && now < end + READ_ONLY_DAYS * DAY_MS) out.add(key);
  }
  return out;
}

export type RenewalStage = "week" | "day" | "ended" | "lapsed";

/**
 * Which renewal email (if any) an install is due for. Only paid, active terms:
 * `week`/`day` before the term ends, `ended` during the 7-day leeway, `lapsed`
 * in the first 3 days after access switches off (data now read-only).
 */
export function renewalReminderStage(row: TenantModuleRow, nowIso: string): RenewalStage | null {
  if (String(row.status || "") !== "active" || !row.current_period_end) return null;
  const end = Date.parse(row.current_period_end);
  const now = Date.parse(nowIso);
  if (!Number.isFinite(end) || !Number.isFinite(now)) return null;
  const left = end - now;
  if (left > 0 && left <= DAY_MS) return "day";
  if (left > DAY_MS && left <= 7 * DAY_MS) return "week";
  const stop = end + RENEWAL_LEEWAY_DAYS * DAY_MS;
  if (left <= 0 && now < stop) return "ended";
  if (now >= stop && now < stop + 3 * DAY_MS) return "lapsed";
  return null;
}

/**
 * Per-event switch. Modules marked `optIn` (e.g. hackathon) are off for an event
 * until a row enables them; everything else is on unless a row disables it.
 */
export function eventModuleEnabled(
  row: { enabled: boolean | null } | null | undefined,
  opts: { optIn: boolean },
): boolean {
  if (!row) return !opts.optIn;
  return row.enabled !== false;
}

/** Modules that change what an event *is* — off unless the event turns them on. */
export const EVENT_OPT_IN_MODULES: ReadonlySet<string> = new Set(["hackathon_ops"]);

/**
 * Dependencies not yet satisfied (enforced at install time in P4, not in the gate,
 * so existing access is never revoked by a catalog change).
 */
export function missingDependencies(
  dependsOn: readonly string[] | null | undefined,
  available: ReadonlySet<string>,
): string[] {
  return (dependsOn ?? []).filter((k) => !available.has(k));
}
