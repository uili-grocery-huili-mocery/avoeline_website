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
