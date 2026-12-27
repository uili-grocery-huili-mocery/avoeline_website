/** Pure plan + override resolution (docs/04 / T9). Mirrors hasModuleAccess. */
import { FREE_LEVEL_FALLBACK, type ModuleKey } from "./moduleKeys";

/**
 * Apply FREE_LEVEL_FALLBACK to resolved results: a new free-level key is also granted when
 * the key that used to gate its screens is granted, unless the new key is explicitly denied.
 */
export function withFreeLevelFallback(
  resolved: Record<string, boolean>,
  deniedKeys: ReadonlySet<string> = new Set(),
): Record<string, boolean> {
  const out = { ...resolved };
  for (const [key, fallback] of Object.entries(FREE_LEVEL_FALLBACK) as [ModuleKey, ModuleKey][]) {
    if (!(key in out) || out[key] || deniedKeys.has(key)) continue;
    if (out[fallback]) out[key] = true;
  }
  return out;
}

export type OverrideRow = {
  expires_at?: string | null;
  denied?: boolean | null;
  target_org_id?: string | null;
};

export type ResolveModuleAccessInput = {
  nowIso: string;
  /** Personal feature_overrides for this organizer + module. */
  personalOverrides: OverrideRow[];
  /** Org-targeted overrides for this module (any org). Filtered by profileOrgId. */
  orgOverrides: OverrideRow[];
  profileOrgId?: string | null;
  /** Club / org module access rows that already match this module. */
  clubAccessEnabled: boolean;
  /**
   * P2: tenant installed/purchased this module (`tenant_modules` status active|grace)
   * for the organizer or one of their orgs/clubs. Widens access only.
   */
  tenantModuleActive?: boolean;
  planIncludedModules: string[] | null | undefined;
  planIsActive: boolean | null | undefined;
  moduleKey: string;
  /** When true, overrideLive is injected for tests. */
  overrideLive: (row: OverrideRow, nowIso: string) => boolean;
};

/**
 * Precedence: deny → grant (personal) → org deny → org grant → club org_module_access
 * → installed module (tenant_modules) → plan.
 * Inactive plan → false (after overrides/club/installed module — a separately
 * purchased module keeps working while the base plan is inactive).
 */
export function resolveModuleAccessFromRows(input: ResolveModuleAccessInput): boolean {
  const {
    nowIso,
    personalOverrides,
    orgOverrides,
    profileOrgId,
    clubAccessEnabled,
    tenantModuleActive,
    planIncludedModules,
    planIsActive,
    moduleKey,
    overrideLive,
  } = input;

  if (!moduleKey) return false;

  const live = personalOverrides.filter((row) => overrideLive(row, nowIso));
  if (live.some((row) => row.denied)) return false;
  if (live.some((row) => !row.denied)) return true;

  const orgLive = orgOverrides.filter(
    (row) => row.target_org_id === profileOrgId && overrideLive(row, nowIso),
  );
  if (orgLive.some((row) => row.denied)) return false;
  if (orgLive.some((row) => !row.denied)) return true;

  if (clubAccessEnabled) return true;

  if (tenantModuleActive) return true;

  if (planIsActive === false) return false;
  const included = planIncludedModules ?? [];
  return included.includes(moduleKey);
}
