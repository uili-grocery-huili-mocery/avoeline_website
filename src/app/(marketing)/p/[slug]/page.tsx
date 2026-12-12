import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buildPageMetadata, newPageSlugError } from "@/src/features/website";
import { getPublishedPage, MarketingPageBlocks } from "@/src/features/website/server";

export const revalidate = 60;

/** Built-in pages keep their own routes; /p/ only serves custom CMS pages. */
function isCustomSlug(slug: string): boolean {
  return newPageSlugError(slug) === null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!isCustomSlug(slug)) return {};
  const page = await getPublishedPage(slug);
  if (!page) return {};
  return buildPageMetadata(page.seo, {
    title: `${page.title} — Avoeline`,
    description: "",
    path: `/p/${slug}`,
  });
}

/** Cobalt V5 · custom pages created in Admin › Website › Pages. */
export default async function CustomCmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isCustomSlug(slug)) notFound();
  const page = await getPublishedPage(slug);
  if (!page) notFound();
  return (
    <main className="flex-1">
      <MarketingPageBlocks slug={slug} />
    </main>
  );
}
