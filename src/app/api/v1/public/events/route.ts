import { v1Public } from "@/src/features/mobileApi/server";
import { getEventsDirectory } from "@/src/features/events/server";
import { parseBrowseFilters } from "@/src/features/events";
import { toAppEventList } from "@/src/features/mobileApi";
import { requestOrigin } from "@/src/lib/appUrl";

export const runtime = "nodejs";

/**
 * Event discovery for the app (works signed out). Same listing as the website's
 * /events page: only published, public, non-test events; featured first, then soonest.
 *
 * Query: q (text), city, category, when=upcoming|weekend|month|all, price=all|free|paid,
 * offset, limit (≤ 50). "Nearby": the app resolves the device location to a city
 * on-device and passes `city` (pick from `facets.cities`).
 */
export const GET = v1Public(
  async ({ req }) => {
    const sp = req.nextUrl.searchParams;
    const filters = parseBrowseFilters({
      q: sp.get("q")?.slice(0, 100) ?? undefined,
      city: sp.get("city")?.slice(0, 80) ?? undefined,
      category: sp.get("category")?.slice(0, 80) ?? undefined,
      when: sp.get("when") ?? undefined,
      price: sp.get("price") ?? undefined,
    });
    const dir = await getEventsDirectory(filters);
    return toAppEventList(dir, {
      offset: Number(sp.get("offset")) || 0,
      limit: Number(sp.get("limit")) || 20,
      origin: requestOrigin(req),
    });
  },
  { name: "public-events", limit: 120 },
);
