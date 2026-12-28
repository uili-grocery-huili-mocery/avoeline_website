"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { type ActionResult, fail, ok } from "@/src/lib/action";
import { AuthService } from "@/src/features/auth/server";
import { isModuleKey } from "@/src/features/permissions";
import { finishForm } from "@/src/lib/formRedirect";
import { SITE_ALL, SITE_PLANS } from "@/src/features/website";
import { applyMatrix, type MatrixPlan } from "../planMatrix.logic";

function toNumberOrNull(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function revalidatePlans() {
  revalidatePath("/admin/plans");
  revalidatePath("/admin/tenants");
  revalidatePath("/plans");
  revalidateTag(SITE_PLANS, "max");
  revalidateTag(SITE_ALL, "max");
}

export async function savePlan(formData: FormData): Promise<void> {
  finishForm(formData, "/admin/plans", await savePlanImpl(formData), "Plan saved.");
}

export async function togglePlanActive(formData: FormData): Promise<void> {
  finishForm(formData, "/admin/plans", await togglePlanActiveImpl(formData), "Plan updated.");
}

export async function deletePlan(formData: FormData): Promise<void> {
  finishForm(formData, "/admin/plans", await deletePlanImpl(formData), "Plan deleted.");
}

async function savePlanImpl(formData: FormData): Promise<ActionResult> {
  const admin = await AuthService.requireAdmin("plans");
  if (!admin) return fail("Please sign in as an admin.");

  const id = String(formData.get("id") ?? "").trim();
  const key = String(formData.get("key") ?? "")
    .trim()
    .toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  if (!/^[a-z0-9][a-z0-9_-]{1,31}$/.test(key))
    return fail("Key must be 2–32 lowercase letters, numbers, - or _.");
  if (!name) return fail("Plan name is required.");

  const modules = formData.getAll("modules").map(String).filter(isModuleKey);

  const audienceRaw = String(formData.get("audience") ?? "organizer")
    .trim()
    .toLowerCase();
  const audience = ["organizer", "vendor", "both"].includes(audienceRaw)
    ? audienceRaw
    : "organizer";

  const row = {
    key,
    name,
    description: String(formData.get("description") ?? "").trim() || null,
    price_monthly: toNumberOrNull(formData.get("priceMonthly")) ?? 0,
    price_yearly: toNumberOrNull(formData.get("priceYearly")),
    currency:
      String(formData.get("currency") ?? "PKR")
        .trim()
        .toUpperCase() || "PKR",
    sort_order: Math.trunc(toNumberOrNull(formData.get("sortOrder")) ?? 0),
    is_active: formData.get("isActive") === "on" || formData.get("isActive") === "true",
    included_modules: modules,
    audience,
    updated_at: new Date().toISOString(),
  };

  if (key === "free") row.is_active = true;

  const emailDaily = toNumberOrNull(formData.get("emailDailyCap"));
  const emailMonthly = toNumberOrNull(formData.get("emailMonthlyCap"));
  const maxPerSend = toNumberOrNull(formData.get("emailMaxPerSend"));

  const write = (extra: Record<string, unknown>) => {
    const values = {
      ...row,
      email_daily_cap: emailDaily,
      email_monthly_cap: emailMonthly,
      ...extra,
    };
    return id
      ? supabaseAdmin.from(TABLES.SUBSCRIPTION_PLANS).update(values).eq("id", id)
      : supabaseAdmin.from(TABLES.SUBSCRIPTION_PLANS).insert(values);
  };
  const priceFrom = formData.get("priceFrom") === "on" || formData.get("priceFrom") === "true";
  const onceRaw = formData.get("priceOnce");
  const once = onceRaw == null ? undefined : toNumberOrNull(onceRaw);
  let { error } = await write({
    price_from: priceFrom,
    ...(once !== undefined ? { price_once: once } : {}),
  });
  // price_from arrives with migration 20261227093437; save the rest if it has not run yet.
  if (error && /price_from/i.test(error.message ?? "")) ({ error } = await write({}));
  if (error) {
    if (error.code === "23505") return fail("Another plan already uses that key.");
    console.error("[savePlan]", error);
    return fail("Could not save the plan.");
  }

  const dailyCap =
    emailDaily && emailDaily > 0 ? Math.floor(emailDaily) : key === "free" ? 200 : 1500;
  const monthlyCap =
    emailMonthly && emailMonthly > 0 ? Math.floor(emailMonthly) : key === "free" ? 1000 : 10000;
  const maxSend =
    maxPerSend && maxPerSend > 0
      ? Math.min(5000, Math.floor(maxPerSend))
      : key === "free"
        ? 100
        : 500;
  await supabaseAdmin.from(TABLES.PLAN_EMAIL_LIMITS).upsert({
    plan_key: key,
    daily_cap: dailyCap,
    monthly_cap: monthlyCap,
    max_per_send: maxSend,
  });

  // P3 plan limits — empty field = unlimited (null).
  const intOrNull = (name: string) => {
    const n = toNumberOrNull(formData.get(name));
    return n == null ? null : Math.floor(n);
  };
  const { error: limitsError } = await supabaseAdmin.from(TABLES.PLAN_LIMITS).upsert({
    plan_key: key,
    max_active_events: intOrNull("limitActiveEvents"),
    max_attendees_per_event: intOrNull("limitAttendeesPerEvent"),
    storage_mb: intOrNull("limitStorageMb"),
    staff_seats: intOrNull("limitStaffSeats"),
    updated_at: new Date().toISOString(),
  });
  if (limitsError) {
    console.error("[savePlan] limits", limitsError);
    return fail("Plan saved, but its limits could not be saved.");
  }

  revalidatePlans();
  return ok();
}

async function togglePlanActiveImpl(formData: FormData): Promise<ActionResult> {
  const admin = await AuthService.requireAdmin("plans");
  if (!admin) return fail("Please sign in as an admin.");

  const id = String(formData.get("id") ?? "");
  const active = String(formData.get("active") ?? "") === "true";
  const { data: plan } = await supabaseAdmin
    .from(TABLES.SUBSCRIPTION_PLANS)
    .select("key")
    .eq("id", id)
    .maybeSingle();
  if (!plan) return fail("Plan not found.");
  if (plan.key === "free" && !active) return fail("The free plan must stay active.");

  await supabaseAdmin
    .from(TABLES.SUBSCRIPTION_PLANS)
    .update({ is_active: active, updated_at: new Date().toISOString() })
    .eq("id", id);
  revalidatePlans();
  return ok();
}

async function deletePlanImpl(formData: FormData): Promise<ActionResult> {
  const admin = await AuthService.requireAdmin("plans");
  if (!admin) return fail("Please sign in as an admin.");

  const id = String(formData.get("id") ?? "");
  const { data: plan } = await supabaseAdmin
    .from(TABLES.SUBSCRIPTION_PLANS)
    .select("key")
    .eq("id", id)
    .maybeSingle();
  if (!plan) return fail("Plan not found.");
  if (plan.key === "free") return fail("The free plan can't be deleted.");

  const { error } = await supabaseAdmin.from(TABLES.SUBSCRIPTION_PLANS).delete().eq("id", id);
  if (error)
    return fail("Organizers are still on this plan. Move them first or deactivate it instead.");
  revalidatePlans();
  return ok();
}

/**
 * Admin › Plans module matrix: one form for every plan × module. Plans and modules are
 * re-read here (never trusted from the form); only plans whose list changed are written.
 */
export async function savePlanModuleMatrix(formData: FormData): Promise<void> {
  finishForm(formData, "/admin/plans", await saveMatrixImpl(formData), "Plan modules saved.");
}

async function saveMatrixImpl(formData: FormData): Promise<ActionResult> {
  const admin = await AuthService.requireAdmin("plans");
  if (!admin) return fail("Please sign in as an admin.");

  const [plansRes, modulesRes] = await Promise.all([
    supabaseAdmin.from(TABLES.SUBSCRIPTION_PLANS).select("id, key, audience, included_modules"),
    supabaseAdmin
      .from(TABLES.MODULES)
      .select("key, audience")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
  ]);
  if (plansRes.error || modulesRes.error) {
    console.error("[savePlanModuleMatrix] read", plansRes.error ?? modulesRes.error);
    return fail("Could not load plans.");
  }
  const modules = (modulesRes.data ?? []).filter((m) => isModuleKey(m.key));
  const changes = applyMatrix(
    (plansRes.data ?? []) as MatrixPlan[],
    modules.map((m) => ({ key: m.key, audience: String(m.audience || "organizer") })),
    formData.getAll("cell").map(String),
  );

  for (const change of changes) {
    const { error } = await supabaseAdmin
      .from(TABLES.SUBSCRIPTION_PLANS)
      .update({ included_modules: change.included })
      .eq("id", change.id);
    if (error) {
      console.error("[savePlanModuleMatrix] update", change.key, error);
      return fail(`Could not save modules for ${change.key}.`);
    }
  }
  revalidatePlans();
  return ok();
}
