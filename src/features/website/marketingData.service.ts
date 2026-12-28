import "server-only";

import { unstable_cache } from "next/cache";
import { TABLES } from "@/data/collections";
import { MEDIA_BUCKET, supabaseAdmin } from "@/data/supabase";
import type { Database } from "@/src/lib/database.types";
import { SITE_ALL, SITE_EVENTS, SITE_PLANS, SITE_STATS } from "./cacheTags";
import {
  filterStatsByThreshold,
  formatAnnualEffectiveMonthly,
  formatPlanPrice,
  planHasAnnualSavings,
  withBillingPeriod,
  sortPublicPlans,
  moduleLevelCell,
  type FilteredStatItem,
  type PlanLimitFacts,
  type PublicModuleLimit,
} from "./marketingData.logic";
import { getPublicStats } from "./siteContent.service";
import { isComingSoonModule } from "@/src/features/permissions";
import { DISPLAY_MODULES, displayName, moduleKeysOf, nameKey } from "@/src/features/modules";

type PlanRow = Database["public"]["Tables"]["subscription_plans"]["Row"];
type PartnerRow = Database["public"]["Tables"]["site_partners"]["Row"];
type TestimonialRow = Database["public"]["Tables"]["site_testimonials"]["Row"];
type ModuleRow = Database["public"]["Tables"]["modules"]["Row"];
type FaqRow = Database["public"]["Tables"]["site_faqs"]["Row"];
type MediaRow = Database["public"]["Tables"]["site_media"]["Row"];

function isMissingColumnError(message: string | undefined, column: string): boolean {
  const m = (message ?? "").toLowerCase();
  return m.includes(column.toLowerCase()) && (m.includes("column") || m.includes("schema cache"));
}

function publicStorageUrl(path: string | null | undefined): string {
  const p = String(path ?? "").trim();
  if (!p) return "";
  if (/^https?:\/\//i.test(p)) return p;
  const { data } = supabaseAdmin.storage.from(MEDIA_BUCKET).getPublicUrl(p);
  return data.publicUrl;
}

async function mediaUrlByIds(ids: string[]): Promise<Map<string, { url: string; alt: string }>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const map = new Map<string, { url: string; alt: string }>();
  if (!unique.length) return map;
  const { data, error } = await supabaseAdmin
    .from(TABLES.SITE_MEDIA)
    .select("id, path, alt")
    .in("id", unique);
  if (error) {
    console.error("[site_media]", error.message);
    return map;
  }
  for (const row of (data as Pick<MediaRow, "id" | "path" | "alt">[] | null) ?? []) {
    map.set(row.id, { url: publicStorageUrl(row.path), alt: row.alt ?? "" });
  }
  return map;
}

// ── Stats strip ──────────────────────────────────────────────────────────────

async function fetchStatsStrip(): Promise<FilteredStatItem[]> {
  try {
    const [stats, settingsRes] = await Promise.all([
      getPublicStats(),
      supabaseAdmin
        .from(TABLES.SITE_STATS_SETTINGS)
        .select("key, label, visible, min_threshold, format"),
    ]);
    if (settingsRes.error) {
      console.error("[getStatsStrip] settings", settingsRes.error.message);
      return [];
    }
    return filterStatsByThreshold(stats, settingsRes.data ?? []);
  } catch (err) {
    console.error("[getStatsStrip]", err);
    return [];
  }
}

export function getStatsStrip(): Promise<FilteredStatItem[]> {
  return unstable_cache(() => fetchStatsStrip(), ["site-stats-strip"], {
    tags: [SITE_STATS, SITE_ALL],
    revalidate: 3600,
  })();
}

// ── Public plans ─────────────────────────────────────────────────────────────

export type PublicPlan = PlanRow & {
  /** "From PKR x" starting price (Campus). Column added 2026-12-27; absent on older DBs. */
  price_from?: boolean | null;
  /** Enforced limits from plan_limits + email caps; undefined when no row exists. */
  limits?: PlanLimitFacts;
};

