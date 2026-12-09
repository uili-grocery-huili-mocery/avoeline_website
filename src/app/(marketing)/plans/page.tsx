import type { Metadata } from "next";
import { getPublishedPage } from "@/src/features/website/server";
import { buildPageMetadata, getSiteOrigin } from "@/src/features/website";
import {
  getModuleComparison,
  listPublicPlans,
  listVisibleFaqs,
} from "@/src/features/website/server";
import { PlansPageContent } from "@/src/features/website/ui";
import { MarketingPageBlocks } from "@/src/features/website/server";
import { buildFaqPageJsonLd } from "@/src/features/website";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedPage("plans");
  return buildPageMetadata(page?.seo, {
    title: "Plans — Avoeline",
    description:
      "Simple plans for every event size — Free, Pro, and Enterprise from the live catalog, with module comparison and FAQs.",
    path: "/plans",
  });
}

export default async function PlansPage() {
  const [plans, comparison, faqs] = await Promise.all([
    listPublicPlans(),
    getModuleComparison(),
    listVisibleFaqs("plans"),
  ]);
  const faqLd = buildFaqPageJsonLd(
    `${getSiteOrigin()}/plans`,
    faqs.map((f) => ({ question: f.question, answer: f.answer })),
  );

  return (
    <>
      {faqLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({ "@context": "https://schema.org", ...faqLd }),
          }}
        />
      ) : null}
      <PlansPageContent plans={plans} comparison={comparison} faqs={faqs} />
      <MarketingPageBlocks slug="plans" />
    </>
  );
}
