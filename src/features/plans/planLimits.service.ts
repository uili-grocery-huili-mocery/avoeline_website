import "server-only";

import { cache } from "react";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";
import {
  evaluateLimit,
  limitFor,
  limitMessage,
  NO_LIMITS,
  parseLimitMode,
  type LimitDecision,
  type LimitKind,
  type PlanLimits,
} from "./planLimits.logic";
import { combineLimits, type ActivePassFact, type ActiveTopupFact } from "./effectiveLimits.logic";
import { effectivePlanKey } from "@/src/lib/planLapse.logic";

/** PLAN_LIMITS_MODE = off | warn (default) | enforce. */
export function planLimitMode() {
  return parseLimitMode(process.env.PLAN_LIMITS_MODE);
}

/** Limits for the organizer's current plan. Any read failure → no limits. */
export const getOrganizerPlanLimits = cache(async (organizerId: string): Promise<PlanLimits> => {
  if (!organizerId) return NO_LIMITS;
  const { data: profile } = await supabaseAdmin
    .from(TABLES.ORGANIZER_PROFILES)
    .select("plan_type, plan_expires_at")
    .eq("user_id", organizerId)
    .maybeSingle();
  const planKey = effectivePlanKey(profile);
  const { data, error } = await supabaseAdmin
    .from(TABLES.PLAN_LIMITS)
    .select("max_active_events, max_attendees_per_event, storage_mb, staff_seats")
    .eq("plan_key", planKey)
    .maybeSingle();
  if (error || !data) return NO_LIMITS;
  return data as PlanLimits;
});

/**
 * The one place that works out an organizer's limits (doc 30 §4.1). Today: the plan's
 * limits. Phase 3 adds Event Passes (per event) and top-ups here, so every caller —
 * checkPlanLimit, storage quota, usage screens — picks them up without changes.
 * A read failure keeps today's behaviour: no limits (allow and log), never a block.
 */
const passPlanLimits = cache(async (): Promise<PlanLimits | null> => {
  const { data, error } = await supabaseAdmin
    .from(TABLES.PLAN_LIMITS)
    .select("max_active_events, max_attendees_per_event, storage_mb, staff_seats")
    .eq("plan_key", "event_pass")
    .maybeSingle();
  if (error || !data) return null;
  return data as PlanLimits;
});

/** The organizer's active Event Passes (status active and inside their dates). */
export const activePassesOf = cache(async (organizerId: string): Promise<ActivePassFact[]> => {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from(TABLES.EVENT_PASSES)
    .select("event_id, starts_at, ends_at")
    .eq("organizer_id", organizerId)
    .eq("status", "active")
    .lte("starts_at", nowIso)
    .gt("ends_at", nowIso);
  if (error) return [];
  return ((data as { event_id: string }[] | null) ?? []).map((r) => ({
    event_id: String(r.event_id),
  }));
});

const activeTopupsOf = cache(async (organizerId: string): Promise<ActiveTopupFact[]> => {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from(TABLES.EVENT_TOPUPS)
    .select("kind, amount, event_id, ends_at")
    .eq("organizer_id", organizerId)
    .eq("status", "active")
    .or(`ends_at.is.null,ends_at.gt.${nowIso}`);
  if (error) return [];
  return ((data as ActiveTopupFact[] | null) ?? []).map((r) => ({
    kind: String(r.kind),
    amount: Number(r.amount) || 0,
    event_id: r.event_id ? String(r.event_id) : null,
  }));
});

export const getEffectiveLimits = cache(
  async (organizerId: string, eventId?: string | null): Promise<PlanLimits> => {
    const [plan, pass, activePasses, topups] = await Promise.all([
      getOrganizerPlanLimits(organizerId),
      passPlanLimits(),
      activePassesOf(organizerId),
      activeTopupsOf(organizerId),
    ]);
    return combineLimits({ plan, pass, activePasses, topups, eventId });
  },
);

/** Events counting toward the limit: draft/published and not yet ended. */
export async function countActiveEvents(organizerId: string): Promise<number> {
  const today = new Date().toISOString().slice(0, 10);
  const { count, error } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("id", { count: "exact", head: true })
    .eq("organizer_id", organizerId)
    .in("status", ["draft", "published"])
    .or(`end_date.is.null,end_date.gte.${today}`);
  if (error) {
    logger.warn("[planLimits] countActiveEvents failed", { err: error.message });
    return 0;
  }
  // Events covered by an active Event Pass do not count toward the plan (doc 30 §4.1).
  const passes = await activePassesOf(organizerId);
  if (!passes.length) return count ?? 0;
  const { count: covered } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("id", { count: "exact", head: true })
    .eq("organizer_id", organizerId)
    .in("status", ["draft", "published"])
    .or(`end_date.is.null,end_date.gte.${today}`)
    .in(
      "id",
      passes.map((p) => p.event_id),
    );
  return Math.max(0, (count ?? 0) - (covered ?? 0));
}

/** People on an event: every registration that is not cancelled/rejected. */
export async function countEventAttendees(eventId: string): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from(TABLES.REGISTRATIONS)
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .not("status", "in", "(cancelled,rejected)");
  if (error) {
    logger.warn("[planLimits] countEventAttendees failed", { err: error.message });
    return 0;
  }
  return count ?? 0;
}

export type LimitCheck = LimitDecision & { message: string };

/**
 * Single entry point: may this organizer add `adding` units of `kind`?
 * Pass `current` when the caller already has it (avoids a second read).
 */
export async function checkPlanLimit(input: {
  organizerId: string;
  kind: LimitKind;
  adding?: number;
  current?: number;
  eventId?: string;
}): Promise<LimitCheck> {
  const mode = planLimitMode();
  const adding = input.adding ?? 1;
  if (mode === "off") {
    const d = evaluateLimit({ limit: null, current: 0, adding, mode });
    return { ...d, message: "" };
  }
  const limits = await getEffectiveLimits(input.organizerId, input.eventId ?? null);
  const limit = limitFor(limits, input.kind);
  if (limit == null) {
    return { ...evaluateLimit({ limit, current: 0, adding, mode }), message: "" };
  }

  let current = input.current;
  if (current == null) {
    if (input.kind === "events") current = await countActiveEvents(input.organizerId);
    else if (input.kind === "attendees" && input.eventId)
      current = await countEventAttendees(input.eventId);
    else current = 0;
  }

  const d = evaluateLimit({ limit, current, adding, mode });
  if (d.over) {
    logger.warn("[planLimits] over limit", {
      organizerId: input.organizerId,
      kind: input.kind,
      limit,
      current,
      adding,
      mode,
      eventId: input.eventId,
    });
  }
  return { ...d, message: d.over ? limitMessage(input.kind, d) : "" };
}
