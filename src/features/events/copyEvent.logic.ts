/**
 * F3 (doc 30 §7): copy the whole event. Pure rules, unit-tested. The copy itself is
 * one database function (copy_event), so a failure leaves nothing half made.
 */

export const COPY_PARTS = [
  { key: "tickets", label: "Tickets and tiers" },
  { key: "promos", label: "Promo codes" },
  { key: "form", label: "Form questions" },
  { key: "agenda", label: "Agenda" },
  { key: "speakers", label: "Speakers" },
  { key: "sponsors", label: "Sponsors" },
  { key: "competitions", label: "Competitions and tasks" },
  { key: "staff", label: "Staff teams" },
  { key: "budget", label: "Budget lines" },
] as const;

export type CopyPart = (typeof COPY_PARTS)[number]["key"];

const KEYS = new Set<string>(COPY_PARTS.map((p) => p.key));

/** Only known parts, each once, in the list order. */
export function parseCopyParts(values: readonly unknown[]): CopyPart[] {
  const picked = new Set(values.map((v) => String(v)).filter((v) => KEYS.has(v)));
  return COPY_PARTS.map((p) => p.key).filter((k) => picked.has(k));
}

/** Whole days from the old start date to the new one (YYYY-MM-DD). 0 if either is missing. */
export function copyDayShift(
  oldStart: string | null | undefined,
  newStart: string | null | undefined,
): number {
  const parse = (s: string | null | undefined) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? ""));
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  };
  const a = parse(oldStart);
  const b = parse(newStart);
  if (a == null || b == null) return 0;
  return Math.round((b - a) / 86_400_000);
}

/** Default title of the copy: "Copy of X", never "Copy of Copy of X". */
export function copyTitle(title: string | null | undefined): string {
  const base = String(title ?? "").trim() || "Untitled event";
  return base.startsWith("Copy of ") ? base : `Copy of ${base}`;
}

/** What is never copied, shown in the window so nobody expects it. */
export const NEVER_COPIED =
  "Registrations, payments, payment proofs, issued certificates, promo use counts, access codes, judge invites, flag solves and scores are never copied.";
