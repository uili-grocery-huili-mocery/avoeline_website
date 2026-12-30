/**
 * Account plan lapse (doc 30 §5 rule, applied to account plans as for Event Passes and
 * module installs): when a paid plan's end date passes, its extra features turn
 * read-only for PLAN_READ_ONLY_DAYS, then the account moves to Free. Nothing is deleted.
 *
 * Pure: no I/O. `plan_expires_at` empty means the plan has no end date (Free, owner
 * grants, accounts from before end dates were recorded).
 */

export const PLAN_READ_ONLY_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type PlanLapseState = "active" | "read_only" | "lapsed";
export type BillingPeriod = "month" | "year";

function time(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

/** active until the end date, read_only for 30 days after it, then lapsed. */
export function planLapseState(
  planExpiresAt: string | Date | null | undefined,
  now: Date = new Date(),
): PlanLapseState {
  const end = time(planExpiresAt);
  if (end === null || now.getTime() < end) return "active";
  return now.getTime() < end + PLAN_READ_ONLY_DAYS * DAY_MS ? "read_only" : "lapsed";
}

/**
 * The plan that decides access and limits right now. After the end date the paid plan
 * no longer counts (its features are read-only via `planReadOnlyKey`), so limits and
 * write access are Free's.
 */
export function effectivePlanKey(
  row: { plan_type?: string | null; plan_expires_at?: string | null } | null | undefined,
  now: Date = new Date(),
  freeKey = "free",
): string {
  const key = String(row?.plan_type || freeKey);
  if (key === freeKey) return key;
  return planLapseState(row?.plan_expires_at, now) === "active" ? key : freeKey;
}

/** The ended plan whose features are still readable, or null. */
export function planReadOnlyKey(
  row: { plan_type?: string | null; plan_expires_at?: string | null } | null | undefined,
  now: Date = new Date(),
  freeKey = "free",
): string | null {
  const key = String(row?.plan_type || freeKey);
  if (key === freeKey) return null;
  return planLapseState(row?.plan_expires_at, now) === "read_only" ? key : null;
}

/** When the read-only period ends (the day the account moves to Free). */
export function readOnlyUntil(planExpiresAt: string | Date): Date {
  return new Date(new Date(planExpiresAt).getTime() + PLAN_READ_ONLY_DAYS * DAY_MS);
}

/** Add one calendar month or year; the 31st falls back to the month's last day. */
export function addPeriod(from: Date, period: BillingPeriod): Date {
  const d = new Date(from.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  if (period === "year") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/**
 * End date after an approved payment. Renewing the same plan early extends from the
 * current end date (no paid days lost); otherwise the period starts now.
 */
export function nextPlanExpiry(input: {
  currentPlan: string | null | undefined;
  currentExpiresAt: string | null | undefined;
  newPlan: string;
  period: BillingPeriod;
  now?: Date;
}): string {
  const now = input.now ?? new Date();
  const current = time(input.currentExpiresAt);
  const base =
    input.currentPlan === input.newPlan && current !== null && current > now.getTime()
      ? new Date(current)
      : now;
  return addPeriod(base, input.period).toISOString();
}

/** Organizers whose read-only period is over and should move to Free. */
export function shouldDowngrade(
  row: { plan_type?: string | null; plan_expires_at?: string | null },
  now: Date = new Date(),
  freeKey = "free",
): boolean {
  const key = String(row.plan_type || freeKey);
  return key !== freeKey && planLapseState(row.plan_expires_at, now) === "lapsed";
}

/**
 * The period a plan payment paid for. New payments record it; older ones (before end
 * dates existed) are read from the amount: more than one and a half months' price means
 * the yearly price was paid.
 */
export function billingPeriodOfPayment(
  details: unknown,
  amount: number | string | null | undefined,
  plan: { price_monthly?: number | string | null; price_yearly?: number | string | null },
): BillingPeriod {
  const saved = (details as { billing_period?: unknown } | null)?.billing_period;
  if (saved === "year" || saved === "month") return saved;
  const paid = Number(amount ?? 0);
  const monthly = Number(plan.price_monthly ?? 0);
  const yearly = Number(plan.price_yearly ?? 0);
  if (yearly > 0 && monthly > 0 && paid > monthly * 1.5) return "year";
  return "month";
}

/** What renewing costs for one period, or null when the plan is not sold that way. */
export function renewalAmount(
  plan: { price_monthly?: number | string | null; price_yearly?: number | string | null },
  period: BillingPeriod,
): number | null {
  const price = Number(period === "year" ? plan.price_yearly : plan.price_monthly);
  return Number.isFinite(price) && price > 0 ? price : null;
}

/** Show the "ends soon" notice this many days before the end date. */
export const PLAN_NOTICE_DAYS = 7;

export type PlanNotice = { tone: "warning" | "info"; text: string; showRenew: boolean };

/**
 * One line for the organizer about their plan, or null when there is nothing to say.
 * `formatDay` turns an ISO date into the site's date format.
 */
export function planNotice(
  input: {
    planName: string;
    planKey: string;
    expiresAt: string | null;
    pendingPlanName?: string | null;
    /** "free" for organizers, "vendor_free" for vendors. */
    freeKey?: string;
  },
  formatDay: (iso: string) => string,
  now: Date = new Date(),
): PlanNotice | null {
  if (input.pendingPlanName) {
    return {
      tone: "info",
      text: `Your payment for ${input.pendingPlanName} is waiting for approval. Your account keeps working meanwhile.`,
      showRenew: false,
    };
  }
  if (input.planKey === (input.freeKey ?? "free") || !input.expiresAt) return null;
  const state = planLapseState(input.expiresAt, now);
  if (state === "read_only") {
    return {
      tone: "warning",
      text: `Your ${input.planName} plan ended on ${formatDay(input.expiresAt)}. Its features are read-only until ${formatDay(readOnlyUntil(input.expiresAt).toISOString())}, then your account moves to ${(input.freeKey ?? "free") === "vendor_free" ? "Vendor Free" : "Free"}. Nothing is deleted.`,
      showRenew: true,
    };
  }
  if (state === "active") {
    const left = new Date(input.expiresAt).getTime() - now.getTime();
    if (left <= PLAN_NOTICE_DAYS * DAY_MS) {
      return {
        tone: "warning",
        text: `Your ${input.planName} plan ends on ${formatDay(input.expiresAt)}. Renew to keep its features without a break.`,
        showRenew: true,
      };
    }
  }
  return null;
}

/**
 * End date after the platform owner sets a plan by hand: a future end date of a paid plan
 * is kept (the customer paid for it); Free, or an end date already passed, means no end
 * date — a plan the owner sets stays until changed.
 */
export function manualPlanExpiry(
  currentExpiresAt: string | null | undefined,
  toPlan: string,
  now: Date = new Date(),
  freeKey = "free",
): string | null {
  if (toPlan === freeKey) return null;
  const t = time(currentExpiresAt);
  return t !== null && t > now.getTime() ? String(currentExpiresAt) : null;
}
