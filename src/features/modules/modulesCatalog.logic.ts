/**
 * P4 Modules page — pure rules (client-safe, no DB).
 * plans/2026-12-06-modular-multi-tenant-platform.md §11
 */

import { isComingSoonModule } from "@/src/features/permissions";
import {
  activeInstalledKeys,
  missingDependencies,
  type TenantModuleRow,
} from "./tenantModules.logic";

export type ModuleCurrency = "PKR" | "USD";
export type ModuleBillingPeriod = "month" | "year";

export type CatalogModule = {
  key: string;
  name: string;
  description: string | null;
  audience: "organizer" | "vendor" | "both" | string;
  depends_on: string[] | null;
  price_monthly_pkr: number | string | null;
  price_yearly_pkr: number | string | null;
  price_monthly_usd: number | string | null;
  price_yearly_usd: number | string | null;
  is_active: boolean;
  coming_soon: boolean;
  sort_order: number;
  /** Public website copy (migration 20261212120000), edited in Admin › Modules. */
  category?: string | null;
  tagline?: string | null;
  highlights?: string[] | null;
  show_on_site?: boolean;
};

export type InstallRow = TenantModuleRow & {
  id?: string;
  current_period_end?: string | null;
  billing_period?: string | null;
};

export type ModuleCardStatus =
  | "included" // in the tenant's plan (or granted by override/club)
  | "active" // purchased and running
  | "grace" // removed, still usable until grace_until
  | "pending" // payment screenshot awaiting approval
  | "available" // can be installed now
  | "needs_dependency" // install another module first
  | "unpriced" // owner has not set a price yet
  | "coming_soon";

export type ModuleCard = {
  module: CatalogModule;
  status: ModuleCardStatus;
  price: number | null;
  currency: ModuleCurrency;
  period: ModuleBillingPeriod;
  missing: string[];
  install?: InstallRow;
};

/** Billing country decides currency (never client input). Unknown → PKR (home market). */
export function currencyForCountry(country: string | null | undefined): ModuleCurrency {
  const c = String(country || "")
    .trim()
    .toLowerCase();
  if (!c || c === "pk" || c === "pak" || c === "pakistan") return "PKR";
  return "USD";
}

function num(v: number | string | null | undefined): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function modulePrice(
  m: CatalogModule,
  currency: ModuleCurrency,
  period: ModuleBillingPeriod,
): number | null {
  if (currency === "PKR") return num(period === "year" ? m.price_yearly_pkr : m.price_monthly_pkr);
  return num(period === "year" ? m.price_yearly_usd : m.price_monthly_usd);
}

/** End of a paid term starting at `fromIso` (or extending an unexpired term). */
export function nextPeriodEnd(
  fromIso: string,
  period: ModuleBillingPeriod,
  currentEndIso?: string | null,
): string {
  const from = Date.parse(fromIso);
  const currentEnd = currentEndIso ? Date.parse(currentEndIso) : NaN;
  const start = new Date(Number.isFinite(currentEnd) && currentEnd > from ? currentEnd : from);
  if (period === "year") start.setUTCFullYear(start.getUTCFullYear() + 1);
  else start.setUTCMonth(start.getUTCMonth() + 1);
  return start.toISOString();
}