type PlanLimitRow = {
  plan_key: string;
  max_active_events: number | null;
  max_attendees_per_event: number | null;
  storage_mb: number | null;
  staff_seats: number | null;
};

async function limitsByPlanKey(keys: string[]): Promise<Map<string, PlanLimitRow>> {
  const map = new Map<string, PlanLimitRow>();
  if (!keys.length) return map;
  const { data, error } = await supabaseAdmin
    .from(TABLES.PLAN_LIMITS)
    .select("plan_key, max_active_events, max_attendees_per_event, storage_mb, staff_seats")
    .in("plan_key", keys);
  if (error) {
    console.error("[listPublicPlans] plan_limits", error.message);
    return map;
  }
  for (const row of (data as PlanLimitRow[] | null) ?? []) map.set(row.plan_key, row);
  return map;
}

async function fetchPublicPlans(): Promise<PublicPlan[]> {
  try {
    // "*" so newer optional columns (price_from) are read when present.
    const { data, error } = await supabaseAdmin
      .from(TABLES.SUBSCRIPTION_PLANS)
      .select("*")
      .eq("is_public", true)
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    if (error) {
      console.error("[listPublicPlans]", error.message);
      return [];
    }
    const plans = (data as PublicPlan[] | null) ?? [];
    const limits = await limitsByPlanKey(plans.map((p) => p.key));
    return sortPublicPlans(
      plans.map((plan) => {
        const row = limits.get(plan.key);
        const facts: PlanLimitFacts | undefined = row
          ? {
              max_active_events: row.max_active_events,
              max_attendees_per_event: row.max_attendees_per_event,
              storage_mb: row.storage_mb,
              staff_seats: row.staff_seats,
              email_daily_cap: plan.email_daily_cap ?? null,
              email_monthly_cap: plan.email_monthly_cap ?? null,
            }
          : plan.email_daily_cap != null
            ? {
                email_daily_cap: plan.email_daily_cap,
                email_monthly_cap: plan.email_monthly_cap ?? null,
              }
            : undefined;
        return { ...plan, limits: facts };
      }),
    );
  } catch (err) {
    console.error("[listPublicPlans]", err);
    return [];
  }
}

export function listPublicPlans(): Promise<PublicPlan[]> {
  return unstable_cache(() => fetchPublicPlans(), ["site-public-plans"], {
    tags: [SITE_PLANS, SITE_ALL],
  })();
}

// ── Module limits (doc 30 §4.2) — feed {{mlimit:…}} tokens and the compare table ──

async function fetchModuleLimits(): Promise<PublicModuleLimit[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLES.MODULE_LIMITS)
      .select("module_key, plan_key, metric, period, limit_value");
    if (error) {
      console.error("[listModuleLimits]", error.message);
      return [];
    }
    return (data as PublicModuleLimit[] | null) ?? [];
  } catch (err) {
    console.error("[listModuleLimits]", err);
    return [];
  }
}

export function listModuleLimits(): Promise<PublicModuleLimit[]> {
  return unstable_cache(() => fetchModuleLimits(), ["site-module-limits"], {
    tags: [SITE_PLANS, SITE_ALL],
  })();
}

/** Full-level module rows (price and "what full adds"), even when hidden from the site. */
async function fetchFullLevelRows(
  keys: string[],
): Promise<Map<string, { description: string; priceMonthly: number | null }>> {
  const map = new Map<string, { description: string; priceMonthly: number | null }>();
  if (!keys.length) return map;
  const { data, error } = await supabaseAdmin
    .from(TABLES.MODULES)
    .select("key, description, price_monthly_pkr")
    .in("key", keys);
  if (error) {
    console.error("[modules] full level", error.message);
    return map;
  }
  for (const row of (data as Array<{
    key: string;
    description: string | null;
    price_monthly_pkr: number | null;
  }> | null) ?? []) {
    map.set(row.key, {
      description: row.description ?? "",
      priceMonthly: row.price_monthly_pkr == null ? null : Number(row.price_monthly_pkr),
    });
  }
  return map;
}

