import "server-only";

import { EventService } from "@/src/services/event.service";
import { RegService } from "@/src/services/registeration.service";
import { promoteWaitlistTransaction } from "@/src/features/access/server";
import { listRegistrationGroups } from "@/src/features/registration_groups/server";
import { freeSeatsFor, occupyingGroupRegs, registrationCountsTowardCapacity } from "./occupancy";

/**
 * F9: fill seats from the waitlist after capacity goes up (or is made unlimited). Each
 * promotion is the locked database promotion, so this is safe alongside a cancel or
 * the cron job. Returns how many people were promoted.
 */
export async function fillOpenSeats(eventId: string): Promise<number> {
  const event = await EventService.getEventByID(eventId);
  if (!event) return 0;
  const regs = await RegService.getRegsOfEvent(eventId);
  const waiting = regs.filter((r) => r.status === "waitlisted").length;
  if (!waiting) return 0;
  const holding = regs.filter((r) => r.status !== "waitlisted");
  let taken = holding.filter(registrationCountsTowardCapacity).length;
  if (event.registration?.groupRegistration) {
    const groups = await listRegistrationGroups(eventId).catch(() => []);
    taken = occupyingGroupRegs(holding, groups).length;
  }
  const totalSeats = Number(event.capacityCount ?? event.capacity?.totalSeats) || 0;
  const seats = freeSeatsFor({ totalSeats, taken, waiting });
  let promoted = 0;
  for (let i = 0; i < seats; i += 1) {
    const res = await promoteWaitlistTransaction(eventId);
    if (!res?.promoted) break;
    promoted += 1;
  }
  return promoted;
}
