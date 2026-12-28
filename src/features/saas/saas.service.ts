import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";

export async function listPendingTenants() {
  const [orgs, vendors, organizers] = await Promise.all([
    supabaseAdmin
      .from(TABLES.ORGANIZATIONS)
      .select("id, name, org_type, is_verified, contact_email, created_at")
      .eq("is_verified", false)
      .in("org_type", ["department", "club"])
      .order("created_at", { ascending: false })
      .limit(50),
    supabaseAdmin
      .from(TABLES.VENDOR_PROFILES)
      .select("user_id, business_name, business_email, status")
      .eq("status", "pending")
      .limit(50),
    supabaseAdmin
      .from(TABLES.ORGANIZER_PROFILES)
      .select("user_id, org_name, review_status, plan_type")
      .in("review_status", ["pending", "flagged"])
      .limit(50),
  ]);

  return {
    orgs: orgs.data ?? [],
    vendors: vendors.data ?? [],
    organizers: organizers.data ?? [],
  };
}

export async function listOrganizerPlanRows() {
  const { data } = await supabaseAdmin
    .from(TABLES.ORGANIZER_PROFILES)
    .select("user_id, org_name, plan_type, review_status, plan_expires_at")
    .limit(80);
  return data ?? [];
}

export type PlanRow = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  price_monthly: number | string | null;
  price_yearly: number | string | null;
  currency: string;
  is_active: boolean;
  sort_order: number;
  included_modules: string[] | null;
  audience?: string | null;
  /** Show the price as "From PKR x" on the public site. */
  price_from?: boolean | null;
  /** free | recurring | one_time (one_time = the Event Pass, never an account plan). */
  billing_kind?: string | null;
  price_once?: number | string | null;
  email_daily_cap?: number | null;
  email_monthly_cap?: number | null;
  /** plan_email_limits.max_per_send (loaded by withPlanLimits). */
  email_max_per_send?: number | null;
  /** P3 plan limits (null field = unlimited; undefined = not loaded). */
  limits?: {
    max_active_events: number | null;
    max_attendees_per_event: number | null;
    storage_mb: number | null;
    staff_seats: number | null;
  } | null;
};

/** Attach plan_limits rows (separate read: a failure leaves plans intact). */
export async function withPlanLimits(plans: PlanRow[]): Promise<PlanRow[]> {
  if (!plans.length) return plans;
  const { data, error } = await supabaseAdmin
    .from(TABLES.PLAN_LIMITS)
    .select("plan_key, max_active_events, max_attendees_per_event, storage_mb, staff_seats")
    .in(
      "plan_key",
      plans.map((p) => p.key),
    );
  const { data: emailRows } = await supabaseAdmin
    .from(TABLES.PLAN_EMAIL_LIMITS)
    .select("plan_key, max_per_send")
    .in(
      "plan_key",
      plans.map((p) => p.key),
    );
  const maxSendByKey = new Map(
    (emailRows ?? []).map((r) => [String(r.plan_key), Number(r.max_per_send) || null]),
  );
  if (error)
    return plans.map((p) => ({ ...p, email_max_per_send: maxSendByKey.get(p.key) ?? null }));
  const byKey = new Map((data ?? []).map((r) => [String(r.plan_key), r]));
  return plans.map((p) => {
    const r = byKey.get(p.key);
    return {
      ...p,
      email_max_per_send: maxSendByKey.get(p.key) ?? null,
      limits: r
        ? {
            max_active_events: r.max_active_events,
            max_attendees_per_event: r.max_attendees_per_event,
            storage_mb: r.storage_mb,
            staff_seats: r.staff_seats,
          }
        : null,
    };
  });
}

export async function listPlans(opts: { activeOnly?: boolean } = {}): Promise<PlanRow[]> {
  // "*" so the optional price_from column is read when the migration has run.
  let q = supabaseAdmin
    .from(TABLES.SUBSCRIPTION_PLANS)
    .select("*")
    .order("sort_order")
    .order("price_monthly");
  if (opts.activeOnly) q = q.eq("is_active", true);
  const { data } = await q;
  return (data ?? []) as PlanRow[];
}

export async function listFeatureOverrides() {
  const { data } = await supabaseAdmin
    .from(TABLES.FEATURE_OVERRIDES)
    .select("id, organizer_id, target_org_id, module_key, denied, reason, expires_at, created_at")
    .order("created_at", { ascending: false })
    .limit(80);
  return data ?? [];
}

export async function getPlanCounts(): Promise<Record<string, number>> {
  const { data } = await supabaseAdmin.from(TABLES.ORGANIZER_PROFILES).select("plan_type");
  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    const key = String(row.plan_type || "free");
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}
