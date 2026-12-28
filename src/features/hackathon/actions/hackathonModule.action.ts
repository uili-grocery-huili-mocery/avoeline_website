"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthService } from "@/src/features/auth/server";
import { assertOwnedEvent } from "@/src/features/events/server";
import { setEventModule } from "@/src/features/modules/server";
import { hasEventModuleAccess } from "@/src/features/permissions/server";
import { safeAction, safeFail, safeOk } from "@/src/lib/safeAction";
import { staffCanAct } from "@/src/features/hackathon/staffEventAccess";
import { EventService } from "@/src/services/event.service";

/**
 * P11 · Switch the Hackathon module on or off for one event. Turning it off only hides
 * the hackathon tabs and portal; competitions, teams, submissions and scores are kept,
 * and registrations are never touched.
 */
export const setEventHackathonAction = safeAction({
  input: z.object({ eventId: z.string().uuid(), enabled: z.boolean() }),
  run: async (input) => {
    // S4: the owner, or staff allowed to manage hackathon settings for this event.
    const event =
      (await assertOwnedEvent(input.eventId)) ||
      ((await staffCanAct(input.eventId, "settings"))
        ? await EventService.getEventByID(input.eventId)
        : null);
    if (!event) {
      return safeFail(
        "FORBIDDEN",
        "Only the event owner or staff who manage hackathon settings can change this.",
      );
    }
    if (
      input.enabled &&
      !(await hasEventModuleAccess(event.organizerId, event.id, "hackathon_ops"))
    ) {
      return safeFail(
        "MODULE",
        "Your plan doesn't include the Hackathon module. Install it from Modules first.",
      );
    }
    const actor = await AuthService.getCurrentUser();
    const res = await setEventModule({
      eventId: input.eventId,
      moduleKey: "hackathon_ops",
      enabled: input.enabled,
      actorId: actor?.userId ?? null,
    });
    if (!res.ok) return safeFail("WRITE", "Couldn't save that. Try again.");
    const base = `/organizer/${event.organizerId}/events/${input.eventId}`;
    revalidatePath(base, "layout");
    revalidatePath(`/events/${input.eventId}`);
    return safeOk({ enabled: input.enabled });
  },
});
