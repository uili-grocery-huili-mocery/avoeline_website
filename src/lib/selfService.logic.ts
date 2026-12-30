/**
 * F7 (doc 30 §7): edit my details and pass on my ticket. Pure rules, unit-tested.
 * The organizer chooses which answers can change, a lock date, and whether tickets can be
 * passed on (off by default, and off by default for hackathon/group teams).
 */

export type SelfServiceSettings = {
  /** Form keys attendees may change themselves ("phone" = their phone number). */
  editableKeys: string[];
  /** After this instant nothing can be changed or passed on (ISO), or null. */
  lockAt: string | null;
  transfers: boolean;
  /** Let team members (hackathon / group registrations) pass on their place too. */
  allowTeams: boolean;
};

export const DEFAULT_SELF_SERVICE: SelfServiceSettings = {
  editableKeys: [],
  lockAt: null,
  transfers: false,
  allowTeams: false,
};

/** Keys that are never editable here: name and email change only by passing the ticket on. */
const NEVER_EDITABLE = new Set(["name", "email", "payment_screenshot"]);

export function parseSelfService(raw: unknown): SelfServiceSettings {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const keys = Array.isArray(o.editableKeys) ? o.editableKeys : [];
  const lock =
    typeof o.lockAt === "string" && !Number.isNaN(Date.parse(o.lockAt)) ? o.lockAt : null;
  return {
    editableKeys: [
      ...new Set(
        keys.map(String).filter((k) => /^[a-z0-9_]{1,60}$/i.test(k) && !NEVER_EDITABLE.has(k)),
      ),
    ].slice(0, 40),
    lockAt: lock,
    transfers: o.transfers === true,
    allowTeams: o.allowTeams === true,
  };
}

export function selfServiceLocked(s: SelfServiceSettings, now: Date = new Date()): boolean {
  return Boolean(s.lockAt && Date.parse(s.lockAt) <= now.getTime());
}

/** Only allowed keys survive; values are trimmed strings of at most 500 characters. */
export function allowedEdits(
  s: SelfServiceSettings,
  submitted: Record<string, unknown>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of s.editableKeys) {
    if (!(key in submitted)) continue;
    out[key] = String(submitted[key] ?? "")
      .trim()
      .slice(0, 500);
  }
  return out;
}

export type TransferCheck = {
  settings: SelfServiceSettings;
  status: string;
  checkedIn: boolean;
  inTeam: boolean;
  currentEmail: string;
  newEmail: string;
  now?: Date;
};

/** Why this ticket cannot be passed on at all (before anyone types an email), or null. */
export function ticketTransferBlock(
  c: Omit<TransferCheck, "currentEmail" | "newEmail">,
): string | null {
  if (!c.settings.transfers) return "The organizer has not turned on passing tickets on.";
  if (selfServiceLocked(c.settings, c.now)) return "Changes are closed for this event.";
  if (c.checkedIn || c.status === "checked_in") return "A checked-in ticket cannot be passed on.";
  if (["cancelled", "rejected", "waitlisted"].includes(c.status))
    return "Only a ticket that holds a place can be passed on.";
  if (c.inTeam && !c.settings.allowTeams) return "Team places cannot be passed on for this event.";
  return null;
}

/** Why this ticket cannot be passed on to that email (a sentence for the person), or null. */
export function transferBlockReason(c: TransferCheck): string | null {
  const ticket = ticketTransferBlock(c);
  if (ticket) return ticket;
  const email = c.newEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter the new person's email address.";
  if (email === c.currentEmail.trim().toLowerCase())
    return "That is already the email on this ticket.";
  return null;
}
