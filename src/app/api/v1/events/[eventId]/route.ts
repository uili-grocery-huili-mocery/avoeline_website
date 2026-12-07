import { v1, ApiError } from "@/src/features/mobileApi/v1";
import { assertEventViewer } from "@/src/features/events/ownership";
import { eventCounts, toMobileEvent } from "@/src/features/mobileApi/mobile.service";

export const runtime = "nodejs";

/** Scanner header: the event and live registered / checked-in counts. */
export const GET = v1<{ eventId: string }>(
  async ({ params }) => {
    const event = await assertEventViewer(params.eventId, "attendees");
    if (!event) throw new ApiError(403, "FORBIDDEN", "You can't open this event.");
    return { event: toMobileEvent(event), counts: await eventCounts(event.id) };
  },
  { name: "event", limit: 240 },
);
