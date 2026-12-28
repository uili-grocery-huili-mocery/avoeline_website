/**
 * F9 (doc 30 §7): fair waitlist. Pure rules, unit-tested.
 * When a seat opens, the next person gets a claim deadline the organizer sets
 * (default 24 hours). Owing money: the claim is the payment proof (F2 timer). Free:
 * the person presses "Keep my seat". Missed: the seat goes to the next person.
 */
import { formatDeadline } from "./paymentHold.logic";

export const WAITLIST_CLAIM_CHOICES = [6, 12, 24, 48, 72] as const;
export const DEFAULT_WAITLIST_CLAIM_HOURS = 24;

export function parseClaimHours(value: unknown): number {
  if (value === null || value === undefined || value === "") return DEFAULT_WAITLIST_CLAIM_HOURS;
  const n = Number(value);
  return (WAITLIST_CLAIM_CHOICES as readonly number[]).includes(n)
    ? n
    : DEFAULT_WAITLIST_CLAIM_HOURS;
}

export function claimChoiceLabel(hours: number): string {
  return `${hours} hours`;
}

/** Ticket page and email line for a free attendee who must keep their seat. */
export function claimDeadlineLine(
  dueIso: string | null | undefined,
  timeZone?: string | null,
): string {
  const when = formatDeadline(dueIso, timeZone);
  return when
    ? `A place opened up for you. Keep it by ${when}, or it goes to the next person.`
    : "";
}

/** Still has a seat to keep: a claim deadline that has not passed. */
export function hasOpenClaim(
  claimDueAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!claimDueAt) return false;
  const t = new Date(claimDueAt).getTime();
  return Number.isFinite(t) && t > now.getTime();
}
