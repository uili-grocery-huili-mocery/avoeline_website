import "server-only";

import { getPublishedBlocks, getPublishedPage } from "./siteContent.service";
import { parseBlockDraft } from "./blocks/schemas";
import type { PlansPageCopy } from "./components/PlansComparison";

/** Block types the /plans layout renders itself (hero, FAQ title, closing banner). */
export const PLANS_PAGE_LAYOUT_BLOCKS = ["hero", "faq", "cta"] as const;

/**
 * Owner-editable copy for /plans from the "plans" CMS page (Admin → Website → Pages):
 * the first hero, FAQ and CTA blocks. Empty when the page is not published.
 */
export async function getPlansPageCopy(): Promise<PlansPageCopy> {
  const page = await getPublishedPage("plans");
  if (!page) return {};
  const blocks = await getPublishedBlocks(page.id);
  const copy: PlansPageCopy = {};
  for (const block of blocks) {
    if (block.visible === false) continue;
    const parsed = parseBlockDraft(block.type, block.published);
    if (!parsed.ok) continue;
    if (parsed.type === "hero" && copy.headline === undefined) {
      copy.eyebrow = parsed.data.eyebrow ?? "";
      copy.headline = parsed.data.headline ?? "";
      copy.subheadline = parsed.data.subheadline ?? "";
    } else if (parsed.type === "faq" && copy.faqTitle === undefined) {
      copy.faqTitle = parsed.data.title ?? "";
    } else if (parsed.type === "cta" && copy.cta === undefined) {
      copy.cta = {
        headline: parsed.data.headline ?? "",
        body: parsed.data.body ?? "",
        primary: parsed.data.primaryCta,
        secondary: parsed.data.secondaryCta,
      };
    }
  }
  return copy;
}
