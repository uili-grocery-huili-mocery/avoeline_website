import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";

/**
 * Phase D: which team members of a staff team are assigned to an event lives in
 * `event_staff_assignment_members` (link table owned by this module), kept in step with
 * `event_staff_assignments.member_ids` by a database trigger. No link rows for an
 * assignment = the whole team. Until the migration is applied, reads fall back to
 * `member_ids`.
 */

export type StaffAssignment = {
  id: string;
  eventId: string;
  teamId: string;
  /** Assigned team_members ids; empty = the whole team. */
  memberIds: string[];
  leadMemberId: string | null;
};

type AssignmentRow = {
  id: string;
  event_id: string;
  team_id: string;
  member_ids: string[] | null;
  lead_member_id: string | null;
};

async function membersByAssignment(ids: string[]): Promise<Map<string, string[]> | null> {
  const out = new Map<string, string[]>();
  if (!ids.length) return out;
  const { data, error } = await supabaseAdmin
    .from(TABLES.EVENT_STAFF_ASSIGNMENT_MEMBERS)
    .select("assignment_id, team_member_id")
    .in("assignment_id", ids);
  if (error) {
    logger.warn("[staffAssignments] link table read failed, using member_ids", {
      err: error.message,
    });
    return null;
  }
  for (const r of data ?? []) {
    const list = out.get(String(r.assignment_id)) ?? [];
    list.push(String(r.team_member_id));
    out.set(String(r.assignment_id), list);
  }
  return out;
}

/** Assignments for one event or for a set of teams, with members from the link table. */
export async function loadStaffAssignments(filter: {
  eventId?: string;
  teamIds?: string[];
}): Promise<StaffAssignment[]> {
  let query = supabaseAdmin
    .from(TABLES.EVENT_STAFF_ASSIGNMENTS)
    .select("id, event_id, team_id, member_ids, lead_member_id");
  if (filter.eventId) query = query.eq("event_id", filter.eventId);
  if (filter.teamIds) {
    if (!filter.teamIds.length) return [];
    query = query.in("team_id", filter.teamIds);
  }
  const { data } = await query;
  const rows = (data ?? []) as AssignmentRow[];
  const links = await membersByAssignment(rows.map((r) => String(r.id)));
  return rows.map((r) => ({
    id: String(r.id),
    eventId: String(r.event_id),
    teamId: String(r.team_id),
    memberIds: links
      ? (links.get(String(r.id)) ?? [])
      : Array.isArray(r.member_ids)
        ? r.member_ids.map(String)
        : [],
    leadMemberId: r.lead_member_id ? String(r.lead_member_id) : null,
  }));
}

/** Is this team member covered by the assignment (empty = whole team)? */
export function assignmentCovers(a: Pick<StaffAssignment, "memberIds">, teamMemberId: string) {
  return !a.memberIds.length || a.memberIds.includes(teamMemberId);
}

async function membershipsOf(userId: string, teamIds?: string[]) {
  let q = supabaseAdmin.from(TABLES.TEAM_MEMBERS).select("id, team_id").eq("user_id", userId);
  if (teamIds) q = q.in("team_id", teamIds);
  const { data } = await q;
  return (data ?? []).map((m) => ({ id: String(m.id), teamId: String(m.team_id) }));
}

/** Event ids where this user is on an assigned event-staff team (mobile app, dashboards). */
export async function staffEventIdsForUser(userId: string): Promise<string[]> {
  if (!userId) return [];
  const memberships = await membershipsOf(userId);
  const teamIds = [...new Set(memberships.map((m) => m.teamId))];
  if (!teamIds.length) return [];
  const assignments = await loadStaffAssignments({ teamIds });
  return [
    ...new Set(
      assignments
        .filter((a) => memberships.some((m) => m.teamId === a.teamId && assignmentCovers(a, m.id)))
        .map((a) => a.eventId),
    ),
  ];
}

/** Is this user on a staff team assigned to the event (and covered by the assignment)? */
export async function isUserStaffOnEvent(eventId: string, userId: string): Promise<boolean> {
  if (!eventId || !userId) return false;
  const assignments = await loadStaffAssignments({ eventId });
  if (!assignments.length) return false;
  const memberships = await membershipsOf(userId, [...new Set(assignments.map((a) => a.teamId))]);
  return assignments.some((a) =>
    memberships.some((m) => m.teamId === a.teamId && assignmentCovers(a, m.id)),
  );
}
