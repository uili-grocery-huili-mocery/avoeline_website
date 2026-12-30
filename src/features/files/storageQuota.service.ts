import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import { getEffectiveLimits, planLimitMode } from "@/src/features/plans/server";
import { evaluateLimit } from "@/src/features/plans";
import { formatBytes, storageLimitBytes } from "./storageQuota.logic";
import { effectivePlanKey } from "@/src/lib/planLapse.logic";

export type StorageUsage = { usedBytes: number; limitBytes: number | null };

/**
 * Current usage and plan limit for an organizer, or (S5) a vendor: vendors are
 * metered on vendor_profiles.storage_bytes_used against their vendor plan's
 * plan_limits.storage_mb (vendor_free / vendor_pro).
 */
export async function getStorageUsage(tenantId: string): Promise<StorageUsage> {
  const { data: org } = await supabaseAdmin
    .from(TABLES.ORGANIZER_PROFILES)
    .select("storage_bytes_used")
    .eq("user_id", tenantId)
    .maybeSingle();
  if (org) {
    const limits = await getEffectiveLimits(tenantId);
    return {
      usedBytes: Number(org.storage_bytes_used ?? 0) || 0,
      limitBytes: storageLimitBytes(limits.storage_mb),
    };
  }

  const { data: vendor } = await supabaseAdmin
    .from(TABLES.VENDOR_PROFILES)
    .select("plan_type, plan_expires_at, storage_bytes_used")
    .eq("user_id", tenantId)
    .maybeSingle();
  if (!vendor) return { usedBytes: 0, limitBytes: null };
  const { data: limits } = await supabaseAdmin
    .from(TABLES.PLAN_LIMITS)
    .select("storage_mb")
    .eq("plan_key", effectivePlanKey(vendor, new Date(), "vendor_free"))
    .maybeSingle();
  return {
    usedBytes: Number(vendor.storage_bytes_used ?? 0) || 0,
    limitBytes: storageLimitBytes(limits?.storage_mb ?? null),
  };
}

/**
 * May this organizer store `addBytes` more? Same rollout mode as other plan limits
 * (PLAN_LIMITS_MODE warn → allowed + logged, enforce → refused).
 */
export async function assertStorageQuota(opts: {
  organizerId: string;
  addBytes: number;
  /** Attendee uploads that must never fail on the organizer's quota (payment proofs). */
  neverBlock?: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const mode = planLimitMode();
  if (mode === "off" || !opts.organizerId) return { ok: true };
  const usage = await getStorageUsage(opts.organizerId);
  const d = evaluateLimit({
    limit: usage.limitBytes,
    current: usage.usedBytes,
    adding: opts.addBytes,
    mode,
  });
  if (d.over) {
    logger.warn("[storageQuota] over limit", {
      organizerId: opts.organizerId,
      usedBytes: usage.usedBytes,
      addBytes: opts.addBytes,
      limitBytes: usage.limitBytes,
      mode,
    });
  }
  if (!d.allowed && !opts.neverBlock) {
    return {
      ok: false,
      error: `Your plan includes ${formatBytes(usage.limitBytes ?? 0)} of storage and ${formatBytes(usage.usedBytes)} is used. Delete files you no longer need or upgrade your plan.`,
    };
  }
  return { ok: true };
}

/** Atomic counter update (positive on upload, negative on delete). Never throws. */
export async function recordStorageUsage(
  organizerId: string | null | undefined,
  deltaBytes: number,
) {
  if (!organizerId || !deltaBytes) return;
  const { error } = await supabaseAdmin.rpc("add_storage_usage", {
    p_user: organizerId,
    p_delta: Math.trunc(deltaBytes),
  });
  if (error) logger.warn("[storageQuota] usage update failed", { err: error.message });
}