// ── Module comparison ────────────────────────────────────────────────────────

export type ModuleComparisonRow = {
  key: string;
  label: string;
  description: string;
  /** One-line public tagline (falls back to the description). */
  tagline: string;
  /** Shipped capabilities, shown as bullets on /features. Empty for coming-soon modules. */
  highlights: string[];
  category: string;
  audience: "organizer" | "vendor";
  sort: number;
  /** Not built yet — shown as "Coming soon", never as included. */
  comingSoon: boolean;
  includedByPlanKey: Record<string, boolean>;
  /** Cell text per plan in words: "Full", "50 per event", "Up to 3", "Soon", "—". */
  levelByPlanKey: Record<string, string>;
  freeKey: string | null;
  fullKey: string | null;
  /** What the full level adds (modules.description of the full key). */
  fullDescription: string;
  /** Price a month of the full level (modules.price_monthly_pkr); null = not sold alone. */
  fullPriceMonthly: number | null;
};

export type ModuleComparison = {
  plans: PublicPlan[];
  modules: ModuleComparisonRow[];
  moduleLimits: PublicModuleLimit[];
  emailCaps: {
    dailyByPlanKey: Record<string, number | null>;
    monthlyByPlanKey: Record<string, number | null>;
    hasCaps: boolean;
  };
};

const MODULE_BASE_COLS = "key, name, description, audience, coming_soon, sort_order";
const MODULE_PUBLIC_COLS = `${MODULE_BASE_COLS}, category, tagline, highlights, show_on_site`;

/** Reads the module registry (\`modules\`), the single source of what is sold. */
async function fetchPublicModules(): Promise<Partial<ModuleRow>[]> {
  const run = (cols: string) =>
    supabaseAdmin
      .from(TABLES.MODULES)
      .select(cols)
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
  let res = await run(MODULE_PUBLIC_COLS);
  // Public-content migration may lag behind the code: retry with registry columns only.
  if (res.error && isMissingColumnError(res.error.message, "show_on_site")) {
    res = await run(MODULE_BASE_COLS);
  }
  if (res.error) {
    console.error("[modules]", res.error.message);
    return [];
  }
  return ((res.data as unknown as Partial<ModuleRow>[] | null) ?? []).filter(
    (m) => m.show_on_site !== false,
  );
}

const FALLBACK_CATEGORY: Record<string, string> = {
  organizer: "Organizer tools",
  vendor: "For vendors",
};

