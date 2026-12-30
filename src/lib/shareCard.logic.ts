/**
 * F4 (doc 30 §7): "I'm attending" / "I'm speaking" share pictures. Pure rules,
 * unit-tested. Pictures are drawn on request and never stored.
 */

export const SHARE_CARD_SIZES = {
  square: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
} as const;

export type ShareCardFormat = keyof typeof SHARE_CARD_SIZES;

export function parseShareFormat(value: unknown): ShareCardFormat {
  return value === "story" ? "story" : "square";
}

/** First name only — never the full name, email or phone. */
export function firstNameOf(fullName: string | null | undefined): string {
  const first =
    String(fullName ?? "")
      .trim()
      .split(/\s+/)[0] ?? "";
  return first.slice(0, 40);
}

/** The small Avoeline mark stays on every plan except Campus & Enterprise. */
export function showAvoelineMark(planKey: string | null | undefined): boolean {
  return String(planKey ?? "free") !== "enterprise";
}

/** Only people holding a place can share that they are going. */
export function canShareAttending(status: string | null | undefined): boolean {
  return !["cancelled", "rejected", "waitlisted"].includes(String(status ?? ""));
}

export function attendingHeadline(firstName: string): string {
  return firstName ? `${firstName} is attending` : "I'm attending";
}

export function speakingHeadline(name: string): string {
  return name ? `${name} is speaking at` : "Speaking at";
}
