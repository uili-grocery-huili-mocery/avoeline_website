import { cache } from "react";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { FREE_LEVEL_FALLBACK, isModuleKey, type ModuleKey } from "./moduleKeys";
import { overrideLive } from "./overrideLive.logic";
import { resolveModuleAccessFromRows, withFreeLevelFallback } from "./resolveModuleAccess.logic";
import {
  activeInstalledKeys,
  readOnlyInstalledKeys,
  type ModuleAccessLevel,
} from "@/src/features/modules";
import { effectivePlanKey, planReadOnlyKey } from "@/src/lib/planLapse.logic";

/** Clubs this user presidents or owns — not only organizer_profiles.org_id. */
export const clubsLedByUser = cache(async (userId: string): Promise<string[]> => {
  if (!userId) return [];
  const [{ data: memberships }, { data: owned }] = await Promise.all([
    supabaseAdmin
      .from(TABLES.ORG_MEMBERSHIPS)
      .select("org_id")
      .eq("user_id", userId)
      .eq("role", "president"),
    supabaseAdmin
      .from(TABLES.ORGANIZATIONS)
      .select("id")
      .eq("org_type", "club")
      .eq("owner_user_id", userId),
  ]);
  return [
    ...new Set([
      ...(memberships ?? []).map((m) => String(m.org_id)),
      ...(owned ?? []).map((o) => String(o.id)),
    ]),
  ];
});

/** The user's orgs/clubs plus each one's parent department (one query). */
const installScopeOrgIds = cache(async (orgIds: string[]): Promise<string[]> => {
  const ids = [...new Set(orgIds.filter(Boolean))];
  if (!ids.length) return [];
  const { data } = await supabaseAdmin
    .from(TABLES.ORGANIZATIONS)
    .select("id, parent_org_id")
    .in("id", ids);
  const parents = (data ?? []).map((r) => r.parent_org_id).filter(Boolean) as string[];
  return [...new Set([...ids, ...parents.map(String)])];
});

function installTenantFilter(userId: string, orgIds: string[]): string {
  const uuid = /^[0-9a-f-]{36}$/i;
  const safe = orgIds.filter((id) => uuid.test(id));
  return safe.length
    ? `user_id.eq.${userId},org_id.in.(${safe.join(",")})`
    : `user_id.eq.${userId}`;
}

/** Installs (active/grace) that apply to this organizer: own, their clubs, those clubs' departments. */
async function installRowsFor(organizerId: string, keys: readonly string[]) {
  const { data: profile } = await supabaseAdmin
    .from(TABLES.ORGANIZER_PROFILES)
    .select("org_id")
    .eq("user_id", organizerId)
    .maybeSingle();
  const ledClubs = await clubsLedByUser(organizerId);
  const orgIds = await installScopeOrgIds(
    [profile?.org_id as string | undefined, ...ledClubs].filter(Boolean) as string[],
  );
  const { data } = await supabaseAdmin
    .from(TABLES.TENANT_MODULES)
    .select("module_key, status, grace_until, current_period_end")
    .in("module_key", [...keys])
    .in("status", ["active", "grace"])
    .or(installTenantFilter(organizerId, orgIds));
  return data ?? [];
}

/**
 * The account plan ended less than 30 days ago and included this module: its data stays
 * readable (changes refused) until the account moves to Free.
 */
const readableFromEndedPlan = cache(
  async (organizerId: string, moduleKey: ModuleKey): Promise<boolean> => {
    const { data: profile } = await supabaseAdmin
      .from(TABLES.ORGANIZER_PROFILES)
      .select("plan_type, plan_expires_at")
      .eq("user_id", organizerId)
      .maybeSingle();
    const ended = planReadOnlyKey(profile);
    if (!ended) return false;
    const { data: plan } = await supabaseAdmin
      .from(TABLES.SUBSCRIPTION_PLANS)
      .select("included_modules")
      .eq("key", ended)
      .maybeSingle();
    const included = (plan?.included_modules as string[] | null) ?? [];
    if (!included.includes(moduleKey)) return false;
    return !(await moduleDenied(organizerId, moduleKey));
  },
);

/**
 * S4 · full = normal access; read = the install (or the account plan) lapsed within
 * READ_ONLY_DAYS, so pages show the data but every change is refused; none = locked.
 */
export const getModuleAccessLevel = cache(
  async (organizerId: string, moduleKey: ModuleKey): Promise<ModuleAccessLevel> => {
    if (!organizerId || !moduleKey) return "none";
    if (await hasModuleAccess(organizerId, moduleKey)) return "full";
    const rows = await installRowsFor(organizerId, [moduleKey]);
    if (readOnlyInstalledKeys(rows, new Date().toISOString()).has(moduleKey)) return "read";
    return (await readableFromEndedPlan(organizerId, moduleKey)) ? "read" : "none";
  },
);

