import "server-only";

import { cache } from "react";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import { hasEventModuleAccess, hasModuleAccessViaAnyPass } from "@/src/features/permissions/server";
import type { ModuleKey } from "@/src/features/permissions";
import {
  QUOTAS,
  decideQuota,
  quotaLine,
  quotaReachedMessage,
  resolveQuotaLimit,
  type ModuleLimitRow,
  type QuotaDecision,
  type QuotaKind,
  type QuotaSpec,
} from "./moduleLimits.logic";
import { getEffectiveLimits, planLimitMode } from "./planLimits.service";
import { effectivePlanKey } from "@/src/lib/planLapse.logic";

/** Every module_limits row (a handful). A read failure → no rows → no limits. */
const loadLimitRows = cache(async (): Promise<ModuleLimitRow[]> => {
  const { data, error } = await supabaseAdmin
    .from(TABLES.MODULE_LIMITS)
    .select("module_key, plan_key, metric, period, limit_value");
  if (error) {
    logger.warn("[moduleLimits] read failed", { err: error.message });
    return [];
  }
  return (data as ModuleLimitRow[] | null) ?? [];
});

/** The organizer's account plan key (free | pro | enterprise …); Free once a paid plan ended. */
export const planKeyOf = cache(async (organizerId: string): Promise<string> => {
  const { data } = await supabaseAdmin
    .from(TABLES.ORGANIZER_PROFILES)
    .select("plan_type, plan_expires_at")
    .eq("user_id", organizerId)
    .maybeSingle();
  return effectivePlanKey(data);
});

/** First day of the current month (UTC), the AI counter period. */
export function monthStart(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
}

function countOf(res: { count: number | null; error: { message: string } | null }, what: string) {
  if (res.error) {
    logger.warn("[moduleLimits] count failed", { what, err: res.error.message });
    return 0;
  }
  return res.count ?? 0;
}

/** How much of the quota is already used. */
async function usedFor(
  kind: QuotaKind,
  organizerId: string,
  eventId?: string | null,
): Promise<number> {
  switch (kind) {
    case "certificates":
      if (!eventId) return 0;
      // Every certificate issued for the event counts (revoking does not give one back).
      return countOf(
        await supabaseAdmin
          .from(TABLES.CERTIFICATES)
          .select("id", { count: "exact", head: true })
          .eq("event_id", eventId),
        kind,
      );
    case "sponsors":
      if (!eventId) return 0;
      // Only rows of type "sponsor": collaborators and partners stay unlimited (doc 30 §2.2).
      return countOf(
        await supabaseAdmin
          .from(TABLES.EVENT_SPONSORS_PARTNERS)
          .select("id", { count: "exact", head: true })
          .eq("event_id", eventId)
          .eq("type", "sponsor"),
        kind,
      );
    case "vendor_quotes":
      return countOf(
        await supabaseAdmin
          .from(TABLES.BOOKINGS)
          .select("id", { count: "exact", head: true })
          .eq("organizer_id", organizerId)
          .in("status", ["quote_requested", "quote_sent"]),
        kind,
      );
    case "ai_messages": {
      const { data } = await supabaseAdmin
        .from(TABLES.AI_USAGE)
        .select("used")
        .eq("organizer_id", organizerId)
        .is("event_id", null)
        .eq("feature", "planner")
        .eq("period_start", monthStart())
        .maybeSingle();
      return Number(data?.used ?? 0);
    }
  }
}

export type ModuleQuota = {
  kind: QuotaKind;
  spec: QuotaSpec;
  hasFull: boolean;
  limit: number | null;
  used: number;
  /** "14 of 20 AI Planner messages left this month"; null when there is no limit. */
  line: string | null;
  nearLimit: boolean;
};

