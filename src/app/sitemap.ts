import type { MetadataRoute } from "next";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { getSiteOrigin, staticSitemapEntries } from "@/src/features/website";

/** Rebuilt at most hourly; new events appear without a deploy. */
export const revalidate = 3600;

type EventRow = { id: string; slug: string | null; updated_at: string | null };

/**
 * Every published public event with its readable URL and real last-modified date
 * (doc 27 §1.1 #10). Google ignores changefreq/priority, so they are not sent.
 */
async function publicEventEntries(origin: string): Promise<MetadataRoute.Sitemap> {
  const { data, error } = await supabaseAdmin
    .from(TABLES.EVENTS)
    .select("id, slug, updated_at")
    .in("visibility", ["public", "hybrid", "tiered"])
    .in("status", ["published", "ongoing", "completed"])
    .eq("is_demo", false)
    .is("deleted_at", null)
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .limit(5000);
  if (error) {
    console.error("[sitemap] events", error.message);
    return [];
  }
  return ((data as EventRow[] | null) ?? []).map((row) => ({
    url: `${origin}/events/${row.slug || row.id}`,
    ...(row.updated_at ? { lastModified: new Date(row.updated_at) } : {}),
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getSiteOrigin();
  return [...staticSitemapEntries(origin), ...(await publicEventEntries(origin))];
}
