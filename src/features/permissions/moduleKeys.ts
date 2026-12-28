/** Single source of truth for plan gating (docs/04-organizer.md). Client-safe. */

export const FREE_MODULE_KEYS = [
  "events_dashboard",
  "ai_planner",
  "analytics_basic",
  "registrations",
  "access_control",
  "sponsors_basic",
  "teams_basic",
  /** Expenses free level (doc 30 §2). Every plan includes it; see FREE_LEVEL_FALLBACK. */
  "expenses_basic",
  /** Free levels since Phase 2 (doc 30 §2.2): limits in module_limits, full level separate. */
  "certificates",
  "vendor_store",
] as const;

export const PAID_MODULE_KEYS = [
  "teams_advanced_roles",
  // Full levels (doc 30 §2): each depends on its free level.
  "sponsors_full",
  "expenses_full",
  "certificates_full",
  "vendor_store_full",
  "ai_planner_full",
  "api_access",
  "website_builder",
  "ai_designer",
  "ushers_ops",
  "hackathon_ops",
  "sponsors_invoicing_templates",
] as const;

/** Vendor free modules (marketplace vendor dashboard). */
export const VENDOR_FREE_MODULE_KEYS = [
  "vendor_dashboard",
  "vendor_quotes",
  "vendor_services",
  "vendor_bookings",
] as const;

/**
 * Paid vendor modules.
 * - `vendor_portfolio`: portfolio images/videos (gated on free).
 * - `vendor_event_marketing`: soft-gate for “market event” UI when added; Plans can toggle it.
 * - `vendor_analytics`: vendor analytics.
 */
export const VENDOR_PAID_MODULE_KEYS = [
  "vendor_portfolio",
  "vendor_event_marketing",
  "vendor_analytics",
] as const;

export type FreeModuleKey = (typeof FREE_MODULE_KEYS)[number];
export type PaidModuleKey = (typeof PAID_MODULE_KEYS)[number];
export type VendorFreeModuleKey = (typeof VENDOR_FREE_MODULE_KEYS)[number];
export type VendorPaidModuleKey = (typeof VENDOR_PAID_MODULE_KEYS)[number];
export type VendorModuleKey = VendorFreeModuleKey | VendorPaidModuleKey;
export type ModuleKey = FreeModuleKey | PaidModuleKey | VendorModuleKey;

export const MODULE_LABELS: Record<ModuleKey, string> = {
  events_dashboard: "Event Dashboard",
  ai_planner: "AI Planner",
  analytics_basic: "Analytics",
  registrations: "Registration & Ticketing",
  access_control: "Invites & Access",
  sponsors_basic: "Sponsors",
  teams_basic: "Teams",
  expenses_basic: "Expenses",
  sponsors_full: "Sponsors (full)",
  expenses_full: "Expenses (full)",
  certificates_full: "Certificates (full)",
  vendor_store_full: "Vendor Marketplace (full)",
  ai_planner_full: "AI Planner (full)",
  teams_advanced_roles: "Advanced team roles",
  vendor_store: "Vendor Marketplace",
  certificates: "Certificates",
  api_access: "API access",
  website_builder: "Website Builder",
  ai_designer: "AI Designer",
  ushers_ops: "Ushers",
  hackathon_ops: "Hackathon & CTF",
  sponsors_invoicing_templates: "Sponsor invoicing",
  vendor_dashboard: "Vendor dashboard",
  vendor_quotes: "Quotes",
  vendor_services: "Services",
  vendor_bookings: "Bookings",
  vendor_portfolio: "Portfolio highlights",
  vendor_event_marketing: "Event marketing",
  vendor_analytics: "Vendor analytics",
};

export const ORGANIZER_MODULE_KEYS: ModuleKey[] = [...FREE_MODULE_KEYS, ...PAID_MODULE_KEYS];
export const VENDOR_MODULE_KEYS: ModuleKey[] = [
  ...VENDOR_FREE_MODULE_KEYS,
  ...VENDOR_PAID_MODULE_KEYS,
];
export const ALL_MODULE_KEYS: ModuleKey[] = [...ORGANIZER_MODULE_KEYS, ...VENDOR_MODULE_KEYS];

export function isVendorModule(key: string): key is VendorModuleKey {
  return (VENDOR_MODULE_KEYS as readonly string[]).includes(key);
}

export function isOrganizerModule(key: string): boolean {
  return (ORGANIZER_MODULE_KEYS as readonly string[]).includes(key);
}

export function isFreeModule(key: string): key is FreeModuleKey {
  return (FREE_MODULE_KEYS as readonly string[]).includes(key);
}

export function isModuleKey(key: string): key is ModuleKey {
  return (ALL_MODULE_KEYS as readonly string[]).includes(key);
}

/**
 * Phase E: modules that are sold on paper but not built yet. They show as
 * "Coming soon" everywhere (Modules page, pricing table, plan editor, sidebars,
 * recommendations) and cannot be bought. Remove a key here when it ships —
 * CLAUDE.md rule 11: marketing claims must match what is shipped.
 */
export const COMING_SOON_MODULE_KEYS: readonly ModuleKey[] = [
  "ushers_ops",
  "ai_designer",
  "sponsors_invoicing_templates",
  "website_builder",
  "api_access",
  "vendor_event_marketing",
  "vendor_analytics",
];

/**
 * A free-level key that is new to existing accounts falls back to the key that gated the
 * same screens before, so nobody loses a screen when it moves to its own key (doc 30
 * Phase 1: Expenses was gated by events_dashboard). A personal deny on the new key
 * still wins.
 */
export const FREE_LEVEL_FALLBACK: Readonly<Partial<Record<ModuleKey, ModuleKey>>> = {
  expenses_basic: "events_dashboard",
};

export function isComingSoonModule(key: string): boolean {
  return (COMING_SOON_MODULE_KEYS as readonly string[]).includes(key);
}

/** Label for lists of modules (plans, profile): "Ushers (coming soon)". */
export function moduleDisplayLabel(key: string): string {
  const label = isModuleKey(key) ? MODULE_LABELS[key] : key;
  return isComingSoonModule(key) ? `${label} (coming soon)` : label;
}
