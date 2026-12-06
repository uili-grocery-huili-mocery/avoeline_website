import "server-only";

import { cache } from "react";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import { hasModuleAccess } from "@/src/features/permissions/permissions.service";
import type { ModuleKey } from "@/src/features/permissions/moduleKeys";
import { EVENT_OPT_IN_MODULES, eventModuleEnabled } from "./tenantModules.logic";

type EventModuleRow = { module_key: string; enabled: boolean | null };

/** All per-event module rows for one event (one read per request). */
export const getEventModuleRows = cache(async (eventId: string): Promise<EventModuleRow[]> => {
  if (!eventId) return [];
  const { data, error } = await supabaseAdmin
    .from(TABLES.EVENT_MODULES)
    .select("module_key, enabled")
    .eq("event_id", eventId);
  if (error) {
    // Table missing before the P2 migration is applied → behave as "no rows".
    logger.warn("[eventModules] read failed", { err: error.message });
    return [];
  }
  return (data ?? []) as EventModuleRow[];
});

/** Is the module switched on for this event (ignores plan/install — see below)? */
export async function eventModuleOn(eventId: string, moduleKey: ModuleKey): Promise<boolean> {
  const rows = await getEventModuleRows(eventId);
  const row = rows.find((r) => r.module_key === moduleKey) ?? null;
  return eventModuleEnabled(row, { optIn: EVENT_OPT_IN_MODULES.has(moduleKey) });
}

/**
 * Full gate for an event-scoped feature: organizer has the module (plan, override,
 * club, or install) AND the module is switched on for this event.
 */
export async function hasEventModuleAccess(
  organizerId: string,
  eventId: string,
  moduleKey: ModuleKey,
): Promise<boolean> {
  const [tenantOk, eventOk] = await Promise.all([
    hasModuleAccess(organizerId, moduleKey),
    eventModuleOn(eventId, moduleKey),
  ]);
  return tenantOk && eventOk;
}

/** Upsert the per-event switch. Callers must have verified event ownership. */
export async function setEventModule(input: {
  eventId: string;
  moduleKey: ModuleKey;
  enabled: boolean;
  actorId?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabaseAdmin.from(TABLES.EVENT_MODULES).upsert(
    {
      event_id: input.eventId,
      module_key: input.moduleKey,
      enabled: input.enabled,
      updated_by: input.actorId ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "event_id,module_key" },
  );
  if (error) {
    logger.warn("[eventModules] upsert failed", { err: error.message });
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/** Copy all module rows from one event to another (duplicate event). Best effort. */
export async function copyEventModules(fromEventId: string, toEventId: string): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from(TABLES.EVENT_MODULES)
    .select("module_key, enabled, settings")
    .eq("event_id", fromEventId);
  if (error || !data?.length) return;
  const now = new Date().toISOString();
  const { error: insErr } = await supabaseAdmin.from(TABLES.EVENT_MODULES).upsert(
    data.map((r) => ({ ...r, event_id: toEventId, updated_at: now })),
    { onConflict: "event_id,module_key" },
  );
  if (insErr) logger.warn("[eventModules] copy failed", { err: insErr.message });
}