/** Build the Modules page cards for one tenant. */
export function buildModuleCards(input: {
  catalog: CatalogModule[];
  audience: "organizer" | "vendor";
  /** Keys the tenant already has without buying (plan, overrides, club). */
  includedKeys: ReadonlySet<string>;
  installs: InstallRow[];
  currency: ModuleCurrency;
  period: ModuleBillingPeriod;
  nowIso: string;
}): ModuleCard[] {
  const { catalog, audience, includedKeys, installs, currency, period, nowIso } = input;
  const live = activeInstalledKeys(installs, nowIso);
  const available = new Set<string>([...includedKeys, ...live]);
  const byKey = new Map(installs.map((r) => [String(r.module_key), r]));

  return catalog
    .filter((m) => m.is_active && (m.audience === audience || m.audience === "both"))
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
    .map((m) => {
      const install = byKey.get(m.key);
      const price = modulePrice(m, currency, period);
      const missing = missingDependencies(m.depends_on, available);
      const base = { module: m, price, currency, period, missing, install };

      // Phase E: unbuilt modules are "coming soon" whatever the plan or the DB flag says,
      // so nobody pays for (or is shown as having) something that does not exist yet.
      if (isComingSoonModule(m.key)) return { ...base, status: "coming_soon" };
      if (live.has(m.key)) {
        return { ...base, status: install?.status === "grace" ? "grace" : "active" } as ModuleCard;
      }
      if (includedKeys.has(m.key)) return { ...base, status: "included" };
      if (install?.status === "pending_payment") return { ...base, status: "pending" };
      if (m.coming_soon) return { ...base, status: "coming_soon" };
      if (price == null) return { ...base, status: "unpriced" };
      if (missing.length) return { ...base, status: "needs_dependency" };
      return { ...base, status: "available" };
    });
}

/** Server-side guard for an install request (same rules as the card). */
export function canRequestInstall(
  card: ModuleCard | undefined,
): { ok: true } | { ok: false; error: string } {
  if (!card) return { ok: false, error: "That module is not available for your account." };
  switch (card.status) {
    case "available":
      return { ok: true };
    case "included":
      return { ok: false, error: "This module is already included in your plan." };
    case "active":
    case "grace":
      return { ok: true }; // renew / extend
    case "pending":
      return { ok: false, error: "A payment for this module is already waiting for approval." };
    case "needs_dependency":
      return { ok: false, error: `Install ${card.missing.join(", ")} first.` };
    case "unpriced":
      return { ok: false, error: "This module is not on sale yet." };
    case "coming_soon":
      return { ok: false, error: "This module is coming soon." };
  }
}

export type ModuleCheckout =
  | {
      ok: true;
      /** Cards to install, in catalog order (selected + required dependencies). */
      items: ModuleCard[];
      /** Keys added only because a selected module depends on them. */
      added: string[];
      total: number;
      currency: ModuleCurrency;
      period: ModuleBillingPeriod;
    }
  | { ok: false; error: string };

const OWNED: ReadonlySet<ModuleCardStatus> = new Set(["included", "active", "grace"]);

/**
 * Several modules in one order (sign-up "Pick modules", Modules page basket).
 * Dependencies the tenant does not have yet are added automatically; anything
 * not on sale, coming soon, already owned or already pending is refused.
 */
export function moduleCheckout(cards: ModuleCard[], selected: readonly string[]): ModuleCheckout {
  const byKey = new Map(cards.map((c) => [c.module.key, c]));
  const wanted = [...new Set(selected.map(String).filter(Boolean))];
  if (!wanted.length) return { ok: false, error: "Choose at least one module." };

  const take = new Set<string>();
  const added: string[] = [];
  const queue = wanted.map((key) => ({ key, viaDependency: false }));
  while (queue.length) {
    const { key, viaDependency } = queue.shift()!;
    if (take.has(key)) continue;
    const card = byKey.get(key);
    if (!card) return { ok: false, error: `“${key}” is not available for your account.` };
    if (OWNED.has(card.status)) {
      if (viaDependency) continue; // already have it
      return { ok: false, error: `${card.module.name} is already on your account.` };
    }
    if (card.status === "pending") {
      return {
        ok: false,
        error: `A payment for ${card.module.name} is already waiting for approval.`,
      };
    }
    if (card.status === "coming_soon")
      return { ok: false, error: `${card.module.name} is coming soon.` };
    if (card.status === "unpriced")
      return { ok: false, error: `${card.module.name} is not on sale yet.` };
    take.add(key);
    if (viaDependency) added.push(key);
    for (const dep of card.module.depends_on ?? []) queue.push({ key: dep, viaDependency: true });
  }

  const items = cards.filter((c) => take.has(c.module.key));
  const total = items.reduce((sum, c) => sum + (c.price ?? 0), 0);
  const first = items[0]!;
  return { ok: true, items, added, total, currency: first.currency, period: first.period };
}
