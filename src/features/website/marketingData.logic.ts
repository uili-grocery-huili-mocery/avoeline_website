import type { PublicStats } from "./publicStats";

export type StatSettingRow = {
  key: string;
  label: string;
  visible: boolean;
  min_threshold: number;
  format?: string | null;
};

export type FilteredStatItem = {
  key: string;
  label: string;
  value: string;
  raw: number;
};

export type SortablePublicPlan = {
  sort_order: number;
  is_recommended?: boolean | null;
};

/** Format a raw aggregate for display (`number` | `compact`). */
export function formatStatValue(raw: number, format?: string | null): string {
  const n = Number.isFinite(raw) ? raw : 0;
  if ((format ?? "number").toLowerCase() === "compact") {
    return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
  }
  return new Intl.NumberFormat("en").format(n);
}

/**
 * Keep only visible stats whose live value meets `min_threshold`.
 * Never invents values — missing keys read as 0 and are filtered out when threshold > 0.
 */
export function filterStatsByThreshold(
  stats: PublicStats | null | undefined,
  settings: StatSettingRow[] | null | undefined,
): FilteredStatItem[] {
  if (!stats || !settings?.length) return [];
  const out: FilteredStatItem[] = [];
  for (const setting of settings) {
    if (!setting.visible) continue;
    const raw = Number((stats as Record<string, number>)[setting.key] ?? 0);
    const threshold = Number(setting.min_threshold ?? 0);
    if (!Number.isFinite(raw) || raw < threshold) continue;
    out.push({
      key: setting.key,
      label: setting.label,
      raw,
      value: formatStatValue(raw, setting.format),
    });
  }
  return out;
}

/** Public plans: `sort_order` ascending; recommended breaks ties. */
export function sortPublicPlans<T extends SortablePublicPlan>(plans: T[]): T[] {
  return [...plans].sort((a, b) => {
    const order = (a.sort_order ?? 0) - (b.sort_order ?? 0);
    if (order !== 0) return order;
    return Number(Boolean(b.is_recommended)) - Number(Boolean(a.is_recommended));
  });
}

/** Sections with no real items should not render. */
export function shouldHideEmptySection(items: unknown[] | null | undefined): boolean {
  return !Array.isArray(items) || items.length === 0;
}

export type PlanBillingPeriod = "month" | "year";

export type PlanPriceFields = {
  currency?: string | null;
  price_monthly?: number | string | null;
  price_yearly?: number | string | null;
  /** Owner switch: show "From PKR x" (a starting price, e.g. Campus). */
  price_from?: boolean | null;
};