async function fetchModuleComparison(): Promise<ModuleComparison> {
  try {
    const [plans, registry, moduleLimits] = await Promise.all([
      fetchPublicPlans(),
      fetchPublicModules(),
      fetchModuleLimits(),
    ]);
    const fullRows = await fetchFullLevelRows(
      DISPLAY_MODULES.map((dm) => dm.fullKey).filter((k): k is NonNullable<typeof k> => Boolean(k)),
    );

    // Organizer rows: one per public module (doc 30 §2), both levels folded together.
    const rowByKey = new Map(registry.map((mod) => [String(mod.key), mod]));
    const dbNames = new Map(
      registry.filter((m) => m.name).map((m) => [String(m.key), String(m.name)]),
    );
    const organizerRows: ModuleComparisonRow[] = DISPLAY_MODULES.flatMap((dm, index) => {
      const keys = moduleKeysOf(dm);
      const base = rowByKey.get(nameKey(dm)) ?? keys.map((k) => rowByKey.get(k)).find(Boolean);
      if (!base) return []; // hidden by the owner (show_on_site off) or not in the registry
      const comingSoon = dm.comingSoon || keys.some((k) => isComingSoonModule(k));
      const includedByPlanKey: Record<string, boolean> = {};
      const levelByPlanKey: Record<string, string> = {};
      for (const plan of plans) {
        includedByPlanKey[plan.key] = keys.some((k) => (plan.included_modules ?? []).includes(k));
        levelByPlanKey[plan.key] = moduleLevelCell(
          { freeKey: dm.freeKey, fullKey: dm.fullKey, comingSoon },
          plan,
          moduleLimits,
        );
      }
      const full = dm.fullKey ? fullRows.get(dm.fullKey) : undefined;
      const description = base.description ?? "";
      return [
        {
          key: nameKey(dm),
          label: displayName(dm, dbNames),
          description,
          tagline: base.tagline || description,
          highlights: comingSoon ? [] : (base.highlights ?? []),
          category: base.category || FALLBACK_CATEGORY.organizer,
          audience: "organizer" as const,
          sort: index,
          comingSoon,
          includedByPlanKey,
          levelByPlanKey,
          freeKey: dm.freeKey,
          fullKey: dm.fullKey,
          fullDescription: full?.description ?? "",
          fullPriceMonthly: comingSoon ? null : (full?.priceMonthly ?? null),
        },
      ];
    });

    const vendorRegistry = registry.filter((mod) => mod.audience === "vendor");
    const vendorRows: ModuleComparisonRow[] = vendorRegistry.map((mod) => {
      const key = String(mod.key);
      const includedByPlanKey: Record<string, boolean> = {};
      const levelByPlanKey: Record<string, string> = {};
      for (const plan of plans) {
        includedByPlanKey[plan.key] = (plan.included_modules ?? []).includes(key);
        levelByPlanKey[plan.key] = includedByPlanKey[plan.key] ? "Included" : "—";
      }
      const audience = mod.audience === "vendor" ? "vendor" : "organizer";
      const comingSoon = Boolean(mod.coming_soon) || isComingSoonModule(key);
      const description = mod.description ?? "";
      return {
        key,
        label: mod.name ?? key,
        description,
        tagline: mod.tagline || description,
        highlights: comingSoon ? [] : (mod.highlights ?? []),
        category: mod.category || FALLBACK_CATEGORY[audience],
        audience,
        sort: mod.sort_order ?? 0,
        comingSoon,
        includedByPlanKey,
        levelByPlanKey: comingSoon
          ? Object.fromEntries(plans.map((p) => [p.key, "Soon"]))
          : levelByPlanKey,
        freeKey: key,
        fullKey: null,
        fullDescription: "",
        fullPriceMonthly: null,
      };
    });
    const modules = [...organizerRows, ...vendorRows];

    const dailyByPlanKey: Record<string, number | null> = {};
    const monthlyByPlanKey: Record<string, number | null> = {};
    let hasCaps = false;
    for (const plan of plans) {
      const daily = plan.email_daily_cap ?? null;
      const monthly = plan.email_monthly_cap ?? null;
      dailyByPlanKey[plan.key] = daily;
      monthlyByPlanKey[plan.key] = monthly;
      if (daily != null || monthly != null) hasCaps = true;
    }

    return {
      plans,
      modules,
      moduleLimits,
      emailCaps: { dailyByPlanKey, monthlyByPlanKey, hasCaps },
    };
  } catch (err) {
    console.error("[getModuleComparison]", err);
    return {
      plans: [],
      modules: [],
      moduleLimits: [],
      emailCaps: { dailyByPlanKey: {}, monthlyByPlanKey: {}, hasCaps: false },
    };
  }
}

export function getModuleComparison(): Promise<ModuleComparison> {
  return unstable_cache(() => fetchModuleComparison(), ["site-module-comparison"], {
    tags: [SITE_PLANS, SITE_ALL],
  })();
}

// ── Marketing events ─────────────────────────────────────────────────────────

export type MarketingEvent = {
  id: string;
  title: string;
  href: string;
  imageUrl: string;
  imageAlt: string;
  meta: string;
  location: string;
  dateLabel: string;
  startDate: string | null;
  websiteFeatured: boolean;
};

