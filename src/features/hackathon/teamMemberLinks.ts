import "server-only";

import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { logger } from "@/src/lib/logger";

/**
 * Phase D: who is on which hackathon team lives in `hackathon_team_members`
 * (team ↔ registration link table, owned by this module). The table is kept in step
 * with the team row by a database trigger (migration 20261209120000_link_tables.sql),
 * so every write path is covered. Until that migration is applied the reads fall back
 * to the team row (member_registration_ids / extra.members).
 */

export type TeamMemberLink = {
  teamId: string;
  registrationId: string;
  trackId: string;
  eventId: string;
  role: "team_lead" | "participant";
};

type LinkRow = {
  hackathon_team_id: string;
  registration_id: string | null;
  track_id: string | null;
  event_id: string | null;
  role: string | null;
  is_owner: boolean | null;
};

const LINK_COLS = "hackathon_team_id, registration_id, track_id, event_id, role, is_owner";

function toLink(r: LinkRow): TeamMemberLink | null {
  if (!r.registration_id) return null;
  return {
    teamId: String(r.hackathon_team_id),
    registrationId: String(r.registration_id),
    trackId: String(r.track_id || ""),
    eventId: String(r.event_id || ""),
    role: r.role === "team_lead" || r.is_owner ? "team_lead" : "participant",
  };
}

/** null = link table unavailable (migration not applied yet) → caller falls back. */
export async function readTeamMemberLinks(filter: {
  column: "event_id" | "registration_id" | "hackathon_team_id";
  values: string[];
}): Promise<TeamMemberLink[] | null> {
  const values = [...new Set(filter.values.filter(Boolean))];
  if (!values.length) return [];
  const { data, error } = await supabaseAdmin
    .from(TABLES.HACKATHON_TEAM_MEMBERS)
    .select(LINK_COLS)
    .in(filter.column, values)
    .eq("status", "active");
  if (error) {
    logger.warn("[teamMembers] link table read failed, using team rows", { err: error.message });
    return null;
  }
  return ((data ?? []) as LinkRow[]).map(toLink).filter((l): l is TeamMemberLink => Boolean(l));
}

/** Team ids a registration belongs to (null → link table unavailable). */
export async function teamIdsForRegistration(registrationId: string): Promise<string[] | null> {
  const links = await readTeamMemberLinks({ column: "registration_id", values: [registrationId] });
  return links ? [...new Set(links.map((l) => l.teamId))] : null;
}
