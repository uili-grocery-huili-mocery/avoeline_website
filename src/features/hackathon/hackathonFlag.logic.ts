/**
 * P11 · Is this event running the Hackathon module?
 *
 * Source of truth, in order:
 *   1. the event_modules row for `hackathon_ops` (organizer switched it on/off);
 *   2. the events.hackathon_enabled mirror (same thing, read with the event row);
 *   3. legacy inference while the P11 migration is not applied: hackathon format /
 *      event type, or the event already has competitions. Never the title.
 */
export type HackathonFlagInput = {
  moduleRow?: { enabled: boolean | null } | null;
  mirror?: boolean;
  eventFormatId?: string;
  categoryFormatId?: string;
  eventType?: string;
  hasTracks?: boolean;
};

function mentionsHackathon(value: unknown): boolean {
  return String(value || "")
    .toLowerCase()
    .includes("hackathon");
}

export function legacyHackathonGuess(input: HackathonFlagInput): boolean {
  return (
    mentionsHackathon(input.eventFormatId) ||
    mentionsHackathon(input.categoryFormatId) ||
    mentionsHackathon(input.eventType) ||
    input.hasTracks === true
  );
}

export function resolveHackathonFlag(input: HackathonFlagInput): boolean {
  if (input.moduleRow) return input.moduleRow.enabled !== false;
  if (typeof input.mirror === "boolean") return input.mirror;
  return legacyHackathonGuess(input);
}
