import { v1, ApiError } from "@/src/features/mobileApi/server";
import { assertEventViewer } from "@/src/features/events/server";
import { searchAttendees } from "@/src/features/mobileApi/server";

export const runtime = "nodejs";

/** Manual lookup on the door: ?q=name|email|AVO-code&offset=0&limit=50 */
export const GET = v1<{ eventId: string }>(
  async ({ req, params }) => {
    const event = await assertEventViewer(params.eventId, "attendees");
    if (!event) throw new ApiError(403, "FORBIDDEN", "You can't open this event.");
    const sp = req.nextUrl.searchParams;
    return searchAttendees({
      eventId: event.id,
      q: sp.get("q") || "",
      offset: Math.max(0, Number(sp.get("offset")) || 0),
      limit: Number(sp.get("limit")) || 50,
    });
  },
  { name: "attendees", limit: 120 },
);
