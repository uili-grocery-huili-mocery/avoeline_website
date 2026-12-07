"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthService } from "@/src/features/auth/authService";
import { assertEventActor } from "@/src/features/events/ownership";
import { lookupAndCheckIn } from "@/src/features/event_attendee/lookupCheckIn.service";
import { rateLimit } from "@/src/lib/rateLimit";
import { safeAction, safeFail, safeOk } from "@/src/lib/safeAction";

const inputSchema = z.object({
  eventId: z.string().uuid(),
  query: z.string().min(1).max(500),
  clientRequestId: z.string().uuid().optional(),
});

/**
 * Staff check-in by signed QR token or display short code (N4).
 * Rate-limited; organizer / permitted event staff only.
 */
export const lookupAndCheckInAction = safeAction({
  input: inputSchema,
  auth: async () => {
    const user = await AuthService.getCurrentUser().catch(() => null);
    if (!user?.userId) return safeFail("UNAUTHORIZED", "Sign in required.");
    return { userId: user.userId, label: "lookupAndCheckIn" };
  },
  idempotency: {
    scope: "checkin.lookup",
    keyFrom: (input) => input.clientRequestId,
  },
  run: async ({ eventId, query }, auth) => {
    const event = await assertEventActor(eventId, "attendees");
    if (!event) return safeFail("FORBIDDEN", "Not allowed.");

    const limited = rateLimit(`checkin-lookup:${auth.userId}:${eventId}`, 60, 60);
    if (!limited.ok) {
      return safeFail("RATE_LIMITED", `Too many lookups. Try again in ${limited.retryAfterSec}s.`);
    }

    const result = await lookupAndCheckIn({
      eventId,
      query,
      actorId: auth.userId || event.organizerId,
    });
    if (!result.ok) return safeFail(result.code, result.message);
    const payload = {
      alreadyCheckedIn: result.alreadyCheckedIn,
      registrationId: result.registrationId,
      shortCode: result.shortCode,
      name: result.name,
      method: result.method,
    };
    if (result.alreadyCheckedIn) return safeOk(payload);

    const { scheduleSheetRefresh } =
      await import("@/src/features/connections/server/sheetSync.service");
    scheduleSheetRefresh(String(event.id), ["checkin", "attendees"]);

    revalidatePath(`/organizer/${event.organizerId}/events/${event.id}/attendees`);
    revalidatePath(`/organizer/${event.organizerId}/events/${event.id}`);

    return safeOk(payload);
  },
});
