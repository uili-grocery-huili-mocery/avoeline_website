/**
 * Effective limits (doc 30 §4.1) — pure. Combines the plan's limits with Event Passes and
 * top-ups. NULL (no limit) always wins.
 *
 *   attendees = max(plan, active pass limit for this event) + sign-up top-ups for this event
 *   storage   = plan + pass storage per active pass + storage top-ups
 *   seats     = max(plan, pass seats if any pass is active)
 *   events    = plan limit; events with an active pass are not counted (see countActiveEvents)
 */
import type { PlanLimits } from "./planLimits.logic";

export type ActivePassFact = { event_id: string };
export type ActiveTopupFact = { kind: string; amount: number; event_id: string | null };

const plus = (a: number | null, b: number): number | null => (a == null ? null : a + b);
const maxOf = (a: number | null, b: number | null): number | null =>
  a == null || b == null ? null : Math.max(a, b);

export function combineLimits(input: {
  plan: PlanLimits;
  /** Limits of the event_pass plan row (plan_limits). */
  pass: PlanLimits | null;
  activePasses: readonly ActivePassFact[];
  topups: readonly ActiveTopupFact[];
  eventId?: string | null;
}): PlanLimits {
  const { plan, pass, activePasses, topups, eventId } = input;
  const eventHasPass = Boolean(eventId && activePasses.some((p) => p.event_id === eventId));
  const signupTopups = eventId
    ? topups
        .filter((t) => t.kind === "registrations" && t.event_id === eventId)
        .reduce((s, t) => s + t.amount, 0)
    : 0;
  const storageTopups = topups
    .filter((t) => t.kind === "storage")
    .reduce((s, t) => s + t.amount, 0);

  const attendeesBase =
    eventHasPass && pass
      ? maxOf(plan.max_attendees_per_event, pass.max_attendees_per_event)
      : plan.max_attendees_per_event;
  const passStorage = pass?.storage_mb ?? 0;
  const seats =
    activePasses.length && pass ? maxOf(plan.staff_seats, pass.staff_seats) : plan.staff_seats;

  return {
    max_active_events: plan.max_active_events,
    max_attendees_per_event: plus(attendeesBase, signupTopups),
    storage_mb: plus(plan.storage_mb, passStorage * activePasses.length + storageTopups),
    staff_seats: seats,
  };
}
