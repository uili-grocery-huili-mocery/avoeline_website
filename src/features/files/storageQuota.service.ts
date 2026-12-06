import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import { getOrganizerPlanLimits, planLimitMode } from "@/src/features/plans/planLimits.service";
import { evaluateLimit } from "@/src/features/plans/planLimits.logic";
import { formatBytes, storageLimitBytes } from "./storageQuota.logic";

export type StorageUsage = { usedBytes: number; limitBytes: number | null };

/** Current usage (organizer_profiles.storage_bytes_used) and plan limit. */
export async function getStorageUsage(organizerId: string): Promise<StorageUsage> {
  const [limits, { data }] = await Promise.all([
    getOrganizerPlanLimits(organizerId),
    supabaseAdmin
      .from(TABLES.ORGANIZER_PROFILES)
      .select("storage_bytes_used")
      .eq("user_id", organizerId)
      .maybeSingle(),
  ]);
  return {
    usedBytes: Number(data?.storage_bytes_used ?? 0) || 0,
    limitBytes: storageLimitBytes(limits.storage_mb),
  };
}

/**
 * May this organizer store `addBytes` more? Same rollout mode as other plan limits
 * (PLAN_LIMITS_MODE warn → allowed + logged, enforce → refused).
 */
export async function assertStorageQuota(opts: {
  organizerId: string;
  addBytes: number;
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
  if (!d.allowed) {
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