/**
 * Batch plan + override gate for many module keys (one profile/plan/overrides wave).
 * Prefer this over N× `hasModuleAccess` on layouts and nav.
 */
export const hasModuleAccessMany = cache(
  async (
    organizerId: string,
    moduleKeys: readonly ModuleKey[],
  ): Promise<Record<string, boolean>> => {
    const requested = [...new Set(moduleKeys.filter(Boolean))] as ModuleKey[];
    // Also resolve the fallback key of any new free-level key (FREE_LEVEL_FALLBACK).
    const keys = [
      ...new Set([
        ...requested,
        ...requested.map((k) => FREE_LEVEL_FALLBACK[k]).filter((k): k is ModuleKey => Boolean(k)),
      ]),
    ];
    const out: Record<string, boolean> = {};
    if (!organizerId || !keys.length) {
      for (const k of keys) out[k] = false;
      return out;
    }

    const nowIso = new Date().toISOString();
    const [{ data: profile }, { data: personalOverrides }, { data: orgOverrides }] =
      await Promise.all([
        supabaseAdmin
          .from(TABLES.ORGANIZER_PROFILES)
          .select("plan_type, plan_expires_at, org_id")
          .eq("user_id", organizerId)
          .maybeSingle(),
        supabaseAdmin
          .from(TABLES.FEATURE_OVERRIDES)
          .select("id, expires_at, denied, module_key")
          .eq("organizer_id", organizerId)
          .in("module_key", keys),
        supabaseAdmin
          .from(TABLES.FEATURE_OVERRIDES)
          .select("id, expires_at, denied, target_org_id, module_key")
          .in("module_key", keys)
          .not("target_org_id", "is", null)
          .limit(200),
      ]);

    const orgId = profile?.org_id as string | undefined;
    const ledClubs = await clubsLedByUser(organizerId);
    const clubIds = [...new Set([orgId, ...ledClubs].filter(Boolean))] as string[];
    // S4: modules a department installed reach every club under it.
    const installOrgIds = await installScopeOrgIds(clubIds);

    const [{ data: clubRows }, { data: plan }, { data: installRows }] = await Promise.all([
      clubIds.length
        ? supabaseAdmin
            .from(TABLES.ORG_MODULE_ACCESS)
            .select("org_id, enabled, module_key")
            .in("org_id", clubIds)
            .in("module_key", keys)
        : Promise.resolve({
            data: [] as { org_id: string; enabled: boolean | null; module_key: string }[],
          }),
      supabaseAdmin
        .from(TABLES.SUBSCRIPTION_PLANS)
        .select("included_modules, is_active")
        .eq("key", effectivePlanKey(profile))
        .maybeSingle(),
      // P2: installed modules for the organizer or their orgs/clubs. Missing table
      // (migration not yet applied) → error → no rows → behaviour unchanged.
      supabaseAdmin
        .from(TABLES.TENANT_MODULES)
        .select("module_key, status, grace_until, current_period_end")
        .in("module_key", keys)
        .in("status", ["active", "grace"])
        .or(installTenantFilter(organizerId, installOrgIds)),
    ]);

    const installedKeys = activeInstalledKeys(installRows ?? [], nowIso);

    const clubEnabledKeys = new Set(
      (clubRows ?? []).filter((row) => row.enabled !== false).map((row) => String(row.module_key)),
    );
    const included = (plan?.included_modules as string[] | null) ?? [];

    for (const moduleKey of keys) {
      out[moduleKey] = resolveModuleAccessFromRows({
        nowIso,
        personalOverrides: (personalOverrides ?? []).filter((r) => r.module_key === moduleKey),
        orgOverrides: (orgOverrides ?? []).filter((r) => r.module_key === moduleKey),
        profileOrgId: orgId,
        clubAccessEnabled: clubEnabledKeys.has(moduleKey),
        tenantModuleActive: installedKeys.has(moduleKey),
        planIncludedModules: included,
        planIsActive: plan?.is_active,
        moduleKey,
        overrideLive,
      });
    }
    const denied = new Set(
      (personalOverrides ?? [])
        .filter((r) => r.denied && overrideLive(r, nowIso))
        .map((r) => String(r.module_key)),
    );
    const resolved = withFreeLevelFallback(out, denied);
    return Object.fromEntries(requested.map((k) => [k, Boolean(resolved[k])]));
  },
);

