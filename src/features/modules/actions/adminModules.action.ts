"use server";

import { revalidatePath } from "next/cache";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { AuthService } from "@/src/features/auth/authService";
import { fail, ok, type ActionResult } from "@/src/lib/action";
import { finishForm } from "@/src/lib/formRedirect";
import { isModuleKey } from "@/src/features/permissions/moduleKeys";

function priceOrNull(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export async function saveModuleCatalogAction(formData: FormData): Promise<void> {
  finishForm(formData, "/admin/modules", await saveImpl(formData), "Module saved.");
}

async function saveImpl(formData: FormData): Promise<ActionResult> {
  const admin = await AuthService.requireAdmin("plans");
  if (!admin) return fail("Please sign in as an admin.");

  const key = String(formData.get("key") ?? "").trim();
  if (!isModuleKey(key)) return fail("Unknown module.");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return fail("Name is required.");

  const dependsOn = String(formData.get("dependsOn") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && s !== key);
  const badDep = dependsOn.find((d) => !isModuleKey(d));
  if (badDep) return fail(`Unknown dependency: ${badDep}`);

  const { error } = await supabaseAdmin
    .from(TABLES.MODULES)
    .update({
      name,
      description: String(formData.get("description") ?? "").trim() || null,
      depends_on: dependsOn,
      price_monthly_pkr: priceOrNull(formData.get("priceMonthlyPkr")),
      price_yearly_pkr: priceOrNull(formData.get("priceYearlyPkr")),
      price_monthly_usd: priceOrNull(formData.get("priceMonthlyUsd")),
      price_yearly_usd: priceOrNull(formData.get("priceYearlyUsd")),
      is_active: formData.get("isActive") === "on",
      coming_soon: formData.get("comingSoon") === "on",
      sort_order: Math.trunc(Number(formData.get("sortOrder") ?? 100)) || 100,
      updated_at: new Date().toISOString(),
    })
    .eq("key", key);
  if (error) {
    console.error("[saveModuleCatalog]", error);
    return fail("Could not save the module.");
  }
  revalidatePath("/admin/modules");
  return ok();
}

/** S5 · Admin: which modules the event wizard / onboarding recommend for one event type. */
export async function saveEventTypeRecommendationsAction(formData: FormData): Promise<void> {
  finishForm(
    formData,
    "/admin/modules",
    await saveRecommendationsImpl(formData),
    "Recommendations saved.",
  );
}

async function saveRecommendationsImpl(formData: FormData): Promise<ActionResult> {
  const admin = await AuthService.requireAdmin("plans");
  if (!admin) return fail("Please sign in as an admin.");

  const categoryId = String(formData.get("categoryId") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(categoryId)) return fail("Unknown event type.");
  const modules = [
    ...new Set(
      formData
        .getAll("modules")
        .map((v) => String(v).trim())
        .filter(isModuleKey),
    ),
  ];

  const { data, error } = await supabaseAdmin
    .from(TABLES.EVENT_CATEGORIES)
    .update({ recommended_modules: modules })
    .eq("id", categoryId)
    .eq("category_type", "event_format")
    .select("id");
  if (error || !data?.length) {
    console.error("[saveEventTypeRecommendations]", error);
    return fail("Could not save the recommendations.");
  }
  revalidatePath("/admin/modules");
  return ok();
}
