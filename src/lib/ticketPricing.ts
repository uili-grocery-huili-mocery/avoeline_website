/**
 * Base ticket price vs. tiers (C-13 / C-14).
 *
 * An event has a base entry fee ("General") and optional tiers such as a cheaper
 * Early Bird that ends on a date. The base fee used to be dropped once any tier
 * existed, so the event only knew the Early Bird price, showed it everywhere,
 * and had nothing left to sell after Early Bird ended. Pure — safe anywhere.
 */
import { toIsoDate } from "@/src/lib/datetime";

export type TierLike = {
  name?: string | null;
  price?: number | string | null;
  availableUntil?: string | null;
};

const isGeneralName = (name: unknown) => /^\s*general\s*$/i.test(String(name ?? ""));

/** Whether a tier is (or stands in for) the base "General" ticket at \`base\`. */
export function coversBasePrice(tiers: TierLike[], base: number): boolean {
  return tiers.some(
    (t) =>
      isGeneralName(t.name) || ((Number(t.price) || 0) === base && !String(t.availableUntil || "")),
  );
}

/** Tiers with a General tier at the base price added in front when it is missing. */
export function withGeneralTier<T extends TierLike>(
  tiers: T[],
  base: number,
  make: (price: number) => T,
): T[] {
  if (!(base > 0) || coversBasePrice(tiers, base)) return tiers;
  return [make(base), ...tiers];
}

export type TicketDeal = { name: string; price: number; until: string };

/**
 * The cheapest tier that is below the base price and still on sale until a date
 * (an Early Bird). Null when there is no base price or no such tier.
 */
export function activeTicketDeal(
  base: number,
  tiers: TierLike[],
  now = new Date(),
): TicketDeal | null {
  if (!(base > 0)) return null;
  const today = toIsoDate(now);
  let best: TicketDeal | null = null;
  for (const t of tiers) {
    const price = Number(t.price) || 0;
    const until = toIsoDate(t.availableUntil);
    if (!(price > 0) || price >= base || !until || until < today) continue;
    if (!best || price < best.price) best = { name: String(t.name || "Early bird"), price, until };
  }
  return best;
}
