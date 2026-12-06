/**
 * Attendee import gate. P7 (doc 26 overrides doc 23 A4): import works for free and
 * paid events. On paid events the organizer must confirm in the import panel that
 * everyone in the file has already paid; those registrations are marked paid offline.
 */
export const PAID_IMPORT_TOOLTIP =
  "Paid event: confirm in the import that everyone in the file has already paid";

/** Kept for callers; import is available on every event now. */
export function importAttendeesAllowed(isFree: boolean): boolean {
  void isFree;
  return true;
}