function formatMoneyAmount(currency: string, amount: number): string {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

export function formatPlanPrice(
  plan: PlanPriceFields,
  period: PlanBillingPeriod = "month",
): string {
  const currency = (plan.currency || "PKR").toUpperCase();
  const amount = period === "year" ? plan.price_yearly : plan.price_monthly;
  if (amount == null || amount === "") return "Custom quote";
  if (Number(amount) === 0) return `${currency} 0`;
  const formatted = formatMoneyAmount(currency, Number(amount));
  const prefix = plan.price_from ? "From " : "";
  return `${prefix}${formatted} /${period === "year" ? "year" : "month"}`;
}

/** Effective monthly when paying yearly — muted subline under the annual total. */
export function formatAnnualEffectiveMonthly(plan: PlanPriceFields): string | null {
  const currency = (plan.currency || "PKR").toUpperCase();
  const yearly = Number(plan.price_yearly);
  if (!Number.isFinite(yearly) || yearly <= 0) return null;
  const monthly = Math.round(yearly / 12);
  return `≈ ${formatMoneyAmount(currency, monthly)} /month billed annually`;
}

/**
 * Whole months saved by paying yearly: round((12 × monthly − yearly) / monthly).
 * Null when below one month or prices are missing, so no badge shows.
 */
export function annualMonthsFree(plan: PlanPriceFields): number | null {
  const monthly = Number(plan.price_monthly);
  const yearly = Number(plan.price_yearly);
  if (!Number.isFinite(monthly) || !Number.isFinite(yearly) || monthly <= 0 || yearly <= 0) {
    return null;
  }
  const months = Math.round((12 * monthly - yearly) / monthly);
  return months >= 1 ? months : null;
}

/** Badge text for the yearly switch, e.g. "2 months free". */
export function annualSavingsLabel(months: number | null): string | null {
  if (months == null || months < 1) return null;
  return `${months} ${months === 1 ? "month" : "months"} free`;
}

export type PlanLimitFacts = {
  max_active_events?: number | null;
  max_attendees_per_event?: number | null;
  storage_mb?: number | null;
  staff_seats?: number | null;
  email_daily_cap?: number | null;
  email_monthly_cap?: number | null;
};

const groupNumber = (n: number) => new Intl.NumberFormat("en").format(n);

/** "500 MB" / "20 GB" from megabytes. */
export function formatStorageMb(mb: number): string {
  if (mb >= 1024 && mb % 1024 === 0) return `${groupNumber(mb / 1024)} GB`;
  if (mb >= 1024) return `${groupNumber(Math.round((mb / 1024) * 10) / 10)} GB`;
  return `${groupNumber(mb)} MB`;
}

/**
 * Plan-card lines built from the enforced limits (plan_limits + email caps), so the
 * public page can never promise more than the product allows. Null = unlimited.
 * A missing row (undefined) leaves the line out instead of guessing.
 */
export function planLimitLines(facts: PlanLimitFacts | null | undefined): string[] {
  if (!facts) return [];
  const lines: string[] = [];
  const has = (k: keyof PlanLimitFacts) => Object.prototype.hasOwnProperty.call(facts, k);
  if (has("max_active_events")) {
    const n = facts.max_active_events;
    lines.push(
      n == null
        ? "Unlimited active events"
        : `${groupNumber(n)} active ${n === 1 ? "event" : "events"}`,
    );
  }
  if (has("max_attendees_per_event")) {
    const n = facts.max_attendees_per_event;
    lines.push(
      n == null
        ? "Unlimited registrations per event"
        : `Up to ${groupNumber(n)} registrations per event`,
    );
  }
  if (has("storage_mb")) {
    const n = facts.storage_mb;
    lines.push(n == null ? "Unlimited storage" : `${formatStorageMb(n)} storage`);
  }
  if (has("staff_seats")) {
    const n = facts.staff_seats;
    lines.push(
      n == null ? "Unlimited staff seats" : `${groupNumber(n)} staff ${n === 1 ? "seat" : "seats"}`,
    );
  }
  const day = facts.email_daily_cap;
  const month = facts.email_monthly_cap;
  if (day != null && month != null) {
    lines.push(`Up to ${groupNumber(day)} emails a day, ${groupNumber(month)} a month`);
  } else if (day != null) {
    lines.push(`Up to ${groupNumber(day)} emails a day`);
  }
  return lines;
}

/** True when yearly price is at least 15% below 12× monthly (for “Save” badge). */
export function planHasAnnualSavings(plan: PlanPriceFields): boolean {
  const monthly = Number(plan.price_monthly);
  const yearly = Number(plan.price_yearly);
  if (!Number.isFinite(monthly) || !Number.isFinite(yearly) || monthly <= 0 || yearly <= 0) {
    return false;
  }
  return yearly <= monthly * 12 * 0.85;
}

/** Append or replace `billing=month|year` on signup/plan CTAs; default role=Organizer for /plans. */
export function withBillingPeriod(href: string, period: PlanBillingPeriod): string {
  const raw = String(href || "").trim();
  if (!raw || raw.startsWith("/contact")) return raw;
  try {
    const url = new URL(raw, "https://avoeline.local");
    url.searchParams.set("billing", period === "year" ? "year" : "month");
    if (url.pathname.startsWith("/auth/signup") && !url.searchParams.get("role")) {
      url.searchParams.set("role", "Organizer");
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return raw;
  }
}

// ── Live plan tokens in CMS text ─────────────────────────────────────────────

/** The plan fields CMS tokens can read. */
export type TokenPlan = PlanPriceFields & {
  key: string;
  name?: string | null;
  limits?: PlanLimitFacts;
};

const TOKEN_RE =
  /\{\{\s*(price|limit|email|monthsfree)\s*:\s*([a-z0-9_-]+)\s*(?::\s*([a-z]+))?\s*\}\}/gi;

function tokenValue(
  kind: string,
  key: string,
  field: string | undefined,
  plans: Map<string, TokenPlan>,
): string {
  const plan = plans.get(key);
  if (!plan) return "";
  const currency = (plan.currency || "PKR").toUpperCase();
  if (kind === "price") {
    const amount = field === "year" ? plan.price_yearly : plan.price_monthly;
    if (amount == null || amount === "") return "a custom quote";
    const n = Number(amount);
    return n === 0 ? `${currency} 0` : formatMoneyAmount(currency, n);
  }
  if (kind === "monthsfree") {
    const m = annualMonthsFree(plan);
    return m ? `${m} ${m === 1 ? "month" : "months"}` : "";
  }
  const limits = plan.limits;
  if (kind === "email") {
    const v = field === "month" ? limits?.email_monthly_cap : limits?.email_daily_cap;
    return v == null ? "" : groupNumber(v);
  }
  // kind === "limit"
  const map: Record<string, keyof PlanLimitFacts> = {
    events: "max_active_events",
    registrations: "max_attendees_per_event",
    storage: "storage_mb",
    seats: "staff_seats",
  };
  const col = map[String(field || "")];
  if (!col || !limits || !Object.prototype.hasOwnProperty.call(limits, col)) return "";
  const v = limits[col];
  if (v == null) return "unlimited";
  return col === "storage_mb" ? formatStorageMb(v) : groupNumber(v);
}

/**
 * Replace live plan tokens in owner-written text, so prices and limits typed into a
 * page or FAQ always match the plan rows:
 *   {{price:pro}} / {{price:pro:year}}  → "PKR 4,999" / "PKR 49,999"
 *   {{limit:free:registrations}}        → "200"   (events | registrations | storage | seats)
 *   {{email:pro:day}} / {{email:pro:month}}
 *   {{monthsfree:pro}}                  → "2 months"
 * Unknown plans or fields become empty text rather than showing raw braces.
 */
export function fillPlanTokens(text: string, plans: readonly TokenPlan[]): string {
  if (!text || !text.includes("{{")) return text;
  const byKey = new Map(plans.map((p) => [p.key, p]));
  return text.replace(TOKEN_RE, (_m, kind: string, key: string, field?: string) =>
    tokenValue(kind.toLowerCase(), key.toLowerCase(), field?.toLowerCase(), byKey),
  );
}

/** fillPlanTokens over every string inside a CMS block's data. */
export function fillPlanTokensDeep<T>(value: T, plans: readonly TokenPlan[]): T {
  if (typeof value === "string") return fillPlanTokens(value, plans) as T;
  if (Array.isArray(value)) return value.map((v) => fillPlanTokensDeep(v, plans)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = fillPlanTokensDeep(v, plans);
    }
    return out as T;
  }
  return value;
}

/** schema.org Offer list for the SoftwareApplication JSON-LD, from the public plan rows. */
export function buildPlanOffers(
  plans: readonly (TokenPlan & { name?: string | null })[],
): Record<string, unknown>[] {
  return plans.map((plan) => {
    const currency = (plan.currency || "PKR").toUpperCase();
    const monthly =
      plan.price_monthly == null || plan.price_monthly === "" ? null : Number(plan.price_monthly);
    const offer: Record<string, unknown> = {
      "@type": "Offer",
      name: plan.name || plan.key,
      priceCurrency: currency,
    };
    if (monthly == null) return offer;
    if (monthly === 0) return { ...offer, price: "0" };
    const spec: Record<string, unknown> = {
      "@type": "UnitPriceSpecification",
      priceCurrency: currency,
      billingDuration: "P1M",
    };
    if (plan.price_from)
      return { ...offer, priceSpecification: { ...spec, minPrice: String(monthly) } };
    return {
      ...offer,
      price: String(monthly),
      priceSpecification: { ...spec, price: String(monthly) },
    };
  });
}