/** Current limit and usage for one limited module (for usage bars and checks). */
export async function getModuleQuota(input: {
  organizerId: string;
  kind: QuotaKind;
  eventId?: string | null;
}): Promise<ModuleQuota> {
  const spec = QUOTAS[input.kind];
  const [rows, planKey, hasFull] = await Promise.all([
    loadLimitRows(),
    planKeyOf(input.organizerId),
    // Full level from the plan, a module purchase, or an Event Pass on this event; pages
    // with no event (AI Planner) count any active pass (doc 30 §5).
    spec.scope === "event" || input.eventId
      ? hasEventModuleAccess(input.organizerId, input.eventId ?? null, spec.fullKey as ModuleKey)
      : hasModuleAccessViaAnyPass(input.organizerId, spec.fullKey as ModuleKey),
  ]);
  let signupLimit: number | null = null;
  if (hasFull && spec.fullCappedBySignups) {
    const limits = await getEffectiveLimits(input.organizerId, input.eventId ?? null);
    signupLimit = limits.max_attendees_per_event ?? null;
  }
  const limit = resolveQuotaLimit({ spec, rows, hasFull, planKey, signupLimit });
  const used = limit == null ? 0 : await usedFor(input.kind, input.organizerId, input.eventId);
  const d = decideQuota({ limit, used, adding: 0 });
  return {
    kind: input.kind,
    spec,
    hasFull,
    limit,
    used,
    line: quotaLine(spec, limit, used),
    nearLimit: d.nearLimit,
  };
}

export type ModuleQuotaCheck = QuotaDecision & { message: string; quota: ModuleQuota };

/**
 * May the organizer add `adding` more? Follows PLAN_LIMITS_MODE: warn (default) allows and
 * logs, enforce refuses. Existing items above a new limit stay; only adding is checked.
 */
export async function checkModuleQuota(input: {
  organizerId: string;
  kind: QuotaKind;
  eventId?: string | null;
  adding?: number;
}): Promise<ModuleQuotaCheck> {
  const quota = await getModuleQuota(input);
  const d = decideQuota({
    limit: quota.limit,
    used: quota.used,
    adding: input.adding ?? 1,
    mode: planLimitMode(),
  });
  if (d.over) {
    logger.warn("[moduleLimits] over limit", {
      organizerId: input.organizerId,
      kind: input.kind,
      eventId: input.eventId,
      limit: d.limit,
      used: d.used,
      adding: d.adding,
      mode: d.mode,
    });
  }
  return {
    ...d,
    quota,
    message: d.over && d.limit != null ? quotaReachedMessage(quota.spec, d.limit) : "",
  };
}

/**
 * Reserve certificate issues atomically (two runs at the same moment cannot pass the
 * limit). Returns how many may be issued now. In warn/off mode everything is granted;
 * the counter still advances so usage stays accurate.
 */
export async function reserveCertificates(input: {
  organizerId: string;
  eventId: string;
  amount: number;
}): Promise<{ granted: number; check: ModuleQuotaCheck }> {
  const check = await checkModuleQuota({
    organizerId: input.organizerId,
    kind: "certificates",
    eventId: input.eventId,
    adding: input.amount,
  });
  if (check.limit == null || check.mode !== "enforce") return { granted: input.amount, check };
  const { data, error } = await supabaseAdmin.rpc("reserve_module_quota", {
    p_scope: `certificates:${input.eventId}`,
    p_seed: check.used,
    p_limit: check.limit,
    p_amount: input.amount,
  });
  if (error) {
    // Our error must not block people: allow and log (doc 30 §4.1).
    logger.warn("[moduleLimits] reserve failed", { err: error.message });
    return { granted: input.amount, check };
  }
  return { granted: Number(data ?? 0), check };
}

/**
 * Count one successful AI Planner answer. Returns the new count, or null when the monthly
 * limit was already reached (enforce mode only refuses before asking; see askPlanner).
 */
export async function recordAiAnswer(
  organizerId: string,
  limit: number | null,
): Promise<number | null> {
  const { data, error } = await supabaseAdmin.rpc("consume_ai_usage", {
    p_organizer: organizerId,
    p_event: null as unknown as string,
    p_feature: "planner",
    p_period: monthStart(),
    p_limit: (planLimitMode() === "enforce" ? limit : null) as unknown as number,
  });
  if (error) {
    logger.warn("[moduleLimits] ai usage failed", { err: error.message });
    return null;
  }
  return data == null ? null : Number(data);
}

/** Give back reserved certificate issues that were not used (enforce mode only). */
export async function releaseCertificates(eventId: string, amount: number): Promise<void> {
  if (amount <= 0 || planLimitMode() !== "enforce") return;
  const { error } = await supabaseAdmin.rpc("release_module_quota", {
    p_scope: `certificates:${eventId}`,
    p_amount: amount,
  });
  if (error) logger.warn("[moduleLimits] release failed", { err: error.message });
}
