/**
 * Public event page views (no cookie, nothing stored about the visitor). A view counts
 * once per visitor per event in a 30-minute window; bots, link prefetches and the
 * organizer's own previews never count. Pure: the caller hashes and rate-limits.
 */

export const VIEW_WINDOW_SECONDS = 30 * 60;

const BOT_RE =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|quora link|whatsapp|telegram|discord|slack|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python-requests|axios|node-fetch|go-http-client|httpclient|scrapy/i;

export type ViewRequest = {
  userAgent: string | null;
  /** next-router-prefetch / purpose / sec-purpose headers. */
  prefetch: boolean;
  preview: boolean;
};

/** Should this page render count as a view? */
export function isCountableView(req: ViewRequest): boolean {
  if (req.preview || req.prefetch) return false;
  const ua = (req.userAgent ?? "").trim();
  if (ua.length < 10) return false;
  return !BOT_RE.test(ua);
}

/** Prefetch requests made by links and browsers (they are not visits). */
export function isPrefetch(get: (name: string) => string | null): boolean {
  if (get("next-router-prefetch")) return true;
  const purpose = `${get("purpose") ?? ""} ${get("sec-purpose") ?? ""} ${get("x-purpose") ?? ""}`;
  return /prefetch|prerender/i.test(purpose);
}
