/** Website events directory → paged app list. Pure (unit-tested). */

export type DirectoryCard = {
  id: string;
  title: string;
  shortDescription: string;
  category: string;
  eventType: string;
  format: string;
  startDate: string | null;
  startTime: string | null;
  city: string;
  venueName: string;
  imageUrl: string;
  priceLabel: string;
  isPaid: boolean;
  href: string;
  websiteFeatured: boolean;
  availableSeats: number | null;
  capacityTotal: number | null;
};

export type DirectoryLike = {
  events: DirectoryCard[];
  spotlight: DirectoryCard | null;
  facets: { cities: string[]; categories: string[] };
  total: number;
};

export type AppEventCard = Omit<DirectoryCard, "href" | "websiteFeatured"> & {
  featured: boolean;
  webUrl: string;
};

export type AppEventList = {
  events: AppEventCard[];
  facets: { cities: string[]; categories: string[] };
  total: number;
  nextOffset: number | null;
};

export const MAX_PAGE = 50;

export function toAppEventList(
  dir: DirectoryLike,
  opts: { offset: number; limit: number; origin: string },
): AppEventList {
  // The website shows one spotlight card above the grid; the app gets one ordered list.
  const all = dir.spotlight ? [dir.spotlight, ...dir.events] : dir.events;
  const limit = Math.min(MAX_PAGE, Math.max(1, Math.floor(opts.limit) || 20));
  const offset = Math.max(0, Math.floor(opts.offset) || 0);
  const base = opts.origin.replace(/\/$/, "");
  const page = all.slice(offset, offset + limit).map(({ href, websiteFeatured, ...card }) => ({
    ...card,
    featured: websiteFeatured,
    webUrl: /^https?:\/\//.test(href) ? href : `${base}${href.startsWith("/") ? "" : "/"}${href}`,
  }));
  return {
    events: page,
    facets: dir.facets,
    total: all.length,
    nextOffset: offset + limit < all.length ? offset + limit : null,
  };
}