async function fetchMarketingEvents(limit: number): Promise<MarketingEvent[]> {
  const today = new Date().toISOString().slice(0, 10);
  const baseSelect =
    "id, title, short_description, banner_image, start_date, start_time, city, venue_name, visibility, status, is_demo";

  try {
    let withFeatured = true;
    let data: Array<Record<string, unknown>> | null = null;

    const primary = await supabaseAdmin
      .from(TABLES.EVENTS)
      .select(`${baseSelect}, website_featured, slug`)
      .in("visibility", ["public", "hybrid"])
      .eq("is_demo", false)
      .is("deleted_at", null)
      .is("archived_at", null)
      .gte("start_date", today)
      .order("website_featured", { ascending: false })
      .order("start_date", { ascending: true })
      .limit(limit);

    if (primary.error && isMissingColumnError(primary.error.message, "website_featured")) {
      withFeatured = false;
      const fallback = await supabaseAdmin
        .from(TABLES.EVENTS)
        .select(baseSelect)
        .in("visibility", ["public", "hybrid"])
        .eq("is_demo", false)
        .is("deleted_at", null)
        .is("archived_at", null)
        .gte("start_date", today)
        .order("start_date", { ascending: true })
        .limit(limit);
      if (fallback.error) {
        console.error("[listMarketingEvents]", fallback.error.message);
        return [];
      }
      data = (fallback.data as Array<Record<string, unknown>> | null) ?? [];
    } else if (primary.error) {
      console.error("[listMarketingEvents]", primary.error.message);
      return [];
    } else {
      data = (primary.data as Array<Record<string, unknown>> | null) ?? [];
    }

    const mapped = (data ?? []).map((row) => {
      const startDate = row.start_date ? String(row.start_date) : null;
      const city = row.city ? String(row.city) : "";
      const venue = row.venue_name ? String(row.venue_name) : "";
      const location = [venue, city].filter(Boolean).join(", ");
      const dateLabel = startDate
        ? // One date style across the site: "7 Jan 2027" (doc 27 §1.3 #11).
          new Date(`${startDate}T00:00:00`).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        : "";
      const metaParts = [dateLabel, location].filter(Boolean);
      return {
        id: String(row.id),
        title: String(row.title ?? ""),
        href: `/events/${row.slug || row.id}`,
        imageUrl: publicStorageUrl(row.banner_image as string | null),
        imageAlt: row.title ? `${String(row.title)} banner` : "Event banner",
        meta: metaParts.join(" · "),
        location,
        dateLabel,
        startDate,
        websiteFeatured: withFeatured ? Boolean(row.website_featured) : false,
      } satisfies MarketingEvent;
    });

    return mapped.sort((a, b) => {
      const feat = Number(b.websiteFeatured) - Number(a.websiteFeatured);
      if (feat !== 0) return feat;
      return String(a.startDate ?? "").localeCompare(String(b.startDate ?? ""));
    });
  } catch (err) {
    console.error("[listMarketingEvents]", err);
    return [];
  }
}

export function listMarketingEvents(limit = 6): Promise<MarketingEvent[]> {
  const capped = Math.min(Math.max(1, limit), 24);
  return unstable_cache(
    () => fetchMarketingEvents(capped),
    ["site-marketing-events", String(capped)],
    {
      tags: [SITE_EVENTS, SITE_ALL],
      revalidate: 600,
    },
  )();
}

// ── Partners ─────────────────────────────────────────────────────────────────

export type MarketingPartner = {
  id: string;
  name: string;
  url: string;
  category: string | null;
  description: string | null;
  featured: boolean;
  logoUrl: string;
  logoAlt: string;
};

