/**
 * Fold per-key Modules-page cards into one card per public module (doc 30 §2.1):
 * "You have: free level" + "Upgrade to full". Client-safe, no DB.
 */
import { DISPLAY_MODULES, displayModuleFor, isHiddenKey, moduleKeysOf } from "./displayCatalog";
import type { ModuleCard } from "./modulesCatalog.logic";

export type ModuleCardGroup = {
  slug: string;
  name: string;
  includes: string[];
  comingSoon: boolean;
  /** Card for the free level (absent when the module has none). */
  free?: ModuleCard;
  /** Card for the full level — the one that is bought. */
  full?: ModuleCard;
};

/** Cards that are owned (plan, purchase or grace) count as "you have it". */
export function cardOwned(card: ModuleCard | undefined): boolean {
  return Boolean(
    card && (card.status === "included" || card.status === "active" || card.status === "grace"),
  );
}

/**
 * Organizer cards → the 11 modules in catalog order (hidden keys dropped). Vendor cards
 * have no levels: each stays its own group, after the organizer modules.
 */
export function groupModuleCards(cards: readonly ModuleCard[]): ModuleCardGroup[] {
  const byKey = new Map(cards.map((c) => [c.module.key, c]));
  const groups: ModuleCardGroup[] = [];

  for (const dm of DISPLAY_MODULES) {
    const free = dm.freeKey ? byKey.get(dm.freeKey) : undefined;
    const full = dm.fullKey ? byKey.get(dm.fullKey) : undefined;
    if (!free && !full) continue;
    // Owner renamed the module in Admin → Modules: that name wins.
    const ownerName = (free ?? full)!.module.name?.trim();
    groups.push({
      slug: dm.slug,
      name: ownerName || dm.name,
      includes: dm.includes,
      comingSoon: dm.comingSoon || [free, full].some((c) => c?.status === "coming_soon"),
      ...(free ? { free } : {}),
      ...(full ? { full } : {}),
    });
  }

  const grouped = new Set<string>(DISPLAY_MODULES.flatMap((dm) => moduleKeysOf(dm)));
  for (const card of cards) {
    const key = card.module.key;
    if (grouped.has(key) || isHiddenKey(key) || displayModuleFor(key)) continue;
    if (card.module.audience === "organizer") continue; // unclassified organizer key: never shown
    groups.push({
      slug: key,
      name: card.module.name,
      includes: [],
      comingSoon: card.status === "coming_soon",
      full: card,
    });
  }
  return groups;
}
