/**
 * Event Pass rules (doc 30 §5) — pure, client-safe.
 *
 * On approval a pass starts now and ends on the later of 90 days after the start and
 * 7 days after the event ends, but never more than 180 days after the start. So a pass
 * can be bought only while the event ends within 173 days. A pass never ends while its
 * event is live, even after the event date moves.
 */
export const PASS_MIN_DAYS = 90;
export const PASS_AFTER_EVENT_DAYS = 7;
export const PASS_MAX_DAYS = 180;
/** The event must end within this many days of buying (180 − 7). */
export const PASS_BUY_WINDOW_DAYS = PASS_MAX_DAYS - PASS_AFTER_EVENT_DAYS;
/** After a pass ends, full features stay readable for this long (same as modules). */
export const PASS_READ_ONLY_DAYS = 30;
/** Yearly Pro bought within this many days of a pass starting is credited the pass price. */
export const PASS_CREDIT_DAYS = 30;

const DAY = 24 * 60 * 60 * 1000;

export type PassRow = {
  id: string;
  event_id: string;
  organizer_id?: string;
  status: string;
  source?: string | null;
  price_paid_pkr?: number | string | null;
  starts_at: string | null;
  ends_at: string | null;
};

/**
 * End of a pass that starts at `startIso` for an event that ends at `eventEndIso`.
 * `eventEndIso` is the instant the event ends (end of its last day in its timezone).
 */
export function passEndsAt(startIso: string, eventEndIso: string | null): string {
  const start = Date.parse(startIso);
  const eventEnd = eventEndIso ? Date.parse(eventEndIso) : NaN;
  const minEnd = start + PASS_MIN_DAYS * DAY;
  const maxEnd = start + PASS_MAX_DAYS * DAY;
  let end = Number.isFinite(eventEnd)
    ? Math.min(Math.max(minEnd, eventEnd + PASS_AFTER_EVENT_DAYS * DAY), maxEnd)
    : minEnd;
  // Never end while the event is live (an event date moved past the cap).
  if (Number.isFinite(eventEnd) && end < eventEnd + DAY) end = eventEnd + DAY;
  return new Date(end).toISOString();
}

export type PassBuyCheck =
  | { ok: true }
  | {
      ok: false;
      reason: "ended" | "too_early" | "no_date";
      /** First day (YYYY-MM-DD, UTC) the pass can be bought, for "too_early". */
      firstDate?: string;
      message: string;
    };

/** May a pass be bought today for an event ending at `eventEndIso`? */
export function canBuyPass(
  eventEndIso: string | null,
  nowIso = new Date().toISOString(),
): PassBuyCheck {
  if (!eventEndIso) {
    return {
      ok: false,
      reason: "no_date",
      message: "Set the event's dates before buying an Event Pass.",
    };
  }
  const now = Date.parse(nowIso);
  const end = Date.parse(eventEndIso);
  if (end < now) return { ok: false, reason: "ended", message: "This event has already ended." };
  if (end - now > PASS_BUY_WINDOW_DAYS * DAY) {
    const first = new Date(end - PASS_BUY_WINDOW_DAYS * DAY).toISOString().slice(0, 10);
    return {
      ok: false,
      reason: "too_early",
      firstDate: first,
      message: `An Event Pass covers up to ${PASS_MAX_DAYS} days, so it can be bought from ${first}.`,
    };
  }
  return { ok: true };
}

export function passIsActive(
  pass: PassRow | null | undefined,
  nowIso = new Date().toISOString(),
): boolean {
  if (!pass || pass.status !== "active" || !pass.starts_at || !pass.ends_at) return false;
  const now = Date.parse(nowIso);
  return Date.parse(pass.starts_at) <= now && now < Date.parse(pass.ends_at);
}

/** Ended within the last 30 days: full features readable, not editable (doc 30 §5). */
export function passInReadOnlyWindow(
  pass: PassRow | null | undefined,
  nowIso = new Date().toISOString(),
): boolean {
  if (!pass || !pass.ends_at || !["active", "expired"].includes(pass.status)) return false;
  const now = Date.parse(nowIso);
  const end = Date.parse(pass.ends_at);
  return end <= now && now < end + PASS_READ_ONLY_DAYS * DAY;
}

/** A pass bought within the last 30 days that yearly Pro can credit (doc 30 §5). */
export function creditablePass(
  passes: readonly PassRow[],
  nowIso = new Date().toISOString(),
): PassRow | null {
  const now = Date.parse(nowIso);
  const ok = passes
    .filter(
      (p) =>
        p.status === "active" &&
        (p.source ?? "purchase") === "purchase" &&
        Number(p.price_paid_pkr ?? 0) > 0 &&
        p.starts_at &&
        now - Date.parse(p.starts_at) <= PASS_CREDIT_DAYS * DAY,
    )
    .sort((a, b) => Date.parse(b.starts_at!) - Date.parse(a.starts_at!));
  return ok[0] ?? null;
}

/** "Active until 4 Mar 2027" / "Ended 2 Jan 2027" for the pass card. */
export function passStatusLine(pass: PassRow, nowIso = new Date().toISOString()): string {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  if (pass.status === "pending_payment") return "Payment awaiting approval";
  if (pass.status === "credited") return "Credited to your yearly Pro plan";
  if (pass.status === "cancelled") return "Cancelled";
  if (passIsActive(pass, nowIso)) return `Active until ${fmt(pass.ends_at!)}`;
  if (pass.ends_at) return `Ended ${fmt(pass.ends_at)}`;
  return pass.status;
}
