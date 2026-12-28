import "server-only";

import { getPublishedBlocks, getPublishedPage } from "../siteContent.service";
import { BlockRenderer } from "./BlockRenderer";
import {
  getModuleComparison,
  getStatsStrip,
  listGrantedPartners,
  listMarketingEvents,
  listModuleLimits,
  listPublicPlans,
  listVisibleTestimonials,
  type MarketingEvent,
  type ModuleComparison,
  type MarketingPartner,
  type MarketingTestimonial,
  type PublicPlan,
} from "../marketingData.service";
import type { FilteredStatItem, PublicModuleLimit } from "../marketingData.logic";
import { fillPlanTokensDeep, shouldHideEmptySection } from "../marketingData.logic";
import { toCardPlans } from "./plansCards";
import { PricingTeaserCards } from "./PricingTeaserCards";
import type { BlockDataMap } from "../blocks/schemas";
import { parseBlockDraft } from "../blocks/schemas";

export type LiveMarketingData = {
  stats: FilteredStatItem[];
  partners: MarketingPartner[];
  events: MarketingEvent[];
  plans: PublicPlan[];
  testimonials: MarketingTestimonial[];
  moduleLimits: PublicModuleLimit[];
};

export async function loadLiveMarketingData(): Promise<LiveMarketingData> {
  const [stats, partners, events, plans, testimonials, moduleLimits] = await Promise.all([
    getStatsStrip(),
    listGrantedPartners(),
    listMarketingEvents(3),
    listPublicPlans(),
    listVisibleTestimonials(),
    listModuleLimits(),
  ]);
  return { stats, partners, events, plans, testimonials, moduleLimits };
}

function statsToBlock(
  cms: BlockDataMap["stats_strip"],
  live: FilteredStatItem[],
): BlockDataMap["stats_strip"] | null {
  const liveByKey = new Map(live.map((s) => [s.key, s]));
  const cmsItems = cms.items ?? [];

  // Prefer CMS order: filled values stay (owner-editable); empty values fill from live keys.
  const merged = cmsItems
    .map((item) => {
      const key = (item.key ?? "").trim();
      const cmsValue = (item.value ?? "").trim();
      if (cmsValue) {
        return {
          key,
          label: (item.label ?? "").trim() || liveByKey.get(key)?.label || key,
          value: cmsValue,
        };
      }
      const liveItem = key ? liveByKey.get(key) : undefined;
      if (!liveItem) return null;
      return {
        key,
        label: (item.label ?? "").trim() || liveItem.label,
        value: liveItem.value,
      };
    })
    .filter((row): row is { key: string; label: string; value: string } => Boolean(row));

  // Append live stats not listed in CMS — skip when CMS only has owner-filled demo values
  // (e.g. About mock) so we do not tack on every public_stats key.
  const cmsAllFilled =
    cmsItems.length > 0 && cmsItems.every((item) => Boolean((item.value ?? "").trim()));
  if (!cmsAllFilled) {
    for (const s of live) {
      if (!merged.some((m) => m.key === s.key)) {
        merged.push({ key: s.key, label: s.label, value: s.value });
      }
    }
  }

  if (shouldHideEmptySection(merged)) return null;
  return { title: cms.title, items: merged };
}

function partnersToBlock(
  cms: BlockDataMap["logo_wall"],
  live: MarketingPartner[],
): BlockDataMap["logo_wall"] | null {
  const cat = String(cms.category || "")
    .trim()
    .toLowerCase();
  const filtered = cat
    ? live.filter(
        (p) =>
          String(p.category || "")
            .trim()
            .toLowerCase() === cat,
      )
    : live;
  if (shouldHideEmptySection(filtered)) return null;
  return {
    title: cms.title,
    body: cms.body,
    category: cms.category,
    items: filtered.map((p) => ({
      name: p.name,
      logoUrl: p.logoUrl,
      href: p.url,
      alt: p.logoAlt || p.name,
      description: p.description || "",
    })),
  };
}

function eventsToBlock(
  cms: BlockDataMap["event_showcase"],
  live: MarketingEvent[],
): BlockDataMap["event_showcase"] | null {
  if (shouldHideEmptySection(live)) return null;
  return {
    title: cms.title,
    body: cms.body,
    viewAllLabel: cms.viewAllLabel || "View all upcoming events",
    viewAllHref: cms.viewAllHref || "/events",
    items: live.map((e) => ({
      eventId: e.id,
      title: e.title,
      href: e.href,
      imageUrl: e.imageUrl,
      imageAlt: e.imageAlt,
      meta: e.meta,
      location: e.location,
      dateLabel: e.dateLabel,
      priceLabel: "",
      ctaLabel: "Register",
    })),
  };
}

