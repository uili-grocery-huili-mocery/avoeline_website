import "server-only";

import { getPublishedBlocks, getPublishedPage } from "./siteContent.service";
import { parseBlockDraft } from "./blocks/schemas";
import type { PlansPageCopy } from "./components/PlansComparison";

/**
 * Block types the /plans layout renders itself: hero, text blocks (1st summary,
 * 2nd module-price intro, 3rd email note), FAQ title and closing banner.
 */
export const PLANS_PAGE_LAYOUT_BLOCKS = ["hero", "rich_text", "faq", "cta"] as const;

/**
 * Owner-editable copy for /plans from the "plans" CMS page (Admin → Website → Pages):
 * the first hero, FAQ and CTA blocks. Empty when the page is not published.
 */
export async function getPlansPageCopy(): Promise<PlansPageCopy> {
  const page = await getPublishedPage("plans");
  if (!page) return {};
  const blocks = await getPublishedBlocks(page.id);
  const copy: PlansPageCopy = {};
  let textBlocks = 0;
  for (const block of blocks) {
    if (block.visible === false) continue;
    const parsed = parseBlockDraft(block.type, block.published);
    if (!parsed.ok) continue;
    if (parsed.type === "hero" && copy.headline === undefined) {
      copy.eyebrow = parsed.data.eyebrow ?? "";
      copy.headline = parsed.data.headline ?? "";
      copy.subheadline = parsed.data.subheadline ?? "";
    } else if (parsed.type === "rich_text") {
      textBlocks += 1;
      const text = parsed.data.markdown ?? "";
      if (textBlocks === 1) copy.summary = text;
      else if (textBlocks === 2) {
        copy.modulesTitle = parsed.data.title ?? "";
        copy.modulesBody = text;
      } else if (textBlocks === 3) copy.emailNote = text;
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
