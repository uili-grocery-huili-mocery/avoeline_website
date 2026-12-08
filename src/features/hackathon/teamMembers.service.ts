import "server-only";

import { listTeamsOfEvent } from "./hackathon.service";
import { readTeamMemberLinks } from "./teamMemberLinks";

export type TeamRoster = {
  teamId: string;
  trackId: string;
  name: string;
  members: Array<{ registrationId: string; role: "team_lead" | "participant" }>;
};

/**
 * Every team of an event with its roster. Team names/tracks come from the team rows;
 * membership from the link table (fallback: the team row's own roster).
 */
export async function teamRostersForEvent(eventId: string): Promise<TeamRoster[]> {
  const teams = await listTeamsOfEvent(eventId);
  const links = await readTeamMemberLinks({ column: "event_id", values: [eventId] });
  const byTeam = new Map<string, TeamRoster["members"]>();
  if (links) {
    for (const l of links) {
      const list = byTeam.get(l.teamId) ?? [];
      list.push({ registrationId: l.registrationId, role: l.role });
      byTeam.set(l.teamId, list);
    }
  }
  return teams.map((t) => ({
    teamId: t.id,
    trackId: t.trackId,
    name: t.name,
    members: links
      ? (byTeam.get(t.id) ?? [])
      : t.memberRegistrationIds.map((registrationId, i) => {
          const m = t.members.find((x) => x.registrationId === registrationId);
          const owner = t.members.some((x) => x.isOwner) ? Boolean(m?.isOwner) : i === 0;
          return { registrationId, role: owner ? "team_lead" : "participant" };
        }),
  }));
}
