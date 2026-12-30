import "server-only";

import { createElement } from "react";
import { randomUUID } from "crypto";
import { cache } from "react";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { GenericNotificationEmail } from "@/emails/generic-notification";
import { sendPlatformEmail } from "@/src/lib/email/resend";
import { logger } from "@/src/lib/logger";
import { formatCurrency } from "@/src/lib/money";
import {
  planLapseState,
  readOnlyUntil,
  renewalAmount,
  type BillingPeriod,
  type PlanLapseState,
} from "@/src/lib/planLapse.logic";

/** payments.reference_type of an organizer plan payment (sign-up and renewal share it). */
export const ACCOUNT_PLAN_REFERENCE = "organizer_plan";

export type PlanAudience = "organizer" | "vendor";

/** Where each kind of account keeps its plan, and what it falls back to. */
const AUDIENCE = {
  organizer: {
    table: TABLES.ORGANIZER_PROFILES,
    freeKey: "free",
    reference: ACCOUNT_PLAN_REFERENCE,
    sells: (audience: string, isPublic: boolean | null) =>
      audience !== "vendor" && isPublic !== false,
  },
  vendor: {
    table: TABLES.VENDOR_PROFILES,
    freeKey: "vendor_free",
    reference: "vendor_plan",
    // Vendor plans are not on the public price page; sign-up sells them all the same.
    sells: (audience: string) => audience === "vendor" || audience === "both",
  },
} as const;

/** Free key for this kind of account. */
export function freePlanKeyOf(audience: PlanAudience): string {
  return AUDIENCE[audience].freeKey;
}

export type RenewablePlan = {
  key: string;
  name: string;
  currency: string;
  monthly: number | null;
  yearly: number | null;
  /** "From PKR x": the price is agreed with us, so it is not paid here. */
  priceFrom: boolean;
};

export type PendingPlanPayment = {
  planKey: string;
  period: BillingPeriod;
  amount: number;
  currency: string;
  createdAt: string;
};

export type AccountPlanState = {
  key: string;
  /** Free or Vendor Free: the plan with no end date for this kind of account. */
  freeKey: string;
  name: string;
  expiresAt: string | null;
  state: PlanLapseState;
  readOnlyUntil: string | null;
  pending: PendingPlanPayment | null;
  plans: RenewablePlan[];
};

type PlanDbRow = {
  key: string;
  name: string | null;
  currency: string | null;
  price_monthly: number | string | null;
  price_yearly: number | string | null;
  price_from: boolean | null;
  billing_kind: string | null;
  audience: string | null;
  is_active: boolean | null;
  is_public: boolean | null;
  is_test: boolean | null;
};

/** Paid plans this kind of account can buy or renew (never the Event Pass). */
const renewablePlans = cache(async (audience: PlanAudience): Promise<RenewablePlan[]> => {
  const { data } = await supabaseAdmin
    .from(TABLES.SUBSCRIPTION_PLANS)
    .select(
      "key, name, currency, price_monthly, price_yearly, price_from, billing_kind, audience, is_active, is_public, is_test",
    )
    .eq("is_active", true)
    .order("sort_order");
  return ((data as PlanDbRow[] | null) ?? [])
    .filter((p) => p.billing_kind === "recurring" && p.is_test !== true)
    .filter((p) => AUDIENCE[audience].sells(p.audience || "organizer", p.is_public))
    .map((p) => ({
      key: p.key,
      name: String(p.name || p.key),
      currency: String(p.currency || "PKR"),
      monthly: renewalAmount(p, "month"),
      yearly: renewalAmount(p, "year"),
      priceFrom: Boolean(p.price_from),
    }))
    .filter((p) => p.monthly !== null || p.yearly !== null);
});

async function pendingPlanPayment(
  userId: string,
  audience: PlanAudience,
): Promise<PendingPlanPayment | null> {
  const { data } = await supabaseAdmin
    .from(TABLES.PAYMENTS)
    .select("total_amount, currency, created_at, payment_method_details")
    .eq("payer_id", userId)
    .eq("purpose", "subscription")
    .eq("reference_type", AUDIENCE[audience].reference)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const d = (data.payment_method_details ?? {}) as { plan_key?: string; billing_period?: string };
  return {
    planKey: String(d.plan_key || ""),
    period: d.billing_period === "year" ? "year" : "month",
    amount: Number(data.total_amount ?? 0),
    currency: String(data.currency || "PKR"),
    createdAt: String(data.created_at),
  };
}

/** The account's plan, its end date and lapse state, any payment waiting, and what can be bought. */
export async function accountPlanState(
  userId: string,
  audience: PlanAudience = "organizer",
): Promise<AccountPlanState> {
  const { table, freeKey } = AUDIENCE[audience];
  const [{ data: profile }, plans, pending] = await Promise.all([
    supabaseAdmin
      .from(table)
      .select("plan_type, plan_expires_at")
      .eq("user_id", userId)
      .maybeSingle(),
    renewablePlans(audience),
    pendingPlanPayment(userId, audience),
  ]);
  const key = String(profile?.plan_type || freeKey);
  const expiresAt = profile?.plan_expires_at ? String(profile.plan_expires_at) : null;
  const { data: plan } = await supabaseAdmin
    .from(TABLES.SUBSCRIPTION_PLANS)
    .select("name")
    .eq("key", key)
    .maybeSingle();
  const state = key === freeKey ? "active" : planLapseState(expiresAt);
  return {
    key,
    freeKey,
    name: String(plan?.name || key),
    expiresAt,
    state,
    readOnlyUntil: expiresAt && state !== "active" ? readOnlyUntil(expiresAt).toISOString() : null,
    pending,
    plans,
  };
}

