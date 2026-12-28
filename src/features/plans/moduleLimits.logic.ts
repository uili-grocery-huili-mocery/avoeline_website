/**
 * Module limits (doc 30 §4.2) — pure rules, client-safe.
 *
 * Each limited module has a free key and a full key. Holding the full key replaces the
 * free limit (the two are not added). Rows in public.module_limits: plan_key null applies
 * to every plan; a plan-specific row wins over it. No row = no limit.
 */
import { parseLimitMode, type LimitMode } from "./planLimits.logic";

export type ModuleLimitRow = {
  module_key: string;
  plan_key: string | null;
  metric: string;
  period: string;
  limit_value: number | null;
};

export type QuotaKind = "certificates" | "sponsors" | "vendor_quotes" | "ai_messages";

export type QuotaSpec = {
  freeKey: string;
  fullKey: string;
  metric: string;
  period: string;
  /** Plain noun for messages: "certificates", "sponsors". */
  unit: string;
  /** Where the limit counts: per event, per organizer (open items) or per month. */
  scope: "event" | "organizer" | "month";
  /**
   * Full level with no limit row: certificates_full is capped by the event's sign-up limit
   * (doc 30 §4.2); everything else is unlimited.
   */
  fullCappedBySignups?: boolean;
};

export const QUOTAS: Record<QuotaKind, QuotaSpec> = {
  certificates: {
    freeKey: "certificates",
    fullKey: "certificates_full",
    metric: "issued_per_event",
    period: "event",
    unit: "certificates",
    scope: "event",
    fullCappedBySignups: true,
  },
  sponsors: {
    freeKey: "sponsors_basic",
    fullKey: "sponsors_full",
    metric: "items_per_event",
    period: "event",
    unit: "sponsors",
    scope: "event",
  },
  vendor_quotes: {
    freeKey: "vendor_store",
    fullKey: "vendor_store_full",
    metric: "open_requests",
    period: "open",
    unit: "open quote requests",
    scope: "organizer",
  },
  ai_messages: {
    freeKey: "ai_planner",
    fullKey: "ai_planner_full",
    metric: "messages",
    period: "month",
    unit: "AI Planner messages",
    scope: "month",
  },
};

/** The limit row for one key: plan-specific first, then the every-plan row. */
function rowFor(
  rows: readonly ModuleLimitRow[],
  key: string,
  spec: QuotaSpec,
  planKey: string | null,
): ModuleLimitRow | undefined {
  const match = rows.filter(
    (r) => r.module_key === key && r.metric === spec.metric && r.period === spec.period,
  );
  return (
    match.find((r) => planKey != null && r.plan_key === planKey) ??
    match.find((r) => r.plan_key == null)
  );
}

/**
 * The limit that applies. null = no limit. `signupLimit` is the event's effective
 * registration limit (only used for certificates_full).
 */
export function resolveQuotaLimit(input: {
  spec: QuotaSpec;
  rows: readonly ModuleLimitRow[];
  hasFull: boolean;
  planKey: string | null;
  signupLimit?: number | null;
}): number | null {
  const { spec, rows, hasFull, planKey } = input;
  if (hasFull) {
    const full = rowFor(rows, spec.fullKey, spec, planKey);
    if (full) return full.limit_value;
    return spec.fullCappedBySignups ? (input.signupLimit ?? null) : null;
  }
  const free = rowFor(rows, spec.freeKey, spec, planKey);
  return free ? free.limit_value : null;
}

export type QuotaDecision = {
  allowed: boolean;
  /** Adding would pass the limit (even when allowed in warn mode). */
  over: boolean;
  limit: number | null;
  used: number;
  adding: number;
  mode: LimitMode;
  /** At or past 80% of the limit: show a notice (doc 30 §4.5). */
  nearLimit: boolean;
};

export function decideQuota(input: {
  limit: number | null;
  used: number;
  adding?: number;
  mode?: LimitMode | string | null;
}): QuotaDecision {
  const mode = typeof input.mode === "string" ? parseLimitMode(input.mode) : (input.mode ?? "warn");
  const adding = Math.max(0, Math.floor(input.adding ?? 1));
  const used = Math.max(0, Math.floor(input.used));
  const limit = input.limit;
  // Only adding can pass a limit: items already above a new limit stay (doc 30 §2.2).
  const over = limit != null && adding > 0 && used + adding > limit;
  const allowed = mode !== "enforce" || !over;
  const nearLimit = limit != null && limit > 0 && used / limit >= 0.8;
  return { allowed: mode === "off" ? true : allowed, over, limit, used, adding, mode, nearLimit };
}

/** "14 of 20 AI Planner messages left this month" / "2 of 3 sponsors used". */
export function quotaLine(spec: QuotaSpec, limit: number | null, used: number): string | null {
  if (limit == null) return null;
  if (spec.scope === "month") {
    const left = Math.max(0, limit - used);
    return `${left} of ${limit} ${spec.unit} left this month`;
  }
  const where = spec.scope === "event" ? " for this event" : "";
  // Show the real count: items already above a new limit stay (doc 30 §2.2).
  if (used > limit) return `${used} ${spec.unit}${where}; this level includes ${limit}`;
  return `${used} of ${limit} ${spec.unit} used${where}`;
}

/** Message when the limit stops an action (organizer-facing; attendees never see it). */
export function quotaReachedMessage(spec: QuotaSpec, limit: number): string {
  const where = spec.scope === "event" ? " per event" : spec.scope === "month" ? " this month" : "";
  return `This plan includes ${limit} ${spec.unit}${where}. Upgrade the module on the Modules page to add more.`;
}