/**
 * Plan + override gate (docs/04). Every tab/action must call this.
 * Service-role read so organizers still resolve access when RLS is tight.
 * A deny override wins. Then a grant. Club grants from a department beat a
 * weaker personal plan (president may still be on Free as an organizer).
 */
export const hasModuleAccess = cache(
  async (organizerId: string, moduleKey: ModuleKey): Promise<boolean> => {
    if (!organizerId || !moduleKey) return false;
    const map = await hasModuleAccessMany(organizerId, [moduleKey]);
    return Boolean(map[moduleKey]);
  },
);

/** Vendor plan gate — reads `vendor_profiles.plan_type` + subscription_plans.included_modules. */
export const hasVendorModuleAccess = cache(
  async (vendorId: string, moduleKey: ModuleKey): Promise<boolean> => {
    if (!vendorId || !moduleKey) return false;
    const { data: profile } = await supabaseAdmin
      .from(TABLES.VENDOR_PROFILES)
      .select("plan_type, plan_expires_at")
      .eq("user_id", vendorId)
      .maybeSingle();
    // After the end date: Vendor Free (published work stays visible; Pro editing stops).
    const planKey = effectivePlanKey(profile, new Date(), "vendor_free");
    const [{ data: plan }, { data: installRows }] = await Promise.all([
      supabaseAdmin
        .from(TABLES.SUBSCRIPTION_PLANS)
        .select("included_modules, is_active")
        .eq("key", planKey)
        .maybeSingle(),
      supabaseAdmin
        .from(TABLES.TENANT_MODULES)
        .select("module_key, status, grace_until, current_period_end")
        .eq("user_id", vendorId)
        .eq("module_key", moduleKey)
        .in("status", ["active", "grace"]),
    ]);
    // P2: a separately installed module works even if the base plan is inactive.
    if (activeInstalledKeys(installRows ?? [], new Date().toISOString()).has(moduleKey)) {
      return true;
    }
    if (plan && plan.is_active === false) return false;
    const included = (plan?.included_modules as string[] | null) ?? [];
    return included.includes(moduleKey);
  },
);

/**
 * Cross-cutting permission check (docs/00-INDEX). Module keys reuse hasModuleAccess
 * when the actor is an organizer. Other keys (e.g. registrations:manage) look at
 * team_positions.permissions for memberships of this user.
 */
export async function checkPermission(userId: string, permissionKey: string): Promise<boolean> {
  if (!userId || !permissionKey) return false;

  const { data: user } = await supabaseAdmin
    .from(TABLES.USERS)
    .select("id, user_type, is_owner")
    .eq("id", userId)
    .maybeSingle();
  if (!user) return false;
  if (user.is_owner || user.user_type === "platform_admin") return true;

  if (isModuleKey(permissionKey) && user.user_type === "organizer") {
    return hasModuleAccess(userId, permissionKey);
  }
  if (isModuleKey(permissionKey) && user.user_type === "vendor") {
    return hasVendorModuleAccess(userId, permissionKey);
  }

  const { data: memberships } = await supabaseAdmin
    .from(TABLES.TEAM_MEMBERS)
    .select("position_id")
    .eq("user_id", userId);
  const positionIds = (memberships ?? []).map((m) => m.position_id).filter(Boolean) as string[];
  if (!positionIds.length) return false;

  const { data: positions } = await supabaseAdmin
    .from(TABLES.TEAM_POSITIONS)
    .select("permissions")
    .in("id", positionIds);

  const { normalizePermissionList, normalizePermissionKey } = await import("@/src/lib/permissions");
  const want = normalizePermissionKey(permissionKey);
  return (positions ?? []).some((p) =>
    normalizePermissionList(p.permissions as string[]).includes(want),
  );
}

export async function clubHasModule(orgId: string, moduleKey: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from(TABLES.ORG_MODULE_ACCESS)
    .select("enabled")
    .eq("org_id", orgId)
    .eq("module_key", moduleKey)
    .maybeSingle();
  if (!data) return false;
  return data.enabled !== false;
}

// ── Event Pass (doc 30 §5) ───────────────────────────────────────────────────

type PassAccessRow = {
  id: string;
  event_id: string;
  organizer_id: string;
  status: string;
  starts_at: string | null;
  ends_at: string | null;
};

/** Modules an Event Pass unlocks: the event_pass plan row (edited in Admin → Plans). */
const eventPassModules = cache(async (): Promise<string[]> => {
  const { data } = await supabaseAdmin
    .from(TABLES.SUBSCRIPTION_PLANS)
    .select("included_modules, is_active")
    .eq("key", "event_pass")
    .maybeSingle();
  if (!data || data.is_active === false) return [];
  return (data.included_modules as string[] | null) ?? [];
});

