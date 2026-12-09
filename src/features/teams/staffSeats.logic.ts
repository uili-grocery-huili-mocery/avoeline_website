/**
 * S5 · Staff seats (plan_limits.staff_seats): distinct people across all of an
 * organizer's event-staff teams. One person on three teams is one seat; an
 * account row and an email invite for the same person are one seat; the
 * organizer's own account never uses a seat.
 */

export type SeatPerson = {
  userId?: string | null;
  email?: string | null;
  user?: { email?: string | null } | null;
};

function keysOf(p: SeatPerson): string[] {
  const out: string[] = [];
  const uid = String(p.userId || "").trim();
  if (uid) out.push(`u:${uid}`);
  const email = String(p.email || p.user?.email || "")
    .trim()
    .toLowerCase();
  if (email) out.push(`e:${email}`);
  return out;
}

/** Seats in use now, and how many of `incoming` would be new people. */
export function seatDelta(
  existing: readonly SeatPerson[],
  incoming: readonly SeatPerson[],
  owner?: SeatPerson | null,
): { current: number; adding: number } {
  const ownerKeys = new Set(owner ? keysOf(owner) : []);
  const seen = new Set<string>();
  let current = 0;
  const add = (p: SeatPerson): boolean => {
    const ks = keysOf(p);
    if (!ks.length) return true; // nameless row: counts, can't be matched
    if (ks.some((k) => ownerKeys.has(k) || seen.has(k))) {
      ks.forEach((k) => seen.add(k));
      return false;
    }
    ks.forEach((k) => seen.add(k));
    return true;
  };
  for (const p of existing) if (add(p)) current += 1;
  let adding = 0;
  for (const p of incoming) if (add(p)) adding += 1;
  return { current, adding };
}
