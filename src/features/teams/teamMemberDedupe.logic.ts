/**
 * One row per person on a team roster.
 *
 * `team_members.user_id` is nullable (email-only invites), and the unique indexes
 * cover (team_id, user_id) and (team_id, lower(email)) separately. So the same
 * person can sit on a team twice: once as an account row with no email (the
 * creator, or someone who joined by code) and once as an email invite with no
 * account. Both rows rendered, which is the "duplicate Staff rows" bug.
 *
 * The kept row carries the dropped row ids in `aliasIds`, so event assignments
 * that saved either id still find the person, and removal can clear both.
 */

export type DedupeMember = {
  id: string;
  userId?: string | null;
  role?: string | null;
  email?: string | null;
  user?: { email?: string | null } | null;
};

function emailKey(m: DedupeMember): string {
  return String(m.email || m.user?.email || "")
    .trim()
    .toLowerCase();
}

function rank(m: DedupeMember): number {
  // Lead first, then rows linked to an account.
  return (m.role === "lead" ? 0 : 2) + (m.userId ? 0 : 1);
}

export function dedupeTeamMembers<T extends DedupeMember>(
  members: T[],
): (T & { aliasIds: string[] })[] {
  const ordered = members
    .map((m, i) => ({ m, i }))
    .sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i);
  const kept: { row: T & { aliasIds: string[] }; i: number }[] = [];
  const byUser = new Map<string, T & { aliasIds: string[] }>();
  const byEmail = new Map<string, T & { aliasIds: string[] }>();

  for (const { m, i } of ordered) {
    const uid = String(m.userId || "").trim();
    const email = emailKey(m);
    const existing = (uid && byUser.get(uid)) || (email && byEmail.get(email)) || null;
    if (existing) {
      existing.aliasIds.push(m.id);
      if (uid && !byUser.has(uid)) byUser.set(uid, existing);
      if (email && !byEmail.has(email)) byEmail.set(email, existing);
      continue;
    }
    const row = { ...m, aliasIds: [] as string[] };
    kept.push({ row, i });
    if (uid) byUser.set(uid, row);
    if (email) byEmail.set(email, row);
  }

  // Keep the roster's original order for display.
  return kept.sort((a, b) => a.i - b.i).map((k) => k.row);
}

/** Whether a member (or one of its merged rows) is in a saved id subset. */
export function memberInSubset(
  member: { id: string; aliasIds?: string[] },
  subset: string[],
): boolean {
  if (subset.includes(member.id)) return true;
  return (member.aliasIds ?? []).some((id) => subset.includes(id));
}