/** The event's current or most recent pass (active or ended). */
const latestPassForEvent = cache(async (eventId: string): Promise<PassAccessRow | null> => {
  const { data, error } = await supabaseAdmin
    .from(TABLES.EVENT_PASSES)
    .select("id, event_id, organizer_id, status, starts_at, ends_at")
    .eq("event_id", eventId)
    .in("status", ["active", "expired"])
    .order("ends_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return null; // missing table / read error → no pass (never a block)
  return (data as PassAccessRow | null) ?? null;
});

/** A live personal or organization block on this module still wins over a pass. */
const moduleDenied = cache(async (organizerId: string, moduleKey: string): Promise<boolean> => {
  const nowIso = new Date().toISOString();
  const { data: profile } = await supabaseAdmin
    .from(TABLES.ORGANIZER_PROFILES)
    .select("org_id")
    .eq("user_id", organizerId)
    .maybeSingle();
  const orgId = profile?.org_id as string | undefined;
  const { data } = await supabaseAdmin
    .from(TABLES.FEATURE_OVERRIDES)
    .select("expires_at, denied, organizer_id, target_org_id")
    .eq("module_key", moduleKey)
    .eq("denied", true)
    .or(
      orgId
        ? `organizer_id.eq.${organizerId},target_org_id.eq.${orgId}`
        : `organizer_id.eq.${organizerId}`,
    );
  return (data ?? []).some((row) => overrideLive(row, nowIso));
});

function passLive(pass: PassAccessRow | null, nowIso: string): boolean {
  if (!pass || pass.status !== "active" || !pass.starts_at || !pass.ends_at) return false;
  const now = Date.parse(nowIso);
  return Date.parse(pass.starts_at) <= now && now < Date.parse(pass.ends_at);
}

function passReadOnly(pass: PassAccessRow | null, nowIso: string): boolean {
  if (!pass?.ends_at) return false;
  const now = Date.parse(nowIso);
  const end = Date.parse(pass.ends_at);
  return end <= now && now < end + 30 * 24 * 60 * 60 * 1000; // READ_ONLY_DAYS
}

/**
 * Module access for one event (doc 30 §5): the organizer has the module, OR the event has an
 * active Event Pass that includes it. A pass never gives anything to another event, and a
 * personal or organization block still wins.
 */
export const hasEventModuleAccess = cache(
  async (organizerId: string, eventId: string | null | undefined, moduleKey: ModuleKey) => {
    if (!organizerId || !moduleKey) return false;
    if (await hasModuleAccess(organizerId, moduleKey)) return true;
    if (!eventId) return false;
    const [pass, mods] = await Promise.all([latestPassForEvent(eventId), eventPassModules()]);
    if (!pass || pass.organizer_id !== organizerId || !mods.includes(moduleKey)) return false;
    if (!passLive(pass, new Date().toISOString())) return false;
    return !(await moduleDenied(organizerId, moduleKey));
  },
);

/** full / read (lapsed module or pass within 30 days) / none, for one event. */
export const getEventModuleAccessLevel = cache(
  async (
    organizerId: string,
    eventId: string | null | undefined,
    moduleKey: ModuleKey,
  ): Promise<ModuleAccessLevel> => {
    if (await hasEventModuleAccess(organizerId, eventId, moduleKey)) return "full";
    const base = await getModuleAccessLevel(organizerId, moduleKey);
    if (base !== "none" || !eventId) return base;
    const [pass, mods] = await Promise.all([latestPassForEvent(eventId), eventPassModules()]);
    if (!pass || pass.organizer_id !== organizerId || !mods.includes(moduleKey)) return "none";
    if (!passReadOnly(pass, new Date().toISOString())) return "none";
    return (await moduleDenied(organizerId, moduleKey)) ? "none" : "read";
  },
);

/** Pages with no event (vendor marketplace, AI Planner): any active pass of the organizer. */
export const hasModuleAccessViaAnyPass = cache(
  async (organizerId: string, moduleKey: ModuleKey) => {
    if (await hasModuleAccess(organizerId, moduleKey)) return true;
    const { data } = await supabaseAdmin
      .from(TABLES.EVENT_PASSES)
      .select("id, event_id, organizer_id, status, starts_at, ends_at")
      .eq("organizer_id", organizerId)
      .eq("status", "active");
    const nowIso = new Date().toISOString();
    const live = ((data as PassAccessRow[] | null) ?? []).some((p) => passLive(p, nowIso));
    if (!live || !(await eventPassModules()).includes(moduleKey)) return false;
    return !(await moduleDenied(organizerId, moduleKey));
  },
);