/**
 * Pay to renew or change the account plan (bank transfer + screenshot → owner approval).
 * The account keeps working while the payment waits; approval sets the new end date.
 */
export async function requestPlanRenewal(input: {
  userId: string;
  audience: PlanAudience;
  planKey: string;
  period: BillingPeriod;
  screenshotPath: string;
}): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const plan = (await renewablePlans(input.audience)).find((p) => p.key === input.planKey);
  if (!plan) return { ok: false, error: "That plan cannot be bought here." };
  if (plan.priceFrom) {
    return { ok: false, error: `${plan.name} is priced with us. Contact support to renew it.` };
  }
  const amount = input.period === "year" ? plan.yearly : plan.monthly;
  if (amount === null) {
    return {
      ok: false,
      error: `${plan.name} is not sold ${input.period === "year" ? "yearly" : "monthly"}.`,
    };
  }
  if (await pendingPlanPayment(input.userId, input.audience)) {
    return { ok: false, error: "A plan payment is already waiting for approval." };
  }

  const now = new Date().toISOString();
  const { error } = await supabaseAdmin.from(TABLES.PAYMENTS).insert({
    payer_id: input.userId,
    purpose: "subscription",
    reference_type: AUDIENCE[input.audience].reference,
    // payments.reference_id is a uuid; the plan key rides in the details.
    reference_id: randomUUID(),
    total_amount: amount,
    currency: plan.currency,
    status: "pending",
    screenshot_url: input.screenshotPath,
    screenshot_uploaded_at: now,
    payment_method_details: {
      plan_key: plan.key,
      billing_period: input.period,
      renewal: true,
    },
  });
  if (error) {
    logger.warn("[accountPlan] payment", { err: error.message });
    return { ok: false, error: "Could not record the payment. Try again." };
  }

  const { data: user } = await supabaseAdmin
    .from(TABLES.USERS)
    .select("email, full_name")
    .eq("id", input.userId)
    .maybeSingle();
  if (user?.email) {
    await sendPlatformEmail({
      lane: "billing",
      to: String(user.email),
      subject: `Payment received — ${plan.name} pending approval`,
      react: createElement(GenericNotificationEmail, {
        heading: "Payment screenshot received",
        body: `Thanks${user.full_name ? `, ${user.full_name}` : ""}. We received your ${formatCurrency(amount, plan.currency)} payment for ${plan.name} (${input.period === "year" ? "yearly" : "monthly"}). Your account keeps working while we check it, usually within 1–2 business days.`,
      }),
    }).catch((err) => logger.warn("[accountPlan] email", { err: String(err) }));
  }
  return {
    ok: true,
    message: "Payment sent for approval. Your new end date starts when it is approved.",
  };
}

export type PlanEndRow = {
  userId: string;
  audience: PlanAudience;
  planKey: string;
  expiresAt: string;
};

/** Paid plans whose end date has passed (read-only period or over), organizers and vendors. */
export async function endedAccountPlans(nowIso: string): Promise<PlanEndRow[]> {
  const out: PlanEndRow[] = [];
  for (const audience of ["organizer", "vendor"] as const) {
    const { table, freeKey } = AUDIENCE[audience];
    const { data, error } = await supabaseAdmin
      .from(table)
      .select("user_id, plan_type, plan_expires_at")
      .not("plan_expires_at", "is", null)
      .lte("plan_expires_at", nowIso)
      .neq("plan_type", freeKey)
      .limit(500);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) {
      out.push({
        userId: String(r.user_id),
        audience,
        planKey: String(r.plan_type || freeKey),
        expiresAt: String(r.plan_expires_at),
      });
    }
  }
  return out;
}

/**
 * Move one account to Free after its read-only period. Conditional on the row still
 * holding the same plan and end date, so a renewal approved at the same moment wins and
 * running the job twice changes nothing. Returns true when this call made the change.
 */
export async function downgradeEndedPlan(row: PlanEndRow): Promise<boolean> {
  const { table, freeKey } = AUDIENCE[row.audience];
  const { data, error } = await supabaseAdmin
    .from(table)
    .update({ plan_type: freeKey, plan_expires_at: null })
    .eq("user_id", row.userId)
    .eq("plan_type", row.planKey)
    .eq("plan_expires_at", row.expiresAt)
    .select("user_id");
  if (error) throw new Error(error.message);
  if (!data?.length) return false;
  const { error: logErr } = await supabaseAdmin.from(TABLES.PLAN_CHANGES).insert({
    organizer_id: row.audience === "organizer" ? row.userId : null,
    vendor_id: row.audience === "vendor" ? row.userId : null,
    from_plan: row.planKey,
    to_plan: freeKey,
    changed_by: null,
    reason: "Plan ended; 30-day read-only period over",
  });
  if (logErr) logger.warn("[accountPlan] plan_changes", { err: logErr.message });
  return true;
}

/** Display name of a plan key (falls back to the key). */
export async function planNameOf(key: string): Promise<string> {
  const { data } = await supabaseAdmin
    .from(TABLES.SUBSCRIPTION_PLANS)
    .select("name")
    .eq("key", key)
    .maybeSingle();
  return String(data?.name || key);
}
