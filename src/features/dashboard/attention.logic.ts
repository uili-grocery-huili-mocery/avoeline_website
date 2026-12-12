/**
 * "Needs attention" on the organizer dashboard (Cobalt V3): the few things waiting on
 * the organizer right now, built only from real counts — never placeholders.
 */

export type AttentionCounts = {
  eventId: string;
  eventTitle: string;
  /** Registrations in `awaiting_payment` with an uploaded proof. */
  proofsToReview: number;
  /** Of those, how many were uploaded more than 24 hours ago. */
  proofsOverADay: number;
  /** Registrations in `pending_approval` (organizer approval). */
  approvalsPending: number;
};

export type AttentionDraft = { eventId: string; eventTitle: string };

export type AttentionItem = {
  key: string;
  title: string;
  detail: string;
  cta: string;
  href: string;
  tone: "warning" | "info" | "neutral";
};

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export function deriveAttentionItems(
  organizerId: string,
  counts: AttentionCounts[],
  drafts: AttentionDraft[],
  limit = 5,
): AttentionItem[] {
  const base = `/organizer/${organizerId}/events`;
  const items: (AttentionItem & { weight: number })[] = [];

  for (const c of counts) {
    if (c.proofsToReview > 0) {
      items.push({
        key: `proofs-${c.eventId}`,
        title: plural(c.proofsToReview, "payment proof"),
        detail:
          c.proofsOverADay > 0
            ? `${c.eventTitle} · ${c.proofsOverADay.toLocaleString("en-US")} waiting over 24 hours`
            : c.eventTitle,
        cta: "Review",
        href: `${base}/${c.eventId}/attendees`,
        tone: "warning",
        weight: 3_000_000 + c.proofsOverADay * 1000 + c.proofsToReview,
      });
    }
    if (c.approvalsPending > 0) {
      items.push({
        key: `approvals-${c.eventId}`,
        title: plural(c.approvalsPending, "registration") + " to approve",
        detail: c.eventTitle,
        cta: "Decide",
        href: `${base}/${c.eventId}/attendees`,
        tone: "info",
        weight: 2_000_000 + c.approvalsPending,
      });
    }
  }

  for (const d of drafts) {
    items.push({
      key: `draft-${d.eventId}`,
      title: "Draft not published",
      detail: d.eventTitle,
      cta: "Open",
      href: `${base}/${d.eventId}`,
      tone: "neutral",
      weight: 1_000_000,
    });
  }

  return items
    .sort((a, b) => b.weight - a.weight)
    .slice(0, Math.max(0, limit))
    .map(({ weight: _weight, ...item }) => item);
}

/**
 * Checked-in share of registrations as a percent with one decimal (matches Analytics),
 * or null when there are none yet.
 */
export function checkInRate(total: number, checkedIn: number): number | null {
  if (total <= 0) return null;
  return Math.min(100, Math.round((checkedIn / total) * 1000) / 10);
}

/**
 * data/statusMaps stores the app's `awaiting_payment` as `pending_approval`, so the status
 * alone cannot tell a payment-proof review from an approval. An uploaded proof that is not
 * yet paid is a proof review; anything else waiting is an approval.
 */
export function isProofReview(row: {
  payment_proof_path: string | null;
  payment_status: string | null;
}): boolean {
  return Boolean(row.payment_proof_path) && row.payment_status !== "paid";
}
