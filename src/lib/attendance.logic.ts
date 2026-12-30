/**
 * F11 (doc 30 §7): attendance report. Pure rules, unit-tested.
 */

/** Calendar day (YYYY-MM-DD) of an instant in the event's timezone ("PKT" → Karachi). */
export function dayInZone(at: Date | string, timeZone?: string | null): string {
  const d = typeof at === "string" ? new Date(at) : at;
  const fmt = (tz: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  try {
    return fmt(timeZone || "Asia/Karachi");
  } catch {
    return fmt("Asia/Karachi");
  }
}

/** Hour of the day (0–23) of an instant in the event's timezone. */
export function hourInZone(at: Date | string, timeZone?: string | null): number {
  const d = typeof at === "string" ? new Date(at) : at;
  const get = (tz: string) =>
    Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(
        d,
      ),
    );
  try {
    return get(timeZone || "Asia/Karachi");
  } catch {
    return get("Asia/Karachi");
  }
}

export type AttendanceReg = { id: string; tier: string; status: string; checkedIn: boolean };
export type AttendanceLog = { registrationId: string; day: string; at: string };

export type AttendanceReport = {
  totals: { signups: number; checkedIn: number; noShows: number };
  byTier: Array<{ tier: string; signups: number; checkedIn: number; noShows: number }>;
  days: Array<{ day: string; checkedIn: number; byHour: Array<{ hour: number; count: number }> }>;
};

/** Who holds a place: cancelled, rejected and waitlisted people are not sign-ups. */
export function holdsPlace(status: string): boolean {
  return !["cancelled", "rejected", "waitlisted"].includes(status);
}

export function buildAttendanceReport(input: {
  regs: readonly AttendanceReg[];
  logs: readonly AttendanceLog[];
  timeZone?: string | null;
}): AttendanceReport {
  const holding = input.regs.filter((r) => holdsPlace(r.status));
  const holdingIds = new Set(holding.map((r) => r.id));
  const loggedIds = new Set(
    input.logs.filter((l) => holdingIds.has(l.registrationId)).map((l) => l.registrationId),
  );
  // Keep today's checked_in field working: a check-in without a log still counts.
  const arrived = (r: AttendanceReg) => r.checkedIn || loggedIds.has(r.id);

  const tiers = new Map<string, { signups: number; checkedIn: number }>();
  for (const r of holding) {
    const t = tiers.get(r.tier || "General") ?? { signups: 0, checkedIn: 0 };
    t.signups += 1;
    if (arrived(r)) t.checkedIn += 1;
    tiers.set(r.tier || "General", t);
  }
  const byTier = [...tiers.entries()]
    .map(([tier, t]) => ({ tier, ...t, noShows: t.signups - t.checkedIn }))
    .sort((a, b) => b.signups - a.signups || a.tier.localeCompare(b.tier));

  const dayMap = new Map<string, Map<number, number>>();
  for (const l of input.logs) {
    if (!holdingIds.has(l.registrationId)) continue;
    const hours = dayMap.get(l.day) ?? new Map<number, number>();
    const h = hourInZone(l.at, input.timeZone);
    hours.set(h, (hours.get(h) ?? 0) + 1);
    dayMap.set(l.day, hours);
  }
  const days = [...dayMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, hours]) => ({
      day,
      checkedIn: [...hours.values()].reduce((s, n) => s + n, 0),
      byHour: [...hours.entries()]
        .sort(([a], [b]) => a - b)
        .map(([hour, count]) => ({ hour, count })),
    }));

  const checkedIn = holding.filter(arrived).length;
  return {
    totals: { signups: holding.length, checkedIn, noShows: holding.length - checkedIn },
    byTier,
    days,
  };
}
