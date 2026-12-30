/**
 * Doc 30 Phase 6: features for "Event Pass, Pro and Campus" (badges, handover pack,
 * unlimited tracking links). Pure rules, unit-tested.
 */

export type PlanBillingFact = {
  key: string;
  billing_kind?: string | null;
  price_monthly?: number | string | null;
  price_from?: boolean | null;
};

/** A paid account plan: billed monthly/yearly with a price (not Free, not the pass row). */
export function isPaidAccountPlan(plan: PlanBillingFact | null | undefined): boolean {
  if (!plan || plan.key === "event_pass") return false;
  if (plan.billing_kind === "free" || plan.billing_kind === "one_time") return false;
  return Number(plan.price_monthly ?? 0) > 0 || Boolean(plan.price_from);
}

/** Paid for this event: a paid account plan, or an active Event Pass on the event. */
export function isPaidForEvent(input: {
  plan: PlanBillingFact | null | undefined;
  passEventIds: readonly string[];
  eventId: string | null | undefined;
}): boolean {
  if (isPaidAccountPlan(input.plan)) return true;
  return Boolean(input.eventId && input.passEventIds.includes(input.eventId));
}

/** Tracking-link cap: null = unlimited (paid), else the plan's number (Free: 3). */
export function trackingLinkLimit(input: {
  paid: boolean;
  planLimit: number | null | undefined;
}): number | null {
  if (input.paid) return null;
  return input.planLimit == null ? null : Math.max(0, Number(input.planLimit));
}
