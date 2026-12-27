/**
 * The 11 public organizer modules (doc 30 §2), client-safe. One ordered list that the
 * Modules page, sign-up module picker, plan editor, pricing table, features page and
 * sidebar read names and grouping from. Access is still decided per key by
 * hasModuleAccess(); this file only groups keys into what people see.
 *
 * Each module has a free level (freeKey) and/or a full level (fullKey). Keys marked
 * "phase 2" in doc 30 (sponsors_full, expenses_full, certificates_full, vendor_store_full,
 * ai_planner_full) do not exist yet; until they do, the paid key that exists today is the
 * full level (certificates, vendor_store) and the free level stays unchanged.
 *
 * Display names here are defaults: Admin → Modules can rename a module (modules.name of
 * its free-level key, or its only key), and that name wins on public pages.
 */
import { MODULE_LABELS, ORGANIZER_MODULE_KEYS, type ModuleKey } from "@/src/features/permissions";

export type DisplayModule = {
  slug: string;
  /** Default public name (owner can override in Admin → Modules). */
  name: string;
  freeKey: ModuleKey | null;
  fullKey: ModuleKey | null;
  /** What else lives inside this module (shown on features/pricing pages). */
  includes: string[];
  comingSoon: boolean;
};

export const DISPLAY_MODULES: readonly DisplayModule[] = [
  {
    slug: "registration",
    name: "Registration & Ticketing",
    freeKey: "registrations",
    fullKey: null,
    includes: [
      "Ticket tiers",
      "Promo codes",
      "Payment proof review",
      "QR tickets",
      "Check-in desk",
    ],
    comingSoon: false,
  },
  {
    slug: "access",
    name: "Invites & Access",
    freeKey: "access_control",
    fullKey: null,
    includes: ["Guest lists", "Invite links", "Access codes"],
    comingSoon: false,
  },
  {
    slug: "teams",
    name: "Teams",
    freeKey: "teams_basic",
    fullKey: "teams_advanced_roles",
    includes: ["Teams, leads and join codes", "Custom roles and recruitment forms (full)"],
    comingSoon: false,
  },
  {
    slug: "sponsors",
    name: "Sponsors",
    freeKey: "sponsors_basic",
    fullKey: null,
    includes: ["Sponsor tiers and logos", "Benefits checklist"],
    comingSoon: false,
  },
  {
    slug: "expenses",
    name: "Expenses",
    freeKey: "expenses_basic",
    fullKey: null,
    includes: ["Income and costs", "Totals and export"],
    comingSoon: false,
  },
  {
    slug: "certificates",
    name: "Certificates",
    freeKey: null,
    fullKey: "certificates",
    includes: ["Certificate designer", "Bulk issue", "Public verification"],
    comingSoon: false,
  },
  {
    slug: "hackathon",
    name: "Hackathon & CTF",
    freeKey: null,
    fullKey: "hackathon_ops",
    includes: ["Competitions and teams", "Phases and tasks", "CTF flags", "Judges", "Scoreboards"],
    comingSoon: false,
  },
  {
    slug: "vendors",
    name: "Vendor Marketplace",
    freeKey: null,
    fullKey: "vendor_store",
    includes: ["Browse vendors", "Quote requests", "Bookings"],
    comingSoon: false,
  },
  {
    slug: "ai-planner",
    name: "AI Planner",
    freeKey: "ai_planner",
    fullKey: null,
    includes: ["Planning assistant"],
    comingSoon: false,
  },
  {
    slug: "ushers",
    name: "Ushers",
    freeKey: null,
    fullKey: "ushers_ops",
    includes: ["Many gates", "Scan-only helpers"],
    comingSoon: true,
  },
  {
    slug: "ai-designer",
    name: "AI Designer",
    freeKey: null,
    fullKey: "ai_designer",
    includes: ["AI-generated event designs"],
    comingSoon: true,
  },
];

/**
 * Organizer keys that are not a public module. events_dashboard and analytics_basic are
 * the always-on Event Workspace; the others are kept for existing data but not sold.
 */
export const HIDDEN_KEYS: readonly ModuleKey[] = [
  "events_dashboard",
  "analytics_basic",
  "sponsors_invoicing_templates",
  "website_builder",
  "api_access",
];

/** Key whose row gives the module its name and description: the free level if any. */
export function nameKey(m: DisplayModule): ModuleKey {
  return (m.freeKey ?? m.fullKey)!;
}

/** Key that is bought (price, install): the full level if any. */
export function purchaseKey(m: DisplayModule): ModuleKey {
  return (m.fullKey ?? m.freeKey)!;
}

export function moduleKeysOf(m: DisplayModule): ModuleKey[] {
  return [m.freeKey, m.fullKey].filter((k): k is ModuleKey => Boolean(k));
}

const BY_KEY = new Map<string, DisplayModule>(
  DISPLAY_MODULES.flatMap((m) => moduleKeysOf(m).map((k) => [k, m] as const)),
);

/** The public module a key belongs to (null for hidden and vendor keys). */
export function displayModuleFor(key: string): DisplayModule | null {
  return BY_KEY.get(key) ?? null;
}

export function isHiddenKey(key: string): boolean {
  return (HIDDEN_KEYS as readonly string[]).includes(key);
}

/** Level a key represents inside its module. */
export function levelOf(key: string): "free" | "full" | null {
  const m = BY_KEY.get(key);
  if (!m) return null;
  return m.freeKey === key ? "free" : "full";
}

/** Organizer keys missing from both lists (must stay empty; a unit test checks it). */
export function unclassifiedOrganizerKeys(): string[] {
  return ORGANIZER_MODULE_KEYS.filter((k) => !BY_KEY.has(k) && !isHiddenKey(k));
}

/** Public name: owner's name from Admin → Modules when set, else the default. */
export function displayName(m: DisplayModule, dbNames?: ReadonlyMap<string, string>): string {
  const owner = dbNames?.get(nameKey(m))?.trim();
  return owner || m.name;
}

/** Label for a single key in lists: "Teams (full)", or the plain module name. */
export function keyDisplayLabel(key: string): string {
  const m = BY_KEY.get(key);
  if (!m) return MODULE_LABELS[key as ModuleKey] ?? key;
  const both = Boolean(m.freeKey && m.fullKey);
  return both ? `${m.name} (${m.freeKey === key ? "free level" : "full level"})` : m.name;
}

export type KeyGroup = {
  title: string;
  keys: { key: ModuleKey; label: string }[];
};

/**
 * Organizer keys grouped by public module for admin screens (plan editor, module matrix):
 * one group per module with its levels, then the Event Workspace and other hidden keys.
 */
export function organizerKeyGroups(): KeyGroup[] {
  const groups: KeyGroup[] = DISPLAY_MODULES.map((m) => ({
    title: m.comingSoon ? `${m.name} (coming soon)` : m.name,
    keys: moduleKeysOf(m).map((key) => ({
      key,
      label: m.freeKey && m.fullKey ? (key === m.freeKey ? "Free level" : "Full level") : m.name,
    })),
  }));
  groups.push({
    title: "Event Workspace and other keys (not public modules)",
    keys: HIDDEN_KEYS.map((key) => ({ key, label: MODULE_LABELS[key] ?? key })),
  });
  return groups;
}
