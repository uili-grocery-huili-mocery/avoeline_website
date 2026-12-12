import "server-only";

import { supabaseAdmin, FILE_FALLBACK_BUCKET, TENANT_FILES_BUCKET } from "@/data/supabase";
import { logger } from "@/src/lib/logger";

async function listObjectKeys(bucket: string, prefix: string): Promise<string[]> {
  const keys: string[] = [];
  const queue = [prefix.replace(/^\/+|\/+$/g, "")];

  while (queue.length) {
    const path = queue.shift()!;
    const { data, error } = await supabaseAdmin.storage.from(bucket).list(path || undefined, {
      limit: 1000,
      offset: 0,
    });
    if (error) {
      logger.warn("[deleteTenantStorage] list failed", {
        bucket,
        path,
        err: error.message,
      });
      continue;
    }
    for (const item of data ?? []) {
      const full = path ? `${path}/${item.name}` : item.name;
      // Folders have null id in Supabase Storage listing.
      if (item.id == null) {
        queue.push(full);
      } else {
        keys.push(full);
      }
    }
  }
  return keys;
}

async function removeKeys(bucket: string, keys: string[]): Promise<void> {
  const chunk = 100;
  for (let i = 0; i < keys.length; i += chunk) {
    const slice = keys.slice(i, i + chunk);
    const { error } = await supabaseAdmin.storage.from(bucket).remove(slice);
    if (error) {
      logger.warn("[deleteTenantStorage] remove failed", {
        bucket,
        count: slice.length,
        err: error.message,
      });
    }
  }
}

/**
 * Best-effort wipe of tenant file prefixes. Never throws — DB/Auth purge already won.
 */
export async function bestEffortDeleteTenantStorage(userId: string): Promise<void> {
  const id = String(userId || "").trim();
  if (!id) return;

  try {
    const tenantPrefix = `tenants/${id}`;
    const [tenantKeys, fallbackKeys] = await Promise.all([
      listObjectKeys(TENANT_FILES_BUCKET, tenantPrefix),
      listObjectKeys(FILE_FALLBACK_BUCKET, id),
    ]);
    await Promise.all([
      removeKeys(TENANT_FILES_BUCKET, tenantKeys),
      removeKeys(FILE_FALLBACK_BUCKET, fallbackKeys),
    ]);
  } catch (err) {
    logger.warn("[deleteTenantStorage] unexpected", {
      userId: id,
      err: err instanceof Error ? err.message : String(err),
    });
  }
}
