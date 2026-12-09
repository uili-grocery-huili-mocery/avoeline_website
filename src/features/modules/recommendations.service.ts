import "server-only";

import { cache } from "react";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import type { EventTypeOption } from "./recommendations.logic";

/** Active event types (formats) with their recommended modules. Read failure → []. */
export const listEventTypeOptions = cache(async (): Promise<EventTypeOption[]> => {
  const { data, error } = await supabaseAdmin
    .from(TABLES.EVENT_CATEGORIES)
    .select("id, name, active, recommended_modules")
    .eq("category_type", "event_format")
    .order("name");
  if (error) {
    logger.warn("[recommendations] event types read failed", { err: error.message });
    return [];
  }
  return (data ?? [])
    .filter((r) => r.active !== false)
    .map((r) => ({
      id: String(r.id),
      name: String(r.name),
      recommended: Array.isArray(r.recommended_modules) ? r.recommended_modules.map(String) : [],
    }));
});

/** Module display names keyed by module key (from the catalog). */
export const moduleNames = cache(async (): Promise<Record<string, string>> => {
  const { data } = await supabaseAdmin.from(TABLES.MODULES).select("key, name");
  return Object.fromEntries((data ?? []).map((m) => [String(m.key), String(m.name)]));
});

/** Save the event types an organizer runs (onboarding). */
export async function saveOrganizerEventTypes(userId: string, typeIds: string[]): Promise<boolean> {
  const valid = new Set((await listEventTypeOptions()).map((t) => t.id));
  const clean = [...new Set(typeIds.filter((id) => valid.has(id)))].slice(0, 20);
  // The profile row exists by now (created at signup / saved on the Profile step).
  const { error } = await supabaseAdmin
    .from(TABLES.ORGANIZER_PROFILES)
    .update({ event_types: clean })
    .eq("user_id", userId);
  if (error) {
    logger.warn("[recommendations] save event types failed", { err: error.message });
    return false;
  }
  return true;
}
