import "server-only";

import { cache } from "react";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { planKeyOf } from "./moduleLimits.service";
import { activePassesOf } from "./planLimits.service";
import { isPaidForEvent, trackingLinkLimit, type PlanBillingFact } from "./paidAccess.logic";

const planRow = cache(async (key: string): Promise<PlanBillingFact | null> => {
  const { data } = await supabaseAdmin
    .from(TABLES.SUBSCRIPTION_PLANS)
    .select("key, billing_kind, price_monthly, price_from")
    .eq("key", key)
    .maybeSingle();
  return (data as PlanBillingFact | null) ?? null;
});

/** Event Pass, Pro or Campus for this event (doc 30 Phase 6 gating). */
export async function paidForEvent(organizerId: string, eventId: string | null): Promise<boolean> {
  if (!organizerId) return false;
  const [key, passes] = await Promise.all([planKeyOf(organizerId), activePassesOf(organizerId)]);
  return isPaidForEvent({
    plan: await planRow(key),
    passEventIds: passes.map((p) => p.event_id),
    eventId,
  });
}

/** F6: how many tracking links this event may have (null = unlimited). */
export async function trackingLinkLimitFor(
  organizerId: string,
  eventId: string,
): Promise<number | null> {
  const [paid, key] = await Promise.all([
    paidForEvent(organizerId, eventId),
    planKeyOf(organizerId),
  ]);
  if (paid) return null;
  const { data } = await supabaseAdmin
    .from(TABLES.PLAN_LIMITS)
    .select("tracking_links_per_event")
    .eq("plan_key", key)
    .maybeSingle();
  return trackingLinkLimit({
    paid,
    planLimit:
      (data as { tracking_links_per_event?: number | null } | null)?.tracking_links_per_event ??
      null,
  });
}
