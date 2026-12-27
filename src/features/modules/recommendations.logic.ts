/**
 * P5 — event types recommend modules (client-safe, no DB).
 * plans/2026-12-06-modular-multi-tenant-platform.md §3.1, §11
 */

export type EventTypeOption = {
  id: string;
  name: string;
  recommended: string[];
};

import { isComingSoonModule } from "@/src/features/permissions";

/**
 * Union of recommended modules for the chosen event types, in first-seen order.
 * Unbuilt (coming-soon) modules are never recommended (Phase E).
 */
export function recommendedFor(
  typeIds: readonly string[],
  types: readonly EventTypeOption[],
): string[] {
  const byId = new Map(types.map((t) => [t.id, t]));
  const out: string[] = [];
  for (const id of typeIds) {
    for (const key of byId.get(id)?.recommended ?? []) {
      if (!out.includes(key) && !isComingSoonModule(key)) out.push(key);
    }
  }
  return out;
}

export type PlanFitInput = {
  key: string;
  included_modules: string[] | null;
  price_monthly: number | string | null;
  is_active?: boolean;
};

/**
 * The plan that covers the most recommended modules; ties go to the cheaper plan.
 * Returns null when nothing is recommended or no plan covers any of it.
 */
export function bestFitPlan(
  plans: readonly PlanFitInput[],
  recommended: readonly string[],
): string | null {
  if (!recommended.length) return null;
  let best: { key: string; covered: number; price: number } | null = null;
  for (const p of plans) {
    if (p.is_active === false) continue;
    const inc = new Set(p.included_modules ?? []);
    const covered = recommended.filter((k) => inc.has(k)).length;
    const price = Number(p.price_monthly ?? 0) || 0;
    if (covered === 0) continue;
    if (!best || covered > best.covered || (covered === best.covered && price < best.price)) {
      best = { key: p.key, covered, price };
    }
  }
  return best?.key ?? null;
}

export type ModuleHint = { key: string; name: string; available: boolean };

/** Recommended modules for one event type, marked available or not for this organizer. */
export function moduleHintsFor(
  typeId: string,
  types: readonly EventTypeOption[],
  access: Readonly<Record<string, boolean>>,
  names: Readonly<Record<string, string>>,
): ModuleHint[] {
  return recommendedFor([typeId], types).map((key) => ({
    key,
    name: names[key] || key,
    available: Boolean(access[key]),
  }));
}

export type PlanOffer = PlanFitInput & { name?: string | null; currency?: string | null };

/**
 * Checkout hint (doc 30 §3.2): when the modules in a basket cost close to a plan that
 * includes all of them (80% of its monthly price or more — PKR 4,000 against Pro's
 * 4,999), point to that plan. Uses bestFitPlan; the plan must cover every module.
 */
export function planBeatsBasket(
  plans: readonly PlanOffer[],
  basketKeys: readonly string[],
  basketMonthly: number,
): { key: string; name: string; priceMonthly: number; currency: string } | null {
  if (!basketKeys.length || !(basketMonthly > 0)) return null;
  const paid = plans.filter((p) => Number(p.price_monthly ?? 0) > 0);
  const key = bestFitPlan(paid, basketKeys);
  const plan = key ? paid.find((p) => p.key === key) : null;
  if (!plan) return null;
  const inc = new Set(plan.included_modules ?? []);
  if (!basketKeys.every((k) => inc.has(k))) return null;
  const price = Number(plan.price_monthly);
  if (basketMonthly < price * 0.8) return null;
  return {
    key: plan.key,
    name: plan.name || plan.key,
    priceMonthly: price,
    currency: plan.currency || "PKR",
  };
}
