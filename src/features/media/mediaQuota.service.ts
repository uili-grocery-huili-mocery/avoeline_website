import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import { assertStorageQuota, recordStorageUsage } from "@/src/features/files/storageQuota.service";

/**
 * Public media quota (docs/23 A8) — since P6 this is the tenant's single storage
 * quota (plan_limits.storage_mb), shared with private files.
 */
export async function assertMediaQuota(opts: {
  organizerId: string;
  addBytes: number;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  return assertStorageQuota(opts);
}

/**
 * Count a public media upload: unified storage counter (atomic) plus the legacy
 * media_bytes_used column, kept for reporting.
 */
export async function recordMediaUsage(opts: {
  organizerId: string;
  addBytes: number;
}): Promise<void> {
  await recordStorageUsage(opts.organizerId, opts.addBytes);
  try {
    const { data: profile } = await supabaseAdmin
      .from(TABLES.ORGANIZER_PROFILES)
      .select("media_bytes_used")
      .eq("user_id", opts.organizerId)
      .maybeSingle();
    if (!profile) return;
    const used = Number(profile.media_bytes_used || 0);
    const { error } = await supabaseAdmin
      .from(TABLES.ORGANIZER_PROFILES)
      .update({ media_bytes_used: used + opts.addBytes })
      .eq("user_id", opts.organizerId);
    if (error) logger.error("[recordMediaUsage]", { code: error.code });
  } catch (err) {
    logger.error("[recordMediaUsage]", { err: err instanceof Error ? err.message : "unknown" });
  }
}
