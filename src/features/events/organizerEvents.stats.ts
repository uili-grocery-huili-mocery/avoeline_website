/**
 * Batch occupancy tallies for organizer My Events — one regs query + batched teams/groups.
 * Do not use per-event round trips.
 */

import { cache } from "react";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { selectAllPages } from "@/src/lib/pagedSelect";
import { listTeamsOfEvents } from "@/src/features/hackathon/server";
import { isHackathon } from "@/src/features/hackathon/server";
import { listRegistrationGroupsForEvents } from "@/src/features/registration_groups/server";
import { hydrateRegistrationRow, mapToRegistration } from "@/src/services/registeration.service";
import type { EventModel } from "@/src/services/models/event.model";
import type { Registration } from "@/src/services/models/reg.type";
import {
  eventAllowsGroups,
  tallyOccupancy,
  type EventOccupancyTally,
  type OccupancyGroup,
  type OccupancyTeam,
} from "./organizerEvents.occupancy";

function allowGroup(event: EventModel): boolean {
  return eventAllowsGroups(event);
}

/** Every registration of the organizer, paged (a single select showed 997 of 1,003). */
async function loadRegsByOrganizer(organizerId: string): Promise<Registration[]> {
  const data = await selectAllPages<Record<string, unknown>>((from, to) =>
    supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("*")
      .eq("organizer_id", organizerId)
      .order("id", { ascending: true })
      .range(from, to),
  );
  return data.map((row) => mapToRegistration(hydrateRegistrationRow(row), String(row.id)));
}

async function loadTeamsByEventIds(eventIds: string[]): Promise<Map<string, OccupancyTeam[]>> {
  const out = new Map<string, OccupancyTeam[]>();
  if (!eventIds.length) return out;

  // Through the hackathon module (it owns hackathon_teams).
  for (const team of await listTeamsOfEvents(eventIds)) {
    const eid = team.eventId;
    const list = out.get(eid) ?? [];
    list.push({
      members: team.members.map((m) => ({ registrationId: m.registrationId, isOwner: m.isOwner })),
    });
    out.set(eid, list);
  }
  return out;
}

async function loadGroupsByEventIds(eventIds: string[]): Promise<Map<string, OccupancyGroup[]>> {
  const out = new Map<string, OccupancyGroup[]>();
  if (!eventIds.length) return out;

  // Phase D: groups and their members from the registration_groups module (link table).
  const groups = await listRegistrationGroupsForEvents(eventIds);
  for (const g of groups) {
    const eid = g.eventId;
    const list = out.get(eid) ?? [];
    list.push({ leadRegistrationId: g.leadRegistrationId, memberIds: g.memberIds });
    out.set(eid, list);
  }
  return out;
}

/**
 * Per-event occupancy / check-in / revenue for an organizer's events.
 * One registrations read + batched teams + batched groups.
 */
export const getOrganizerEventOccupancyTallies = cache(
  async (
    organizerId: string,
    events: EventModel[],
    hackathonEventIds?: Set<string>,
  ): Promise<Map<string, EventOccupancyTally>> => {
    const eventIds = events.map((e) => e.id).filter(Boolean);
    const empty = new Map<string, EventOccupancyTally>();
    for (const id of eventIds) {
      empty.set(id, { registrations: 0, checkedIn: 0, revenue: 0, people: 0 });
    }
    if (!eventIds.length) return empty;

    const hackIds = new Set(hackathonEventIds ?? []);
    // P11: the module switch (mirror column) decides when present; competitions only
    // count as a signal for rows read before the migration.
    const isHack = (e: EventModel) =>
      typeof e.hackathonEnabled === "boolean"
        ? e.hackathonEnabled
        : isHackathon(e) || hackIds.has(e.id);
    const groupEventIds = events.filter((e) => allowGroup(e) && !isHack(e)).map((e) => e.id);
    const teamEventIds = events.filter((e) => isHack(e)).map((e) => e.id);

    const [regs, teamsByEvent, groupsByEvent] = await Promise.all([
      loadRegsByOrganizer(organizerId),
      loadTeamsByEventIds(teamEventIds),
      loadGroupsByEventIds(groupEventIds),
    ]);

    const regsByEvent = new Map<string, Registration[]>();
    for (const r of regs) {
      if (!r.eventId) continue;
      const list = regsByEvent.get(r.eventId) ?? [];
      list.push(r);
      regsByEvent.set(r.eventId, list);
    }

    const tallies = new Map<string, EventOccupancyTally>();
    for (const event of events) {
      const eventRegs = regsByEvent.get(event.id) ?? [];
      const hack = isHack(event);
      tallies.set(
        event.id,
        tallyOccupancy({
          regs: eventRegs,
          isHackathon: hack,
          allowGroupRegistration: allowGroup(event),
          teams: teamsByEvent.get(event.id) ?? [],
          groups: groupsByEvent.get(event.id) ?? [],
        }),
      );
    }
    return tallies;
  },
);
