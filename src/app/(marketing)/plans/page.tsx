import type { Metadata } from "next";
import {
  getModuleComparison,
  getPlansPageCopy,
  getPublishedPage,
  listPublicPlans,
  listVisibleFaqs,
  MarketingPageBlocks,
  PLANS_PAGE_LAYOUT_BLOCKS,
} from "@/src/features/website/server";
import {
  buildFaqPageJsonLd,
  buildPageMetadata,
  buildPlanOffers,
  fillPlanTokens,
  fillPlanTokensDeep,
  getSiteOrigin,
} from "@/src/features/website";
import { PlansPageContent } from "@/src/features/website/ui";

export async function generateMetadata(): Promise<Metadata> {
  // Title and description are edited in Admin → Website → Pages → plans (SEO).
  const [page, plans] = await Promise.all([getPublishedPage("plans"), listPublicPlans()]);
  return buildPageMetadata(fillPlanTokensDeep(page?.seo, plans), {
    title: "Plans — Avoeline",
    description: "Avoeline plans and prices in PKR, with the modules and limits of each plan.",
    path: "/plans",
  });
}

export default async function PlansPage() {
  const [plans, comparison, rawFaqs, rawCopy] = await Promise.all([
    listPublicPlans(),
    getModuleComparison(),
    listVisibleFaqs("plans"),
    getPlansPageCopy(),
  ]);
  // {{price:…}} / {{limit:…}} tokens in owner text are filled from the plan rows.
  const faqs = rawFaqs.map((f) => ({
    ...f,
    question: fillPlanTokens(f.question, plans),
    answer: fillPlanTokens(f.answer, plans),
  }));
  const copy = fillPlanTokensDeep(rawCopy, plans);
  const origin = getSiteOrigin();
  const faqLd = buildFaqPageJsonLd(
    `${origin}/plans`,
    faqs.map((f) => ({ question: f.question, answer: f.answer })),
  );
  const offers = buildPlanOffers(plans.filter((p) => p.audience !== "vendor"));
  const graph = [
    ...(offers.length
      ? [
          {
            "@type": "SoftwareApplication",
            name: "Avoeline",
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web",
            url: `${origin}/plans`,
            offers,
          },
        ]
      : []),
    ...(faqLd ? [faqLd] : []),
  ];

  return (
    <>
      {graph.length ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }),
          }}
        />
      ) : null}
      <PlansPageContent plans={plans} comparison={comparison} faqs={faqs} copy={copy} />
      <MarketingPageBlocks slug="plans" excludeTypes={PLANS_PAGE_LAYOUT_BLOCKS} />
    </>
  );
}