async function fetchGrantedPartners(category?: string): Promise<MarketingPartner[]> {
  try {
    let q = supabaseAdmin
      .from(TABLES.SITE_PARTNERS)
      .select(
        "id, name, url, category, description, featured, sort, logo_media_id, consent_status, visible",
      )
      .eq("consent_status", "granted")
      .eq("visible", true)
      .order("featured", { ascending: false })
      .order("sort", { ascending: true });

    if (category) q = q.eq("category", category);

    const { data, error } = await q;
    if (error) {
      console.error("[listGrantedPartners]", error.message);
      return [];
    }

    const rows = (data as PartnerRow[] | null) ?? [];
    const media = await mediaUrlByIds(rows.map((r) => r.logo_media_id).filter(Boolean) as string[]);

    return rows.map((r) => {
      const m = r.logo_media_id ? media.get(r.logo_media_id) : undefined;
      return {
        id: r.id,
        name: r.name,
        url: r.url ?? "",
        category: r.category,
        description: r.description,
        featured: r.featured,
        logoUrl: m?.url ?? "",
        logoAlt: m?.alt || r.name,
      };
    });
  } catch (err) {
    console.error("[listGrantedPartners]", err);
    return [];
  }
}

export function listGrantedPartners(category?: string): Promise<MarketingPartner[]> {
  const key = category ?? "all";
  return unstable_cache(() => fetchGrantedPartners(category), ["site-partners", key], {
    tags: [SITE_ALL],
    revalidate: 60,
  })();
}

// ── Testimonials ─────────────────────────────────────────────────────────────

export type MarketingTestimonial = {
  id: string;
  quote: string;
  name: string;
  role: string;
  organization: string;
  avatarUrl: string;
};

async function fetchVisibleTestimonials(): Promise<MarketingTestimonial[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLES.SITE_TESTIMONIALS)
      .select(
        "id, quote, name, role, organization, avatar_media_id, consent_confirmed, visible, sort",
      )
      .eq("consent_confirmed", true)
      .eq("visible", true)
      .order("sort", { ascending: true });

    if (error) {
      console.error("[listVisibleTestimonials]", error.message);
      return [];
    }

    const rows = (data as TestimonialRow[] | null) ?? [];
    const media = await mediaUrlByIds(
      rows.map((r) => r.avatar_media_id).filter(Boolean) as string[],
    );

    return rows.map((r) => {
      const m = r.avatar_media_id ? media.get(r.avatar_media_id) : undefined;
      return {
        id: r.id,
        quote: r.quote,
        name: r.name,
        role: r.role ?? "",
        organization: r.organization ?? "",
        avatarUrl: m?.url ?? "",
      };
    });
  } catch (err) {
    console.error("[listVisibleTestimonials]", err);
    return [];
  }
}

export function listVisibleTestimonials(): Promise<MarketingTestimonial[]> {
  return unstable_cache(() => fetchVisibleTestimonials(), ["site-testimonials"], {
    tags: [SITE_ALL],
  })();
}

// ── FAQs ─────────────────────────────────────────────────────────────────────

export type MarketingFaq = {
  id: string;
  question: string;
  answer: string;
  scope: string;
};

async function fetchVisibleFaqs(scope?: string): Promise<MarketingFaq[]> {
  try {
    let q = supabaseAdmin
      .from(TABLES.SITE_FAQS)
      .select("id, question, answer_md, scope, sort, visible")
      .eq("visible", true)
      .order("sort", { ascending: true });
    if (scope) q = q.eq("scope", scope);

    const { data, error } = await q;
    if (error) {
      console.error("[listVisibleFaqs]", error.message);
      return [];
    }
    return ((data as FaqRow[] | null) ?? []).map((r) => ({
      id: r.id,
      question: r.question,
      answer: r.answer_md,
      scope: r.scope,
    }));
  } catch (err) {
    console.error("[listVisibleFaqs]", err);
    return [];
  }
}

export function listVisibleFaqs(scope?: string): Promise<MarketingFaq[]> {
  const key = scope ?? "all";
  return unstable_cache(() => fetchVisibleFaqs(scope), ["site-faqs", key], {
    tags: [SITE_ALL],
  })();
}

// ── Legal ────────────────────────────────────────────────────────────────────

