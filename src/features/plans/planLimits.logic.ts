/**
 * P3 plan limits — pure evaluation (client-safe, no DB).
 * plans/2026-12-06-modular-multi-tenant-platform.md §4.2
 */

export type LimitKind = "events" | "attendees" | "storage_mb" | "staff";

export type PlanLimits = {
  max_active_events: number | null;
  max_attendees_per_event: number | null;
  storage_mb: number | null;
  staff_seats: number | null;
};

export const NO_LIMITS: PlanLimits = {
  max_active_events: null,
  max_attendees_per_event: null,
  storage_mb: null,
  staff_seats: null,
};

/**
 * off     — limits ignored.
 * warn    — over-limit actions are allowed but logged (default; safe rollout so live
 *           events are never cut off the day limits ship).
 * enforce — over-limit actions are refused with an upgrade message.
 */
export type LimitMode = "off" | "warn" | "enforce";

export function parseLimitMode(raw: string | null | undefined): LimitMode {
  const v = String(raw || "")
    .trim()
    .toLowerCase();
  return v === "off" || v === "enforce" ? v : "warn";
}

export function limitFor(limits: PlanLimits, kind: LimitKind): number | null {
  const value =
    kind === "events"
      ? limits.max_active_events
      : kind === "attendees"
        ? limits.max_attendees_per_event
        : kind === "storage_mb"
          ? limits.storage_mb
          : limits.staff_seats;
  return value == null || !Number.isFinite(Number(value)) ? null : Number(value);
}

export type LimitDecision = {
  allowed: boolean;
  /** True when current + adding exceeds the limit (even if allowed in warn mode). */
  over: boolean;
  limit: number | null;
  current: number;
  adding: number;
  mode: LimitMode;
};

/** Would adding `adding` units on top of `current` stay within `limit`? */
export function evaluateLimit(input: {
  limit: number | null;
  current: number;
  adding: number;
  mode: LimitMode;
}): LimitDecision {
  const current = Math.max(0, Math.floor(input.current || 0));
  const adding = Math.max(0, Math.floor(input.adding || 0));
  const { limit, mode } = input;
  const over = mode !== "off" && limit != null && current + adding > limit;
  return { allowed: !(over && mode === "enforce"), over, limit, current, adding, mode };
}

/** Organizer-facing refusal copy (attendees never see plan details). */
export function limitMessage(kind: LimitKind, d: LimitDecision): string {
  const limit = d.limit ?? 0;
  switch (kind) {
    case "events":
      return `Your plan allows ${limit} active event${limit === 1 ? "" : "s"}. Archive a finished event or upgrade your plan.`;
    case "attendees": {
      const room = Math.max(0, limit - d.current);
      return `Your plan allows ${limit} attendees per event. ${room} place${room === 1 ? "" : "s"} left — upgrade to add more.`;
    }
    case "storage_mb":
      return `Your plan includes ${limit} MB of storage. Free up space or upgrade your plan.`;
    case "staff":
      return `Your plan allows ${limit} staff seat${limit === 1 ? "" : "s"}. Upgrade to add more.`;
  }
}
