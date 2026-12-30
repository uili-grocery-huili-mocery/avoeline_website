/**
 * F6 (doc 30 §7): tracking links. Pure rules, unit-tested.
 * A link is /events/{id}?ref={code}. No cookie and nothing about the visitor is stored:
 * the click is a counter, and the code rides along in the registration form.
 */

export const REF_CODE_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

/** A safe ref code from a URL or form value, or null. */
export function parseRefCode(value: unknown): string | null {
  const v = String(value ?? "")
    .trim()
    .toLowerCase();
  return REF_CODE_RE.test(v) ? v : null;
}

/** "Instagram story" → "instagram-story" (used when the organizer leaves the code empty). */
export function refCodeFromLabel(label: string): string {
  const base = label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return base.length >= 2 ? base : "";
}

export type LinkStats = { clicks: number; signups: number; paidSignups: number };

/** Sign-up rate as a whole percent of clicks (0 when there were no clicks). */
export function conversionPercent(s: LinkStats): number {
  return s.clicks > 0 ? Math.round((s.signups / s.clicks) * 100) : 0;
}
