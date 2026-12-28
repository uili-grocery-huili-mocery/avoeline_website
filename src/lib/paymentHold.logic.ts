/**
 * F2 (doc 30 §7): payment code and seat timer. Pure rules, unit-tested.
 * Organizers may hold an unpaid seat for a set time (off by default). A registration
 * that owes money and has no proof gets a deadline; a group or team registration does
 * not (one person pays for everyone, so members must not time out on their own).
 */

/** Allowed "Hold unpaid seats for" values, in hours. 0 = off (the default). */
export const PAYMENT_HOLD_CHOICES = [0, 1, 6, 24, 48, 72] as const;

export function parseHoldHours(value: unknown): number {
  const n = Number(value);
  return (PAYMENT_HOLD_CHOICES as readonly number[]).includes(n) ? n : 0;
}

export function holdChoiceLabel(hours: number): string {
  if (!hours) return "Off";
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

/** When the unpaid seat is released, or null when no timer applies. */
export function paymentDueAt(input: {
  holdHours: number;
  owesMoney: boolean;
  hasProof: boolean;
  inGroup: boolean;
  now?: Date;
}): string | null {
  const hours = parseHoldHours(input.holdHours);
  if (!hours || !input.owesMoney || input.hasProof || input.inGroup) return null;
  const now = input.now ?? new Date();
  return new Date(now.getTime() + hours * 3_600_000).toISOString();
}

/** "Write this code in your transfer note: AVO-XXXXXX". */
export function transferNoteLine(shortCode: string | null | undefined): string {
  const code = String(shortCode ?? "").trim();
  return code ? `Write this code in your transfer note: ${code}` : "";
}

/** "28 Dec, 9:43 pm" in the event's timezone (falls back to Karachi); "" if invalid. */
export function formatDeadline(
  dueIso: string | null | undefined,
  timeZone?: string | null,
): string {
  if (!dueIso) return "";
  const due = new Date(dueIso);
  if (Number.isNaN(due.getTime())) return "";
  const opts = {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  } as const;
  try {
    // Older events store "PKT", which is not an IANA zone; fall back to Karachi.
    return new Intl.DateTimeFormat("en-GB", {
      ...opts,
      timeZone: timeZone || "Asia/Karachi",
    }).format(due);
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "Asia/Karachi" }).format(due);
  }
}

/** Deadline sentence for the ticket page and emails, in the event's timezone. */
export function paymentDeadlineLine(
  dueIso: string | null | undefined,
  timeZone?: string | null,
): string {
  const when = formatDeadline(dueIso, timeZone);
  return when ? `Pay and upload your proof by ${when}. After that, your seat is released.` : "";
}

/**
 * Owes money and has sent no proof yet. "Awaiting payment" is stored as pending_approval
 * and read back as "pending" (data/statusMaps), so both app statuses count.
 */
export function owesWithoutProof(reg: {
  status?: string | null;
  finalPrice?: number | string | null;
  payment?: { paymentStatus?: string | null; proofPath?: string | null } | null;
}): boolean {
  const status = String(reg.status ?? "");
  if (status !== "awaiting_payment" && status !== "pending") return false;
  if (!(Number(reg.finalPrice ?? 0) > 0)) return false;
  const pay = String(reg.payment?.paymentStatus ?? "").toLowerCase();
  if (pay === "completed" || pay === "paid" || pay === "free") return false;
  return !String(reg.payment?.proofPath ?? "").trim();
}
