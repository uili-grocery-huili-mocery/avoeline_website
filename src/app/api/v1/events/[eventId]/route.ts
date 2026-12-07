import { v1, ApiError } from "@/src/features/mobileApi/server";
import { assertEventViewer } from "@/src/features/events/server";
import { eventCounts, toMobileEvent } from "@/src/features/mobileApi/server";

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
