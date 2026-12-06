"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthService } from "@/src/features/auth/authService";
import { assertOwnedEvent } from "@/src/features/events/ownership";
import { setEventModule } from "@/src/features/modules/eventModules.service";
import { hasModuleAccess } from "@/src/features/permissions/permissions.service";
import { safeAction, safeFail, safeOk } from "@/src/lib/safeAction";

/**
 * P11 · Switch the Hackathon module on or off for one event. Turning it off only hides
 * the hackathon tabs and portal; competitions, teams, submissions and scores are kept,
 * and registrations are never touched.
 */
export const setEventHackathonAction = safeAction({
  input: z.object({ eventId: z.string().uuid(), enabled: z.boolean() }),
  run: async (input) => {
    const event = await assertOwnedEvent(input.eventId);
    if (!event) return safeFail("FORBIDDEN", "Only the event owner can change this.");
    if (input.enabled && !(await hasModuleAccess(event.organizerId, "hackathon_ops"))) {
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
