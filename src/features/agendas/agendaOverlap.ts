import { toIsoDate } from "@/src/lib/datetime";

export type OverlapSession = {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  speakerIds: string[];
};

export type OverlapWarning = {
  kind: "location" | "speaker";
  withId: string;
  withTitle: string;
  detail: string;
};

/** Minutes since midnight for "14:05", "9:05" or "2:05 PM"; null when unreadable. */
export function clockMinutes(value: string): number | null {
  const v = String(value || "").trim();
  let m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (m) {
    const h = Number(m[1]);
    const min = Number(m[2]);
    return h < 24 && min < 60 ? h * 60 + min : null;
  }
  m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(v);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 1 || h > 12 || min > 59) return null;
  const pm = m[3]!.toUpperCase() === "PM";
  if (pm && h < 12) h += 12;
  if (!pm && h === 12) h = 0;
  return h * 60 + min;
}

/**
 * Sessions are stored and displayed with different date formats ("2027-02-13",
 * "13/02/2027", "13 Feb 2027") and clock formats ("09:20", "9:20 AM"). Comparing
 * the raw strings never matched, so overlaps were never detected.
 */
function slot(s: Pick<OverlapSession, "date" | "startTime" | "endTime">) {
  const day = toIsoDate(s.date);
  const a = clockMinutes(s.startTime);
  const b = clockMinutes(s.endTime);
  if (!day || a == null || b == null || !(b > a)) return null;
  return { day, a, b };
}

function normLoc(loc: string): string {
  return String(loc || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Same location or shared speaker with an overlapping time on the same day. */
export function findAgendaOverlaps(
  existing: OverlapSession[],
  candidate: OverlapSession,
): OverlapWarning[] {
  const cand = slot(candidate);
  if (!cand) return [];
  const candLoc = normLoc(candidate.location);
  const candSpeakers = new Set(candidate.speakerIds.filter(Boolean));
  const warnings: OverlapWarning[] = [];

  for (const other of existing) {
    if (other.id && candidate.id && other.id === candidate.id) continue;
    const o = slot(other);
    if (!o || o.day !== cand.day || !(cand.a < o.b && o.a < cand.b)) continue;

    if (candLoc && candLoc === normLoc(other.location)) {
      warnings.push({
        kind: "location",
        withId: other.id,
        withTitle: other.title,
        detail: `Overlaps “${other.title}” in the same location`,
      });
    }
    for (const sid of other.speakerIds) {
      if (candSpeakers.has(sid)) {
        warnings.push({
          kind: "speaker",
          withId: other.id,
          withTitle: other.title,
          detail: `Speaker also on “${other.title}” at this time`,
        });
        break;
      }
    }
  }
  return warnings;
}

/**
 * Server-side rule for saving an agenda item. Returns a message to show, or null.
 * The date must fall inside the event's days, the end must be after the start,
 * and no other session may use the same location or speaker at the same time.
 */
export function agendaSlotError(
  candidate: OverlapSession,
  existing: OverlapSession[],
  event: { startDate?: string | null; endDate?: string | null },
): string | null {
  const day = toIsoDate(candidate.date);
  if (!day) return "Choose a valid date.";
  const a = clockMinutes(candidate.startTime);
  const b = clockMinutes(candidate.endTime);
  if (a == null || b == null) return "Enter valid start and end times.";
  if (!(b > a)) return "The end time must be after the start time.";

  const first = toIsoDate(event.startDate);
  const last = toIsoDate(event.endDate) || first;
  if (first && day < first) return "That date is before the event starts.";
  if (last && day > last) return "That date is after the event ends.";

  const clash = findAgendaOverlaps(existing, candidate)[0];
  if (clash) {
    return clash.kind === "location"
      ? `“${clash.withTitle}” is already in that location at that time.`
      : `A speaker is already on “${clash.withTitle}” at that time.`;
  }
  return null;
}
