/**
 * F5 (doc 30 §7): sponsor report. Pure rules, unit-tested.
 * Counts only — never attendee names, emails or phones. A number that was not recorded
 * is left out, never estimated.
 */

export type SponsorReportFacts = {
  signups: number;
  checkedIn: number;
  /** null = not recorded (left out). */
  pageViews: number | null;
  /** Visits through tracking links; null = no links (left out). */
  linkVisits: number | null;
  benefits: Array<{ label: string; delivered: boolean; deliveredAt?: string | null }>;
};

export type ReportRow = { label: string; value: string };

const n = (v: number) => new Intl.NumberFormat("en").format(v);

/** The metric rows to show, in order; unrecorded numbers are not rows at all. */
export function sponsorReportRows(f: SponsorReportFacts): ReportRow[] {
  const rows: ReportRow[] = [
    { label: "Sign-ups", value: n(f.signups) },
    { label: "People checked in", value: n(f.checkedIn) },
  ];
  if (f.pageViews != null && f.pageViews > 0)
    rows.push({ label: "Event page views", value: n(f.pageViews) });
  if (f.linkVisits != null && f.linkVisits > 0)
    rows.push({ label: "Visits through shared links", value: n(f.linkVisits) });
  return rows;
}

/** Benefits that were delivered (only these are claimed in the report). */
export function deliveredBenefits(f: SponsorReportFacts): string[] {
  return f.benefits
    .filter((b) => b.delivered && b.label.trim())
    .map((b) => b.label.trim().slice(0, 80));
}

/** Only photos that are in the event's own gallery may be attached (max 6). */
export function pickReportPhotos(chosen: readonly string[], gallery: readonly string[]): string[] {
  const allowed = new Set(gallery);
  return [...new Set(chosen)].filter((p) => allowed.has(p)).slice(0, 6);
}

export function parseBenefits(raw: unknown): SponsorReportFacts["benefits"] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((b): b is Record<string, unknown> => Boolean(b) && typeof b === "object")
    .map((b) => ({
      label: String(b.label ?? ""),
      delivered: b.delivered === true,
      deliveredAt: (b.deliveredAt as string | null) ?? null,
    }));
}
