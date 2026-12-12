import type { Metadata } from "next";
import {
  getModuleComparison,
  getPublishedPage,
  MarketingPageBlocks,
  ModuleCatalogRenderer,
  modulesToBlock,
} from "@/src/features/website/server";
import { buildPageMetadata } from "@/src/features/website";
import { Heading } from "@/src/shared_components/ui/Text";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedPage("features");
  return buildPageMetadata(page?.seo, {
    title: "Features — Avoeline",
    description:
      "Every Avoeline module for organizers and vendors: registration, check-in, competitions, certificates, sponsors and the vendor marketplace.",
    path: "/features",
  });
}

/** Used until the CMS `features` page is published: header plus the live module list. */
async function FeaturesFallback() {
  const comparison = await getModuleComparison();
  const block = modulesToBlock(
    {
      eyebrow: "",
      title: "",
      body: "",
      audience: "all",
      showPlans: true,
      showComingSoon: true,
      ctaLabel: "Compare plans",
      ctaHref: "/plans",
      items: [],
    },
    comparison,
  );
  return (
    <main className="flex-1">
      <section className="px-6 pb-4 pt-16 lg:px-10 lg:pt-20">
        <div className="mx-auto max-w-[var(--mkt-max,80rem)]">
          <p className="text-xs font-medium text-[var(--mkt-accent)]">Features</p>
          <Heading level={1} size="4xl" tone="marketing" className="mt-2 max-w-3xl sm:text-5xl">
            Everything an event needs, in one workspace.
          </Heading>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--mkt-muted)]">
            From the first form to the last certificate. Each plan includes a set of modules;
            anything marked coming soon is not available yet.
          </p>
        </div>
      </section>
      {block ? <ModuleCatalogRenderer data={block} /> : null}
    </main>
  );
}

export default async function FeaturesPage() {
  const page = await getPublishedPage("features");
  if (!page) return <FeaturesFallback />;
  return (
    <main className="flex-1">
      <MarketingPageBlocks slug="features" />
    </main>
  );
}
