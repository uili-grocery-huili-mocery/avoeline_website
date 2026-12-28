import "server-only";

import type { ModuleKey } from "@/src/features/permissions";
import { getEventModuleAccessLevel, hasModuleAccessMany } from "@/src/features/permissions/server";
import type { AccessLevel } from "@/src/lib/moduleShell";

/**
 * Phase B: access level per plan key for the shell. One batched "full" check, then the
 * read-only (30-day lapse) lookup only for keys that are not fully on. With an eventId,
 * an active Event Pass on that event counts too (doc 30 §5).
 */
export async function moduleLevels(
  organizerId: string,
  keys: readonly ModuleKey[],
  eventId?: string | null,
): Promise<Partial<Record<ModuleKey, AccessLevel>>> {
  if (!keys.length) return {};
  const full = await hasModuleAccessMany(organizerId, keys);
  const entries = await Promise.all(
    keys.map(
      async (k) =>
        [
          k,
          full[k] ? "full" : await getEventModuleAccessLevel(organizerId, eventId ?? null, k),
        ] as const,
    ),
  );
  return Object.fromEntries(entries);
}
