/**
 * Builds the public plan cards from the plan rows. Shared by /plans and the Home
 * pricing section so both show the same prices, limits and highlights (doc 30 §9.3).
 * Plain module (no "use client") so server pages can call it.
 */
import type { ModuleComparison, PublicPlan } from "../marketingData.service";
import { fillPlanTokens, planLimitLines, type PublicModuleLimit } from "../marketingData.logic";
import type { PlansCardPlan } from "./PlansPricingCards";

function featureListForPlan(plan: PublicPlan, comparison: ModuleComparison | null): string[] {
  const highlights = (plan.highlight_features ?? []).map((f) => f.trim()).filter(Boolean);
  if (highlights.length > 0 || !comparison) return highlights;
  return comparison.modules
    .filter((m) => m.includedByPlanKey[plan.key] && !m.comingSoon)
    .slice(0, 7)
    .map((m) => m.label);
}

export function toCardPlans(
  plans: PublicPlan[],
  comparison: ModuleComparison | null,
  moduleLimits: readonly PublicModuleLimit[] = comparison?.moduleLimits ?? [],
): PlansCardPlan[] {
  // Owner text may carry {{price:…}}, {{limit:…}} and {{mlimit:…}} tokens.
  const fill = (s: string | null | undefined) => fillPlanTokens(s ?? "", plans, moduleLimits);
  return plans.map((plan) => {
    const oneTime = plan.billing_kind === "one_time";
    return {
      id: plan.id,
      key: plan.key,
      name: plan.name,
      tagline: fill(plan.tagline),
      badgeText: fill(plan.badge_text),
      billingNote: fill(plan.billing_note),
      ctaLabel: plan.cta_label ?? "",
      ctaHref: plan.cta_href ?? "",
      currency: plan.currency || "PKR",
      priceMonthly: plan.price_monthly == null ? null : Number(plan.price_monthly),
      priceYearly: plan.price_yearly == null ? null : Number(plan.price_yearly),
      priceOnce: plan.price_once == null ? null : Number(plan.price_once),
      oneTime,
      priceFrom: Boolean(plan.price_from),
      isRecommended: Boolean(plan.is_recommended),
      limitLines: planLimitLines(plan.limits, { oneTime }),
      features: featureListForPlan(plan, comparison).map(fill).filter(Boolean),
    };
  });
}