export function modulesToBlock(
  cms: BlockDataMap["module_catalog"],
  comparison: ModuleComparison,
): BlockDataMap["module_catalog"] | null {
  const planNames = new Map(comparison.plans.map((p) => [p.key, p.name]));
  const items = comparison.modules
    .filter((m) => cms.audience === "all" || m.audience === cms.audience)
    .filter((m) => cms.showComingSoon !== false || !m.comingSoon)
    .map((m) => ({
      key: m.key,
      label: m.label,
      tagline: m.tagline,
      category: m.category,
      audience: m.audience,
      comingSoon: m.comingSoon,
      highlights: m.highlights,
      plans: Object.entries(m.includedByPlanKey)
        .filter(([, included]) => included)
        .map(([key]) => planNames.get(key) ?? key),
    }));
  if (shouldHideEmptySection(items)) return null;
  return { ...cms, items };
}

function testimonialsToBlock(
  cms: BlockDataMap["testimonials"],
  live: MarketingTestimonial[],
): BlockDataMap["testimonials"] | null {
  if (shouldHideEmptySection(live)) return null;
  return {
    title: cms.title,
    items: live.map((t) => ({
      quote: t.quote,
      name: t.name,
      role: t.role,
      organization: t.organization,
      avatarUrl: t.avatarUrl,
    })),
  };
}

/** Visible FAQ items of a CMS page's first FAQ block, tokens filled (for FAQ JSON-LD). */
export async function getPageFaqItems(
  slug: string,
  plans: PublicPlan[],
  moduleLimits: readonly PublicModuleLimit[] = [],
): Promise<{ question: string; answer: string }[]> {
  const page = await getPublishedPage(slug);
  if (!page) return [];
  const blocks = await getPublishedBlocks(page.id);
  for (const block of blocks) {
    if (block.type !== "faq" || block.visible === false) continue;
    const parsed = parseBlockDraft(block.type, block.published);
    if (!parsed.ok || parsed.type !== "faq") continue;
    return fillPlanTokensDeep(parsed.data.items ?? [], plans, moduleLimits)
      .map((i) => ({ question: (i.question ?? "").trim(), answer: (i.answer ?? "").trim() }))
      .filter((i) => i.question && i.answer);
  }
  return [];
}

/**
 * Renders published CMS blocks for a page slug, wiring live DB sections:
 * stats / partners / events / plans / testimonials. Empty live sections hide.
 */
export async function MarketingPageBlocks({
  slug,
  live: liveProp,
  excludeTypes,
}: {
  slug: string;
  live?: LiveMarketingData;
  /** Skip block types handled by the page layout (e.g. contact_hub sidebar). */
  excludeTypes?: readonly string[];
}) {
  const page = await getPublishedPage(slug);
  if (!page) return null;

  const [blocks, live] = await Promise.all([
    getPublishedBlocks(page.id),
    liveProp ? Promise.resolve(liveProp) : loadLiveMarketingData(),
  ]);

  const skip = new Set(excludeTypes ?? []);
  const visibleBlocks = blocks.filter((b) => !skip.has(b.type));
  if (!visibleBlocks.length) return null;
  const comparison = visibleBlocks.some((b) => b.type === "module_catalog")
    ? await getModuleComparison()
    : null;

  return (
    <>
      {visibleBlocks.map((block) => {
        const parsed = parseBlockDraft(block.type, block.published);
        if (!parsed.ok) return null;

        let data: unknown = parsed.data;

        switch (parsed.type) {
          case "stats_strip": {
            const next = statsToBlock(parsed.data, live.stats);
            if (!next) return null;
            data = next;
            break;
          }
          case "logo_wall": {
            const next = partnersToBlock(parsed.data, live.partners);
            if (!next) return null;
            data = next;
            break;
          }
          case "event_showcase": {
            const next = eventsToBlock(parsed.data, live.events);
            if (!next) return null;
            data = next;
            break;
          }
          case "pricing_teaser": {
            // Same cards and data as /plans (doc 30 §9.3); owner text keeps its tokens filled.
            const cards = toCardPlans(live.plans, null, live.moduleLimits);
            if (shouldHideEmptySection(cards)) return null;
            if (!block.visible) return null;
            return (
              <PricingTeaserCards
                key={block.id}
                data={fillPlanTokensDeep(parsed.data, live.plans, live.moduleLimits)}
                plans={cards}
              />
            );
          }
          case "module_catalog": {
            const next = comparison ? modulesToBlock(parsed.data, comparison) : null;
            if (!next) return null;
            data = next;
            break;
          }
          case "testimonials": {
            const next = testimonialsToBlock(parsed.data, live.testimonials);
            if (!next) return null;
            data = next;
            break;
          }
          default:
            break;
        }

        // Owner text may carry {{price:…}} / {{limit:…}} tokens; fill them from the plan rows.
        data = fillPlanTokensDeep(data, live.plans, live.moduleLimits);

        return (
          <BlockRenderer key={block.id} type={block.type} data={data} visible={block.visible} />
        );
      })}
    </>
  );
}
