"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertEventActor } from "@/src/features/events/ownership";
import { RegService } from "@/src/services/registeration.service";
import {
  eventIsHackathon,
  joinCodeTaken,
  listTeamsOfEvent,
  listTracks,
} from "../hackathon.service";
import { createHackathonTeamWithMembers, patchRegistration } from "../teamWrite";
import { makeJoinCode } from "../types";
import { hackathonDashPath } from "../kinds";
import { planCompetitionAssignment, type AssignCandidate } from "../assignCompetitions.logic";
import { safeAction, safeFail, safeOk } from "@/src/lib/safeAction";

const ruleSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("manual"),
    registrationIds: z.array(z.string().uuid()).min(1).max(2000),
    trackId: z.string().min(1),
  }),
  z.object({
    mode: z.literal("answer"),
    fieldId: z.string().min(1).max(200),
    map: z.record(z.string().max(500), z.string().max(100)),
  }),
]);

async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(fn));
  }
}

/**
 * P11 · Put existing registrants into competitions (manual pick or by a registration
 * answer). Stamps `hackathonTrackId` on the registration; optionally makes each person
 * a one-person team so they can compete solo right away.
 */
export const assignToCompetitionsAction = safeAction({
  input: z.object({
    eventId: z.string().uuid(),
    rule: ruleSchema,
    soloTeams: z.boolean().optional().default(false),
  }),
  run: async (input) => {
    const event = await assertEventActor(input.eventId, "competitions");
    if (!event) return safeFail("FORBIDDEN", "You cannot assign competitions on that event.");
    if (!(await eventIsHackathon(event))) {
      return safeFail("MODULE", "Turn on Hackathon for this event first.");
    }
    const [tracks, regs, teams] = await Promise.all([
      listTracks(event.id),
      RegService.getRegsOfEvent(event.id),
      listTeamsOfEvent(event.id),
    ]);
    if (!tracks.length) return safeFail("VALIDATION", "Add a competition first.");
    const trackById = new Map(tracks.map((t) => [t.id, t]));
    const teamed = new Set(teams.flatMap((t) => t.members.map((m) => m.registrationId)));
    const candidates: AssignCandidate[] = regs.map((r) => ({
      registrationId: r.registrationId,
      status: r.status,
      hackathonTrackId: r.hackathonTrackId,
      answers: r.customResponses || {},
    }));
    const plan = planCompetitionAssignment(
      candidates,
      teamed,
      input.rule,
      new Set(trackById.keys()),
    );
    if (!plan.assign.length) {
      return safeFail(
        "VALIDATION",
        "Nobody to assign: everyone picked is on a team, inactive, or already there.",
      );
    }

    const regById = new Map(regs.map((r) => [r.registrationId, r]));
    let soloCreated = 0;
    let soloFailed = 0;
    await inBatches(plan.assign, 10, async ({ registrationId, trackId }) => {
      await patchRegistration(registrationId, {
        extra: {
          hackathonTrackId: trackId,
          hackathon_track_id: trackId,
          hackathonRole: "participant",
        },
      });
      if (!input.soloTeams) return;
      const reg = regById.get(registrationId);
      const track = trackById.get(trackId)!;
      const name = (reg?.attendee?.name || "Participant").slice(0, 60);
      const created = await createHackathonTeamWithMembers({
        eventId: event.id,
        organizerId: event.organizerId,
        trackId,
        name,
        members: [{ registrationId, name, email: reg?.attendee?.email || "", isOwner: true }],
        maxTeamSize: Math.max(1, track.maxTeamSize),
        fee: 0,
        allocateJoinCode: async () => {
          for (let attempt = 0; attempt < 6; attempt += 1) {
            const candidate = makeJoinCode();
            if (!(await joinCodeTaken(candidate))) return candidate;
          }
          return null;
        },
      });
      if (created.ok) soloCreated += 1;
      else soloFailed += 1;
    });

    revalidatePath(`/organizer/${event.organizerId}/events/${event.id}/attendees`);
    revalidatePath(hackathonDashPath(event.organizerId, event.id, "attendees"));
    return safeOk({
      assigned: plan.assign.length,
      skipped: plan.skipped.length,
      overLimit: plan.overLimit,
      soloCreated,
      soloFailed,
    });
  },
});