export type LegalDocumentView = {
  slug: string;
  title: string;
  version: number;
  bodyMd: string;
  publishedAt: string;
  effectiveDate: string | null;
  changeSummary: string | null;
};

async function fetchLegalDocument(slug: string): Promise<LegalDocumentView | null> {
  try {
    const { data: doc, error } = await supabaseAdmin
      .from(TABLES.LEGAL_DOCUMENTS)
      .select("id, slug, title, current_version_id")
      .eq("slug", slug)
      .maybeSingle();

    if (error) {
      console.error("[getLegalDocument]", error.message);
      return null;
    }
    if (!doc?.current_version_id) return null;

    const { data: ver, error: verErr } = await supabaseAdmin
      .from(TABLES.LEGAL_DOCUMENT_VERSIONS)
      .select("version, body_md, published_at, effective_date, change_summary")
      .eq("id", doc.current_version_id)
      .maybeSingle();

    if (verErr || !ver) {
      if (verErr) console.error("[getLegalDocument] version", verErr.message);
      return null;
    }

    return {
      slug: doc.slug,
      title: doc.title,
      version: ver.version,
      bodyMd: ver.body_md ?? "",
      publishedAt: ver.published_at,
      effectiveDate: ver.effective_date,
      changeSummary: ver.change_summary,
    };
  } catch (err) {
    console.error("[getLegalDocument]", err);
    return null;
  }
}

export function getLegalDocument(slug: string): Promise<LegalDocumentView | null> {
  return unstable_cache(() => fetchLegalDocument(slug), ["site-legal", slug], {
    tags: [SITE_ALL],
  })();
}

async function fetchLegalSuiteDocuments(slugs: string[]): Promise<LegalDocumentView[]> {
  const wanted = slugs.length ? slugs : [];
  if (!wanted.length) return [];
  try {
    const { data: docs, error } = await supabaseAdmin
      .from(TABLES.LEGAL_DOCUMENTS)
      .select("id, slug, title, current_version_id")
      .in("slug", wanted);

    if (error) {
      console.error("[getLegalSuiteDocuments]", error.message);
      return [];
    }

    const versionIds = (docs ?? [])
      .map((d) => d.current_version_id)
      .filter((id): id is string => !!id);
    if (!versionIds.length) return [];

    const { data: versions, error: verErr } = await supabaseAdmin
      .from(TABLES.LEGAL_DOCUMENT_VERSIONS)
      .select("id, version, body_md, published_at, effective_date, change_summary")
      .in("id", versionIds);

    if (verErr) {
      console.error("[getLegalSuiteDocuments] versions", verErr.message);
      return [];
    }

    const byId = new Map((versions ?? []).map((v) => [v.id, v]));
    const bySlug = new Map<string, LegalDocumentView>();
    for (const doc of docs ?? []) {
      if (!doc.current_version_id) continue;
      const ver = byId.get(doc.current_version_id);
      if (!ver) continue;
      bySlug.set(doc.slug, {
        slug: doc.slug,
        title: doc.title,
        version: ver.version,
        bodyMd: ver.body_md ?? "",
        publishedAt: ver.published_at,
        effectiveDate: ver.effective_date,
        changeSummary: ver.change_summary,
      });
    }
    return wanted.map((slug) => bySlug.get(slug)).filter((d): d is LegalDocumentView => !!d);
  } catch (err) {
    console.error("[getLegalSuiteDocuments]", err);
    return [];
  }
}

export function getLegalSuiteDocuments(slugs: string[]): Promise<LegalDocumentView[]> {
  const key = [...slugs].sort().join(",");
  return unstable_cache(() => fetchLegalSuiteDocuments(slugs), ["site-legal-suite", key], {
    tags: [SITE_ALL],
    revalidate: 60,
  })();
}

export { formatAnnualEffectiveMonthly, formatPlanPrice, planHasAnnualSavings, withBillingPeriod };
export type { PlanBillingPeriod } from "./marketingData.logic";
